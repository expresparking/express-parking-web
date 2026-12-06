
"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type CloverElement = {
  mount: (selector: string) => void;
  addEventListener: (event: string, callback: (data: unknown) => void) => void;
};

type CloverInstance = {
  elements: () => {
    create: (
      type: string,
      styles: object
    ) => CloverElement;
  };
  createApplePaymentRequest?: (options: { amount: number; countryCode: string; currencyCode: string }) => object;
  updateApplePaymentStatus?: (status: "success" | "failed") => void;
  createToken: () => Promise<{
    token?: string;
    errors?: Record<string, string>;
  }>;
};

type CloverWindow = Window & {
  Clover?: new (
    key: string,
    options: { merchantId: string }
  ) => CloverInstance;
};

type Props = {
  merchantId: string;
  amountCents: number;
  onTokenReady: (token: string) => Promise<void>;
};

export default function CloverPayment({
  merchantId,
  amountCents,
  onTokenReady,
}: Props) {
  const clover = useRef<CloverInstance | null>(null);
  const cloverElements = useRef<ReturnType<CloverInstance["elements"]> | null>(null);
  const locked = useRef(false);
  const walletOpen = useRef(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [appleResult, setAppleResult] = useState("");
  const appleOpen = useRef(false);
  const appleMounted = useRef(false);
  const [appleUsed, setAppleUsed] = useState(false);
  // Token-only sandbox check. Never forward an Apple token to the charge endpoint.
  const appleTest = process.env.NEXT_PUBLIC_VERCEL_ENV === "preview" &&
    process.env.NEXT_PUBLIC_CLOVER_APPLE_PAY_TEST === "true" && merchantId === "4HQRX7ES4K2V1";

  useEffect(() => {
    if (!appleTest) return;
    const onMethod = (event: Event) => {
      if (!appleMounted.current || !appleOpen.current || locked.current) return;
      const detail = (event as CustomEvent<{ tokenRecieved?: { id?: string }; status?: string }>).detail;
      const valid = typeof detail?.tokenRecieved?.id === "string" && /^clv_[a-zA-Z0-9]+$/.test(detail.tokenRecieved.id);
      // Always close with failure because this diagnostic deliberately does not charge.
      try { clover.current?.updateApplePaymentStatus?.("failed"); } catch { /* no charge submitted */ }
      setAppleResult(valid ? "Apple Pay token received. Diagnostic complete; no charge submitted." : "Apple Pay token not received. No charge submitted.");
      appleOpen.current = false;
      setWalletBusy(false);
    };
    const onEnd = () => { if (appleOpen.current) { appleOpen.current = false; setWalletBusy(false); setAppleResult("Apple Pay session ended. No charge submitted."); } };
    window.addEventListener("paymentMethod", onMethod);
    window.addEventListener("paymentMethodEnd", onEnd);
    return () => { window.removeEventListener("paymentMethod", onMethod); window.removeEventListener("paymentMethodEnd", onEnd); };
  }, [appleTest]);

  function startAppleDiagnostic() {
    const instance = clover.current;
    if (!appleTest) return;
    if (!instance || !cloverElements.current) { setAppleResult("Clover is still loading. Please wait or reload."); return; }
    if (locked.current) { setAppleResult("A payment has already been attempted. Do not pay again."); return; }
    if (walletOpen.current || appleOpen.current) { setAppleResult("Another wallet session is open. Close it first."); return; }
    if (appleMounted.current || appleUsed) { setAppleResult("This diagnostic has ended. Reload checkout for a fresh test."); return; }
    if (!instance.createApplePaymentRequest || !instance.updateApplePaymentStatus) { setAppleResult("Apple Pay SDK unavailable. No charge submitted."); return; }
    appleOpen.current = true;
    setWalletBusy(true);
    setAppleUsed(true);
    setAppleResult("");
    try {
      const apple = cloverElements.current.create("PAYMENT_REQUEST_BUTTON_APPLE_PAY", {
        applePaymentRequest: instance.createApplePaymentRequest({ amount: amountCents, countryCode: "US", currencyCode: "USD" }),
        sessionIdentifier: merchantId,
      });
      apple.mount("#clover-apple-pay");
      appleMounted.current = true;
    } catch {
      appleOpen.current = false;
      setWalletBusy(false);
      setAppleResult("Apple Pay unavailable on this device or domain. No charge submitted.");
    }
  }

  function initialize() {
    if (clover.current) return;

    const publicKey =
      process.env.NEXT_PUBLIC_CLOVER_PUBLIC_KEY;

    const Clover = (window as CloverWindow).Clover;

    if (!publicKey || !merchantId || !Clover) {
      setError("Payment configuration is unavailable.");
      return;
    }

    try {
      const instance = new Clover(publicKey, {
        merchantId,
      });

      const elements = instance.elements();
      cloverElements.current = elements;
      const styles = {
        input: {
          fontSize: "16px",
          color: "#111827",
        },
      };

      elements.create("CARD_NUMBER", styles)
        .mount("#clover-card-number");

      elements.create("CARD_DATE", styles)
        .mount("#clover-card-date");

      elements.create("CARD_CVV", styles)
        .mount("#clover-card-cvv");

      elements.create("CARD_POSTAL_CODE", styles)
        .mount("#clover-card-postal");

      clover.current = instance;
      setReady(true);
      try {
        const google = elements.create("PAYMENT_REQUEST_BUTTON", {
          paymentReqData: { total: { label: "Express Parking", amount: amountCents }, options: { button: { buttonType: "short" } } },
        });
        google.addEventListener("paymentMethodStart", () => {
          if (appleOpen.current || locked.current) return;
          walletOpen.current = true;
          setWalletBusy(true);
        });
        google.addEventListener("paymentMethodEnd", () => {
          if (appleOpen.current) return;
          walletOpen.current = false;
          setWalletBusy(false);
        });
        google.addEventListener("paymentMethod", (data) => {
          void submitWallet(data);
        });
        google.mount("#clover-google-pay");
      } catch {
        // Card checkout remains available on unsupported devices.
      }
    } catch {
      setError("Unable to initialize secure payment.");
    }
  }

  async function submitWallet(data: unknown) {
    if (locked.current || appleOpen.current) return;
    const result = data as { token?: string; errors?: unknown } | null;
    if (result?.errors || typeof result?.token !== "string" || !/^clv_[a-zA-Z0-9]+$/.test(result.token)) {
      setError("Wallet payment could not be prepared. No charge was submitted.");
      return;
    }
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await onTokenReady(result.token);
    } catch {
      setError("Payment status could not be confirmed. Do not pay again until verified.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPayment() {
    if (!clover.current || locked.current || walletOpen.current || appleOpen.current) return;

    locked.current = true;
    setBusy(true);
    setError("");

    let submitted = false;

    try {
      const result = await clover.current.createToken();

      if (result.errors || !result.token) {
        setError("Please check your card details.");
        return;
      }

      submitted = true;
      await onTokenReady(result.token);
    } catch {
      setError(
        submitted
          ? "Payment status could not be confirmed. Do not pay again until verified."
          : "Unable to prepare payment. Please try again."
      );
    } finally {
      setBusy(false);
      if (!submitted) {
        locked.current = false;
        setBusy(false);
      }
    }
  }

  const fieldStyle = {
    height: 48,
    overflow: "hidden",
    border: "1px solid #d1d5db",
    borderRadius: 8,
    padding: 8,
    marginBottom: 12,
  };

  return (
    <section>
      <Script
        src="https://checkout.sandbox.dev.clover.com/sdk.js"
        strategy="afterInteractive"
        onReady={initialize}
        onError={() =>
          setError("Unable to load Clover payment.")
        }
      />

      <h2>Secure payment</h2>

      <p>Total: ${(amountCents / 100).toFixed(2)}</p>

      {appleTest && <><p>Apple Pay sandbox diagnostic — no charge will be submitted.</p>
      <button type="button" style={{display:"block",border:"1px solid #111827",borderRadius:8,background:"#111827",color:"#fff",padding:"12px 18px",minHeight:44,cursor:busy?"not-allowed":"pointer",fontWeight:600,marginBottom:8}} disabled={busy} onClick={startAppleDiagnostic}>Test Apple Pay (no charge)</button>
      <div id="clover-apple-pay" style={{width:"100%",minHeight:40,marginBottom:12,pointerEvents:appleOpen.current?"auto":"none"}} />
      {appleOpen.current && <button type="button" onClick={() => { try { clover.current?.updateApplePaymentStatus?.("failed"); } catch { /* no charge */ } appleOpen.current = false; setWalletBusy(false); setAppleResult("Diagnostic ended. No charge submitted."); }}>End Apple Pay test</button>}
      {appleResult && <p role="status" style={{padding:10,background:"#f3f4f6",borderRadius:6}}>{appleResult}</p>}</>}
      <div id="clover-google-pay" style={{width:"100%",minHeight:40,marginBottom:12,pointerEvents:busy||locked.current||walletBusy?"none":"auto"}} />
      <p>Card number</p>
      <div id="clover-card-number" style={fieldStyle} />

      <p>Expiration date</p>
      <div id="clover-card-date" style={fieldStyle} />

      <p>Security code</p>
      <div id="clover-card-cvv" style={fieldStyle} />

      <p>Billing ZIP code</p>
      <div id="clover-card-postal" style={fieldStyle} />

      {error && <p role="alert">{error}</p>}

      <button
        type="button"
        className="self-pay-submit"
        disabled={!ready || busy || walletBusy || locked.current}
        onClick={submitPayment}
      >
        {busy
          ? "Processing..."
          : `Pay $${(amountCents / 100).toFixed(2)}`}
      </button>

      <p>Secure payment powered by Clover</p>
    </section>
  );
}

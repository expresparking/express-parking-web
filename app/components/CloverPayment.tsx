"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type Method = "card" | "google" | "apple";
type Element = { mount(selector: string): void; addEventListener(event: string, fn: (data: unknown) => void): void; destroy?: () => void };
type Clover = {
  elements(): { create(type: string, options: object): Element };
  createToken(): Promise<{ token?: string; errors?: unknown }>;
  createApplePaymentRequest(options: { amount: number; countryCode: string; currencyCode: string }): object;
  updateApplePaymentStatus(status: "success" | "failed"): void;
};
type CloverWindow = Window & { Clover?: new (key: string, options: { merchantId: string }) => Clover };
type Props = {
  brand?: "velor";
  allowApple?: boolean;
  publicKey: string;
  merchantId: string;
  environment: "sandbox" | "production";
  amountCents: number;
  // Resolve only after the server confirms the charge; never navigate before this resolves.
  charge: (token: string, method: Method) => Promise<void>;
  // Must durably record cancellation and reconcile/void any charge even if still in flight.
  cancelApple: () => Promise<void>;
  finalizeApple: () => Promise<void>;
  onSuccess: () => void;
};

export default function CloverPayment(props: Props) {
  const { publicKey, merchantId, environment, amountCents } = props;
  const latest = useRef(props);
  useEffect(() => { latest.current = props; }, [props]);
  const instance = useRef<Clover | null>(null);
  const elements = useRef<Element[]>([]);
  const host = useRef<HTMLElement | null>(null);
  const locked = useRef(false);
  const appleMounted = useRef(false);
  const cancelled = useRef(false);
  const applePending = useRef(false);
  const googleOpen = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const validToken = (token: unknown): token is string => typeof token === "string" && /^clv_[a-zA-Z0-9]+$/.test(token);

  async function cancel() {
    if (!applePending.current || cancelled.current) return;
    cancelled.current = true;
    try { instance.current?.updateApplePaymentStatus("failed"); } catch { /* reconciliation still required */ }
    try { await latest.current.cancelApple(); } catch { setError("Payment status unconfirmed. Contact Express Parking before trying again."); }
  }

  async function submit(token: string, method: Method, alreadyLocked = false) {
    if (locked.current && !alreadyLocked) return;
    locked.current = true;
    setBusy(true);
    setError("");
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (method === "apple") {
      applePending.current = true;
      timer = setTimeout(() => { void cancel(); }, 25000);
    }
    try {
      await latest.current.charge(token, method);
      if (method === "apple") {
        if (cancelled.current) return;
        if (!instance.current) throw new Error("Wallet unavailable");
        instance.current.updateApplePaymentStatus("success");
        await latest.current.finalizeApple();
        if (cancelled.current) return;
        applePending.current = false;
      }
      latest.current.onSuccess();
    } catch {
      if (method === "apple") await cancel();
      setError("Payment status unconfirmed. Do not pay again until verified.");
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  useEffect(() => {
    const onMethod = (e: Event) => {
      if (!appleMounted.current || locked.current || googleOpen.current) return;
      const token = (e as CustomEvent<{ tokenRecieved?: { id?: string } }>).detail?.tokenRecieved?.id;
      if (validToken(token)) void submit(token, "apple");
      else { try { instance.current?.updateApplePaymentStatus("failed"); } catch { /* no charge */ } }
    };
    const onEnd = (e: Event) => {
      if ((e as CustomEvent<{ status?: string }>).detail?.status === "session_cancelled") void cancel();
    };
    window.addEventListener("paymentMethod", onMethod);
    window.addEventListener("paymentMethodEnd", onEnd);
    return () => {
      window.removeEventListener("paymentMethod", onMethod);
      window.removeEventListener("paymentMethodEnd", onEnd);
      for (const element of elements.current) element.destroy?.();
      elements.current = [];
      instance.current = null;
      appleMounted.current = false;
    };
    // SDK events access current callbacks via latest ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function initialize() {
    if (instance.current || !host.current) return;
    const expectedMerchant = environment === "production" ? "EVPBC6T7AFCR1" : "4HQRX7ES4K2V1";
    if (!publicKey || merchantId !== expectedMerchant || !Number.isSafeInteger(amountCents) || amountCents <= 0 ||
        (environment === "production" && location.origin !== "https://www.expresparking.com")) {
      setError("Payment configuration unavailable."); return;
    }
    const SDK = (window as CloverWindow).Clover;
    if (!SDK) { setError("Payment SDK unavailable."); return; }
    try {
      const clover = new SDK(publicKey, { merchantId });
      instance.current = clover;
      const sdkElements = clover.elements();
      for (const [type, id] of [["CARD_NUMBER","number"],["CARD_DATE","date"],["CARD_CVV","cvv"],["CARD_POSTAL_CODE","zip"]]) {
        const field = sdkElements.create(type, { input: { fontSize: "16px", color: "#111827" } });
        elements.current.push(field);
        field.mount("#express-clover-" + id);
      }
      setReady(true);
      try {
        const google = sdkElements.create("PAYMENT_REQUEST_BUTTON", { paymentReqData: { total: { label: "Express Mobility", amount: amountCents } } });
        elements.current.push(google);
        google.addEventListener("paymentMethodStart", () => { googleOpen.current = true; setBusy(true); });
        google.addEventListener("paymentMethodEnd", () => { googleOpen.current = false; if (!locked.current) setBusy(false); });
        google.addEventListener("paymentMethod", (data) => {
          const result = data as { token?: string; errors?: unknown };
          if (!result?.errors && validToken(result?.token)) void submit(result.token, "google");
          else setError("Google Pay could not be prepared.");
        });
        google.mount("#express-clover-google");
      } catch { /* Card payment remains available. */ }
      if (props.allowApple !== false) try {
        const apple = sdkElements.create("PAYMENT_REQUEST_BUTTON_APPLE_PAY", {
          applePaymentRequest: clover.createApplePaymentRequest({ amount: amountCents, countryCode: "US", currencyCode: "USD" }),
          sessionIdentifier: merchantId,
        });
        elements.current.push(apple);
        apple.mount("#express-clover-apple");
        appleMounted.current = true;
      } catch { /* Unsupported Apple device or unverified domain. */ }
    } catch { setError("Unable to initialize payment."); }
  }
  async function card() {
    if (!instance.current || locked.current || googleOpen.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const result = await instance.current.createToken();
      if (result.errors || !validToken(result.token)) { locked.current = false; setError("Please check your card details."); setBusy(false); return; }
      await submit(result.token, "card", true);
    } catch { locked.current = false; setBusy(false); setError("Unable to prepare card payment."); }
  }
  const button = { width: "100%", minWidth: 200, maxWidth: 300, minHeight: 44, height: 44, marginBottom: 12, pointerEvents: busy || locked.current ? "none" as const : "auto" as const };
  const field = { minHeight: 48, border: "1px solid #d1d5db", borderRadius: 8, marginBottom: 12 };
  return <section ref={host} className={props.brand==="velor"?"velor-clover-payment":undefined}>
    <Script src={environment === "production" ? "https://checkout.clover.com/sdk.js" : "https://checkout.sandbox.dev.clover.com/sdk.js"} strategy="afterInteractive" onReady={initialize} onError={() => setError("Unable to load payment.")}/>
    {props.brand==="velor"&&<style>{`.velor-clover-payment{max-width:540px;margin:0 auto;padding-bottom:100px}.velor-clover-payment p{margin:6px 0}.velor-clover-payment #express-clover-number,.velor-clover-payment #express-clover-date,.velor-clover-payment #express-clover-cvv,.velor-clover-payment #express-clover-zip{height:52px!important;min-height:52px!important;max-height:52px!important;box-sizing:border-box;position:relative}.velor-clover-payment #express-clover-number iframe,.velor-clover-payment #express-clover-date iframe,.velor-clover-payment #express-clover-cvv iframe,.velor-clover-payment #express-clover-zip iframe{display:block!important;width:100%!important;max-width:100%!important;height:50px!important;min-height:0!important;max-height:50px!important;border:0!important}.velor-clover-payment .self-pay-submit{background:#123c30!important;color:white!important;min-height:48px;width:100%}.velor-clover-payment .self-pay-submit:disabled{opacity:.55}`}</style>}<h2>Secure payment</h2><p>Total: ${(amountCents / 100).toFixed(2)}</p>
    {props.allowApple!==false&&<div id="express-clover-apple" style={button}/>}
    <div id="express-clover-google" style={button}/>
    <p>Card number</p><div id="express-clover-number" style={field}/>
    <p>Expiration date</p><div id="express-clover-date" style={field}/>
    <p>Security code</p><div id="express-clover-cvv" style={field}/>
    <p>Billing ZIP code</p><div id="express-clover-zip" style={field}/>
    {error && <p role="alert">{error}</p>}
    <button type="button" className="self-pay-submit" disabled={!ready || busy || locked.current} onClick={card}>{busy ? "Processing…" : "Pay $" + (amountCents / 100).toFixed(2)}</button>
    <p>Secure payment powered by Clover</p>
  </section>;
}

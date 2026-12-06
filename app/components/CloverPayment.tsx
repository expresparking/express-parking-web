
"use client";

import Script from "next/script";
import { useRef, useState } from "react";

type CloverElement = {
  mount: (selector: string) => void;
};

type CloverInstance = {
  elements: () => {
    create: (
      type: string,
      styles: object
    ) => CloverElement;
  };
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
  const locked = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    } catch {
      setError("Unable to initialize secure payment.");
    }
  }

  async function submitPayment() {
    if (!clover.current || locked.current) return;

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
        disabled={!ready || busy || locked.current}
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

"use client";

import CloverPayment from "../../components/CloverPayment";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { GRANT_GARAGE, getParkingOptions, normalizePhone, normalizePlate, normalizeSpaceNumber } from "../../lib/self-pay";

const STATES = ["CT", "NY", "MA", "NJ", "RI", "PA", "ME", "NH", "VT", "DE", "MD", "VA", "DC", "Other"];

const SMS_DISCLOSURE_VERSION = "express-parking-sms-2026-11-07";

export function SelfPayForm() {
  const [checkout, setCheckout] = useState<{attemptId: string; amountCents: number; serviceCode: string; plate: string; state: string; spaceNumber: string} | null>(null);
  const sandbox = process.env.NEXT_PUBLIC_CLOVER_PUBLIC_KEY && process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
  async function pay(token: string) {
    if (!checkout) throw new Error("Missing checkout");
    const response = await fetch("/api/payments/charge", {method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({...checkout, division:"parking", token, expectedAmountCents:checkout.amountCents})});
    const result = await response.json();
    if (!response.ok || !result.success || !result.sessionId) throw new Error("Payment unconfirmed");
    window.location.assign(`/pay/confirmation?session=${encodeURIComponent(result.sessionId)}`);
  }
  const [mounted, setMounted] = useState(false);
  const [plate, setPlate] = useState("");
  const [state, setState] = useState("CT");
  const [spaceNumber, setSpaceNumber] = useState("");
  const [email, setEmail] = useState("");
  const [notificationMethod, setNotificationMethod] = useState<"email" | "sms">("email");
  const [phone, setPhone] = useState("");
  const [smsConsent, setSmsConsent] = useState(false);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const options = mounted ? getParkingOptions() : [];

  useEffect(() => setMounted(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const cleanPlate = normalizePlate(plate);
    const cleanSpaceNumber = normalizeSpaceNumber(spaceNumber);
    if (sandbox) {
      const option = options.find(o => o.code === selected);
      if (cleanPlate.length < 2 || !cleanSpaceNumber || !option || !/^[A-Z]{2}$/.test(state)) { setError("Enter vehicle information and select parking."); return; }
      setCheckout({attemptId: crypto.randomUUID(), amountCents:option.amountCents, serviceCode:option.code, plate:cleanPlate, state, spaceNumber:cleanSpaceNumber});
      return;
    }
    const cleanPhone = normalizePhone(phone);
    if (cleanPlate.length < 2 || !cleanSpaceNumber || !selected || (notificationMethod === "email" && !email)) {
      setError("Enter your license plate, state, space number, contact information, and parking option.");
      return;
    }
    if (notificationMethod === "sms" && cleanPhone.length < 10) {
      setError("Enter a valid mobile number for text reminders.");
      return;
    }
    if (notificationMethod === "sms" && !smsConsent) {
      setError("To receive text messages, please agree to SMS notifications or choose email.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/self-pay/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate: cleanPlate, state, spaceNumber: cleanSpaceNumber, email: notificationMethod === "email" ? email : "", notificationMethod, phone: notificationMethod === "sms" ? cleanPhone : "", smsConsent: notificationMethod === "sms" && smsConsent, smsDisclosureVersion: notificationMethod === "sms" ? SMS_DISCLOSURE_VERSION : null, option: selected, location: GRANT_GARAGE.code }),
      });
      const result = await response.json();
      if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Unable to start checkout.");
      window.location.assign(result.checkoutUrl);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to start checkout.");
      setLoading(false);
    }
  }

  return (
    <main className="self-pay-page">
      <section className="self-pay-shell">
        <div className="self-pay-heading">
          <span className="self-pay-kicker">EXPRESS SELF-PAY PARKING</span>
          <h1>Pay &amp; start parking</h1>
          <p><strong>{GRANT_GARAGE.name}</strong><br />{GRANT_GARAGE.address}</p>
          <p>Self-pay parking available 24/7, including Sundays. Select your parking period below.</p>
        </div>

        {checkout ? <><p>Sandbox test only — use test card details.</p><CloverPayment merchantId="4HQRX7ES4K2V1" amountCents={checkout.amountCents} onTokenReady={pay} /></> : !mounted ? <div className="self-pay-notice">Checking today&apos;s parking options…</div> : options.length === 0 ? (
          <div className="self-pay-closed" role="status">
            <strong>Self-pay is currently closed</strong>
            <p>Parking options are temporarily unavailable. Please refresh or contact the garage.</p>
          </div>
        ) : (
          <form className="self-pay-form" onSubmit={submit}>
            <fieldset>
              <legend>1. Enter your vehicle</legend>
              <div className="self-pay-fields">
                <label className="self-pay-plate">License plate
                  <input value={plate} onChange={(event) => setPlate(normalizePlate(event.target.value))} autoCapitalize="characters" autoCorrect="off" inputMode="text" placeholder="ABC1234" maxLength={10} required />
                </label>
                <label>State
                  <select value={state} onChange={(event) => setState(event.target.value)} required>
                    {STATES.map((value) => <option value={value} key={value}>{value}</option>)}
                  </select>
                </label>
              </div>
              <label>Parking space number
                <input value={spaceNumber} onChange={(event) => setSpaceNumber(normalizeSpaceNumber(event.target.value))} autoCapitalize="characters" autoCorrect="off" inputMode="text" placeholder="Example: 125" maxLength={8} required />
              </label>
              {!sandbox && <><div className="self-pay-reminder-choice">
                <span>How would you like to receive your parking confirmation?</span>
                <label><input type="radio" name="notification-method" value="email" checked={notificationMethod === "email"} onChange={() => setNotificationMethod("email")} /> Email</label>
                <label><input type="radio" name="notification-method" value="sms" checked={notificationMethod === "sms"} onChange={() => setNotificationMethod("sms")} /> Text message</label>
              </div>
              {notificationMethod === "email" ? (
                <label>Email address
                  <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required />
                </label>
              ) : (
                <>
                  <label>Mobile phone number
                    <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" placeholder="2035550123" required />
                  </label>
                  <label className="self-pay-agreement">
                    <input type="checkbox" checked={smsConsent} onChange={(event) => setSmsConsent(event.target.checked)} />
                    <span>I agree to receive parking-related text messages from Express Parking &amp; Mobility, including parking expiration and extension reminders. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for assistance. Consent is not required to purchase parking. <a href="/privacy">Privacy Policy</a> | <a href="/sms-terms">SMS Terms</a>.</span>
                  </label>
                  <small className="self-pay-reminder-note">Text messages are optional. Choose email if you prefer not to opt in.</small>
                </>
              )}</>}
            </fieldset>

            <fieldset>
              <legend>2. Choose parking</legend>
              <div className="self-pay-options">
                {options.map((option) => (
                  <label className={selected === option.code ? "selected" : ""} key={option.code}>
                    <input type="radio" name="parking-option" value={option.code} checked={selected === option.code} onChange={() => setSelected(option.code)} />
                    <span><strong>{option.label}</strong><small>{option.detail}</small></span>
                    <b>${(option.amountCents / 100).toFixed(2)}</b>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="self-pay-agreement">
              <input type="checkbox" required />
              <span>I confirm my plate and parking space are correct and agree to exit by the time shown after payment.</span>
            </label>
            {error ? <p className="self-pay-error" role="alert">{error}</p> : null}
            <button className="self-pay-submit" type="submit" disabled={loading}>{loading ? "Opening secure checkout…" : "Pay securely with Clover"}</button>
            <p className="self-pay-secure">Secure card and mobile payment provided by Clover. No ticket needs to be displayed.</p>
          </form>
        )}
      </section>
    </main>
  );
}


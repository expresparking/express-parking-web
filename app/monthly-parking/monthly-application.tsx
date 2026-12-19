"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { applicationFields, monthlyLocations, localToday, isMonthlyLocation, monthlyBillingQuote, displayMoney, billingPreferences } from "../lib/monthly-parking";
import type { MonthlyLocation } from "../lib/monthly-parking";

export default function MonthlyApplication({ initialLocation }: { initialLocation: MonthlyLocation }) {
  const [location, setLocation] = useState<MonthlyLocation>(initialLocation);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [startDate, setStartDate] = useState("");
  const selected = monthlyLocations[location];
  const quote = startDate >= localToday() ? monthlyBillingQuote(location, startDate) : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true); setError("");
    const data = new FormData(event.currentTarget);
    const payload = { ...Object.fromEntries(data), location, acknowledged: data.get("acknowledged") === "on" };
    try {
      const response = await fetch("/api/monthly-parking/apply", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || typeof result.reference !== "string") throw new Error(result.error || "Could not submit your application.");
      setReference(result.reference);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit. Please try again.");
    } finally { setPending(false); }
  }

  return <section className="shell monthly-grid">
    <aside className="monthly-summary">
      <h2>Choose a location</h2>
      <fieldset disabled={pending || !!reference}>
        <legend className="monthly-sr">Parking location</legend>
        {Object.entries(monthlyLocations).map(([key, item]) => <label key={key} className={location === key ? "monthly-option selected" : "monthly-option"}>
          <input type="radio" name="location" value={key} checked={location === key} onChange={() => { if (isMonthlyLocation(key)) setLocation(key); }} />
          <span><strong>{item.name}</strong><small>{item.address}</small><b>${item.rate}<small> / month, tax included</small></b></span>
        </label>)}
      </fieldset>
      <div className="monthly-help"><h3>Need help?</h3><a href="tel:+12039410954">203-941-0954</a><p>Parking Services · Extension 1</p></div>
    </aside>
    <div className="monthly-form-card">
      {reference ? <div role="status" className="monthly-success">
        <span className="monthly-success-icon" aria-hidden="true">✓</span>
        <h2>Application received</h2><p>Your reference: <strong>{reference}</strong></p>
        <p>If space is available and your application is approved, our team will send you a payment link. Your parking will be activated only after payment is received. No payment has been collected and your space is not yet reserved.</p>
        <Link className="button button-primary" href="/find-parking">Return to parking locations</Link>
      </div> : <form method="post" onSubmit={submit}>
        <div className="monthly-form-heading"><h2>Monthly parking application</h2><p>{selected.name} · ${selected.rate}/month · Tax included</p></div>
        <h3>Contact &amp; vehicle details</h3>
        <div className="monthly-fields">
          {applicationFields.map(field => <label key={field.name}>{field.label}
            <input name={field.name} type={"type" in field ? field.type : "text"} autoComplete={"autoComplete" in field ? field.autoComplete : undefined} maxLength={field.maxLength} required={field.required} />
          </label>)}
          <label>Requested start date<input name="startDate" type="date" min={localToday()} value={startDate} onChange={event => setStartDate(event.target.value)} required /></label>
        </div>
        <div className="monthly-billing"><h3>Monthly billing</h3><p>Payments are due on the 1st of each month. The full monthly rate applies to the first calendar month, regardless of your approved start date. Partial months are not prorated. Sales tax is included in the monthly rate.</p>
          {quote && <div className="monthly-quote" aria-live="polite"><div><span>First month's payment</span><strong>{displayMoney(quote.firstPaymentCents)}</strong></div><div><span>Next payment due {quote.nextDueDate}</span><strong>{displayMoney(quote.monthlyCents)}</strong></div><small>Sales tax included. Payment is requested after approval.</small></div>}
          <fieldset className="monthly-billing-options"><legend>Preferred payment method</legend>{Object.entries(billingPreferences).map(([key, label]) => <label key={key}><input name="billingPreference" type="radio" value={key} defaultChecked={key === "manual"} required />{label}</label>)}</fieldset><small>Choosing automatic payment does not authorize a charge. Authorization is completed separately after approval.</small>
        </div>
        <div className="monthly-trap" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <label className="monthly-consent"><input name="acknowledged" type="checkbox" required /><span>I understand that the full monthly rate applies even if I start after the 1st, and that this application is subject to availability and approval. If approved, I will receive a payment link and parking will be activated after payment is received.</span></label>
        <p className="monthly-privacy">Your information is used to respond to your parking request. See our <Link href="/privacy">Privacy Policy</Link>.</p>
        {error && <p className="monthly-error" role="alert">{error}</p>}
        <button className="button button-primary monthly-submit" type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit application"}</button>
        <p className="monthly-no-payment">No payment required to apply.</p>
      </form>}
    </div>
  </section>;
}

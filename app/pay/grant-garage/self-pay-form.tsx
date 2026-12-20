"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import CloverPayment from "../../components/CloverPayment";
const PUBLIC_IFRAME = process.env.NEXT_PUBLIC_CLOVER_IFRAME_ENABLED === "true" && Boolean(process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY);
import { GRANT_GARAGE, getParkingOptions, normalizePhone, normalizePlate, normalizeSpaceNumber } from "../../lib/self-pay";

const STATES = ["CT", "NY", "MA", "NJ", "RI", "PA", "ME", "NH", "VT", "DE", "MD", "VA", "DC", "Other"];

const REMINDERS_ENABLED = process.env.NEXT_PUBLIC_PARKING_REMINDERS_ENABLED === "true";

export function SelfPayForm({pilot=false}:{pilot?:boolean}) {
  const IFRAME = (PUBLIC_IFRAME || pilot) && Boolean(process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY);
  const [mounted, setMounted] = useState(false);
  const [plate, setPlate] = useState("");
  const [state, setState] = useState("CT");
  const [spaceNumber, setSpaceNumber] = useState("");
  const [email, setEmail] = useState("");
  const [notificationMethod, setNotificationMethod] = useState<"email" | "sms">("email");
  const [phone, setPhone] = useState("");
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const options = mounted ? getParkingOptions() : [];
  const [checkout,setCheckout] = useState<{attemptId:string;cancellationSecret:string;plate:string;state:string;spaceNumber:string;serviceCode:string;amountCents:number}|null>(null);

  useEffect(() => setMounted(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const cleanPlate = normalizePlate(plate);
    const cleanSpaceNumber = normalizeSpaceNumber(spaceNumber);
    const cleanPhone = normalizePhone(phone);
    if (cleanPlate.length < 2 || !cleanSpaceNumber || !selected || (!IFRAME && !email)) {
      setError("Enter your license plate, state, space number, email, and parking option.");
      return;
    }
    if (!IFRAME && notificationMethod === "sms" && cleanPhone.length < 10) {
      setError("Enter a valid mobile number for text reminders.");
      return;
    }
    if (IFRAME) {
      const choice=options.find(o=>o.code===selected);
      if(!choice || !/^[A-Z]{2}$/.test(state)) {setError("Select a valid parking option and state.");return;}
      const secret=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
      setCheckout({attemptId:crypto.randomUUID(),cancellationSecret:secret,plate:cleanPlate,state,spaceNumber:cleanSpaceNumber,serviceCode:choice.code,amountCents:choice.amountCents});
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/self-pay/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate: cleanPlate, state, spaceNumber: cleanSpaceNumber, email, notificationMethod, phone: notificationMethod === "sms" ? cleanPhone : "", option: selected, location: GRANT_GARAGE.code }),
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
          <p>{pilot && <strong>Owner test — real payment</strong>}</p><p><strong>{GRANT_GARAGE.name}</strong><br />{GRANT_GARAGE.address}</p>
        </div>

        {!checkout && <section aria-label="Monthly parking" style={{margin:"16px 0",padding:16,border:"1px solid #e7d9ce",borderRadius:12,background:"#fffaf6"}}>
          <h2 style={{fontSize:18,margin:"0 0 4px"}}>Monthly parking</h2>
          <p style={{margin:"0 0 12px",fontSize:14}}>Tax included. Apply first; payment is requested only after availability is confirmed.</p>
          <div style={{display:"grid",gap:8}}>
            <a href="/monthly-parking?location=grant-garage" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,padding:12,border:"1px solid #dfc7b7",borderRadius:8,background:"white",color:"#242424",textDecoration:"none"}}><span><strong>Grant Garage</strong><br/><small>96 Orange Street · Apply</small></span><strong>$175/mo</strong></a>
            <a href="/monthly-parking?location=11-orange" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,padding:12,border:"1px solid #dfc7b7",borderRadius:8,background:"white",color:"#242424",textDecoration:"none"}}><span><strong>11 Orange Street Surface Lot</strong><br/><small>11 Orange Street · Apply</small></span><strong>$100/mo</strong></a>
          </div>
        </section>}
        {checkout ? <CloverPayment key={checkout.attemptId} publicKey={process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY || ""} merchantId="EVPBC6T7AFCR1" environment="production" amountCents={checkout.amountCents}
          charge={async(token,paymentMethod)=>{
            const response=await fetch("/api/payments/charge",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...checkout,division:"parking",token,paymentMethod,expectedAmountCents:checkout.amountCents})});
            const result=await response.json();if(!response.ok||result.status!=="succeeded"||result.sessionId!==checkout.attemptId)throw new Error("Payment unconfirmed");
          }}
          finalizeApple={async()=>{
            const response=await fetch("/api/payments/finalize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentAttemptId:checkout.attemptId,cancellationSecret:checkout.cancellationSecret})});
            const result=await response.json();if(!response.ok||result.success!==true)throw new Error("Finalization unconfirmed");
          }}
          cancelApple={async()=>{
            for(let i=0;i<5;i++){
              const response=await fetch("/api/payments/reverse",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({paymentAttemptId:checkout.attemptId,cancellationSecret:checkout.cancellationSecret}),keepalive:true});
              if(response.ok&&response.status!==202)return;
              if(![202,403,409].includes(response.status))throw new Error("Cancellation unconfirmed");
              await new Promise(resolve=>setTimeout(resolve,1000));
            }
            throw new Error("Cancellation pending reconciliation");
          }}
          onSuccess={()=>window.location.assign("/pay/confirmation?session="+encodeURIComponent(checkout.attemptId))}/>: !mounted ? <div className="self-pay-notice">Checking today&apos;s parking options…</div> : options.length === 0 ? (
          <div className="self-pay-closed" role="status">
            <strong>Self-pay is currently closed</strong>
            <p>Self-pay is available 24/7, including Sundays. Please refresh to load current rates.</p>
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
              {!IFRAME && <label>Email for receipt
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" required />
              </label>}
              {!IFRAME && REMINDERS_ENABLED ? (
                <>
                  <div className="self-pay-reminder-choice">
                    <span>Expiration reminder</span>
                    <label>
                      <input type="radio" name="notification-method" value="email" checked={notificationMethod === "email"} onChange={() => setNotificationMethod("email")} />
                      Email
                    </label>
                    <label>
                      <input type="radio" name="notification-method" value="sms" checked={notificationMethod === "sms"} onChange={() => setNotificationMethod("sms")} />
                      Text message
                    </label>
                  </div>
                  {notificationMethod === "sms" ? (
                    <label>Mobile number for reminder
                      <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" placeholder="2035550123" required />
                    </label>
                  ) : null}
                  <small className="self-pay-reminder-note">We will use your choice only for parking expiration and extension reminders.</small>
                </>
              ) : null}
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
            <button className="self-pay-submit" type="submit" disabled={loading}>{loading ? "Opening secure checkout…" : IFRAME ? "Continue to secure payment" : "Pay securely with Clover"}</button>
            <p className="self-pay-secure">Secure card and mobile payment provided by Clover. No ticket needs to be displayed.</p>
          </form>
        )}
      </section>
    </main>
  );
}


"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type Session = { status: string; plate: string; plateState: string; spaceNumber: string; optionLabel: string; amountCents: number; startsAt: string; expiresAt: string; locationName: string; notificationMethod: "email" | "sms" | "none"; smsReceiptAvailable?: boolean };

const REMINDERS_ENABLED = process.env.NEXT_PUBLIC_PARKING_REMINDERS_ENABLED === "true";

export function ConfirmationStatus() {
  const params = useSearchParams();
  const sessionId = params.get("session");
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState("");
  const [channel,setChannel]=useState<"sms"|"email">("sms");
  const [consent,setConsent]=useState(false);
  const [reminder,setReminder]=useState(false);
  const [receiptStatus,setReceiptStatus]=useState("");
  const [receiptLocked,setReceiptLocked]=useState(false);
  async function sendReceipt(){
    if(receiptLocked||!sessionId||(channel==="sms"&&!consent))return;
    setReceiptLocked(true);
    setReceiptStatus("Requesting receipt...");
    try {
      const response=await fetch("/api/self-pay/receipt",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId,phone,email,channel,consent,reminder,disclosureVersion:"express-parking-sms-2026-11-07"})});
      const result=await response.json();
      setReceiptStatus(response.ok&&result.success?"Receipt submitted for delivery.":result.error||"Receipt unavailable.");
      if(response.status===400||result.retryable===true)setReceiptLocked(false);
    } catch {setReceiptStatus("Receipt delivery unconfirmed. Do not submit again.");}
  }
  useEffect(() => {
    if (!sessionId) { setFailed(true); return; }
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const response = await fetch(`/api/self-pay/session/${encodeURIComponent(sessionId!)}`, { cache: "no-store" });
        if (!response.ok) throw new Error();
        const result = await response.json();
        setSession(result);
        attempts += 1;
        if (result.status === "pending" && attempts < 12) timer = setTimeout(check, 2000);
      } catch { setFailed(true); }
    }
    check();
    return () => clearTimeout(timer);
  }, [sessionId]);

  const format = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

  return <main className="self-pay-page"><section className="self-pay-shell confirmation-shell">
    {failed ? <div className="confirmation-problem"><h1>We could not verify this parking session</h1><p>Please check your Clover receipt or call Express Parking at <a href="tel:+12039410954">203-941-0954</a>.</p></div>
      : !session || session.status === "pending" ? <div className="confirmation-pending"><span className="confirmation-spinner" /><h1>Confirming your payment</h1><p>Please keep this page open. Parking is not active until payment is verified.</p></div>
      : session.status !== "active" ? <div className="confirmation-problem"><h1>Parking is not active</h1><p>Your payment was not confirmed. Please try again or call Express Parking.</p><a className="self-pay-submit" href="/pay/grant-garage">Return to payment</a></div>
      : <div className="confirmation-active">
        <div className="confirmation-check" aria-hidden="true">✓</div>
        <span className="self-pay-kicker">PAYMENT VERIFIED</span>
        <h1>Parking active</h1>
        <dl>
          <div><dt>Plate</dt><dd>{session.plateState} · {session.plate}</dd></div>
          <div><dt>Parking space</dt><dd>{session.spaceNumber}</dd></div>
          <div><dt>Location</dt><dd>{session.locationName}</dd></div>
          <div><dt>Started</dt><dd>{format(session.startsAt)}</dd></div>
          <div><dt>Expires</dt><dd>{format(session.expiresAt)}</dd></div>
          <div><dt>Parking purchased</dt><dd>{session.optionLabel}</dd></div>
          <div><dt>Payment</dt><dd className="paid-label">PAID · ${(session.amountCents / 100).toFixed(2)}</dd></div>
          {REMINDERS_ENABLED && session.notificationMethod !== "none" ? <div><dt>Expiration reminder</dt><dd>{session.notificationMethod === "sms" ? "Text message" : "Email"}</dd></div> : null}
        </dl>
        <strong className="no-ticket">No ticket needs to be displayed.</strong>
        <p>Make sure your vehicle exits before the expiration time shown above.</p>
        <div style={{display:"grid",gap:12,marginTop:16}}>
          <a className="self-pay-submit" href={`/pay/extend?session=${encodeURIComponent(sessionId || "")}`}>Extend Parking</a>
          <a className="self-pay-submit" style={{background:"#166534",color:"#fff"}} href="/velor">Velor Car Care — We clean your car while you park</a>
          <button className="self-pay-submit" type="button" style={{background:"#fff",color:"#222",border:"1px solid #ccc"}} onClick={() => window.print()}>Print or save confirmation</button>
          {process.env.NEXT_PUBLIC_PARKING_RECEIPTS_LIVE_ENABLED==="true" && session.smsReceiptAvailable===true && <section style={{border:"1px solid #ccc",borderRadius:8,padding:12,textAlign:"left"}}>
            <h2>Get Receipt (Optional)</h2>
            <div role="group" aria-label="Receipt method" style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,margin:"12px 0"}}>{(process.env.NEXT_PUBLIC_PARKING_EMAIL_RECEIPTS_LIVE_ENABLED==="true" && session.notificationMethod==="none" ? (["sms","email"] as const) : (["sms"] as const)).map(method=><button key={method} type="button" aria-pressed={channel===method} disabled={receiptLocked} onClick={()=>setChannel(method)} style={{padding:12,border:"1px solid "+(channel===method?"#c2410c":"#ccc"),borderRadius:8,background:channel===method?"#fff0e5":"#fff",color:"#222",fontWeight:600}}>{method==="sms"?"Text (SMS)":"Email"}</button>)}</div>
            {channel==="email"?<label style={{display:"grid",gap:6,marginBottom:12}}>Email address<input style={{width:"100%",boxSizing:"border-box",padding:12,border:"1px solid #ccc",borderRadius:8,fontSize:16}} type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} disabled={receiptLocked}/></label>:<>
            <label style={{display:"grid",gap:6,marginBottom:12}}>Mobile number<input style={{width:"100%",boxSizing:"border-box",padding:12,border:"1px solid #ccc",borderRadius:8,fontSize:16}} type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} disabled={receiptLocked}/></label>
            <label style={{display:"flex",gap:8,alignItems:"flex-start"}}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={receiptLocked}/><small>I agree to receive parking-related text messages from Express Parking &amp; Mobility, including parking expiration and extension reminders. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for assistance. Consent is not required to purchase parking. Privacy Policy | SMS Terms.</small></label></>}
            <label style={{display:"flex",gap:8,margin:"12px 0",alignItems:"flex-start"}}><input type="checkbox" checked={reminder} onChange={e=>setReminder(e.target.checked)} disabled={receiptLocked}/><small>Also send me a reminder before my parking expires.</small></label>
            <button type="button" className="self-pay-submit" disabled={receiptLocked||(channel==="sms"?(!consent||!phone):!email)} onClick={sendReceipt}>{channel==="sms"?"Text receipt":"Email receipt"}</button>
            <p role="status">{receiptStatus}</p>
          </section>}
          <small>No further action required.</small>
        </div>
      </div>}
  </section></main>;
}


import { headers } from "next/headers";
import { staffRole } from "../../lib/ops-auth";
import { supabaseRequest } from "../../lib/supabase-rest";
import { monthlyLocations, displayMoney, localToday } from "../../lib/monthly-parking";
import { monthlyPaymentEnabled } from "../../lib/monthly-payment";
import type { MonthlyApplicationRow } from "../../lib/monthly-admin";
import OpsShell from "../ops-shell";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export default async function MonthlyAdmin({searchParams}:{searchParams:Promise<{result?:string}>}){
 if(staffRole((await headers()).get("authorization"))!=="manager")return <main><h1>Manager access required</h1></main>;
 const automatic=monthlyPaymentEnabled();
 let rows:MonthlyApplicationRow[];
 try{rows=await supabaseRequest<MonthlyApplicationRow[]>("monthly_parking_applications?select=id,reference,location,monthly_cents,requested_start,approved_start,name,email,phone,plate,plate_state,make,model,color,billing_preference,status,created_at,approval_sent_at,monthly_payment_state,monthly_paid_at,monthly_clover_payment_id&order=created_at.desc&limit=200");}catch{return <OpsShell active="monthly"><main style={{padding:24}}><h1>Monthly Parking</h1><p>The application database is not available. Contact the administrator.</p></main></OpsShell>;}
 const result=(await searchParams).result;
 const labels={pending:"Pending review",sending:"Sending approval",payment_requested:"Payment requested",delivery_review:"Check email delivery",waitlisted:"Waitlisted"};
 const messages:Record<string,string>={sent:"Approval and payment link accepted by email provider.",waitlisted:"Application moved to waitlist. No payment requested.",review:"Email delivery was not confirmed. Check with the customer before retrying below.",changed:"Application was already updated; refresh and review.",invalid:"Check approved date and payment details."};
 const metrics = [
   {key:"pending", label:"Pending review", count:rows.filter(r=>r.status==="pending").length},
   {key:"payment_requested", label:"Payment requested", count:rows.filter(r=>r.status==="payment_requested"&&!["paid","review","charging"].includes(r.monthly_payment_state||"")).length},
   {key:"paid", label:"Payment received", count:rows.filter(r=>r.monthly_payment_state==="paid").length},
   {key:"waitlisted", label:"Waitlisted", count:rows.filter(r=>r.status==="waitlisted").length},
   {key:"review", label:"Needs review", count:rows.filter(r=>["sending","delivery_review"].includes(r.status)||["review","charging"].includes(r.monthly_payment_state||"")).length},
 ];
 return <OpsShell active="monthly"><main className="monthly-ops">
 <header className="monthly-ops-heading">
   <div className="monthly-ops-brand"><span className="ops-mark" aria-hidden="true" />Express Parking &amp; Mobility</div>
   <h1>Monthly Parking</h1>
   <p>Review applications, confirm availability and send a Clover payment link. Manager access only.</p>
 </header>
 <section className="monthly-ops-metrics" aria-label="Monthly parking totals">
   {metrics.map(({key,label,count})=><div key={key} data-status={key} data-populated={count>0}>
     <div>{label}</div><strong>{count}</strong>
   </div>)}
 </section>
 {result&&messages[result]&&<p role="status" className="monthly-ops-card">{messages[result]}</p>}
 <h2>Applications</h2><p>Latest 200 records. Verify received payments in Clover before activating a permit.</p>
 {!rows.length&&<section className="monthly-ops-card">No applications yet.</section>}
 {rows.map(r=><article className="monthly-ops-card" key={r.id}><span className="monthly-ops-status" data-status={r.monthly_payment_state==="paid"?"paid":["review","charging"].includes(r.monthly_payment_state||"")?"review":r.status}>{r.monthly_payment_state==="paid"?"Payment received":["review","charging"].includes(r.monthly_payment_state||"")?"Payment needs review":labels[r.status]}</span><h3>{r.name} · {r.reference}</h3><div className="monthly-ops-grid"><div><p><strong>{monthlyLocations[r.location]?.name||r.location}</strong></p><p>{displayMoney(r.monthly_cents)} per month · Tax included</p><p>Requested start: {r.requested_start}</p><p>Approved start: {r.approved_start||"Not approved"}</p></div><div><p>{r.email}</p><p>{r.phone}</p><p>{r.plate_state} {r.plate} · {r.color} {r.make} {r.model}</p><p>Billing preference: {r.billing_preference==="automatic"?"Automatic (not authorized)":"Monthly link"}</p></div></div>
 {["pending","waitlisted","delivery_review"].includes(r.status)&&r.monthly_payment_state==="not_started"&&<form method="post" action="/admin/monthly/update" className="monthly-ops-form"><input type="hidden" name="id" value={r.id}/><label>Approved start date<input name="startDate" type="date" min={localToday()} defaultValue={(r.approved_start||r.requested_start)>=localToday()?(r.approved_start||r.requested_start):localToday()} required/></label>{automatic?<p>Secure payment link generated automatically for {displayMoney(r.monthly_cents)}.</p>:<label>Customer-specific Clover payment link<input name="paymentLink" type="url" placeholder="https://…clover.com/…" maxLength={2000} required/></label>}<label style={{display:"flex",alignItems:"center"}}><input type="checkbox" name="confirm" value="yes" required/> I confirmed availability and the full monthly total of {displayMoney(r.monthly_cents)} (tax included).</label>{r.status==="delivery_review"&&<p>The prior link will be replaced. Retry only after confirming the customer has not received the approval.</p>}<button type="submit" name="action" value="approve">{r.status==="delivery_review"?"Retry Approval Email":"Approve & Send Payment Link"}</button>{r.status==="pending"&&<button type="submit" name="action" value="waitlist" formNoValidate className="secondary">Move to waitlist</button>}</form>}
 {r.status==="payment_requested"&&<p>Approval sent: {r.approval_sent_at?new Date(r.approval_sent_at).toLocaleString("en-US",{timeZone:"America/New_York"}):"Recorded"}. {r.monthly_payment_state==="paid"?<strong> · Payment received: {displayMoney(r.monthly_cents)}. Clover reference: {r.monthly_clover_payment_id}. </strong>:["charging","review"].includes(r.monthly_payment_state||"")?<strong> · Payment needs verification; do not request another payment. </strong>:null} Verify payment in Clover before activating a permit.</p>}
 </article>)}</main></OpsShell>;
}

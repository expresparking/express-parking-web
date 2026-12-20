import type { Metadata } from "next";
import { approvedMonthlyPayment, monthlyPaymentEnabled } from "../../../lib/monthly-payment";
import { displayMoney, monthlyLocations } from "../../../lib/monthly-parking";
import MonthlyCheckout from "./monthly-checkout";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const metadata:Metadata={title:"Monthly Parking Payment | Express Parking",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function MonthlyPaymentPage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 let approved:Awaited<ReturnType<typeof approvedMonthlyPayment>>=null;
 try{if(monthlyPaymentEnabled())approved=await approvedMonthlyPayment(token);}catch{}
 return <main className="self-pay-page"><section className="self-pay-shell"><div className="self-pay-heading"><span className="self-pay-kicker">EXPRESS MONTHLY PARKING</span><h1>Monthly parking payment</h1></div>
 {!approved?<p role="status">This payment link is not available. Please contact Express Parking at 203-941-0954.</p>:<>
 <div className="self-pay-notice"><strong>{monthlyLocations[approved.row.location].name}</strong><p>{monthlyLocations[approved.row.location].address}</p><p>Reference: {approved.row.reference}</p><p>Billing period: {approved.quote.periodStart} – {approved.quote.periodEnd}</p><p><strong>{displayMoney(approved.row.monthly_cents)}</strong> · Tax included · No proration</p></div>
 {approved.row.monthly_payment_state==="paid"?<p role="status">Payment received. Express will verify payment before activating your permit.</p>:approved.row.monthly_payment_state!=="not_started"?<p role="status">Payment is being reviewed. Do not pay again; contact Express Parking.</p>:approved.expired?<p role="status">This billing period has expired. Contact Express Parking for an updated payment request.</p>:<MonthlyCheckout token={token} amountCents={approved.row.monthly_cents} publicKey={process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY||""}/>}
 </>}
 </section></main>;
}

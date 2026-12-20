import { NextRequest, NextResponse } from "next/server";
import { staffRole } from "../../../lib/ops-auth";
import { supabaseRequest } from "../../../lib/supabase-rest";

import { monthlyLocations, monthlyBillingQuote, localToday, displayMoney } from "../../../lib/monthly-parking";
import { monthlyPaymentEnabled, newMonthlyToken, monthlyTokenHash } from "../../../lib/monthly-payment";
import { validCloverLink, type MonthlyApplicationRow } from "../../../lib/monthly-admin";
export const runtime="nodejs";
export async function POST(req:NextRequest){
 if(staffRole(req.headers.get("authorization"))!=="manager")return new NextResponse("Unauthorized",{status:401});
 const origin="https://www.expresparking.com";
 // Live customer email actions are intentionally disabled in preview.
 if(process.env.VERCEL_ENV!=="production"||req.headers.get("origin")!==origin||new URL(req.url).origin!==origin||process.env.MONTHLY_APPROVAL_ENABLED!=="true")return new NextResponse("Monthly approvals are not enabled.",{status:403});
 const go=(result:string)=>NextResponse.redirect(origin+"/admin/monthly?result="+result,303);
 const f=await req.formData();const id=String(f.get("id")||"");const action=String(f.get("action")||"");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return go("invalid");
 const path="monthly_parking_applications?id=eq."+id;
 const patch=async(filter:string,body:object)=>supabaseRequest<MonthlyApplicationRow[]>(path+"&"+filter,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)});
 if(action==="waitlist"){const rows=await patch("status=eq.pending",{status:"waitlisted",manager_action_at:new Date().toISOString()});return go(rows.length===1?"waitlisted":"changed");}
 if(action!=="approve"||f.get("confirm")!=="yes")return go("invalid");
 const date=String(f.get("startDate")||"");
 const automatic=monthlyPaymentEnabled();
 const token=automatic?newMonthlyToken():null;
 const link=token?origin+"/pay/monthly/"+token:String(f.get("paymentLink")||"").trim();
 if(date<localToday()||(!token&&(link.length>2000||!validCloverLink(link))))return go("invalid");
 const current=(await supabaseRequest<MonthlyApplicationRow[]>(path+"&select=*&limit=1"))[0];
 if(!current||!["pending","waitlisted","delivery_review"].includes(current.status)||current.monthly_payment_state!=="not_started")return go("changed");
 const quote=monthlyBillingQuote(current.location,date);if(!quote||current.monthly_cents!==quote.monthlyCents)return go("invalid");
 const claimed=await patch("status=eq."+current.status+"&monthly_payment_state=eq.not_started",{status:"sending",approved_start:date,payment_link:token?null:link,payment_token_hash:token?monthlyTokenHash(token):null,manager_action_at:new Date().toISOString()});
 if(claimed.length!==1)return go("changed");
 try{
  const apiKey=process.env.MONTHLY_RESEND_API_KEY || process.env.RESEND_API_KEY;const from="receipts@mail.expresparking.com";
  if(!apiKey)throw new Error("missing_email_config");
  const emailText=["Hello "+current.name+",","","We are pleased to confirm that your monthly parking application has been approved.","Location: "+monthlyLocations[current.location].name+" – "+monthlyLocations[current.location].address,"Start date: "+date,"Monthly payment (tax included): "+displayMoney(current.monthly_cents),"Next payment due: "+quote.nextDueDate,"","Complete your payment using the secure Express checkout (powered by Clover): "+link,"","Your monthly parking will be activated after payment is received and verified. Monthly payments are due on the first. Partial months are not prorated.","","Thank you for choosing Express Parking & Mobility."].join("\n");
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"monthly-approval-"+id+"-"+(token?monthlyTokenHash(token).slice(0,24):newMonthlyToken().slice(0,24))},body:JSON.stringify({from,to:[current.email],subject:"Monthly Parking Approved – Express Parking & Mobility",text:emailText}),signal:AbortSignal.timeout(15000)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||typeof result.id!=="string"){
   console.error("Monthly approval email rejected",response.status,typeof result.name==="string"?result.name:"unknown");
   throw new Error("provider_rejected");
  }
  const recorded=await patch("status=eq.sending",{status:"payment_requested",approval_email_id:result.id,approval_sent_at:new Date().toISOString()});
  if(recorded.length!==1)throw new Error("approval_recording_failed");
  return go("sent");
 }catch(error){console.error("Monthly approval failed",error instanceof Error && ["missing_email_config","provider_rejected","approval_recording_failed"].includes(error.message)?error.message:error instanceof Error?error.name:"unknown");try{await patch("status=eq.sending",{status:"delivery_review"});}catch{}return go("review");}
}

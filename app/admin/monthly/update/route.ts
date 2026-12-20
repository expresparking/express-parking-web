import { NextRequest, NextResponse } from "next/server";
import { staffRole } from "../../../lib/ops-auth";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendReceiptEmail } from "../../../lib/email";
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
 if(!current||!["pending","waitlisted"].includes(current.status))return go("changed");
 const quote=monthlyBillingQuote(current.location,date);if(!quote||current.monthly_cents!==quote.monthlyCents)return go("invalid");
 const claimed=await patch("status=in.(pending,waitlisted)",{status:"sending",approved_start:date,payment_link:token?null:link,payment_token_hash:token?monthlyTokenHash(token):null,manager_action_at:new Date().toISOString()});
 if(claimed.length!==1)return go("changed");
 try{
  const emailId=await sendReceiptEmail({to:current.email,subject:"Monthly Parking Approved – Express Parking & Mobility",idempotencyKey:"monthly-approval-"+id,text:["Hello "+current.name+",","","We are pleased to confirm that your monthly parking application has been approved.","Location: "+monthlyLocations[current.location].name+" – "+monthlyLocations[current.location].address,"Start date: "+date,"Monthly payment (tax included): "+displayMoney(current.monthly_cents),"Next payment due: "+quote.nextDueDate,"","Complete your payment using the secure Express checkout (powered by Clover): "+link,"","Your monthly parking will be activated after payment is received and verified. Monthly payments are due on the first. Partial months are not prorated.","","Thank you for choosing Express Parking & Mobility."].join("\n")});
  await patch("status=eq.sending",{status:"payment_requested",approval_email_id:emailId,approval_sent_at:new Date().toISOString()});
  return go("sent");
 }catch{try{await patch("status=eq.sending",{status:"delivery_review"});}catch{}return go("review");}
}

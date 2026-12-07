import { NextResponse } from "next/server";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendReceiptEmail } from "../../../lib/email";
import { sendSms, SmsRequestError } from "../../../lib/notifications";
import { recordWebSmsOptIn, PARKING_SMS_DISCLOSURE_VERSION } from "../../../lib/sms-consent";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== "production" || process.env.PARKING_RECEIPTS_LIVE_ENABLED !== "true" || request.headers.get("origin") !== "https://www.expresparking.com" || new URL(request.url).origin !== "https://www.expresparking.com" || process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "") !== "https://yhfypsgscynmgxlelvyf.supabase.co" || process.env.CLOVER_MERCHANT_ID !== "EVPBC6T7AFCR1") return NextResponse.json({error:"Receipt unavailable."},{status:403});
  let stage = "validation";
  let smsClaim: { sessionId: string; timestamp: string } | null = null;
  try {
    const {sessionId, phone, consent, disclosureVersion, channel, email, reminder} = await request.json();
    const base="https://www.expresparking.com";
    if(!base || new URL(base).protocol!=="https:") return NextResponse.json({error:"Receipt URL unavailable."},{status:503});
    if(channel==="email"){
      if(process.env.PARKING_EMAIL_RECEIPTS_LIVE_ENABLED!=="true")return NextResponse.json({error:"Email receipt unavailable.",retryable:true},{status:503});
      if(typeof sessionId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)||typeof email!=="string"||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({error:"Valid email required."},{status:400});
      if(!process.env.RESEND_API_KEY||!process.env.FROM_EMAIL)return NextResponse.json({error:"Email unavailable."},{status:503});
      const rows=await supabaseRequest<{id:string;amount_cents:number;expires_at:string;starts_at:string;plate:string;plate_state:string;space_number:string}[]>("parking_sessions?id=eq."+sessionId+"&status=eq.active&clover_payment_id=not.is.null&notification_method=eq.none&confirmation_sms_claimed_at=is.null&email=is.null&select=id,amount_cents,expires_at,starts_at,plate,plate_state,space_number",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({email:email.trim(),notification_method:"email",reminder_enabled:reminder===true,reminder_opted_in_at:reminder===true?new Date().toISOString():null})});
      if(rows?.length!==1)return NextResponse.json({error:"Email receipt unavailable or already requested."},{status:409});
      const row=rows[0];
      const link=new URL("/pay/confirmation?session="+encodeURIComponent(sessionId),base).href;
      const format=(s:string)=>new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",dateStyle:"short",timeStyle:"short"}).format(new Date(s));
      await sendReceiptEmail({to:email.trim(),subject:"Express Parking — payment confirmation",idempotencyKey:"parking-receipt-"+sessionId,text:"Grant Garage, 96 Orange Street, New Haven.\nPlate: "+row.plate_state+" "+row.plate+"\nSpace: "+row.space_number+"\nPaid: $"+(row.amount_cents/100).toFixed(2)+"\nStarted: "+format(row.starts_at)+" ET\nExpires: "+format(row.expires_at)+" ET\nView confirmation and extend parking: "+link});
      return NextResponse.json({success:true});
    }
    if (typeof sessionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId) || typeof phone !== "string" || !/^(?:1)?\d{10}$/.test(phone.replace(/\D/g,"")) || consent !== true || disclosureVersion !== PARKING_SMS_DISCLOSURE_VERSION) return NextResponse.json({error:"Valid mobile number and consent required."},{status:400});
    const filter = "parking_sessions?id=eq."+sessionId+"&status=eq.active&clover_payment_id=not.is.null&confirmation_sms_claimed_at=is.null&notification_method=in.(none,email)";
    stage = "claim";
    const claimTimestamp = new Date().toISOString();
    const rows = await supabaseRequest<{id:string;amount_cents:number;expires_at:string}[]>(filter+"&select=id,amount_cents,expires_at",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({confirmation_sms_claimed_at:claimTimestamp})});
    if(rows?.length!==1) return NextResponse.json({error:"Receipt unavailable or already requested."},{status:409});
    smsClaim = { sessionId, timestamp: claimTimestamp };
    stage = "consent";
    await recordWebSmsOptIn({phone,program:"express_parking",sourceForm:"parking",serviceReference:sessionId,disclosureVersion});
    const row=rows[0];
    const expiry=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",dateStyle:"short",timeStyle:"short"}).format(new Date(row.expires_at));
    stage = "provider";
    await sendSms({phone,message:"Express Parking & Mobility receipt: Grant Garage, $"+(row.amount_cents/100).toFixed(2)+" paid. Expires "+expiry+" ET. View parking or extend: "+new URL("/pay/confirmation?session="+encodeURIComponent(sessionId),base).href+" . Reply STOP to opt out."});
    stage = "persist";
    await supabaseRequest("parking_sessions?id=eq."+sessionId,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({confirmation_sms_sent_at:new Date().toISOString(),phone:phone.replace(/\D/g,""),notification_method:"sms",reminder_enabled:reminder===true,reminder_opted_in_at:reminder===true?new Date().toISOString():null})});
    return NextResponse.json({success:true});
  } catch (error) {
    const providerError = error instanceof SmsRequestError ? error : null;
    // No customer contact, credentials, or provider response bodies in logs.
    console.error("Parking receipt failed", { stage, providerStatus: providerError?.httpStatus ?? null, providerCode: providerError?.providerCode ?? null, definitelyRejected: providerError?.definitelyRejected ?? false });
    const safeToRelease = smsClaim && (stage === "consent" || (stage === "provider" && providerError?.definitelyRejected));
    if (safeToRelease && smsClaim) {
      try {
        const released = await supabaseRequest<{id:string}[]>("parking_sessions?id=eq."+smsClaim.sessionId+"&confirmation_sms_claimed_at=eq."+encodeURIComponent(smsClaim.timestamp)+"&confirmation_sms_sent_at=is.null&notification_method=in.(none,email)&select=id", {method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({confirmation_sms_claimed_at:null})});
        if (released.length === 1) {
          const message = providerError?.providerCode === 21610 ? "This number has opted out of text messages. Choose email instead." : "Text receipt could not be sent. You may choose email or try again.";
          return NextResponse.json({error:message,retryable:true},{status:502});
        }
      } catch { console.error("Parking SMS claim release failed"); }
    }
    return NextResponse.json({error:"Receipt delivery unconfirmed. Do not submit again."},{status:502});
  }
}

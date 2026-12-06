import { NextResponse } from "next/server";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendSms } from "../../../lib/notifications";
import { recordWebSmsOptIn, PARKING_SMS_DISCLOSURE_VERSION } from "../../../lib/sms-consent";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== "preview" || process.env.SUPABASE_URL?.trim().replace(/\/+$/, "") !== "https://iyfljtotiezzemyyrmex.supabase.co" || process.env.CLOVER_MERCHANT_ID !== "4HQRX7ES4K2V1") return NextResponse.json({error:"Receipt testing unavailable."},{status:403});
  try {
    const {sessionId, phone, consent, disclosureVersion} = await request.json();
    if (typeof sessionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId) || typeof phone !== "string" || !/^(?:1)?\d{10}$/.test(phone.replace(/\D/g,"")) || consent !== true || disclosureVersion !== PARKING_SMS_DISCLOSURE_VERSION) return NextResponse.json({error:"Valid mobile number and consent required."},{status:400});
    const filter = "parking_sessions?id=eq."+sessionId+"&status=eq.active&clover_payment_id=not.is.null&confirmation_sms_claimed_at=is.null&notification_method=eq.none";
    const rows = await supabaseRequest<{id:string;amount_cents:number;expires_at:string}[]>(filter+"&select=id,amount_cents,expires_at",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({confirmation_sms_claimed_at:new Date().toISOString()})});
    if(rows?.length!==1) return NextResponse.json({error:"Receipt unavailable or already requested."},{status:409});
    await recordWebSmsOptIn({phone,program:"express_parking",sourceForm:"parking",serviceReference:sessionId,disclosureVersion});
    const row=rows[0];
    const expiry=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",dateStyle:"short",timeStyle:"short"}).format(new Date(row.expires_at));
    await sendSms({phone,message:"Express Parking & Mobility TEST receipt: Grant Garage, $"+(row.amount_cents/100).toFixed(2)+" paid. Expires "+expiry+" ET. View parking or extend: https://express-parking-web-git-feature-parking-d85bfd-express-parking.vercel.app/pay/confirmation?session="+encodeURIComponent(sessionId)+" . Sandbox only. Reply STOP to opt out."});
    await supabaseRequest("parking_sessions?id=eq."+sessionId,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({confirmation_sms_sent_at:new Date().toISOString()})});
    return NextResponse.json({success:true});
  } catch { return NextResponse.json({error:"Receipt delivery unconfirmed. Do not submit again."},{status:502}); }
}

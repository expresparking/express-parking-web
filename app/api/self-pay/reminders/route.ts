import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendSms } from "../../../lib/notifications";
import { sendReceiptEmail } from "../../../lib/email";
import { PARKING_SMS_DISCLOSURE_VERSION } from "../../../lib/sms-consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const leadMinutes = 15;
const production = () => process.env.VERCEL_ENV === "production" &&
  process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "") === "https://yhfypsgscynmgxlelvyf.supabase.co" &&
  process.env.CLOVER_MERCHANT_ID === "EVPBC6T7AFCR1";

function authorized(request: Request) {
  const actual = Buffer.from(request.headers.get("authorization") || "");
  return [process.env.CRON_SECRET, process.env.PARKING_SUPABASE_CRON_SECRET].some(secret => {
    if (!secret || secret.length < 32) return false;
    const expected = Buffer.from("Bearer " + secret);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}

type Session = { id: string; expires_at: string; email: string | null; phone: string | null; notification_method: string };
type Event = { action: string; program: string; service_reference: string | null; disclosure_version: string | null };

function phoneNumber(phone: string | null) {
  const digits = (phone || "").replace(/\D/g, "");
  return /^\d{10}$/.test(digits) ? "+1" + digits : /^1\d{10}$/.test(digits) ? "+" + digits : null;
}

async function permitted(row: Session) {
  if (row.notification_method === "email") return Boolean(row.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email));
  if (row.notification_method !== "sms") return false;
  const phone = phoneNumber(row.phone);
  if (!phone) return false;
  const events = await supabaseRequest<Event[]>("sms_consent_events?customer_phone=eq." + encodeURIComponent(phone) + "&select=action,program,service_reference,disclosure_version&order=recorded_at.desc,id.desc&limit=100");
  // Fail closed if consent is missing, or an opt-out is newer than the session opt-in.
  for (const event of events) {
    if (event.action === "opt_out") return false;
    if (event.action === "opt_in" && event.program === "express_parking" && event.service_reference === row.id && event.disclosure_version === PARKING_SMS_DISCLOSURE_VERSION) return true;
  }
  return false;
}

function dueFilter(now: Date) {
  const cutoff = new Date(now.getTime() + leadMinutes * 60_000);
  return "parking_sessions?status=eq.active&clover_payment_id=not.is.null&reminder_enabled=eq.true&reminder_opted_in_at=not.is.null&reminder_sent_at=is.null&reminder_claimed_at=is.null&expires_at=gt." + encodeURIComponent(now.toISOString()) + "&expires_at=lte." + encodeURIComponent(cutoff.toISOString()) + "&notification_method=in.(email,sms)";
}

const select = "&select=id,expires_at,email,phone,notification_method";

export async function GET(request: Request) {
  if (!production() || !authorized(request)) {
    console.warn("Parking reminder authorization rejected", { productionEnvironment: process.env.VERCEL_ENV === "production", databaseMatches: process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "") === "https://yhfypsgscynmgxlelvyf.supabase.co", merchantMatches: process.env.CLOVER_MERCHANT_ID === "EVPBC6T7AFCR1", credentialMatches: authorized(request) });
    return NextResponse.json({ error: "Unavailable" }, { status: 403 });
  }
  if (new URL(request.url).searchParams.get("check") === "providers") {
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const token = process.env.TWILIO_AUTH_TOKEN?.trim();
    const service = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();
    const key = process.env.RESEND_API_KEY;
    const from = process.env.FROM_EMAIL;
    const check = async (url: string, auth: string) => {
      try { const res = await fetch(url, { headers: { Authorization: auth }, cache: "no-store", signal: AbortSignal.timeout(8000) }); return res.status; } catch { return null; }
    };
    const auth = "Basic " + Buffer.from(sid + ":" + token).toString("base64");
    const [twilioService, twilioSenders, resendDomains, twilioAccount] = await Promise.all([
      sid && token && service ? check("https://messaging.twilio.com/v1/Services/" + encodeURIComponent(service), auth) : null,
      sid && token && service ? check("https://messaging.twilio.com/v1/Services/" + encodeURIComponent(service) + "/PhoneNumbers", auth) : null,
      key ? check("https://api.resend.com/domains", "Bearer " + key) : null,
      sid && token ? check("https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(sid) + ".json", auth) : null
    ]);
    return NextResponse.json({ readOnly: true, twilioConfigured: Boolean(sid && token && service), twilioService, twilioSenders, twilioAccount, accountFormat: /^AC[a-f0-9]{32}$/i.test(sid || ""), tokenFormat: /^[a-f0-9]{32}$/i.test(token || ""), serviceFormat: /^MG[a-f0-9]{32}$/i.test(service || ""), emailConfigured: Boolean(key && from), resendDomains });
  }
  const sending = process.env.PARKING_REMINDER_LIVE_ENABLED === "true";
  try {
    const rows = await supabaseRequest<Session[]>(dueFilter(new Date()) + select + "&order=expires_at.asc&limit=20");
    let email = 0, sms = 0, skipped = 0, accepted = 0, review = 0;
    for (const row of rows) {
      if (!await permitted(row)) { skipped++; continue; }
      if (row.notification_method === "email") email++; else sms++;
      if (!sending || (row.notification_method === "email" && process.env.PARKING_EMAIL_RECEIPTS_LIVE_ENABLED !== "true")) continue;
      const claim = new Date().toISOString();
      const expiryFilter = "&id=eq." + row.id + "&expires_at=eq." + encodeURIComponent(row.expires_at);
      const claimed = await supabaseRequest<Session[]>(dueFilter(new Date()) + expiryFilter + select, { method:"PATCH", headers:{Prefer:"return=representation"},body:JSON.stringify({reminder_claimed_at:claim}) });
      if (claimed.length !== 1) { skipped++; continue; }
      try {
        const current = await supabaseRequest<Session[]>("parking_sessions?id=eq."+row.id+"&status=eq.active&reminder_enabled=eq.true&reminder_opted_in_at=not.is.null&expires_at=eq."+encodeURIComponent(row.expires_at)+"&reminder_claimed_at=eq."+encodeURIComponent(claim)+select);
        if(current.length!==1 || Date.parse(row.expires_at)<=Date.now() || !await permitted(current[0]) || current[0].notification_method!==row.notification_method || current[0].phone!==row.phone || current[0].email!==row.email) { skipped++; continue; }
        const expiry = new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",dateStyle:"short",timeStyle:"short"}).format(new Date(row.expires_at));
        const link = "https://www.expresparking.com/pay/extend?session="+encodeURIComponent(row.id);
        const message = "Express Parking & Mobility: Your Grant Garage parking expires "+expiry+" ET. Extend parking: "+link;
        if(row.notification_method==="sms") await sendSms({phone:phoneNumber(row.phone)!,message:message+" . Reply STOP to opt out."});
        else await sendReceiptEmail({to:row.email!,subject:"Express Parking expiration reminder",text:message,idempotencyKey:"parking-reminder-"+row.id+"-"+Date.parse(row.expires_at)});
        await supabaseRequest("parking_sessions?id=eq."+row.id+"&expires_at=eq."+encodeURIComponent(row.expires_at)+"&reminder_claimed_at=eq."+encodeURIComponent(claim),{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({reminder_sent_at:new Date().toISOString()})});
        accepted++;
      } catch { review++; /* Never release a claim after uncertain provider delivery. */ }
    }
    return NextResponse.json({dryRun:!sending,leadMinutes,email,sms,skipped,accepted,review,capped:rows.length===20});
  } catch {return NextResponse.json({error:"Reminder processing failed"},{status:503});}
}

/** One-time operator-authorized SMS test. No parking session or payment is created. */
export async function POST(request: Request) {
  if (!production() || !authorized(request)) return NextResponse.json({error:"Unavailable"},{status:403});
  try {
    const {testId} = await request.json();
    if (typeof testId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(testId)) return NextResponse.json({error:"Invalid test"},{status:400});
    const rows = await supabaseRequest<{id:string;phone:string}[]>("parking_notification_tests?id=eq."+testId+"&status=eq.ready&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&select=id,phone",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify({status:"processing"})});
    if (rows.length !== 1) return NextResponse.json({error:"Test unavailable or already claimed"},{status:409});
    try {
      const providerId = await sendSms({phone:rows[0].phone,message:"Express Parking & Mobility: This is your authorized SMS delivery test. No parking payment or charge was made. Reply STOP to opt out."});
      await supabaseRequest("parking_notification_tests?id=eq."+testId+"&status=eq.processing",{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"accepted",provider_id:providerId})});
      return NextResponse.json({accepted:true});
    } catch {
      await supabaseRequest("parking_notification_tests?id=eq."+testId+"&status=eq.processing",{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({status:"review"})});
      return NextResponse.json({error:"Test outcome requires review; do not retry"},{status:502});
    }
  } catch { return NextResponse.json({error:"Test unavailable"},{status:503}); }
}

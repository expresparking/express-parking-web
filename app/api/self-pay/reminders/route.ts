import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendSms } from "../../../lib/notifications";
import { sendReceiptEmail } from "../../../lib/email";
import { PARKING_SMS_DISCLOSURE_VERSION } from "../../../lib/sms-consent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const leadMinutes = 15;
const sandbox = () => process.env.VERCEL_ENV === "preview" &&
  process.env.SUPABASE_URL?.trim().replace(/\/+$/, "") === "https://iyfljtotiezzemyyrmex.supabase.co" &&
  process.env.CLOVER_MERCHANT_ID === "4HQRX7ES4K2V1";

function authorized(request: Request) {
  const secret = process.env.PARKING_REMINDER_SECRET;
  if (!secret || secret.length < 32) return false;
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(request.headers.get("authorization") || "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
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
  return "parking_sessions?status=eq.active&clover_payment_id=not.is.null&reminder_opted_in_at=not.is.null&reminder_sent_at=is.null&reminder_claimed_at=is.null&expires_at=gt." + encodeURIComponent(now.toISOString()) + "&expires_at=lte." + encodeURIComponent(cutoff.toISOString()) + "&notification_method=in.(email,sms)";
}

const select = "&select=id,expires_at,email,phone,notification_method";

export async function GET(request: Request) {
  if (!sandbox() || !authorized(request)) return NextResponse.json({ error: "Unavailable" }, { status: 403 });
  try {
    const rows = await supabaseRequest<Session[]>(dueFilter(new Date()) + select + "&order=expires_at.asc&limit=100");
    let email = 0, sms = 0, skipped = 0;
    for (const row of rows) {
      if (!await permitted(row)) skipped++;
      else if (row.notification_method === "email") email++;
      else sms++;
    }
    return NextResponse.json({ dryRun: true, leadMinutes, email, sms, skipped, capped: rows.length === 100 });
  } catch { return NextResponse.json({ error: "Reminder dry run failed" }, { status: 503 }); }
}

// Manual sandbox dispatch only. No cron schedule is installed.
export async function POST(request: Request) {
  if (!sandbox() || !authorized(request) || process.env.PARKING_REMINDER_TEST_SEND !== "true") return NextResponse.json({ error: "Unavailable" }, { status: 403 });
  try {
    const { sessionId } = await request.json();
    if (typeof sessionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
    const path = dueFilter(new Date()) + "&id=eq." + sessionId;
    const rows = await supabaseRequest<Session[]>(path + select);
    const row = rows[0];
    if (!row || !await permitted(row)) return NextResponse.json({ error: "Not eligible" }, { status: 409 });
    const recipient = row.notification_method === "sms" ? phoneNumber(row.phone) : row.email?.trim().toLowerCase();
    const allowed = row.notification_method === "sms" ? phoneNumber(process.env.PARKING_REMINDER_TEST_PHONE || null) : process.env.PARKING_REMINDER_TEST_EMAIL?.trim().toLowerCase();
    if (!recipient || !allowed || recipient !== allowed) return NextResponse.json({ error: "Recipient not allowlisted" }, { status: 403 });
    const base = process.env.NEXT_PUBLIC_APP_URL;
    if (!base || new URL(base).protocol !== "https:") return NextResponse.json({ error: "Invalid app URL" }, { status: 503 });
    const claim = new Date().toISOString();
    const claimed = await supabaseRequest<Session[]>(path + "&expires_at=eq." + encodeURIComponent(row.expires_at) + select, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ reminder_claimed_at: claim }) });
    if (claimed.length !== 1) return NextResponse.json({ error: "Already claimed or changed" }, { status: 409 });
    const current = await supabaseRequest<Session[]>("parking_sessions?id=eq." + row.id + "&status=eq.active&expires_at=eq." + encodeURIComponent(row.expires_at) + "&reminder_claimed_at=eq." + encodeURIComponent(claim) + "&reminder_opted_in_at=not.is.null" + select);
    if (current.length !== 1 || Date.parse(row.expires_at) <= Date.now() || !await permitted(current[0])) return NextResponse.json({ error: "Session changed; no message sent" }, { status: 409 });
    const currentRecipient = row.notification_method === "sms" ? phoneNumber(current[0].phone) : current[0].email?.trim().toLowerCase();
    if (current[0].notification_method !== row.notification_method || currentRecipient !== recipient) return NextResponse.json({ error: "Recipient changed; no message sent" }, { status: 409 });
    const expiry = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "short", timeStyle: "short" }).format(new Date(row.expires_at));
    const link = new URL("/pay/extend?session=" + encodeURIComponent(row.id), base).href;
    const message = "Express Parking & Mobility TEST ONLY: Grant Garage parking expires " + expiry + " ET. Extend parking: " + link;
    if (row.notification_method === "sms") {
      await sendSms({ phone: recipient, message: message + " . Reply STOP to opt out." });
    } else {
      await sendReceiptEmail({ to: recipient, subject: "TEST ONLY — Parking expiration reminder", text: message, idempotencyKey: "parking-reminder-" + row.id + "-" + Date.parse(row.expires_at) });
    }
    await supabaseRequest("parking_sessions?id=eq." + row.id + "&expires_at=eq." + encodeURIComponent(row.expires_at) + "&reminder_claimed_at=eq." + encodeURIComponent(claim), { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ reminder_sent_at: new Date().toISOString() }) });
    return NextResponse.json({ accepted: true });
  } catch { return NextResponse.json({ error: "Delivery unconfirmed; do not retry automatically" }, { status: 502 }); }
}

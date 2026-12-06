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
  process.env.SUPABASE_URL?.trim().replace(/\/+$/, "") === "https://yhfypsgscynmgxlelvyf.supabase.co" &&
  process.env.CLOVER_MERCHANT_ID === "EVPBC6T7AFCR1";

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
  return "parking_sessions?status=eq.active&clover_payment_id=not.is.null&reminder_enabled=eq.true&reminder_opted_in_at=not.is.null&reminder_sent_at=is.null&reminder_claimed_at=is.null&expires_at=gt." + encodeURIComponent(now.toISOString()) + "&expires_at=lte." + encodeURIComponent(cutoff.toISOString()) + "&notification_method=in.(email,sms)";
}

const select = "&select=id,expires_at,email,phone,notification_method";

export async function GET(request: Request) {
  if (!production() || !authorized(request)) return NextResponse.json({ error: "Unavailable" }, { status: 403 });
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

// Sending remains disabled until a consent-preserving scheduler is verified.

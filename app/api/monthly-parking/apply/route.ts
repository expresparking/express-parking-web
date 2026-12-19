import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { applicationFields, monthlyLocations, validateMonthlyApplication, monthlyBillingQuote, displayMoney, billingPreferences } from "../../../lib/monthly-parking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.includes("application/json")) return NextResponse.json({error:"Invalid submission."}, {status:415});
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return NextResponse.json({error:"Invalid submission."}, {status:403});
    const raw = await request.text();
    if (raw.length > 8192) return NextResponse.json({error:"Submission too large."}, {status:413});
    let data: unknown;
    try { data = JSON.parse(raw); } catch { return NextResponse.json({error:"Invalid submission."}, {status:400}); }
    const application = validateMonthlyApplication(data);
    if (!application) return NextResponse.json({error:"Please check your contact details, vehicle information and requested start date."}, {status:400});

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return NextResponse.json({error:"Online applications are temporarily unavailable. Call 203-941-0954."}, {status:503});
    const notifyEmail = process.env.MONTHLY_PARKING_NOTIFY_EMAIL || "nebyat@expresparking.com";
    const reference = "MP-" + randomUUID().slice(0,8).toUpperCase();
    const location = monthlyLocations[application.location];
    const quote = monthlyBillingQuote(application.location, application.startDate);
    if (!quote) return NextResponse.json({error:"Invalid start date."}, {status:400});
    const details = application as Record<string, unknown>;
    const text = [
      "New monthly parking application — pending review", "Reference: " + reference,
      "Received: " + new Date().toISOString(), "Location: " + location.name, "Monthly rate (tax included): $" + location.rate,
      "Requested start: " + application.startDate,
      "Full first month's payment (no proration; tax included): " + displayMoney(quote.firstPaymentCents),
      "First billing period: " + quote.periodStart + " through " + quote.periodEnd,
      "Next monthly payment: " + displayMoney(quote.monthlyCents) + " due " + quote.nextDueDate,
      "Billing preference: " + billingPreferences[application.billingPreference],
      "No automatic charge authorization was collected.", "",
      ...applicationFields.map(field => field.label + ": " + details[field.name]),
      "", "Applicant acknowledged full calendar-month billing with no proration, and that approval and availability are required. No payment or permit has been issued.",
      "Next step: confirm space availability and approved start date, then send the applicant a Clover payment link for the full tax-inclusive monthly rate. Activate the parking permit only after confirming payment. If no space is available, contact the applicant without requesting payment."
    ].join("\n");
    const response = await fetch("https://api.resend.com/emails", {
      method:"POST", headers:{Authorization:"Bearer " + apiKey, "Content-Type":"application/json"},
      body:JSON.stringify({from:process.env.FROM_EMAIL || "Express Website <website@expresparking.com>", to:[notifyEmail], reply_to:details.email, subject:"Monthly parking application — " + reference, text}),
      signal:AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      console.error("Monthly application email rejected", response.status, typeof failure.name === "string" ? failure.name : "unknown");
      return NextResponse.json({error:"Unable to receive your application right now. Please call 203-941-0954."}, {status:502});
    }
    return NextResponse.json({reference}, {status:201});
  } catch {
    return NextResponse.json({error:"Unable to receive your application right now. Please call 203-941-0954."}, {status:500});
  }
}

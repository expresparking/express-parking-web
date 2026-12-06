import { NextResponse } from "next/server";
import { hasParkingDatabase, supabaseRequest } from "../../../lib/supabase-rest";
import { GRANT_GARAGE, normalizePlate, normalizeSpaceNumber, optionByCode } from "../../../lib/self-pay";
import { velorService } from "../../../lib/velor-booking";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLOVER_CHARGE_URL = "https://scl.clover.com/v1/charges";
const LIVE_HOST = "https://www.expresparking.com";

async function chargePayment(
  token: string,
  amountCents: number,
  attemptId: string,
  clientIp: string,
  description: string
) {
  const privateKey = process.env.CLOVER_IFRAME_PRIVATE_KEY;

  if (!privateKey) {
    throw new Error("Clover configuration missing");
  }

  const response = await fetch(CLOVER_CHARGE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${privateKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": attemptId,
      "x-forwarded-for": clientIp,
      "User-Agent": "ExpressMobility/1.0",
    },
    body: JSON.stringify({
      amount: amountCents,
      currency: "usd",
      source: token,
      capture: true,
      description,
    }),
  });

  const payment = await response.json();

  if (
    !response.ok ||
    payment.paid !== true ||
    payment.captured !== true ||
    payment.amount !== amountCents ||
    payment.currency !== "usd" ||
    payment.status !== "succeeded" ||
    !payment.id
  ) {
    throw new Error("Payment not confirmed");
  }

  return {
    success: true,
    paymentId: payment.id,
    amountCents: payment.amount,
  };
}

export async function POST(request: Request) {
  const checks = {
    production: process.env.VERCEL_ENV === "production",
    enabled: process.env.CLOVER_IFRAME_LIVE_ENABLED === "true",
    exactOrigin: request.headers.get("origin") === LIVE_HOST && new URL(request.url).origin === LIVE_HOST,
    productionDatabase: process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "") === "https://yhfypsgscynmgxlelvyf.supabase.co",
    productionMerchant: process.env.CLOVER_MERCHANT_ID === "EVPBC6T7AFCR1",
    iframeKey: Boolean(process.env.CLOVER_IFRAME_PRIVATE_KEY),
    databaseConfigured: hasParkingDatabase(),
  };
  if (!Object.values(checks).every(Boolean)) {
    console.warn("Production iFrame payment configuration blocked", checks);
    return NextResponse.json({ error: "Online iFrame payment is not enabled." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { division, serviceCode, token, attemptId,
      expectedAmountCents } = body;

    if (
      typeof token !== "string" ||
      !/^clv_[a-zA-Z0-9]+$/.test(token) ||
      typeof attemptId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)
    ) {
      return NextResponse.json(
        { error: "Invalid payment request." },
        { status: 400 }
      );
    }

    const parking = division === "parking"
      ? optionByCode(serviceCode)
      : null;

    const velor = division === "velor"
      ? velorService(serviceCode)
      : null;

    const amountCents =
      parking?.amountCents ?? velor?.amountCents;

    if (!amountCents || amountCents !== expectedAmountCents) {
      return NextResponse.json(
        { error: "Please review the payment amount." },
        { status: 400 }
      );
    }

    const description = parking
      ? `Express Parking - ${parking.label}`
      : `Velor Car Care - ${velor?.name}`;

    const clientIp = request.headers
      .get("x-vercel-forwarded-for")
      ?.split(",")[0]?.trim();

    if (!clientIp) {
      return NextResponse.json(
        { error: "Payment connection unavailable." },
        { status: 400 }
      );
    }

    if (!parking) return NextResponse.json({ error: "Velor booking payment is not enabled yet." }, { status: 503 });
    const plate = normalizePlate(String(body.plate || ""));
    const space = normalizeSpaceNumber(String(body.spaceNumber || ""));
    const state = String(body.state || "").toUpperCase();
    if (plate.length < 2 || !space || !/^[A-Z]{2}$/.test(state)) return NextResponse.json({ error: "Invalid vehicle information." }, { status: 400 });
    // Release gate must remain off until optional-contact migration, wallet cancellation,
    // reconciliation, rate limiting, and parking/extension/Velor cutover tests are complete.
    // Reserve the unique attempt before contacting Clover. Never charge again on an ambiguous result.
    await supabaseRequest("parking_sessions", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: attemptId, payment_attempt_id: attemptId, location_code: GRANT_GARAGE.code, plate, plate_state: state, space_number: space, email: null, phone: null, notification_method: "none", parking_option: parking.code, option_label: parking.label, amount_cents: amountCents, starts_at: new Date().toISOString(), expires_at: parking.expiresAt, status: "pending" }) });
    const payment = await chargePayment(
      token,
      amountCents,
      attemptId,
      clientIp,
      description
    );

    const updated = await supabaseRequest<{id: string}[]>(`parking_sessions?id=eq.${attemptId}&status=eq.pending`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "active", clover_payment_id: payment.paymentId, paid_at: new Date().toISOString() }) });
    if (updated?.length !== 1) throw new Error("Parking activation unconfirmed");
    return NextResponse.json({ ...payment, sessionId: attemptId });

  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Payment status unconfirmed. Do not pay again until verified."
      },
      { status: 502 }
    );
  }
}

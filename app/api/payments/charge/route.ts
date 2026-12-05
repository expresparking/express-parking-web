import { NextResponse } from "next/server";
import { optionByCode } from "../../../lib/self-pay";
import { velorService } from "../../../lib/velor-booking";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CLOVER_CHARGE_URL =
  "https://scl-sandbox.dev.clover.com/v1/charges";

async function chargePayment(
  token: string,
  amountCents: number,
  attemptId: string,
  clientIp: string,
  description: string
) {
  const privateKey = process.env.CLOVER_PRIVATE_KEY;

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
  if (process.env.VERCEL_ENV !== "preview") {
    return NextResponse.json(
      { error: "Sandbox testing only." },
      { status: 403 }
    );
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

    const payment = await chargePayment(
      token,
      amountCents,
      attemptId,
      clientIp,
      description
    );

    return NextResponse.json(payment);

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

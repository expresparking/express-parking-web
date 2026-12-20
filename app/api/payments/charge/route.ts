import { after, NextResponse } from "next/server";
import { createHash, createHmac } from "node:crypto";
import { validPilot, PILOT_COOKIE } from "../../../lib/payment-pilot";
import { hasParkingDatabase, supabaseRequest } from "../../../lib/supabase-rest";
import { GRANT_GARAGE, normalizePlate, normalizeSpaceNumber, optionByCode, extensionOptionByCode } from "../../../lib/self-pay";
import { velorCheckoutQuote, VELOR_CHECKOUT_TAX_POLICY } from "../../../lib/velor-checkout-pricing";
import { recordWebSmsOptIn, VELOR_SMS_DISCLOSURE_VERSION } from "../../../lib/sms-consent";
import { approvedMonthlyPayment, monthlyPaymentEnabled, monthlyTokenHash } from "../../../lib/monthly-payment";
import { sendVelorBookingConfirmation } from "../../../lib/velor-sms";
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
    signal: AbortSignal.timeout(20000),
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
  const pilot=validPilot(request.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(PILOT_COOKIE+"="))?.split("=")[1]);
  const checks = {
    production: process.env.VERCEL_ENV === "production",
    access: process.env.NEXT_PUBLIC_CLOVER_IFRAME_ENABLED==="true" || pilot,
    enabled: process.env.CLOVER_IFRAME_LIVE_ENABLED === "true" && process.env.CLOVER_REVERSAL_ENABLED === "true" && process.env.CLOVER_RECONCILIATION_READY === "true",
    fraudReady: process.env.CLOVER_FRAUD_READY === "true" && Boolean(process.env.PARKING_SUPABASE_CRON_SECRET),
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
      expectedAmountCents, cancellationSecret, paymentMethod } = body;

    if (
      typeof cancellationSecret !== "string" || !/^[a-f0-9]{64}$/i.test(cancellationSecret) ||
      !["apple","card","google"].includes(paymentMethod) ||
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

    const velocityIp=request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    const rateSecret=process.env.PARKING_SUPABASE_CRON_SECRET;
    if(!velocityIp||!rateSecret)return NextResponse.json({error:"Payment connection unavailable."},{status:400});
    const velocityHash=createHmac("sha256",rateSecret).update("payment-velocity:"+velocityIp).digest("hex");
    const allowed=await supabaseRequest<boolean>("rpc/claim_payment_velocity",{method:"POST",body:JSON.stringify({p_hash:velocityHash})});
    if(allowed!==true)return NextResponse.json({error:"Too many payment attempts. Please wait or contact Express Parking."},{status:429,headers:{"Retry-After":"300"}});

    if (division === "monthly") {
      if(!monthlyPaymentEnabled()||!["card","google"].includes(paymentMethod)||typeof body.monthlyToken!=="string")return NextResponse.json({error:"Monthly payment unavailable."},{status:403});
      const approved=await approvedMonthlyPayment(body.monthlyToken);
      if(!approved||approved.expired||approved.row.monthly_cents!==expectedAmountCents)return NextResponse.json({error:"Monthly payment link is invalid or expired."},{status:400});
      const row=approved.row;
      if(row.monthly_payment_state!=="not_started")return NextResponse.json({error:"Payment already pending or received. Do not pay again."},{status:409});
      const path="monthly_parking_applications?id=eq."+row.id+"&payment_token_hash=eq."+monthlyTokenHash(body.monthlyToken)+"&status=eq.payment_requested";
      const patch=async(filter:string,body:object)=>supabaseRequest<{id:string}[]>(path+"&"+filter+"&select=id",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)});
      // Application UUID is the stable provider idempotency key, not a browser-generated retry key.
      const claimed=await patch("monthly_payment_state=eq.not_started",{monthly_payment_state:"charging",monthly_payment_attempt_id:row.id});
      if(claimed.length!==1)return NextResponse.json({error:"Payment is already pending. Do not pay again."},{status:409});
      try {
        const pay=await chargePayment(token,row.monthly_cents,row.id,velocityIp,"Express Parking - Monthly "+row.reference+" "+row.location);
        const saved=await patch("monthly_payment_state=eq.charging",{monthly_payment_state:"paid",monthly_clover_payment_id:pay.paymentId,monthly_paid_at:new Date().toISOString()});
        if(saved.length!==1)throw new Error("Payment recording unconfirmed");
        return NextResponse.json({success:true,status:"succeeded",amountCents:row.monthly_cents});
      }catch{
        try{await patch("monthly_payment_state=eq.charging",{monthly_payment_state:"review"});}catch{}
        return NextResponse.json({error:"Payment requires verification. Please contact Express before trying again."},{status:502});
      }
    }

    if (division === "extension") {
      if (process.env.CLOVER_EXTENSION_LIVE_ENABLED !== "true" && !pilot) return NextResponse.json({error:"Extension payment unavailable."},{status:503});
      const parent = body.sessionId;
      if (typeof parent !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(parent)) return NextResponse.json({error:"Invalid parking session."},{status:400});
      const rows = await supabaseRequest<{expires_at:string;status:string;location_code:string;clover_payment_id:string|null}[]>("parking_sessions?id=eq."+parent+"&select=expires_at,status,location_code,clover_payment_id&limit=1");
      const session=rows[0];
      const extension=session?.status==="active"&&session.location_code===GRANT_GARAGE.code&&session.clover_payment_id ? extensionOptionByCode(serviceCode,session.expires_at,new Date()) : null;
      if (!extension||extension.amountCents!==expectedAmountCents) return NextResponse.json({error:"Extension price or availability changed."},{status:400});
      const ip=request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
      if(!ip)return NextResponse.json({error:"Payment connection unavailable."},{status:400});
      const reserved=await supabaseRequest<boolean>("rpc/reserve_iframe_extension",{method:"POST",body:JSON.stringify({p_id:attemptId,p_parent:parent,p_method:paymentMethod,p_hash:createHash("sha256").update(cancellationSecret).digest("hex"),p_option:extension.code,p_label:extension.label,p_amount:extension.amountCents,p_previous:session.expires_at,p_new:extension.expiresAt})});
      if(reserved!==true)return NextResponse.json({error:"Extension already pending or parking changed. Do not pay again."},{status:409});
      const payment=await chargePayment(token,extension.amountCents,attemptId,ip,"Express Parking - Extend "+extension.label);
      const accepted=await supabaseRequest<boolean>("rpc/record_iframe_extension_charge",{method:"POST",body:JSON.stringify({p_id:attemptId,p_charge:payment.paymentId})});
      if(accepted!==true)return NextResponse.json({error:"Payment requires reconciliation."},{status:409});
      return NextResponse.json({...payment,status:"succeeded",sessionId:parent,extensionId:attemptId,requiresFinalization:paymentMethod==="apple"});
    }

    if (division === "velor") {
      if (process.env.CLOVER_VELOR_LIVE_ENABLED !== "true" && !(pilot && process.env.CLOVER_VELOR_PILOT_ENABLED === "true")) return NextResponse.json({error:"Velor payment unavailable."},{status:503});
      const quote=velorCheckoutQuote(serviceCode, VELOR_CHECKOUT_TAX_POLICY);
      const invalid=()=>NextResponse.json({error:"Please review booking details and payment amount."},{status:400});
      if(!quote||quote.amountCents!==expectedAmountCents) return invalid();
      const fields=["date","window","plate","state","spaceNumber","name","email","phone","vehicle","access","departure","notes"] as const;
      if(fields.some(k=>typeof body[k]!=="string"||body[k].length>(k==="notes"?2000:200)))return invalid();
      const plate=normalizePlate(body.plate), state=body.state.toUpperCase(), space=body.spaceNumber==='NOT PARKED'?'NOT PARKED':normalizeSpaceNumber(body.spaceNumber);
      const access=quote.code.endsWith('-exterior')?'Exterior only — no interior access needed':body.access.trim();
      if(plate.length<2||!space||!(/^[A-Z]{2}$/).test(state)||!body.vehicle.trim()||(!quote.code.endsWith('-exterior')&&!['Meet the Velor attendant','Please contact me to arrange key handoff'].includes(access))||(!!body.email.trim()&&!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/).test(body.email.trim()))||body.phone.replace(/\D/g,"").length<10||!(/^\d{4}-\d{2}-\d{2}$/).test(body.date)||!Number.isFinite(Date.parse(body.departure)))return invalid();
      const reserved=await supabaseRequest<boolean>("rpc/reserve_velor_iframe_attempt",{method:"POST",body:JSON.stringify({p_id:attemptId,p_method:paymentMethod,p_hash:createHash("sha256").update(cancellationSecret).digest("hex"),p_service:quote.code,p_label:quote.name,p_subtotal:quote.subtotalCents,p_tax:quote.taxCents,p_date:body.date,p_window:body.window,p_plate:plate,p_state:state,p_space:space,p_name:body.name.trim(),p_email:body.email.trim(),p_phone:body.phone.trim(),p_vehicle:body.vehicle,p_access:access,p_departure:body.departure,p_notes:body.notes})});
      if(reserved!==true)return NextResponse.json({error:"Window unavailable or payment already pending. No new charge was submitted."},{status:409});
      if(body.smsConsent==="yes"){
        try { await recordWebSmsOptIn({phone:body.phone,program:"velor_service",sourceForm:"velor",serviceReference:attemptId,disclosureVersion:VELOR_SMS_DISCLOSURE_VERSION}); }
        catch { console.error("Velor SMS consent could not be recorded"); }
      }
      const payment=await chargePayment(token,quote.amountCents,attemptId,velocityIp,"Velor Car Care - "+quote.name);
      const accepted=await supabaseRequest<boolean>("rpc/record_velor_iframe_charge",{method:"POST",body:JSON.stringify({p_id:attemptId,p_charge:payment.paymentId})});
      if(accepted!==true)return NextResponse.json({error:"Payment requires reconciliation."},{status:409});
      if(paymentMethod!=="apple" && body.smsConsent==="yes") after(()=>sendVelorBookingConfirmation(attemptId));
      return NextResponse.json({...payment,status:"succeeded",sessionId:attemptId,requiresFinalization:paymentMethod==="apple"});
    }

    const parking = division === "parking"
      ? optionByCode(serviceCode)
      : null;

    const amountCents = parking?.amountCents;

    if (!amountCents || amountCents !== expectedAmountCents) {
      return NextResponse.json(
        { error: "Please review the payment amount." },
        { status: 400 }
      );
    }

    const description = `Express Parking - ${parking?.label}`;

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
    // Reservation and service creation are one transaction, before Clover dispatch.
    const reserved = await supabaseRequest<boolean>("rpc/reserve_parking_iframe_attempt", {method:"POST",body:JSON.stringify({
      p_id:attemptId,p_method:paymentMethod,p_hash:createHash("sha256").update(cancellationSecret).digest("hex"),
      p_plate:plate,p_state:state,p_space:space,p_option:parking.code,p_label:parking.label,
      p_amount:amountCents,p_expires:parking.expiresAt
    })});
    if (reserved !== true) return NextResponse.json({error:"Payment attempt already exists. Do not pay again."},{status:409});
    const payment = await chargePayment(token,amountCents,attemptId,clientIp,description);
    // Apple remains pending until the wallet receives success and finalizes.
    const accepted = await supabaseRequest<boolean>("rpc/record_parking_iframe_charge",{method:"POST",body:JSON.stringify({p_id:attemptId,p_charge:payment.paymentId})});
    if (accepted !== true) return NextResponse.json({error:"Payment requires reconciliation."},{status:409});
    return NextResponse.json({...payment,status:"succeeded",sessionId:attemptId,requiresFinalization:paymentMethod==="apple"});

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

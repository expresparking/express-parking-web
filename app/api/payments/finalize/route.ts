import { after, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendVelorBookingConfirmation } from "../../../lib/velor-sms";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const origin="https://www.expresparking.com";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:Request){
 if(process.env.VERCEL_ENV!=="production"||process.env.CLOVER_IFRAME_LIVE_ENABLED!=="true"||process.env.CLOVER_REVERSAL_ENABLED!=="true"||process.env.CLOVER_MERCHANT_ID!=="EVPBC6T7AFCR1"||process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")!=="https://yhfypsgscynmgxlelvyf.supabase.co"||request.headers.get("origin")!==origin||new URL(request.url).origin!==origin) return NextResponse.json({error:"Unavailable"},{status:503});
 try {
 const b=await request.json();
 if(typeof b.paymentAttemptId!=="string"||!uuid.test(b.paymentAttemptId)||typeof b.cancellationSecret!=="string"||! /^[a-f0-9]{64}$/i.test(b.cancellationSecret)) return NextResponse.json({error:"Invalid request"},{status:400});
 const result=await supabaseRequest<boolean>("rpc/finalize_apple_payment",{method:"POST",body:JSON.stringify({p_attempt_id:b.paymentAttemptId,p_capability_hash:createHash("sha256").update(b.cancellationSecret).digest("hex")})});
 if(result!==true) return NextResponse.json({error:"Payment not finalized; reconciliation required"},{status:409});
 after(()=>sendVelorBookingConfirmation(b.paymentAttemptId));
 return NextResponse.json({success:true});
 } catch {return NextResponse.json({error:"Payment unconfirmed; do not pay again"},{status:502});}
}

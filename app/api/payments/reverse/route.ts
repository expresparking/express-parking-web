import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { supabaseRequest } from "../../../lib/supabase-rest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const origin = "https://www.expresparking.com";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Attempt = { id:string; payment_method:string; status:string; amount_cents:number; charge_id:string|null; charge_dispatched_at:string|null; charge_completed_at:string|null; cancellation_requested_at:string|null; cancellation_secret_hash:string; finalized_at:string|null; reversal_status:string; reversal_idempotency_key:string; reversal_id:string|null };
const json = (body:object,status=200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
const patch = (path:string,body:object) => supabaseRequest<Attempt[]>(path,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)});
const rpc = <T,>(name:string,body:object) => supabaseRequest<T>("rpc/"+name,{method:"POST",body:JSON.stringify(body)});

export async function POST(request:Request) {
 const token=process.env.CLOVER_IFRAME_PRIVATE_KEY;
 if(process.env.VERCEL_ENV!=="production" || process.env.CLOVER_IFRAME_LIVE_ENABLED!=="true" || process.env.CLOVER_REVERSAL_ENABLED!=="true" || process.env.CLOVER_MERCHANT_ID!=="EVPBC6T7AFCR1" || process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")!=="https://yhfypsgscynmgxlelvyf.supabase.co" || request.headers.get("origin")!==origin || new URL(request.url).origin!==origin || !token) return json({error:"Reversal unavailable"},503);
 let id:string|undefined, claimed=false, providerId:string|undefined;
 try {
  const body=await request.json();
  if(typeof body.paymentAttemptId!=="string" || !uuid.test(body.paymentAttemptId) || typeof body.cancellationSecret!=="string" || !/^[a-f0-9]{64}$/i.test(body.cancellationSecret)) return json({error:"Invalid request"},400);
  id=body.paymentAttemptId;
  const path="payment_attempts?id=eq."+id;
  const rows=await supabaseRequest<Attempt[]>(path+"&limit=1");
  const a=rows[0];
  if(!a || a.payment_method!=="apple" || !/^[a-f0-9]{64}$/.test(a.cancellation_secret_hash) || !timingSafeEqual(createHash("sha256").update(body.cancellationSecret).digest(),Buffer.from(a.cancellation_secret_hash,"hex"))) return json({error:"Attempt unavailable"},403);
  if(a.reversal_status==="succeeded") return json({success:true,reversalId:a.reversal_id});
  if(a.finalized_at) return json({error:"Payment already finalized"},409);
  if(a.reversal_status!=="none") return json({pending:true},202);
  if(!a.charge_dispatched_at) return json({error:"No charge dispatched"},409);
  if(!a.cancellation_requested_at){
   const dispatched=Date.parse(a.charge_dispatched_at);
   if(!Number.isFinite(dispatched)||Date.now()-dispatched>120000) return json({error:"Cancellation window expired"},409);
   await patch(path+"&finalized_at=is.null&cancellation_requested_at=is.null",{cancellation_requested_at:new Date().toISOString()});
  }
  const result=await rpc<Attempt[]>("claim_payment_reversal",{p_attempt_id:id});
  const p=result[0];
  if(!p) return json({pending:true},202);
  claimed=true;
  const response=await fetch("https://scl.clover.com/v1/refunds",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json","Idempotency-Key":p.reversal_idempotency_key,"User-Agent":"ExpressMobility/1.0"},body:JSON.stringify({charge:p.charge_id,amount:p.amount_cents}),signal:AbortSignal.timeout(20000),cache:"no-store"});
  const reversal=await response.json();
  if(!response.ok||reversal.status!=="succeeded"||typeof reversal.id!=="string"||!reversal.id||reversal.amount!==p.amount_cents) throw new Error("Reversal not confirmed");
  providerId=reversal.id;
  await rpc<void>("complete_payment_reversal",{p_attempt_id:id,p_reversal_id:providerId});
  return json({success:true,reversalId:providerId});
 } catch {
  if(id&&claimed) {
   try { await patch("payment_attempts?id=eq."+id+"&reversal_status=eq.processing",{reversal_status:"review_required",...(providerId?{reversal_id:providerId}:{})}); } catch { /* Leave locked for reconciliation. */ }
  }
  return json({error:"Reversal unconfirmed. Do not retry payment.",requiresReview:claimed},502);
 }
}

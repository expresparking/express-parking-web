import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseRequest } from "../../../lib/supabase-rest";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
type Attempt={id:string;status:string;amount_cents:number;charge_id:string|null;reversal_idempotency_key:string;reversal_status:string;finalized_at:string|null;cancellation_requested_at:string|null};
const rpc=<T,>(name:string,body:object)=>supabaseRequest<T>("rpc/"+name,{method:"POST",body:JSON.stringify(body)});
const patch=(path:string,body:object)=>supabaseRequest<Attempt[]>(path,{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(body)});
function authorized(request:Request){
 const actual=Buffer.from(request.headers.get("authorization")||"");
 return [process.env.CRON_SECRET,process.env.PARKING_SUPABASE_CRON_SECRET].some(secret=>{
  if(!secret||secret.length<32)return false;
  const expected=Buffer.from("Bearer "+secret);
  return expected.length===actual.length&&timingSafeEqual(expected,actual);
 });
}
export async function GET(request:Request){
 if(process.env.VERCEL_ENV!=="production"||process.env.CLOVER_MERCHANT_ID!=="EVPBC6T7AFCR1"||process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")!=="https://yhfypsgscynmgxlelvyf.supabase.co"||!authorized(request))return NextResponse.json({error:"Unavailable"},{status:403});
 const token=process.env.CLOVER_IFRAME_PRIVATE_KEY;
 if(new URL(request.url).searchParams.get("check")==="clover"){
  if(!token)return NextResponse.json({configured:false},{status:503});
  try{
   const response=await fetch("https://scl.clover.com/v1/charges?limit=1",{headers:{Authorization:"Bearer "+token,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(10000)});
   await response.body?.cancel();
   return NextResponse.json({configured:true,providerStatus:response.status,authenticated:response.ok});
  }catch{return NextResponse.json({configured:true,authenticated:false},{status:503});}
 }
 const live=Boolean(token&&process.env.CLOVER_IFRAME_LIVE_ENABLED==="true"&&process.env.CLOVER_REVERSAL_ENABLED==="true"&&process.env.CLOVER_RECONCILIATION_READY==="true");
 const stale=new Date(Date.now()-60_000).toISOString();
 try{
  // A confirmed charge without a wallet finalization is eligible only after the finalization window has expired.
  const candidates=await supabaseRequest<Attempt[]>("payment_attempts?payment_method=eq.apple&status=eq.succeeded&charge_id=not.is.null&charge_completed_at=not.is.null&finalized_at=is.null&reversal_status=eq.none&charge_dispatched_at=lt."+encodeURIComponent(stale)+"&order=charge_dispatched_at.asc&limit=2");
  let reversed=0,review=0,skipped=0;
  for(const a of candidates){
   if(!live)continue;
   if(!a.cancellation_requested_at)await patch("payment_attempts?id=eq."+a.id+"&finalized_at=is.null&cancellation_requested_at=is.null&reversal_status=eq.none",{cancellation_requested_at:new Date().toISOString()});
   const p=(await rpc<Attempt[]>("claim_payment_reversal",{p_attempt_id:a.id}))[0];
   if(!p){skipped++;continue;}
   let providerId:string|undefined;
   try{
    const response=await fetch("https://scl.clover.com/v1/refunds",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json","Idempotency-Key":p.reversal_idempotency_key,"User-Agent":"ExpressMobility/1.0"},body:JSON.stringify({charge:p.charge_id,amount:p.amount_cents}),signal:AbortSignal.timeout(10000),cache:"no-store"});
    const result=await response.json();
    if(!response.ok||result.status!=="succeeded"||typeof result.id!=="string"||!result.id||result.amount!==p.amount_cents)throw new Error("Unconfirmed");
    providerId=result.id;
    await rpc<void>("complete_payment_reversal",{p_attempt_id:p.id,p_reversal_id:providerId});reversed++;
   }catch{
    review++;try{await patch("payment_attempts?id=eq."+p.id+"&reversal_status=eq.processing",{reversal_status:"review_required",...(providerId?{reversal_id:providerId}:{})});}catch{/* preserve lock */}
   }
  }
  // Unknown or stuck charge/reversal outcomes are surfaced for operator review, never charged or refunded blindly.
  const alerts=await supabaseRequest<{id:string}[]>("payment_attempts?or=(status.eq.unknown,and(status.eq.processing,charge_dispatched_at.lt."+encodeURIComponent(stale)+"),reversal_status.eq.review_required,and(reversal_status.eq.processing,reversal_started_at.lt."+encodeURIComponent(stale)+"))&select=id&limit=20");
  if(alerts.length||review)console.error("Payment reconciliation requires review",{count:alerts.length,review});
  return NextResponse.json({dryRun:!live,candidates:candidates.length,reversed,skipped,review,alerts:alerts.length});
 }catch{return NextResponse.json({error:"Reconciliation unavailable"},{status:503});}
}

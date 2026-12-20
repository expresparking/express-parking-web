import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { hasParkingDatabase, supabaseRequest } from "./supabase-rest";
import { isMonthlyLocation, localToday, monthlyBillingQuote, type MonthlyLocation } from "./monthly-parking";

export type MonthlyPayRow = {id:string;reference:string;location:MonthlyLocation;monthly_cents:number;approved_start:string|null;status:string;monthly_payment_state:"not_started"|"charging"|"paid"|"review";monthly_paid_at:string|null;monthly_clover_payment_id:string|null};
export const monthlyTokenHash=(token:string)=>createHash("sha256").update(token).digest("hex");
export const newMonthlyToken=()=>randomBytes(32).toString("hex");
export function monthlyPaymentEnabled(){
 return process.env.VERCEL_ENV==="production" && process.env.MONTHLY_IFRAME_LIVE_ENABLED==="true" && process.env.NEXT_PUBLIC_CLOVER_IFRAME_ENABLED==="true" && !!process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY && process.env.CLOVER_IFRAME_LIVE_ENABLED==="true" && process.env.CLOVER_REVERSAL_ENABLED==="true" && process.env.CLOVER_RECONCILIATION_READY==="true" && process.env.CLOVER_FRAUD_READY==="true" && !!process.env.PARKING_SUPABASE_CRON_SECRET && process.env.CLOVER_MERCHANT_ID==="EVPBC6T7AFCR1" && !!process.env.CLOVER_IFRAME_PRIVATE_KEY && process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")==="https://yhfypsgscynmgxlelvyf.supabase.co" && hasParkingDatabase();
}
export async function approvedMonthlyPayment(token:string){
 if(!/^[a-f0-9]{64}$/.test(token))return null;
 const rows=await supabaseRequest<MonthlyPayRow[]>("monthly_parking_applications?payment_token_hash=eq."+monthlyTokenHash(token)+"&status=eq.payment_requested&select=id,reference,location,monthly_cents,approved_start,status,monthly_payment_state,monthly_paid_at,monthly_clover_payment_id&limit=1");
 const row=rows[0];
 if(!row||!isMonthlyLocation(row.location)||!row.approved_start)return null;
 const quote=monthlyBillingQuote(row.location,row.approved_start);
 if(!quote||quote.monthlyCents!==row.monthly_cents)return null;
 return {row,quote,expired:localToday()>quote.periodEnd};
}

"use client";
import { useState } from "react";
import CloverPayment from "../../../components/CloverPayment";

export default function MonthlyCheckout({token,amountCents,publicKey}:{token:string;amountCents:number;publicKey:string}){
 const [success,setSuccess]=useState(false);
 if(success)return <section role="status" className="self-pay-notice"><h2>Payment received</h2><p>Express will verify your payment and confirm your monthly parking permit. No automatic renewal has been authorized.</p></section>;
 return <CloverPayment publicKey={publicKey} merchantId="EVPBC6T7AFCR1" environment="production" amountCents={amountCents} allowApple={false}
 charge={async(source,method)=>{
   if(method==="apple")throw new Error("Method unavailable");
   const attemptId=crypto.randomUUID();
   const cancellationSecret=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
   const res=await fetch("/api/payments/charge",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({division:"monthly",monthlyToken:token,token:source,paymentMethod:method,expectedAmountCents:amountCents,attemptId,cancellationSecret})});
   const result=await res.json();
   if(!res.ok||result.status!=="succeeded"||result.amountCents!==amountCents)throw new Error("Payment unconfirmed");
 }}
 cancelApple={async()=>{throw new Error("Apple Pay is not available for monthly parking");}}
 finalizeApple={async()=>{throw new Error("Apple Pay is not available for monthly parking");}}
 onSuccess={()=>setSuccess(true)}/>;
}

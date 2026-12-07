import { createHmac, timingSafeEqual } from "node:crypto";
export const PILOT_COOKIE = "express_payment_pilot";
export function issuePilot(): string {
 const secret=process.env.CLOVER_APPLE_DIAGNOSTIC_PASSCODE;
 if (!secret || process.env.CLOVER_PAYMENT_PILOT_ENABLED !== "true") return "";
 const expiry=String(Date.now()+30*60_000);
 return expiry+"."+createHmac("sha256",secret).update("payment-pilot:"+expiry).digest("hex");
}
export function validPilot(value:string|undefined):boolean {
 const secret=process.env.CLOVER_APPLE_DIAGNOSTIC_PASSCODE;
 if(!secret||process.env.CLOVER_PAYMENT_PILOT_ENABLED!=="true"||!value)return false;
 const [expiry,mac]=value.split(".");
 if(!/^\d{13}$/.test(expiry)||!mac||!/^ [a-f0-9]{64}$/.test(" "+mac)||Number(expiry)<=Date.now()||Number(expiry)>Date.now()+30*60_000)return false;
 const expected=createHmac("sha256",secret).update("payment-pilot:"+expiry).digest("hex");
 return timingSafeEqual(Buffer.from(mac),Buffer.from(expected));
}

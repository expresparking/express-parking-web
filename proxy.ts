import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
export function proxy(req:NextRequest){
 const secret=process.env.VELOR_STAFF_PASSWORD;
 const digest=(v:string)=>createHash("sha256").update(v).digest();
 const actual=req.headers.get("authorization")||"";
 if(!secret||secret.length<20){console.warn("Velor staff configuration unavailable",{configured:Boolean(secret),meetsMinimumLength:Boolean(secret&&secret.length>=20)});return new NextResponse("Staff access not configured",{status:503,headers:{"Cache-Control":"no-store"}});}
 if(!timingSafeEqual(digest(actual),digest("Basic "+Buffer.from("velor:"+secret).toString("base64"))))return new NextResponse("Staff login required",{status:401,headers:{"WWW-Authenticate":'Basic realm="Velor Staff", charset="UTF-8"',"Cache-Control":"no-store"}});
 const response=NextResponse.next();response.headers.set("Cache-Control","private, no-store");response.headers.set("X-Robots-Tag","noindex, nofollow");return response;
}
export const config={matcher:["/admin/velor/:path*"]};

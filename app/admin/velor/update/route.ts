import { NextRequest, NextResponse } from "next/server";
import { createHash,timingSafeEqual } from "node:crypto";
import { supabaseRequest } from "../../../lib/supabase-rest";
import { sendVelorCompletion, sendVelorManualSms } from "../../../lib/velor-sms";
export const runtime="nodejs";
export async function POST(req:NextRequest){
 const secret=process.env.VELOR_STAFF_PASSWORD;
 const hash=(v:string)=>createHash("sha256").update(v).digest();
 if(!secret||secret.length<20||!timingSafeEqual(hash(req.headers.get("authorization")||""),hash("Basic "+Buffer.from("velor:"+secret).toString("base64"))))return new NextResponse("Unauthorized",{status:401});
 if(req.headers.get("origin")!=="https://www.expresparking.com"||process.env.VERCEL_ENV!=="production")return new NextResponse("Forbidden",{status:403});
 const f=await req.formData();const id=String(f.get("id")||"");const action=String(f.get("action")||"");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return new NextResponse("Invalid booking",{status:400});
 if(action==="completion_sms"){if(f.get("confirm")!=="yes")return new NextResponse("Confirm before sending.",{status:400});await sendVelorCompletion(id);return NextResponse.redirect("https://www.expresparking.com/admin/velor",303);}
 if(action==="sms"){const kind=String(f.get("kind")||"");if(f.get("confirm")!=="yes"||!["reminder","access","underway"].includes(kind))return new NextResponse("Confirm the message before sending.",{status:400});const result=await sendVelorManualSms(id,kind);return NextResponse.redirect("https://www.expresparking.com/admin/velor?sms="+result,303);}
 let filter="id=eq."+id+"&status=eq.paid&paid_at=not.is.null&clover_payment_id=not.is.null";let patch:Record<string,string>={};
 if(action==="assign"){const employee=String(f.get("employee")||"").trim(),space=String(f.get("space")||"").trim();if(!employee||employee.length>80||!space||space.length>40||/^(NOT PARKED)$/i.test(space))return new NextResponse("Enter employee and actual parking space",{status:400});filter+="&service_status=eq.scheduled";patch={assigned_employee:employee,space_number:space};}
 else {const transitions:Record<string,[string,string,string]>={start:["scheduled","in_progress","service_started_at"],check:["in_progress","quality_checked","quality_checked_at"],complete:["quality_checked","completed","service_completed_at"]};const t=Object.hasOwn(transitions,action)?transitions[action]:undefined;if(!t)return new NextResponse("Invalid action",{status:400});filter+="&service_status=eq."+t[0]+"&assigned_employee=not.is.null&space_number=neq.NOT%20PARKED";patch={service_status:t[1],[t[2]]:new Date().toISOString()};}
 try{const rows=await supabaseRequest<{id:string}[]>("velor_bookings?"+filter+"&select=id",{method:"PATCH",headers:{Prefer:"return=representation"},body:JSON.stringify(patch)});if(rows.length!==1)return new NextResponse("Booking changed or not eligible. Return to dashboard and refresh.",{status:409});}catch{return new NextResponse("Update failed. Refresh dashboard before retrying.",{status:503});}
 if(action==="complete")await sendVelorCompletion(id);
 return NextResponse.redirect("https://www.expresparking.com/admin/velor",303);
}
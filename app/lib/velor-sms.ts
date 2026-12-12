import { supabaseRequest } from "./supabase-rest";
import { sendSms, SmsRequestError } from "./notifications";

type Booking = {phone:string;service_name:string;service_date:string;window_label:string;amount_cents:number;booking_id:string};

/** Only a finalized, paid, opted-in booking can claim one confirmation. */
export async function sendVelorBookingConfirmation(id:string):Promise<void>{
  if(process.env.VERCEL_ENV!=="production" || process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")!=="https://yhfypsgscynmgxlelvyf.supabase.co") return;
  try {
    const rows=await supabaseRequest<Booking[]>("rpc/claim_velor_booking_sms",{method:"POST",body:JSON.stringify({p_id:id})});
    if(rows.length!==1)return;
    const b=rows[0];
    const date=new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(b.service_date+"T12:00:00Z"));
    const sid=await sendSms({phone:b.phone,message:"Express Parking & Mobility - Velor Car Care: Booking confirmed. "+b.service_name+", "+date+", "+b.window_label+". Grant Garage, 96 Orange St, New Haven. Paid $"+(b.amount_cents/100).toFixed(2)+". Ref: "+b.booking_id+". Parking separate. Thank you for choosing Velor and helping conserve water. Reply STOP to opt out."});
    await supabaseRequest("velor_bookings?id=eq."+id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({confirmation_sms_sent_at:new Date().toISOString(),confirmation_sms_sid:sid})});
  } catch(error){
    // Never fail payment or automatically retry an uncertain provider request.
    console.error("Velor booking SMS not confirmed",{providerCode:error instanceof SmsRequestError?error.providerCode:null});
  }
}

/** Claim once, after completed quality inspection, with current SMS consent. */
export async function sendVelorCompletion(id:string):Promise<void>{
 if(process.env.VERCEL_ENV!=="production" || process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")!=="https://yhfypsgscynmgxlelvyf.supabase.co")return;
 try{
 const rows=await supabaseRequest<Booking[]>("rpc/claim_velor_completion_sms",{method:"POST",body:JSON.stringify({p_id:id})});
 if(rows.length!==1)return;
 const sid=await sendSms({phone:rows[0].phone,message:"Express Parking & Mobility - VELOR: Your vehicle is ready! Your car care service is complete and has passed our quality inspection. Thank you for choosing Velor and helping conserve water. A cleaner car. A greener tomorrow. Reply STOP to opt out."});
 await supabaseRequest("velor_bookings?id=eq."+id,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({completion_sms_sent_at:new Date().toISOString(),completion_sms_sid:sid})});
 }catch(error){console.error("Velor completion SMS not confirmed",{providerCode:error instanceof SmsRequestError?error.providerCode:null});}
}

export async function sendVelorManualSms(id:string,kind:string):Promise<"accepted"|"not_eligible"|"unconfirmed">{
 if(process.env.VERCEL_ENV!=="production" || process.env.SUPABASE_URL?.trim().replace(/\/+$/,"").replace(/\/rest\/v1$/i,"")!=="https://yhfypsgscynmgxlelvyf.supabase.co")return "not_eligible";
 if(!["reminder","access","underway"].includes(kind))return "not_eligible";
 try{
 const rows=await supabaseRequest<Booking[]>("rpc/claim_velor_manual_sms",{method:"POST",body:JSON.stringify({p_id:id,p_kind:kind})});
 if(rows.length!==1)return "not_eligible";
 const b=rows[0];
 const message=kind==="reminder"?"Appointment reminder: "+b.service_date+", "+b.window_label+". Please ensure your vehicle is available.":kind==="access"?"Please contact our team to coordinate access to your vehicle for your appointment.":"Your vehicle care service is underway.";
 const sid=await sendSms({phone:b.phone,message:"Express Parking & Mobility - VELOR: "+message+" Thank you for choosing Velor and helping conserve water. Reply STOP to opt out."});
 await supabaseRequest("velor_manual_sms?booking_id=eq."+id+"&kind=eq."+kind,{method:"PATCH",headers:{Prefer:"return=minimal"},body:JSON.stringify({sent_at:new Date().toISOString(),provider_sid:sid})});
 return "accepted";
 }catch(error){console.error("Velor manual SMS unconfirmed",{providerCode:error instanceof SmsRequestError?error.providerCode:null});return "unconfirmed";}
}

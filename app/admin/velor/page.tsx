import { headers } from "next/headers";
import { timingSafeEqual, createHash } from "node:crypto";
import { supabaseRequest } from "../../lib/supabase-rest";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
type Booking = {id:string;service_date:string;window_label:string;service_name:string;plate:string;state:string;space_number:string;first_name:string;last_name:string;phone:string;email:string;vehicle_details:string;access_arrangement:string;expected_departure:string;booking_notes:string;status:string;amount_cents:number;confirmation_sms_claimed_at:string|null;confirmation_sms_sent_at:string|null;paid_at:string|null;clover_payment_id:string|null};
export default async function VelorAdmin(){
 const h=await headers();
 const secret=process.env.VELOR_STAFF_PASSWORD;
 const auth=h.get("authorization")||"";
 const digest=(v:string)=>createHash("sha256").update(v).digest();
 const allowed=Boolean(secret && secret.length>=20 && auth.startsWith("Basic ") && timingSafeEqual(digest(auth),digest("Basic "+Buffer.from("velor:"+secret).toString("base64"))));
 if(!allowed)return <main style={{padding:40}}><h1>Velor staff access</h1><p>Private dashboard. Staff authentication is required.</p></main>;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 let bookings:Booking[];
 try {bookings=await supabaseRequest<Booking[]>("velor_bookings?select=id,service_date,window_label,service_name,plate,state,space_number,first_name,last_name,phone,email,vehicle_details,access_arrangement,expected_departure,booking_notes,status,amount_cents,paid_at,clover_payment_id,confirmation_sms_claimed_at,confirmation_sms_sent_at&service_date=gte."+today+"&order=service_date.asc,starts_at.asc&limit=200");} catch {return <main style={{padding:40}}>Booking database unavailable. Contact your administrator.</main>;}
 const paid=(b:Booking)=>Boolean(b.paid_at&&b.clover_payment_id);
 const daily=bookings.filter(b=>b.service_date===today);
 return <main style={{padding:"110px 24px 40px",background:"#f4f7f5",color:"#123c30",minHeight:"100vh"}}><div style={{maxWidth:1200,margin:"auto"}}><header style={{background:"#123c30",color:"white",padding:24,borderRadius:12}}><strong>VELOR</strong><h1>Customer booking dashboard</h1><p>Grant Garage · Staff only · {today}</p></header><section style={{display:"flex",gap:16,flexWrap:"wrap",margin:"24px 0"}}>{[["Today",daily.length],["Paid today",daily.filter(paid).length],["In progress",daily.filter(b=>b.status==="in_progress").length],["Completed",daily.filter(b=>b.status==="completed").length]].map(([label,value])=><div key={label} style={{background:"white",padding:20,borderRadius:10,flex:1}}><div>{label}</div><strong style={{fontSize:30}}>{value}</strong></div>)}</section><h2>Today and upcoming bookings</h2><p>Read-only · refresh for latest records · up to 200 bookings</p>{!bookings.length&&<p>No bookings found.</p>}{bookings.map(b=><article key={b.id} style={{background:"white",padding:20,marginBottom:12,borderRadius:12}}><h3>{b.service_date} · {b.window_label} · {b.service_name}</h3><p><strong>{b.state} {b.plate}</strong> · Space {b.space_number} · {b.vehicle_details}</p><p>{[b.first_name,b.last_name].filter(Boolean).join(" ")||"Name not provided"} · {b.phone} · {b.email}</p><p>Payment: {paid(b)?"Recorded paid":"Not verified"} · ${(b.amount_cents/100).toFixed(2)} · Status: {b.status}</p><p>Departure: {b.expected_departure?new Date(b.expected_departure).toLocaleString("en-US",{timeZone:"America/New_York"}):"Not provided"} · Access: {b.access_arrangement}</p><p><strong>Velor SMS confirmation:</strong> {b.confirmation_sms_sent_at ? 'Sent to provider' : b.confirmation_sms_claimed_at ? 'Attempted — delivery unconfirmed' : 'Not sent'}</p><p>{b.booking_notes}</p></article>)}</div></main>;
}

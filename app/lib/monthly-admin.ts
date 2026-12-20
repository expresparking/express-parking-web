import "server-only";
export type MonthlyApplicationRow={id:string;reference:string;location:"grant-garage"|"11-orange";monthly_cents:number;requested_start:string;approved_start:string|null;name:string;email:string;phone:string;plate:string;plate_state:string;make:string;model:string;color:string;billing_preference:"manual"|"automatic";status:"pending"|"sending"|"payment_requested"|"delivery_review"|"waitlisted";created_at:string;approval_sent_at:string|null;monthly_payment_state?:"not_started"|"charging"|"paid"|"review";monthly_paid_at?:string|null;monthly_clover_payment_id?:string|null};
export function validCloverLink(value:string):boolean{
  try {const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="clover.com"||u.hostname.endsWith(".clover.com"))&&!/(sandbox|dev|test)/i.test(u.hostname)&&u.pathname!=="/";}catch{return false;}
}

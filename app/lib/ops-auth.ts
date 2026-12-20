import { createHash, timingSafeEqual } from "node:crypto";
export type StaffRole = "manager" | "velor";
export function staffRole(auth: string | null): StaffRole | null {
  const hash=(value:string)=>createHash("sha256").update(value).digest();
  const matches=(name:string,secret:string|undefined)=>Boolean(secret && secret.length>=20 && timingSafeEqual(hash(auth||""),hash("Basic "+Buffer.from(name+":"+secret).toString("base64"))));
  if(matches("manager",process.env.EXPRESS_MANAGER_PASSWORD)) return "manager";
  if(matches("velor",process.env.VELOR_STAFF_PASSWORD)) return "velor";
  return null;
}

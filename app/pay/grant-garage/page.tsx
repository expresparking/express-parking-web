import type { Metadata } from "next";
import { cookies } from "next/headers";
import { validPilot, PILOT_COOKIE } from "../../lib/payment-pilot";
import { SelfPayForm } from "./self-pay-form";

export const metadata: Metadata = {
  title: "Pay for Parking | Grant Garage",
  description: "Pay for parking at Grant Garage, 96 Orange Street, New Haven.",
};

export default async function GrantGaragePayPage() {
  const pilot=validPilot((await cookies()).get(PILOT_COOKIE)?.value);
  return <SelfPayForm pilot={pilot} />;
}


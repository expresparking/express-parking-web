import type { Metadata } from "next";
import Link from "next/link";
import { isMonthlyLocation } from "../lib/monthly-parking";
import MonthlyApplication from "./monthly-application";
import "./monthly.css";

export const metadata: Metadata = {
  title: "Monthly Parking in Downtown New Haven",
  description: "Apply for monthly parking at Grant Garage, 96 Orange Street, or the 11 Orange Street surface lot in downtown New Haven. Rates from $100 per month.",
};

export default async function MonthlyParkingPage({ searchParams }: { searchParams: Promise<{ location?: string }> }) {
  const { location } = await searchParams;
  return <main className="monthly-page">
    <section className="monthly-hero"><div className="shell">
      <Link href="/find-parking" className="monthly-back">← Find parking</Link>
      <span className="eyebrow light"><span className="eyebrow-line" /> EXPRESS PARKING &amp; MOBILITY</span>
      <h1>Monthly parking in<br /> downtown New Haven.</h1>
      <p>Choose a location and submit your application. Our team will confirm availability before you pay.</p>
    </div></section>
    <MonthlyApplication initialLocation={isMonthlyLocation(location) ? location : "grant-garage"} />
  </main>;
}

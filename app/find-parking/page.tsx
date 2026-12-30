import type { Metadata } from "next";
import Link from "next/link";
import { ArrowIcon } from "../ui";
import ParkingLocations from "./parking-locations";
import "./find-parking.css";

export const metadata: Metadata = {
  title: "Downtown New Haven Parking on Orange Street",
  description: "Find hourly, daily and monthly parking in downtown New Haven near the IRS, Social Security, City Hall, the courts and State Street Station.",
};

export default function FindParkingPage() {
  return <main className="find-parking-page">
    <div className="shell find-directory">
      <h1>Downtown New Haven Parking</h1>
      <ParkingLocations />
      <section className="find-nearby" aria-labelledby="nearby-parking">
        <h2 id="nearby-parking">Parking near City Hall, the courts and State Street Station</h2>
        <p><strong>IRS and Social Security offices:</strong> For an appointment at 150 Court Street, park by the hour at Grant Garage, 96 Orange Street.</p>
        <p><strong>New Haven City Hall and the courts:</strong> Both Orange Street locations are near City Hall, New Haven Superior Court and the federal courthouse on Church Street.</p>
        <p><strong>Royal Vision Associates:</strong> Visiting 815 Chapel Street? Park nearby at Grant Garage, 96 Orange Street.</p>
        <p><strong>New Haven State Street train station:</strong> Grant Garage at 96 Orange Street is closer to the station than the 11 Orange Street lot. Train riders can park all day for <strong>$15</strong>. Pay the attendant, not online, and exit by <strong>8 PM</strong>.</p>
      </section>
    </div>

    <section id="coach-parking" className="section shell coach-parking-section">
      <div className="coach-parking-card">
        <span className="coach-kicker">96 ORANGE STREET / NEW HAVEN</span>
        <h2>Tour &amp; coach buses.<br />Park overnight. Refresh for the road.</h2>
        
        <div className="coach-service-grid">
          <article><h3>Overnight Parking</h3></article>
          <article><h3>Interior Cleaning</h3></article>
          <article><h3>Exterior Cleaning</h3></article>
        </div>
        <p className="coach-note">Advance reservation and vehicle clearance confirmation required.</p><details><summary>Learn more</summary><p>Provide bus count, dimensions including roof equipment, arrival/departure times and cleaning needs. Parking and cleaning are quoted after assessment.</p></details>
        <div className="button-row"><Link className="coach-button" href="/contact">Reserve Bus Parking &amp; Cleaning <ArrowIcon /></Link></div>
      </div>
    </section>

    <section className="parking-note"><div className="shell"><div><span className="eyebrow light"><span className="eyebrow-line" />Before you park</span><h2>Rates and access made clear.</h2></div><div><p>Posted facility signs and on-site instructions govern parking. Rates and operating hours may change for holidays, special events, or operational needs.</p><Link className="button button-light" href="/contact">Contact Express <ArrowIcon /></Link></div></div></section>
  </main>;
}

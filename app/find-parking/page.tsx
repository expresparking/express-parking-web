import type { Metadata } from "next";
import Link from "next/link";
import { ArrowIcon, CheckIcon } from "../ui";

export const metadata: Metadata = {
  title: "Downtown New Haven Parking on Orange Street",
  description: "Find hourly, daily and monthly parking in downtown New Haven near the IRS, Social Security, City Hall, the courts and State Street Station.",
};

export default function FindParkingPage() {
  return <main>
    <section className="find-hero">
      <div className="shell find-hero-grid">
        <div>
          <span className="eyebrow light"><span className="eyebrow-line" />Orange Street · New Haven, CT</span>
          <h1>Downtown New Haven Parking</h1>
          <p>Compare rates and get directions to Grant Garage at 96 Orange Street or the surface lot at 11 Orange Street.</p>
        </div>
      </div>
    </section>

    <section className="section shell location-list">
      <article className="location-card location-featured">
        <div className="location-gallery"><img src="/images/96-orange-exterior.jpeg" alt="Street entrance to the 96 Orange Street parking garage" /><img src="/images/96-orange-interior.jpeg" alt="Interior driving area of the 96 Orange Street parking garage" /></div>
        <div className="location-content"><div className="location-kicker"><span>GARAGE</span><small>96 Orange Street</small></div><h2>Grant Garage</h2><p>96 Orange Street, New Haven, CT 06510</p><div className="location-facts"><span><CheckIcon />Covered parking</span><span><CheckIcon />Hourly, daily &amp; monthly</span><span><CheckIcon />Evening &amp; overnight</span></div><div className="rate-grid"><div><small>HOURLY</small><strong>$5</strong><span>per hour</span></div><div><small>2 HOURS</small><strong>$10</strong><span>hourly parking</span></div><div><small>3 HOURS</small><strong>$15</strong><span>hourly parking</span></div><div><small>DAILY MAX</small><strong>$20</strong><span>until 5 PM</span></div><div><small>EVENING</small><strong>$10</strong><span>flat rate</span></div><div><small>OVERNIGHT</small><strong>$20</strong><span>exit by 9 AM</span></div></div><p className="rate-note"><strong>Monthly parking: $175/month</strong> · Tax included · Subject to availability.</p><div className="hours-box"><strong>Operating hours</strong><span>Monday–Thursday: 6:00 AM–9:00 PM</span><span>Friday–Saturday: 6:00 AM–10:00 PM</span><span>Sunday: Closed</span></div><div className="button-row"><Link className="button button-primary" href="/pay/grant-garage">Pay &amp; start parking <ArrowIcon /></Link><Link className="button button-quiet" href="/monthly-parking?location=grant-garage">Apply for monthly parking</Link><a className="button button-quiet" href="https://www.google.com/maps/search/?api=1&query=96+Orange+Street+New+Haven+CT+06510" target="_blank" rel="noreferrer">Get directions</a></div></div>
      </article>

      <article className="location-card surface-card"><div className="surface-visual"><span>EXPRESS PARKING</span><strong>11</strong><small>ORANGE STREET</small><i>P</i></div><div className="location-content"><div className="location-kicker"><span>SURFACE LOT</span><small>11 Orange Street</small></div><h2>11 Orange Street Surface Lot</h2><p>11 Orange Street, New Haven, CT</p><div className="location-facts"><span><CheckIcon />Open surface lot</span><span><CheckIcon />Daily parking</span><span><CheckIcon />Monthly parking</span></div><div className="rate-grid rate-grid-two"><div><small>DAILY</small><strong>$10</strong><span>per day</span></div><div><small>MONTHLY</small><strong>$100</strong><span>per month</span></div></div><p className="rate-note">Monthly rate includes tax and is subject to availability and approval.</p><div className="button-row"><Link className="button button-primary" href="/monthly-parking?location=11-orange">Apply for monthly parking <ArrowIcon /></Link><a className="button button-quiet" href="https://www.google.com/maps/search/?api=1&query=11+Orange+Street+New+Haven+CT" target="_blank" rel="noreferrer">Get directions</a></div></div></article>
      <section className="location-content" aria-labelledby="nearby-parking" style={{ display: "grid", gap: "12px", paddingBlock: 0 }}>
        <h2 id="nearby-parking" style={{ marginTop: 0 }}>Parking near City Hall, the courts and State Street Station</h2>
        <p><strong>IRS and Social Security offices:</strong> For an appointment at 150 Court Street, park by the hour at Grant Garage, 96 Orange Street.</p>
        <p><strong>New Haven City Hall and the courts:</strong> Both Orange Street locations are near City Hall, New Haven Superior Court and the federal courthouse on Church Street. For jury duty, follow the parking instructions on your summons.</p>
        <p><strong>New Haven State Street train station:</strong> For a day trip, the 11 Orange Street lot offers daily parking. Check the posted hours before leaving your car.</p>
      </section>
    </section>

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

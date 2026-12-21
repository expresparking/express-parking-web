import type { Metadata } from "next";
import Link from "next/link";
import { ArrowIcon, CheckIcon } from "../ui";

export const metadata: Metadata = {
  title: "Parking Management Services in Connecticut",
  description: "Commercial garage, healthcare, hospitality, residential, university, municipal, event, and mixed-use parking operations from Express Parking & Mobility.",
};

const sectors = [
  ["01", "Class A Office", "High-capacity garage operations, tenant commuter programs, and executive monthly passes.", "office"],
  ["02", "Commercial & Mixed-Use", "Transient rate management, mobile pay setups, and customer validation workflows.", "mixed-use"],
  ["03", "Healthcare & Clinics", "Dedicated parking solutions serving clinic patients, employees, and daily visitors.", "healthcare"],
  ["04", "Hospitality & Valet", "Professional front-door greeting, uniformed attendants, and special event coordination.", "hospitality"],
  ["05", "Residential & Condos", "Resident permit tracking, visitor access enforcement, and controlled keycard entry programs.", "residential"],
  ["06", "Universities & Education", "Campus perimeter management, event traffic direction, and student permit oversight.", "university"],
  ["07", "Municipal & District", "Transparent accounting, city lot management, district compliance, and public access.", "municipal"],
  ["08", "Events & Venues", "High-volume arrival management, staff direction, and rapid payment processing.", "events"],
];

const capabilities = [
  "Garage and surface-lot operations",
  "Daily, monthly, and permit parking",
  "Payment and access systems",
  "Validation and tenant programs",
  "Valet and guest-arrival operations",
  "Revenue reconciliation and reporting",
];

export default function ParkingLandingPage() {
  return <main className="parking-management-page">
    <section className="parking-landing-hero refined-parking-hero">
      <div className="shell parking-landing-grid refined-parking-hero-grid">
        <div className="refined-parking-hero-copy">
          <span className="parking-hero-kicker">Parking Management &amp; Services</span>
          <h1>Parking operations built around the property.</h1>
          <p>Express Parking manages commercial garages, surface lots, daily and monthly parking, valet operations, payment systems, and vehicle access with direct local accountability.</p>
          <div className="button-row refined-hero-actions">
            <Link className="button button-primary" href="/contact">Partner with Express <ArrowIcon /></Link>
            <Link className="button button-quiet" href="/find-parking">Find Parking Locations <ArrowIcon /></Link>
          </div>
        </div>
        <div className="management-self-pay-photo"><img src="/images/garage-pay-station.webp" alt="Illustrative modern parking garage with a self-pay station at the entrance" width={1086} height={1448} fetchPriority="high" /></div>
      </div>
    </section>

    <section className="section parking-sector-section" id="sectors">
      <div className="shell">
        <div className="parking-sector-heading">
          <span className="parking-sector-kicker">Target Sectors</span>
          <h2>Parking expertise across the sectors we serve.</h2>
        </div>
        <div className="parking-sector-grid">
          {sectors.map(([number,title,copy,image]) => <article className="parking-sector-card parking-sector-card-with-photo" key={title}><img className="parking-sector-photo" src={`/images/sector-${image}.webp`} alt={`Illustrative ${title.toLowerCase()} parking environment`} width={1536} height={1024} loading="lazy" decoding="async" /><div className="parking-sector-card-copy"><span className="parking-sector-number">{number}</span><h3>{title}</h3><p>{copy}</p></div></article>)}
        </div>
      </div>
    </section>

    <section className="section shell parking-intro" id="capabilities">
      <div><span className="eyebrow"><span className="eyebrow-line" />Operating Scope</span><h2>One parking operator.<br /><em>Multiple property environments.</em></h2></div>
      <div><p>From a downtown garage to a healthcare campus, residential property, hotel, office building, or event venue, the operating fundamentals remain clear: control access, serve the parker, protect revenue, and report the operation.</p><div className="parking-capabilities">{capabilities.map(item => <span key={item}><CheckIcon />{item}</span>)}</div></div>
    </section>

    <section className="section shell" id="parking-technology">
      <div style={{ background: "#17212B", color: "#FFFFFF", padding: "clamp(24px, 5vw, 56px)", borderRadius: 18, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 32 }}>
        <div style={{ flex: "1 1 300px", minWidth: 0 }}>
          <p style={{ color: "#F47A21", fontWeight: 700, letterSpacing: "0.04em", margin: "0 0 12px" }}>PARKING TECHNOLOGY</p>
          <h2 style={{ color: "#FFFFFF", margin: "0 0 12px" }}>Local expertise. Modern parking technology.</h2>
          <p style={{ color: "#E2E8F0", margin: "0 0 20px" }}>ExpressPark GO brings branded, app-free QR parking payments into our managed parking experience. We combine convenient payment options with local operational oversight.</p>
          <ul style={{ color: "#FFFFFF", paddingLeft: 22, lineHeight: 1.9, margin: "0 0 24px" }}>
            <li>Scan-to-pay parking and digital wallets</li>
            <li>License plate-based parking sessions</li>
            <li>Remote extensions and expiration reminders</li>
          </ul>
          <Link className="button button-primary" href="/contact">Partner with Express <ArrowIcon /></Link>
        </div>
        <div style={{ flex: "1 1 240px", minWidth: 0, maxWidth: 340, borderRadius: 14, overflow: "hidden", border: "2px solid #F47A21", textAlign: "center", marginInline: "auto" }}>
          <div style={{ padding: "18px 12px", fontSize: 26, fontWeight: 750 }}>ExpressPark <span style={{ color: "#F47A21" }}>GO</span></div>
          <div style={{ background: "#F47A21", color: "#17212B", padding: 14, fontSize: 22, fontWeight: 750 }}>PAY TO PARK</div>
          <div style={{ background: "#FFFFFF", color: "#17212B", padding: "32px 12px", fontSize: 22, fontWeight: 700 }}>Park. Scan. Pay.<p style={{ fontSize: 15, fontWeight: 400, margin: "12px 0 0" }}>No app required</p></div>
          <div style={{ padding: 14, fontSize: 12, color: "#FFFFFF" }}>Powered by Express Parking &amp; Mobility</div>
        </div>
      </div>
    </section>

    <section className="section shell parking-local-proof" id="locations">
      <div className="parking-local-copy"><span className="eyebrow"><span className="eyebrow-line" />Express in Operation</span><h2>Local experience, not a remote operating model.</h2><p>Express Parking has operated in Connecticut since 2004. Our approach combines hands-on local accountability with the operating controls property owners expect from a professional parking manager.</p><div className="parking-local-facts"><span><b>20+</b> Years operating</span><span><b>CT</b> Local accountability</span><span><b>96</b> Orange Street</span></div><Link className="button button-quiet" href="/find-parking">View operating locations <ArrowIcon /></Link></div>
    </section>
  </main>;
}

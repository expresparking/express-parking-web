import type { Metadata } from "next";
import Link from "next/link";
import { ArrowIcon, CheckIcon } from "../ui";
import { InquiryForm } from "../components/InquiryForm";

export const metadata: Metadata = {
  title: "Parking Management Services in Connecticut",
  description: "Connecticut parking management and revenue-sharing partnerships for property owners with unused parking spaces. Local garage and lot operations from Express Parking & Mobility.",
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
          <h1>Your property. Our parking expertise.</h1>
          <p>Garages, lots, valet and payment systems. Managed locally.</p>
          <div className="button-row refined-hero-actions">
            <Link className="button button-primary" href="/contact">Partner with Express <ArrowIcon /></Link>
            <Link className="button button-quiet" href="/find-parking">Find Parking Locations <ArrowIcon /></Link>
          </div>
        </div>
        <div className="management-self-pay-photo"><img src="/images/garage-pay-station.webp" alt="Illustrative modern parking garage with a self-pay station at the entrance" width={1086} height={1448} fetchPriority="high" /></div>
      </div>
    </section>

    <section className="section shell" id="revenue-partnership" aria-labelledby="revenue-title">
      <div style={{background:"#17212B",borderRadius:16,padding:"clamp(24px, 5vw, 64px)",color:"#fff",display:"grid",gap:22}}>
        <div style={{display:"grid",gap:4}}>
          <strong style={{fontSize:"clamp(24px, 3vw, 36px)",lineHeight:1.15,color:"#fff"}}>ExpressPark <span style={{color:"#F47A21"}}>GO Partner</span></strong>
          <span style={{fontSize:15,color:"#fff"}}>Parking Revenue Partnership Program</span>
        </div>
        <span style={{color:"#fff",fontSize:13,fontWeight:700,letterSpacing:".08em"}}>FOR PROPERTY OWNERS &amp; PROPERTY MANAGERS</span>
        <h2 id="revenue-title" style={{fontSize:"clamp(36px, 5vw, 66px)",lineHeight:1.03,margin:0,color:"#fff"}}>Unused Parking Spaces.<br /><span style={{color:"#F47A21"}}>New Revenue.</span></h2>
        <p style={{fontSize:18,maxWidth:760,margin:0,color:"#fff",lineHeight:1.65}}>Generate additional income from your available parking spaces while protecting the parking needs of your tenants, employees and customers.</p>
        <p style={{color:"#fff",margin:0}}>Commercial properties · Apartment buildings · Churches · Clinics · Private parking lots</p>
        <figure style={{margin:0,maxWidth:1000}}>
          <img src="/images/parking-revenue-partnership.webp" alt="Illustration of a Connecticut-style commercial property with parked cars and several available parking spaces" width={1200} height={675} loading="lazy" decoding="async" style={{display:"block",width:"100%",height:"auto",maxHeight:420,objectFit:"cover",borderRadius:10}} />
          <figcaption style={{color:"#d2d8de",fontSize:12,marginTop:8}}>Illustrative parking property.</figcaption>
        </figure>
        <div className="button-row"><Link className="button button-primary" href="#revenue-assessment">Request a Free Parking Assessment <ArrowIcon /></Link></div>
      </div>
      <div style={{marginTop:42,display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(min(100%, 230px), 1fr))",gap:24}}>
        {[
          ["Revenue Sharing","We operate approved parking spaces and share parking revenue under agreed terms."],
          ["Shared Parking","Make spaces available during selected hours while protecting tenant and employee parking."],
          ["Parking Lease","For suitable properties, we can discuss a customized lease arrangement."],
          ["Monthly Parking","Market available spaces to commuters and other long-term parkers."]
        ].map(([title,copy]) => <article key={title} style={{borderTop:"3px solid #F47A21",paddingTop:16}}><h3 style={{margin:"0 0 10px"}}>{title}</h3><p style={{lineHeight:1.6,margin:0}}>{copy}</p></article>)}
      </div>
      <div style={{marginTop:56}}>
        <h2>How it works</h2>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(min(100%, 230px), 1fr))",gap:24,marginTop:26}}>
          {[
            ["01","Identify Available Spaces","You determine which spaces are available and when, with existing parking needs protected."],
            ["02","Establish a Partnership","We assess demand and develop a customized revenue-sharing or leasing arrangement."],
            ["03","We Market and Manage","Express handles agreed pricing, marketing, signage, digital payments and local operations."],
            ["04","You Earn Additional Revenue","Receive your agreed share of parking revenue with transparent financial reporting."]
          ].map(([number,title,copy]) => <article key={number} style={{background:"#f5f6f7",borderRadius:10,padding:22,color:"#17212B"}}><span style={{color:"#a34200",fontWeight:800}}>{number}</span><h3 style={{margin:"14px 0 10px"}}>{title}</h3><p style={{margin:0,lineHeight:1.6}}>{copy}</p></article>)}
        </div>
      </div>
      <div style={{background:"#17212B",color:"#fff",borderRadius:12,marginTop:32,padding:"clamp(22px, 4vw, 36px)"}}>
        <h3 style={{color:"#fff",margin:"0 0 12px",fontSize:26}}>You provide the spaces. We handle the parking.</h3>
        <strong style={{color:"#fff"}}>Powered by ExpressPark <span style={{color:"#F47A21"}}>GO</span> · Our Digital Parking Technology</strong>
      </div>
    </section>

    <section className="form-section" id="revenue-assessment" style={{scrollMarginTop:100}}>
      <div className="shell form-section-grid">
        <div><h2>Request a Free Parking Assessment</h2><p>Tell us where your property is located, how many spaces may be available, and your preferred hours. We will discuss a partnership suited to your property.</p><p>Revenue potential and partnership terms depend on location, demand and operating requirements.</p></div>
        <InquiryForm title="ExpressPark GO Partner inquiry" defaultService="Parking management" />
      </div>
    </section>

    <section className="section parking-sector-section" id="sectors">
      <div className="shell">
        <div className="parking-sector-heading">
          <span className="parking-sector-kicker">Target Sectors</span>
          <h2>Industries we serve.</h2>
        </div>
        <div className="parking-sector-grid">
          {sectors.map(([number,title,copy,image]) => <article className="parking-sector-card parking-sector-card-with-photo" key={title}><img className="parking-sector-photo" src={`/images/sector-${image}.webp`} alt={`Illustrative ${title.toLowerCase()} parking environment`} width={1536} height={1024} loading="lazy" decoding="async" /><div className="parking-sector-card-copy"><span className="parking-sector-number">{number}</span><h3>{title}</h3><p>{copy}</p></div></article>)}
        </div>
      </div>
    </section>

    <section className="section shell parking-intro" id="capabilities">
      <div><span className="eyebrow"><span className="eyebrow-line" />Operating Scope</span><h2>One parking operator.<br /><em>Multiple property environments.</em></h2></div>
      <div><p>Access, customer service and revenue control.</p><div className="parking-capabilities">{capabilities.map(item => <span key={item}><CheckIcon />{item}</span>)}</div></div>
    </section>

    <section className="section shell parking-local-proof" id="locations">
      <div className="parking-local-copy"><span className="eyebrow"><span className="eyebrow-line" />Express in Operation</span><h2>Local experience, not a remote operating model.</h2><p>Connecticut parking experts since 2004.</p><div className="parking-local-facts"><span><b>20+</b> Years operating</span><span><b>CT</b> Local accountability</span><span><b>96</b> Orange Street</span></div><Link className="button button-quiet" href="/find-parking">View operating locations <ArrowIcon /></Link></div>
    </section>
  </main>;
}

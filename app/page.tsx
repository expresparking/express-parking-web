import Link from "next/link";
import { ArrowIcon, CheckIcon } from "./ui";

export default function Home() {
  return <main className="parking-home">
    <section className="hero shell">
      <div className="hero-copy reveal">
        <span className="eyebrow"><span className="eyebrow-line" />Commercial Garage Operations • Connecticut</span>
        <h1>Parking Management. Done Right.</h1>
        <p className="hero-lede">Local parking experts since 2004.</p>
        <div className="button-row"><Link className="button button-primary" href="/contact">Get a Management Quote <ArrowIcon /></Link><Link className="button button-quiet" href="/find-parking">Find Monthly Parking <ArrowIcon /></Link></div>
        <div className="trust-row"><span><CheckIcon />Established 2004</span><span><CheckIcon />Daily &amp; monthly programs</span><span><CheckIcon />Local operating accountability</span></div>
      </div>
      <div className="hero-visual hero-photo hero-garage-exterior reveal reveal-delay">
        <img src="/images/modern-garage-hero.webp" alt="Illustrative modern multi-level parking garage with wide entrance and exit lanes" />
        <div className="hero-photo-label"><span>EXPRESS PARKING</span><strong>Parking operations built around access, revenue and service.</strong><small>Garages • Payments • Monthly parking • Valet</small></div>
        <div className="parking-mark"><b>P</b><span>GARAGE<br />OPERATIONS</span></div>
      </div>
    </section>

    <section className="section shell" id="parking-revenue" aria-labelledby="parking-revenue-heading">
      <div style={{background:"#17212B",color:"#fff",borderRadius:16,padding:"clamp(24px, 5vw, 64px)",display:"grid",gap:24}}>
        <div style={{display:"grid",gap:4}}>
          <strong style={{fontSize:"clamp(24px, 3vw, 36px)",lineHeight:1.15,color:"#fff"}}>ExpressPark <span style={{color:"#F47A21"}}>GO Partner</span></strong>
          <span style={{fontSize:15,color:"#fff"}}>Parking Revenue Partnership Program</span>
        </div>
        <span style={{fontSize:13,fontWeight:700,letterSpacing:".08em",color:"#fff"}}>FOR PROPERTY OWNERS &amp; PROPERTY MANAGERS</span>
        <h2 id="parking-revenue-heading" style={{fontSize:"clamp(36px, 5vw, 66px)",lineHeight:1.03,margin:0,color:"#fff"}}>Unused Parking Spaces.<br /><span style={{color:"#F47A21"}}>New Revenue.</span></h2>
        <p style={{maxWidth:720,margin:0,color:"#fff",fontSize:18,lineHeight:1.65}}>Generate additional income from your available parking spaces while protecting the parking needs of your tenants, employees and customers. Flexible revenue-sharing and leasing partnerships, managed locally.</p>
        <figure style={{margin:0,maxWidth:1000}}>
          <img src="/images/parking-revenue-partnership.webp" alt="Illustration of a Connecticut-style commercial property with parked cars and several available parking spaces" width={1200} height={675} loading="lazy" decoding="async" style={{display:"block",width:"100%",height:"auto",maxHeight:420,objectFit:"cover",borderRadius:10}} />
          <figcaption style={{color:"#d2d8de",fontSize:12,marginTop:8}}>Illustrative parking property.</figcaption>
        </figure>
        <div className="button-row"><Link className="button button-primary" href="/parking-management#revenue-assessment">Request a Free Parking Assessment <ArrowIcon /></Link><Link href="/parking-management#revenue-partnership" style={{color:"#fff",fontWeight:700,alignSelf:"center",textDecoration:"underline"}}>See how it works</Link></div>
        <span style={{fontWeight:700,color:"#fff"}}>Powered by ExpressPark <span style={{color:"#F47A21"}}>GO</span> · Our Digital Parking Technology</span>
      </div>
    </section>

    <section className="section shell garage-hero-feature" id="garage-management">
      <div className="section-heading"><span className="eyebrow"><span className="eyebrow-line" />Garage Management</span><h2>Big-facility discipline. Local operating control.</h2><p>Staffing, access, payments and revenue control.</p></div>
      <div className="garage-feature-grid">
        <article className="garage-feature-photo"><img src="/images/garage-pay-station.webp" alt="Illustrative large modern parking garage with a pay station at the entrance" /><div><span>COMMERCIAL GARAGE OPERATIONS</span><h3>Parking is our core business.</h3><p>Local management. Direct accountability.</p></div></article>
        <div className="garage-feature-services">
          <article><span>01</span><h3>Garage Operations</h3><p>Opening and closing procedures, traffic flow, staffing, customer support and on-site controls.</p></article>
          <article><span>02</span><h3>Daily + Monthly Parking</h3><p>Commuter programs, permits, validations and recurring access management.</p></article>
          <article><span>03</span><h3>Payments + Revenue Control</h3><p>Payment systems, reconciliation, operating controls and revenue-focused reporting.</p></article>
          <Link className="button button-primary" href="/parking-management">Explore Garage Management <ArrowIcon /></Link>
        </div>
      </div>
    </section>

    <section className="section shell cta-panel"><div><span className="eyebrow"><span className="eyebrow-line" />Parking Management</span><h2>Need a stronger parking operation?</h2></div><div><p>Let’s discuss your parking needs.</p><Link className="button button-primary" href="/contact">Get a Management Quote <ArrowIcon /></Link></div></section>
  </main>;
}

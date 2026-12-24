import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import MobileMenu, { CompanyParkingMenu } from "./mobile-menu";
import "./globals.css";
import "./polish.css";
import "./review-fixes.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Express Parking & Mobility | Parking Made Simple", template: "%s | Express Parking & Mobility" },
  description: "Connecticut parking management, local property care, and while-you-park vehicle care from Express Parking & Mobility.",
  verification: { google: "M8haLdB4KlGZkUlgtrPIoKvItCYCl3TSigHuCrcOms0" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <header className="site-header">
          <div className="shell nav-wrap">
            <Link className="brand" href="/" aria-label="Express Parking home"><img className="brand-x" src="/images/express-x-logo.png" alt="" /><span><b>EXPRESS</b><small>PARKING &amp; MOBILITY</small></span></Link>
            <nav aria-label="Primary navigation"><Link href="/find-parking">Find Parking</Link><Link href="/monthly-parking">Monthly Parking</Link><Link className="go-nav-link" href="/pay/grant-garage">ExpressPark <span>GO</span></Link><Link href="/parking-management#revenue-partnership" aria-label="ExpressPark GO Partner">GO Partner</Link><Link href="/#expresspark-go" aria-label="Digital Parking: How ExpressPark GO works">Digital Parking</Link><CompanyParkingMenu /><Link href="/property-care">Property Care</Link><Link href="/velor">Velor Car Care</Link><Link href="/contact">Contact</Link></nav>
            <Link className="nav-cta" href="/contact">Partner with Express</Link>
            <MobileMenu />
          </div>
        </header>
        {children}
        <footer className="footer express-dark-footer">
          <div className="shell footer-grid express-footer-grid">
            <div className="footer-brand-column"><Link className="brand footer-brand" href="/"><img className="brand-x" src="/images/express-x-logo.png" alt="" /><span><b>EXPRESS</b><small>PARKING &amp; MOBILITY</small></span></Link><p>Commercial parking operations, daily and monthly parking, and local property care from one Connecticut operating company.</p></div>
            <div><h3>PARKING OPERATIONS</h3><Link href="/find-parking">Find Parking</Link><Link href="/parking-management">Garage Management</Link><Link href="/parking-management#revenue-partnership">ExpressPark GO Partner</Link><Link href="/parking-management#locations">96 Orange St Garage</Link></div>
            <div><h3>PROPERTY &amp; CARE</h3><Link href="/property-care">Property Care</Link><Link href="/property-care/report">Report an Issue</Link><Link href="/velor">Velor Car Care</Link></div>
            <div><h3>COMPANY</h3><Link href="/about">About Express</Link><Link className="footer-partner-link" href="/contact">Partner with Express</Link><Link href="/privacy">Privacy Policy</Link><Link href="/sms-terms">SMS Terms &amp; Conditions</Link></div>
          </div>
          <div className="shell footer-phone-panel">
            <div><span>CALL EXPRESS</span><a href="tel:+12039410954">203-941-0954</a></div>
            <div className="footer-extension-list"><span><b>1</b>Parking Services</span><span><b>2</b>Property Care</span><span><b>3</b>Velor Car Care</span></div>
          </div>
          <div className="shell footer-bottom"><span>© 2026 Express Parking. All rights reserved.</span><span>New Haven, Connecticut</span></div>
        </footer>
      </body>
    </html>
  );
}

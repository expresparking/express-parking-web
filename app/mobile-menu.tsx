"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

function useMenuClose() {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const close = () => { if (ref.current) ref.current.open = false; };
  useEffect(() => { close(); }, [pathname]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (ref.current?.open && event.target instanceof Node && !ref.current.contains(event.target)) close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && ref.current?.open) {
        close();
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return { ref, close };
}

export function CompanyParkingMenu() {
  const { ref, close } = useMenuClose();
  return <details className="company-parking-menu" ref={ref}><summary>Company &amp; Parking</summary><div><Link onClick={close} href="/parking-management">Parking Management</Link><Link onClick={close} href="/#expresspark-go">How ExpressPark GO works</Link><Link onClick={close} href="/parking-management#revenue-partnership">ExpressPark GO Partner</Link><Link onClick={close} href="/about">About Express</Link></div></details>;
}

export default function MobileMenu() {
  const { ref, close } = useMenuClose();
  return <details className="mobile-menu" ref={ref}><summary>Menu</summary><div><Link onClick={close} href="/find-parking">Find Parking</Link><Link onClick={close} href="/monthly-parking">Monthly Parking</Link><Link onClick={close} className="go-nav-link" href="/pay/grant-garage">ExpressPark <span>GO</span></Link><span className="mobile-menu-group">Company &amp; Parking</span><Link onClick={close} href="/parking-management">Parking Management</Link><Link onClick={close} href="/#expresspark-go">How ExpressPark GO works</Link><Link onClick={close} href="/parking-management#revenue-partnership">ExpressPark GO Partner</Link><Link onClick={close} href="/about">About Express</Link><Link onClick={close} href="/property-care">Property Care</Link><Link onClick={close} href="/velor">Velor Car Care</Link><Link onClick={close} href="/contact">Contact</Link><Link onClick={close} className="mobile-nav-cta" href="/contact">Partner with Express</Link></div></details>;
}

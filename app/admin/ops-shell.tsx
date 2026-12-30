import Link from "next/link";
import type { ReactNode } from "react";
import "./ops.css";

export default function OpsShell({active,children}:{active:"monthly"|"velor";children:ReactNode}){
  return (
    <div className="express-ops-shell">
      <nav className="express-ops-sidebar" aria-label="Staff dashboards">
        <div className="express-ops-title">
          <span className="ops-mark" aria-hidden="true" />
          <span>Express Operations</span>
        </div>
        <Link className="monthly" href="/admin/monthly" aria-current={active==="monthly"?"page":undefined}>Monthly Parking</Link>
        <Link className="velor" href="/admin/velor" aria-current={active==="velor"?"page":undefined}>Velor Car Care</Link>
        <a className="monthly" href="https://express-ct-opportunities.nebyatbn.chatgpt.site" target="_blank" rel="noopener noreferrer" aria-label="CT Opportunities (opens in a new tab)">CT Opportunities</a>
      </nav>
      <div className="express-ops-content">{children}</div>
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
export default function OpsShell({active,children}:{active:"monthly"|"velor";children:ReactNode}){
return <div className="express-ops-shell"><style>{`
body:has(.express-ops-shell) > .site-header, body:has(.express-ops-shell) > .express-dark-footer{display:none!important}
.express-ops-shell{min-height:100vh;display:grid;grid-template-columns:230px minmax(0,1fr);background:#f5f6f7;color:#20242a}
.express-ops-sidebar{padding:24px 16px;background:#1b1e23;color:#fff;display:flex;flex-direction:column;gap:14px}
.express-ops-title{font-weight:850;font-size:19px;letter-spacing:-.02em;line-height:1.3;margin:0 8px 12px}
.express-ops-sidebar a{padding:14px 12px;background:#292d33;color:#f4f5f6;text-decoration:none;border-radius:9px;font-weight:600;border-left:4px solid transparent}
.express-ops-sidebar a[aria-current]{background:#fff;color:#171a1e}.express-ops-sidebar a.monthly{border-left-color:#f07422}.express-ops-sidebar a.velor{border-left-color:#478266}
.express-ops-content{min-width:0}.express-ops-sidebar a:focus-visible{outline:2px solid white;outline-offset:2px}
@media(max-width:720px){.express-ops-shell{grid-template-columns:1fr}.express-ops-sidebar{padding:14px;flex-direction:row;flex-wrap:wrap;gap:8px}.express-ops-title{width:100%;margin:0 0 4px}.express-ops-sidebar a{flex:1;min-width:120px}}
`}</style><aside className="express-ops-sidebar"><div className="express-ops-title">Express Operations</div><Link className="monthly" href="/admin/monthly" aria-current={active==="monthly"?"page":undefined}>Monthly Parking</Link><Link className="velor" href="/admin/velor" aria-current={active==="velor"?"page":undefined}>Velor Car Care</Link></aside><div className="express-ops-content">{children}</div></div>;
}

import { NextRequest, NextResponse } from "next/server";
import { staffRole } from "./app/lib/ops-auth";
export function proxy(req: NextRequest) {
  const monthly=req.nextUrl.pathname.startsWith("/admin/monthly");
  const role=staffRole(req.headers.get("authorization"));
  if(!role || (monthly && role!=="manager")){
    return new NextResponse("Staff login required",{status:401,headers:{"WWW-Authenticate":'Basic realm="Express Operations", charset="UTF-8"',"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
  }
  const res=NextResponse.next();res.headers.set("Cache-Control","private, no-store");res.headers.set("X-Robots-Tag","noindex, nofollow");return res;
}
export const config={matcher:["/admin/velor/:path*","/admin/monthly/:path*"]};

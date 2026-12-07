import { timingSafeEqual } from "node:crypto";
import { issuePilot, PILOT_COOKIE } from "../lib/payment-pilot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOST = "www.expresparking.com";
const MERCHANT = "EVPBC6T7AFCR1";

function html(body: string, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Express Parking live payment test</title><style>body{font:16px system-ui;max-width:420px;margin:3rem auto;padding:20px}input,button{font:inherit;box-sizing:border-box;padding:12px;width:100%;margin:8px 0}#apple-pay{min-width:200px;min-height:44px;max-width:300px;width:100%;height:44px}#status{padding:12px;background:#f4f4f4}</style></head><body><h1>Express Parking live payment test</h1><p>Owner-only checkout test. The next page lets you choose a parking option. Completing checkout will charge your card.</p>${body}</body></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function configured(request: Request) {
  const url = new URL(request.url);
  return process.env.VERCEL_ENV === "production" && url.protocol === "https:" &&
    url.hostname === HOST && process.env.CLOVER_MERCHANT_ID === MERCHANT &&
    Boolean(process.env.CLOVER_APPLE_DIAGNOSTIC_PASSCODE);
}

export function GET(request: Request) {
  if (!configured(request)) return html("<p>Diagnostic unavailable.</p>", 404);
  const velor = new URL(request.url).searchParams.get('next') === 'velor';
  return html('<form method="post">'+(velor?'<input type="hidden" name="next" value="velor">':'')+'<label for="passcode">Owner access code</label><input id="passcode" name="passcode" type="password" required autocomplete="off" maxlength="128"><button type="submit">Continue to '+(velor?'Velor booking':'real parking checkout')+'</button></form>');
}

export async function POST(request: Request) {
  // Safari may omit Origin or serialize it as null for a privacy-protected form POST.
  // This read-only diagnostic creates no payment; access still requires the secret passcode.
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!configured(request) || (origin && origin !== "null" && origin !== "https://" + HOST) ||
      (site && site !== "same-origin" && site !== "none")) return html("<p>Diagnostic unavailable. Open this page directly in Safari and try again.</p>", 403);
  const form = await request.formData().catch(() => null);
  const provided = Buffer.from(String(form?.get("passcode") || ""));
  const expected = Buffer.from(process.env.CLOVER_APPLE_DIAGNOSTIC_PASSCODE || "");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return html("<p>Incorrect access code.</p>", 403);
  {
    const pilot=issuePilot();
    if(!pilot)return html("<p>Live test unavailable.</p>",503);
    return new Response(null,{status:303,headers:{Location:form?.get("next")==="velor"?"https://www.expresparking.com/velor/#book-velor":"https://www.expresparking.com/pay/grant-garage","Set-Cookie":PILOT_COOKIE+"="+pilot+"; Path=/; Max-Age=1800; Secure; HttpOnly; SameSite=Strict","Cache-Control":"no-store"}});
  }
}

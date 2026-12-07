import { timingSafeEqual } from "node:crypto";
import { issuePilot, PILOT_COOKIE } from "../lib/payment-pilot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOST = "www.expresparking.com";
const MERCHANT = "EVPBC6T7AFCR1";

function html(body: string, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Express Apple Pay diagnostic</title><style>body{font:16px system-ui;max-width:420px;margin:3rem auto;padding:20px}input,button{font:inherit;box-sizing:border-box;padding:12px;width:100%;margin:8px 0}#apple-pay{min-width:200px;min-height:44px;max-width:300px;width:100%;height:44px}#status{padding:12px;background:#f4f4f4}</style></head><body><h1>Express Apple Pay diagnostic</h1><p>Private diagnostic only. No order, parking session or payment is created.</p>${body}</body></html>`, {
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
  return html('<form method="post"><label for="passcode">Diagnostic access code</label><input id="passcode" name="passcode" type="password" required autocomplete="off" maxlength="128"><button type="submit">Open Apple Pay test</button><button type="submit" name="mode" value="pilot">Open live parking test (real payment)</button></form>');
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
  if(form?.get("mode")==="pilot"){
    const pilot=issuePilot();
    if(!pilot)return html("<p>Live test unavailable.</p>",503);
    return new Response(null,{status:303,headers:{Location:"https://www.expresparking.com/pay/grant-garage","Set-Cookie":PILOT_COOKIE+"="+pilot+"; Path=/; Max-Age=1800; Secure; HttpOnly; SameSite=Strict","Cache-Control":"no-store"}});
  }
  const publicKey = process.env.CLOVER_APPLE_DIAGNOSTIC_PUBLIC_KEY || process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY;
  if (!publicKey) return html("<p>Production Clover public key is not configured. No payment submitted.</p>", 503);

  // Public key only. The page never invokes the charge API or stores the wallet token.
  const config = JSON.stringify({ publicKey, merchantId: MERCHANT }).replace(/</g, "\\u003c");
  return html(`<p>Open in Safari on an Apple Pay-capable device.</p><div id="apple-pay"></div><p id="status" role="status">Loading Clover…</p>
<script src="https://checkout.clover.com/sdk.js"></script>
<script>
(function(){
  const cfg = ${config};
  const status = document.getElementById("status");
  const show = message => { status.textContent = message; };
  if (!window.ApplePaySession || !window.ApplePaySession.canMakePayments()) {
    show("This browser/device does not report Apple Pay availability."); return;
  }
  if (!window.Clover) { show("Clover production SDK did not load."); return; }
  try {
    const clover = new window.Clover(cfg.publicKey, {merchantId:cfg.merchantId});
    if (!clover.createApplePaymentRequest || !clover.updateApplePaymentStatus) {
      show("Clover SDK does not expose Apple Pay methods."); return;
    }
    const finish = () => { try { clover.updateApplePaymentStatus("failed"); } catch {} };
    window.addEventListener("paymentMethod", (event) => {
      const token = event.detail?.tokenRecieved?.id;
      finish();
      show(typeof token === "string" && token.startsWith("clv_")
        ? "Apple Pay token received. Test complete. No charge submitted."
        : "Apple Pay did not return a token. No charge submitted.");
    });
    window.addEventListener("paymentMethodEnd", (event) => {
      if (event.detail?.status === "session_cancelled") show("Apple Pay cancelled. No charge submitted.");
    });
    const request = clover.createApplePaymentRequest({amount:100,countryCode:"US",currencyCode:"USD"});
    clover.elements().create("PAYMENT_REQUEST_BUTTON_APPLE_PAY",{applePaymentRequest:request,sessionIdentifier:cfg.merchantId}).mount("#apple-pay");
    show("Apple Pay element requested. If no button appears, verify device, merchant and domain configuration. Opening the wallet will not submit a charge.");
  } catch { show("Clover could not mount Apple Pay. No charge submitted."); }
})();
</script>`);
}

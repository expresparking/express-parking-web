'use client';
import { FormEvent, useState, useEffect, useRef } from 'react';
import { addons, packages, sizes } from '../lib/velor-menu';
import { VELOR_WINDOWS } from '../lib/velor-booking';

import CloverPayment from '../components/CloverPayment';
import { velorCheckoutQuote, VELOR_CHECKOUT_TAX_POLICY } from '../lib/velor-checkout-pricing';

export type CheckoutConfig = { publicKey: string; merchantId: string };
export type BookingPayment = { quote: NonNullable<ReturnType<typeof velorCheckoutQuote>>; details: Record<string,string> };

export function VelorPayment({ config, booking }: { config: CheckoutConfig; booking: BookingPayment }) {
  const attempt = useRef<{ id: string; secret: string } | null>(null);
  const [complete,setComplete] = useState(false);
  const checkoutHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      window.history.replaceState(null, '', '#velor-checkout');
      checkoutHeading.current?.focus({preventScroll:true});
      checkoutHeading.current?.scrollIntoView({block:'start',behavior:'instant'});
    });
    return () => cancelAnimationFrame(frame);
  }, [complete]);
  async function action(route:string) {
    if(!attempt.current) throw new Error('Attempt unavailable');
    const response=await fetch('/api/payments/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paymentAttemptId:attempt.current.id,cancellationSecret:attempt.current.secret})});
    const result=await response.json();
    return {response,result};
  }
  if(complete)return <div role="status"><h2 id="velor-checkout" ref={checkoutHeading} tabIndex={-1} style={{scrollMarginTop:120}}>Payment verified — Velor booking confirmed</h2><p>{booking.quote.name} · {booking.details.date} · {VELOR_WINDOWS.find(w=>w.code===booking.details.window)?.label}</p><p>Paid: ${(booking.quote.amountCents/100).toFixed(2)}</p><p>Booking reference: {attempt.current?.id}</p><p>{booking.details.smsConsent==='yes'?'A booking confirmation text will be requested. ':''}Save this confirmation. Contact 203-941-0954 for assistance.</p></div>;
  return <div><h2 id="velor-checkout" ref={checkoutHeading} tabIndex={-1} style={{scrollMarginTop:120}}>Velor secure checkout</h2><h3>Review booking</h3><p>{booking.quote.name} · {booking.details.date} · {VELOR_WINDOWS.find(w=>w.code===booking.details.window)?.label}</p><p>Service: ${(booking.quote.subtotalCents/100).toFixed(2)} · Tax: ${(booking.quote.taxCents/100).toFixed(2)}</p><p>Parking is separate. Keep your vehicle available for the full selected window. Do not leave keys unattended.</p><CloverPayment brand="velor" {...config} environment="production" amountCents={booking.quote.amountCents}
  charge={async(token,method)=>{
    if(attempt.current)throw new Error('Payment already submitted');
    attempt.current={id:crypto.randomUUID(),secret:Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')};
    // Remove the draft before dispatch, so refresh cannot re-submit a payment.
    try { sessionStorage.setItem('velor-payment-reference',attempt.current.id); sessionStorage.removeItem('velor-checkout-draft'); } catch { /* existing attempt guard still applies */ }
    const r=await fetch('/api/payments/charge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...booking.details,division:'velor',serviceCode:booking.quote.code,expectedAmountCents:booking.quote.amountCents,token,paymentMethod:method,attemptId:attempt.current.id,cancellationSecret:attempt.current.secret})});
    console.info('Velor payment response', { status: r.status, reference: attempt.current.id });
    const b=await r.json(); if(!r.ok||b.status!=='succeeded'||b.sessionId!==attempt.current.id)throw new Error('Payment not confirmed');
  }}
  finalizeApple={async()=>{const {response,result}=await action('finalize');if(!response.ok||!result.success)throw new Error('Payment not finalized');}}
  cancelApple={async()=>{if(!attempt.current)return;for(let i=0;i<10;i++){const {response,result}=await action('reverse');if(response.ok&&result.success)return;if(response.status!==202&&response.status!==403&&response.status!==409)break;await new Promise(resolve=>setTimeout(resolve,2000));}throw new Error('Reversal requires review');}}
  onSuccess={()=>setComplete(true)}/></div>;
}

export default function VelorBooking({ checkout }: { checkout?: CheckoutConfig }) {
  const [mode, setMode] = useState<'one-time' | 'monthly'>('one-time');
  const [size, setSize] = useState(0);
  const [service, setService] = useState(0);
  const [planService, setPlanService] = useState(0);
  const [extras, setExtras] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [sent, setSent] = useState(false);
  const [notParked,setNotParked] = useState(false);
  const [windowEnd,setWindowEnd] = useState('');
  const [departureTime,setDepartureTime] = useState('');
  const departureInvalid = !!windowEnd && !!departureTime && departureTime < windowEnd;
  const endLabel = windowEnd === '17:00' ? '5:00 PM' : '12:00 PM';
  const [payment,setPayment] = useState<BookingPayment | null>(null);
  const paidEligible = !!checkout && mode === 'one-time' && extras.length === 0;
  const total = mode === 'monthly'
    ? sizes[size].plans[planService]
    : sizes[size].prices[service] + extras.reduce((sum, i) => sum + addons[i].price, 0);

  useEffect(() => {
    const listener = (event: Event) => {
      const nextMode = (event as CustomEvent<'one-time' | 'monthly'>).detail;
      if (nextMode === 'monthly' || nextMode === 'one-time') {
        setMode(nextMode);
        setExtras([]);
      }
    };
    window.addEventListener('velor-booking-mode', listener);
    return () => window.removeEventListener('velor-booking-mode', listener);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if(paidEligible){
      const quote=velorCheckoutQuote(sizes[size].id+'-'+['exterior','interior','complete'][service],VELOR_CHECKOUT_TAX_POLICY);
      const date=String(data.get('service date')||''), windowCode=String(data.get('service window')||'');
      const departureTime=String(data.get('departure')||'');
      const offset=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'}).formatToParts(new Date(date+'T12:00:00Z')).find(p=>p.type==='timeZoneName')?.value;
      const departure=new Date(date+'T'+departureTime+':00'+(offset==='GMT-4'?'-04:00':'-05:00'));
      if(!quote||!Number.isFinite(departure.getTime())){setResult('Please check the service date and departure time.');return;}
      const details={date,window:windowCode,departure:departure.toISOString(),plate:String(data.get('plate and state')||''),state:String(data.get('state')||''),spaceNumber:notParked?'NOT PARKED':String(data.get('space')||''),name:String(data.get('name')||''),email:String(data.get('email')||''),phone:String(data.get('phone')||''),vehicle:String(data.get('vehicle')||''),access:service===0?'Exterior only — no interior access needed':String(data.get('interior access')||''),smsConsent:data.get('sms_consent')==='yes'?'yes':'no',notes:String(data.get('notes')||'')};
      try {
        sessionStorage.removeItem('velor-payment-reference');
        sessionStorage.setItem('velor-checkout-draft',JSON.stringify({serviceCode:quote.code,details,createdAt:Date.now()}));
        window.location.assign('/velor/checkout/');
      } catch {
        // Browsers that disable session storage can still finish in this page.
        setPayment({quote,details});
      }
      return;
    }
    setBusy(true); setResult('');
    try {
      const response = await fetch('/api/contact/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        requestKind: 'velor_booking', smsConsent: data.get('sms_consent') === 'yes', smsConsentDisclosureVersion: 'velor-service-sms-2026-11-07',
        name: data.get('name'), email: data.get('email'), phone: data.get('phone'), property: '96 Orange Street Garage', service: mode === 'monthly' ? `Velor monthly plan — ${planService === 0 ? 'Exterior Care' : 'Complete Care'}` : `Velor appointment request — ${packages[service].name}`,
        message: [`Booking type: ${mode === 'monthly' ? 'Monthly plan — two visits per month' : 'One-time care'}`, `Vehicle: ${sizes[size].name}`, `Package: ${mode === 'monthly' ? (planService === 0 ? 'Exterior Care monthly plan' : 'Complete Care monthly plan') : packages[service].name}`, `Add-ons: ${mode === 'monthly' ? 'Not included in plan selection' : (extras.map(i => addons[i].name).join(', ') || 'None')}`, `Menu total: $${total}${mode === 'monthly' ? '/month' : ''}; parking separate unless location benefit confirmed`, ...Array.from(data.entries()).filter(([key]) => !['name','email','phone'].includes(key)).map(([key,value]) => `${key}: ${value}`), 'Confirm availability, service window, access and final price before payment.'].join('\n'),
      }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to send. Please call 203-941-0954.');
      setSent(true); setResult(`Request received — ${body.reference}. Your appointment is not yet confirmed. We will contact you to confirm the service window, access and price before payment.${data.get('sms_consent') === 'yes' && !body.smsConsentRecorded ? ' SMS notifications are not enabled for this request; we will contact you by email or phone.' : ''}`);
    } catch (error) { setResult(error instanceof Error ? error.message : 'Please call 203-941-0954.'); }
    finally { setBusy(false); }
  }
  if(payment&&checkout)return <div className="vr-card"><VelorPayment config={checkout} booking={payment}/></div>;
  return <div className="vr-card"><h2>Book your Velor service.</h2><p>Choose one-time care or a monthly plan, then select your service date and Velor window. {checkout ? 'Standard one-time care can be paid online. Monthly plans and add-ons remain requests.' : 'Online payment will be the final step once Velor checkout is enabled.'}</p>
    {sent ? <p role="status">{result}</p> : <form onSubmit={submit} className="vr-form">
      <label>Booking type<select value={mode} onChange={e => { setMode(e.target.value as 'one-time' | 'monthly'); setExtras([]); }}><option value="one-time">One-time care</option><option value="monthly">Monthly plan — two visits per month</option></select></label>
      <label>Vehicle size<select value={size} onChange={e => setSize(Number(e.target.value))}>{sizes.map((s,i) => <option key={s.id} value={i}>{s.name} — {s.detail}</option>)}</select></label>
      {mode === 'one-time' ? <label>Service<select value={service} onChange={e => { setService(Number(e.target.value)); setExtras([]); }}>{packages.map((p,i) => <option key={p.name} value={i}>{p.name}</option>)}</select></label> : <label>Monthly plan<select value={planService} onChange={e => setPlanService(Number(e.target.value))}><option value={0}>Exterior Care — two visits/month</option><option value={1}>Complete Care — two visits/month</option></select></label>}
      {mode === 'one-time' && service > 0 && <fieldset className="vr-full"><legend>Optional add-ons</legend>{addons.map((a,i) => <label className="vr-check" key={a.name}><input type="checkbox" checked={extras.includes(i)} onChange={e => setExtras(e.target.checked ? [...extras,i] : extras.filter(v => v !== i))}/><span>{a.name} · ${a.price}<small>{a.scope}</small></span></label>)}</fieldset>}
      <label className="vr-full">Location<input value="96 Orange Street Garage, New Haven" readOnly/><small>Other properties: use the inquiry form below. Any parking benefit is confirmed with your appointment; standard parking rates otherwise apply.</small></label>
      <label>Service date<input name="service date" type="date" required min={new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })}/></label>
      <label>Preferred service window<select name="service window" required defaultValue="" onChange={e=>{const selected=VELOR_WINDOWS.find(w=>w.code===e.target.value||w.label===e.target.value);const end=selected?String(selected.endHour).padStart(2,"0")+":00":"";setWindowEnd(end);setDepartureTime(previous=>previous||end);setResult("");}}><option value="">Choose a window</option>{VELOR_WINDOWS.map(window => <option key={window.code} value={paidEligible ? window.code : window.label}>{window.label}</option>)}</select></label>
      <label>{paidEligible ? "License plate" : "License plate + state"}<input name="plate and state" required maxLength={30}/></label>{paidEligible && <><label>State<input name="state" defaultValue="CT" required maxLength={2} pattern="[A-Za-z]{2}"/></label><label>Expected departure (New Haven time)<input name="departure" type="time" required min={windowEnd||undefined} value={departureTime} onChange={e=>{setDepartureTime(e.target.value);setResult("");}} aria-invalid={departureInvalid} onInvalid={()=>setResult("Please choose a departure at or after "+endLabel+" for the selected service window.")}/><small>{windowEnd?"Earliest departure for this window: "+endLabel+".":"Select a service window first."}</small>{departureInvalid&&<strong role="alert" style={{color:"#ffd6ae"}}>Your departure is too early for this window. Choose {endLabel} or later.</strong>}</label></>}<label>Space number<input name="space" required={!paidEligible||!notParked} disabled={paidEligible&&notParked} maxLength={paidEligible?8:30} placeholder={paidEligible?"Enter parking space":"Enter “not yet parked” if needed"}/></label>{paidEligible&&<label className="vr-check"><input type="checkbox" checked={notParked} onChange={e=>setNotParked(e.target.checked)}/><span>Not yet parked — I will provide my space on arrival.</span></label>}
      <label>Vehicle make, model and color<input name="vehicle" required maxLength={120}/></label>
      {(!paidEligible||service!==0)&&<label>Interior access<select name="interior access" required><option value="">Choose an arrangement</option><option>Meet the Velor attendant</option><option>Please contact me to arrange key handoff</option>{(mode === 'one-time' ? service === 0 : planService === 0) && <option>Exterior only — no interior access needed</option>}</select></label>}
      <label>Mobile phone<input name="phone" type="tel" autoComplete="tel" required/><small>Used to coordinate your vehicle care.</small></label><label>Name {paidEligible?"(optional)":""}<input name="name" autoComplete="name" required={!paidEligible} maxLength={100}/></label><label>Email {paidEligible?"(optional)":""}<input name="email" type="email" autoComplete="email" required={!paidEligible}/></label>
      {<label className="vr-check vr-full"><input type="checkbox" name="sms_consent" value="yes"/><span>I agree to receive service-related SMS messages from Express Parking &amp; Mobility, including Velor Car Care, about my booking, reminders, and service updates. Message frequency varies. Message and data rates may apply. Reply STOP to unsubscribe or HELP for assistance. Consent is not required to purchase. <a href="/privacy">Privacy Policy</a> | <a href="/sms-terms">SMS Terms</a>.</span></label>}
      <label className="vr-full">Anything we should know?<textarea name="notes" rows={3} maxLength={2000} placeholder="Vehicle condition, access needs or fragrance request. No added fragrance is our default."/></label>
      <div className="vr-full vr-total"><strong>{mode === 'monthly' ? `Plan total: $${total}/month` : `Service total: $${total}`}</strong><p>{mode === 'one-time' && extras.length ? `Includes up to ${extras.reduce((s,i) => s + addons[i].minutes, 0)} additional minutes of add-on work. ` : ''}{mode === 'monthly' ? 'Your monthly plan includes two scheduled visits for one registered vehicle. ' : ''}{paidEligible ? "6.35% sales tax is added at checkout. Your booking is confirmed only after verified payment." : "We confirm your service window and final payable amount, including any applicable tax, before payment."} Parking is separate unless a location offer applies. Additional work requires your approval.</p></div>
      <label className="vr-check vr-full"><input type="checkbox" required/><span>I understand service is subject to the selected time window being available. Vehicle and space will be verified before work; private service photos document the condition and completed work.</span></label>
      <button className="vr-button" disabled={busy}>{busy ? 'Sending…' : paidEligible ? 'Continue to secure checkout' : mode === 'monthly' ? 'Continue with monthly plan' : 'Request this service'}</button><p className="vr-full" role="status">{paidEligible&&departureInvalid?"Please adjust your departure to "+endLabel+" or later before continuing.":result}</p>
    </form>}
  </div>;
}

export function BookingLink({ mode = 'one-time', children }: { mode?: 'one-time' | 'monthly'; children: React.ReactNode }) {
  return <a className="vr-button vr-outline" href="#book-velor" onClick={() => window.dispatchEvent(new CustomEvent('velor-booking-mode', { detail: mode }))}>{children}</a>;
}

export function InquiryLink({ interest, children }: { interest: string; children: React.ReactNode }) {
  return <a className="vr-button vr-outline" href="#velor-inquiry" onClick={() => window.dispatchEvent(new CustomEvent('velor-interest', { detail: interest }))}>{children}</a>;
}

export function VelorInquiry() {
  const [interest, setInterest] = useState('Fleet & Business Vehicle Care');
  useEffect(() => {
    const listener = (event: Event) => setInterest((event as CustomEvent<string>).detail);
    window.addEventListener('velor-interest', listener);
    return () => window.removeEventListener('velor-interest', listener);
  }, []);
  const [busy,setBusy] = useState(false); const [result,setResult] = useState(''); const [sent,setSent] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(true); setResult('');
    try {
      const response = await fetch('/api/contact/request', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:data.get('name'),email:data.get('email'),phone:data.get('phone'),property:data.get('location'),service:data.get('service'),message:Array.from(data.entries()).filter(([k])=>!['name','email','phone','service'].includes(k)).map(([k,v])=>`${k}: ${v}`).join('\n')})});
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Please call 203-941-0954.'); setSent(true); setResult(`Inquiry received — ${body.reference}. We will contact you to discuss availability, scope and pricing.`);
    } catch(error) {setResult(error instanceof Error ? error.message : 'Please call 203-941-0954.');} finally {setBusy(false);}
  }
  return <div className="vr-card" id="velor-inquiry"><h2>Let’s plan your service.</h2><p>For fleets, employee gifts, property partnerships and specialty work. All arrangements are confirmed in advance.</p>{sent ? <p role="status">{result}</p> : <form className="vr-form" onSubmit={submit}>
    <label className="vr-full">I’m interested in<select name="service" required value={interest} onChange={e => setInterest(e.target.value)}><option>Fleet & Business Vehicle Care</option><option>Corporate Clean Car Day</option><option>Bring Velor to Your Property</option><option>Oversized or specialty vehicle / additional cleaning</option></select></label>
    <label>Name / operator contact<input name="name" required/></label><label>Company or organization<input name="organization"/></label><label>Email<input name="email" type="email" required/></label><label>Phone<input name="phone" type="tel" required/></label><label>Service location<input name="location" required/></label><label>Vehicle or bicycle count<input name="count" type="number" min="1" required/></label>
    <label className="vr-full">Vehicle or bicycle types<input name="vehicle types" placeholder="Describe the vehicles, bicycles or specialty equipment" required/></label>
    <label>Preferred arrival / service date<input name="arrival" type="datetime-local" required/><small>New Haven local time</small></label><label>Departure / end time<input name="departure" type="datetime-local" required/></label>
    <label className="vr-full">Cleaning needs, frequency and budget<textarea name="needs" required rows={4} placeholder="Include service frequency, cleaning needs, and for employee gifts any sponsorship or voucher preferences."/></label>
    <button className="vr-button" disabled={busy}>{busy ? 'Sending…' : 'Send inquiry'}</button><p className="vr-full" role="status">{result}</p>
  </form>}</div>;
}

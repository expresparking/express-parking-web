'use client';
import {useEffect,useState} from 'react';
import {VelorPayment,type CheckoutConfig,type BookingPayment} from '../VelorBooking';
import {velorCheckoutQuote,VELOR_CHECKOUT_TAX_POLICY} from '../../lib/velor-checkout-pricing';
export default function CheckoutClient({config}:{config?:CheckoutConfig}){
 const [booking,setBooking]=useState<BookingPayment|null>(null);
 const [message,setMessage]=useState('Loading your booking…');
 const [reference,setReference]=useState('');
 useEffect(()=>{
  if(!config){setMessage('Checkout access has expired or is not enabled. Return to Velor to request service or renew owner access.');return;}
  try{
   const ref=sessionStorage.getItem('velor-payment-reference');
   if(ref){setReference(ref);setMessage('A payment was previously submitted. Contact Express before paying again.');return;}
   const raw=sessionStorage.getItem('velor-checkout-draft');
   const draft=raw?JSON.parse(raw):null;
   if(!draft||!Number.isFinite(draft.createdAt)||Date.now()-draft.createdAt>20*60_000||typeof draft.details!=='object'||draft.details===null){sessionStorage.removeItem('velor-checkout-draft');setMessage('Your booking information is missing or expired. Please return to the booking form.');return;}
   const quote=velorCheckoutQuote(draft.serviceCode,VELOR_CHECKOUT_TAX_POLICY);
   if(!quote){setMessage('Please select your service again.');return;}
   setBooking({quote,details:draft.details});
  }catch{setMessage('Unable to restore your booking. Please return to the booking form.');}
 },[config]);
 if(booking&&config)return <VelorPayment config={config} booking={booking}/>;
 return <section><h1>Velor secure checkout</h1><p role="status">{message}</p>{reference?<p>Payment reference: {reference}. Call <a href="tel:2039410954">203-941-0954</a>.</p>:<a href="/velor/#book-velor">Return to booking</a>}</section>;
}

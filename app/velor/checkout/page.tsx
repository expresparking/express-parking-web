import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { validPilot, PILOT_COOKIE } from '../../lib/payment-pilot';
import CheckoutClient from './CheckoutClient';
export const metadata: Metadata = {title:'Secure checkout | Velor Car Care',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function Page(){
 const pilot=validPilot((await cookies()).get(PILOT_COOKIE)?.value);
 const enabled=process.env.VERCEL_ENV==='production'&&(process.env.CLOVER_VELOR_LIVE_ENABLED==='true'||(pilot&&process.env.CLOVER_VELOR_PILOT_ENABLED==='true'));
 const publicKey=process.env.NEXT_PUBLIC_CLOVER_IFRAME_PUBLIC_KEY,merchantId=process.env.CLOVER_MERCHANT_ID;
 const config=enabled&&publicKey&&merchantId==='EVPBC6T7AFCR1'?{publicKey,merchantId}:undefined;
 return <main style={{maxWidth:680,margin:'0 auto',padding:'32px 20px 64px',color:'#14251d',background:'#fff'}}><p style={{fontWeight:700,color:'#185143'}}>VELOR CAR CARE · SECURE CHECKOUT</p><CheckoutClient config={config}/></main>;
}

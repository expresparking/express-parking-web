import "server-only";

export async function sendReceiptEmail(args: {to:string; subject:string; text:string; idempotencyKey:string}): Promise<string> {
  const apiKey=process.env.RESEND_API_KEY;
  const from=process.env.FROM_EMAIL;
  if(!apiKey||!from) throw new Error("Receipt email configuration missing.");
  const response=await fetch("https://api.resend.com/emails",{
    method:"POST",
    headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":args.idempotencyKey},
    body:JSON.stringify({from,to:[args.to],subject:args.subject,text:args.text})
  });
  const result=await response.json();
  if(!response.ok||typeof result.id!=="string") throw new Error("Email receipt not confirmed.");
  return result.id;
}

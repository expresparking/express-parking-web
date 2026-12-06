type SmsNotification = {
  phone: string;
  message: string;
};

export class SmsRequestError extends Error {
  constructor(public readonly httpStatus: number, public readonly providerCode: number | null, public readonly definitelyRejected: boolean) {
    super("SMS provider request failed");
    this.name = "SmsRequestError";
  }
}

export async function sendSms({
  phone,
  message,
}: SmsNotification): Promise<string> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const serviceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;

  if (!accountSid || !authToken || !serviceSid) {
    throw new SmsRequestError(503, null, true);
  }

  const digits = phone.replace(/\D/g, "");
  const to =
    digits.length === 10
      ? `+1${digits}`
      : digits.length === 11 && digits.startsWith("1")
        ? `+${digits}`
        : null;

  if (!to) {
    throw new SmsRequestError(400, null, true);
  }

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${accountSid}:${authToken}`
        ).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: to,
        MessagingServiceSid: serviceSid,
        Body: message,
      }),
    }
  );

  const result = await response.json();
  if (!response.ok || typeof result.sid !== "string" || !result.sid) {
    const code = typeof result.code === "number" ? result.code : null;
    // A definitive HTTP rejection with no message SID can safely release a receipt claim.
    // Network/5xx/invalid-response outcomes are ambiguous and must not be retried.
    throw new SmsRequestError(response.status, code, !result.sid && [400, 401, 403, 404, 429].includes(response.status));
  }

  return result.sid;
}

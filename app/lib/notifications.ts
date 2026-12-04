type SmsNotification = {
  phone: string;
  message: string;
};

export async function sendSms({
  phone,
  message,
}: SmsNotification): Promise<string> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const serviceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;

  if (!accountSid || !authToken || !serviceSid) {
    throw new Error("Twilio configuration is missing.");
  }

  const digits = phone.replace(/\D/g, "");
  const to =
    digits.length === 10
      ? `+1${digits}`
      : digits.length === 11 && digits.startsWith("1")
        ? `+${digits}`
        : null;

  if (!to) {
    throw new Error("Invalid US mobile number.");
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

  if (!response.ok || !result.sid) {
    throw new Error(
      `Twilio SMS request failed: ${result.code || response.status}`
    );
  }

  return result.sid;
}

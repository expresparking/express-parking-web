# Parking reminder worker — sandbox only

The endpoint /api/self-pay/reminders is not scheduled. GET is a read-only dry run and returns aggregate counts. POST is manual testing only, requires a session ID, and is disabled unless PARKING_REMINDER_TEST_SEND=true. Both require a long random PARKING_REMINDER_SECRET in the Authorization Bearer header, Vercel preview, and the exact sandbox database and Clover merchant. Never put this secret in a URL or browser client.

A paid active session must have explicit reminder consent and expire within 15 minutes; SMS additionally requires recorded matching consent and no newer opt-out. Manual sending is restricted to a configured test email or test phone. The database claim prevents parallel duplicate sends. An ambiguous provider outcome leaves the claim in place; investigate manually rather than automatically retry. A paid extension moving expiry forward clears the sandbox reminder claim and sent marker; a repeat webhook does not reset them.

No scheduler or production settings are added. Before enabling any scheduled send, verify Twilio STOP handling and external scheduler absence, validate with approved test recipients, and resolve the race between an extension and an already in-flight notification. A provider-accepted response is not delivery confirmation.

Preview-only environment variables (not configured automatically):
- PARKING_REMINDER_SECRET (at least 32 characters, encrypted)
- PARKING_REMINDER_TEST_SEND (default off)
- PARKING_REMINDER_TEST_PHONE and/or PARKING_REMINDER_TEST_EMAIL (explicit allowlist)

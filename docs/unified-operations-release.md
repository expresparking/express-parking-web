# Unified Express Operations — draft deployment checklist
- /admin/velor: existing Velor operations; staff login unchanged.
- /admin/monthly: manager login only. In Vercel set EXPRESS_MANAGER_PASSWORD to a unique high-entropy password (at least 20 characters). The manager username is manager; never share or commit secrets.
- Test database: apply database/monthly_parking_applications.sql to the isolated test project first. Verify the service role can insert/list/update and anon/authenticated cannot read the new tables. Ensure preview database and Resend settings are test-only.
- The application now persists to a secure review queue before sending the staff email. Separate distributed velocity limit uses PARKING_SUPABASE_CRON_SECRET.
- Approval is disabled unless production, correct origin, manager authorization and MONTHLY_APPROVAL_ENABLED=true. Keep disabled until production testing and staff workflow review are complete.
- Manager creates the exact customer-specific tax-inclusive Clover invoice/payment link, checks availability, sets the approved start date and sends approval. No auto-charge or automatic permit activation is implemented. Waitlist sends no email/payment request.
- Verify actual Clover link format, customer invoice total, Resend acceptance and receipt, duplicate handling, role denial, no-proration pricing, failure recovery, and manual payment confirmation before enabling.
- Existing Velor draft includes prior payment diagnostics and SMS changes. Verify its migrations and build independently before replacing any production version.

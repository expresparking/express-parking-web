export const monthlyLocations = {
  "grant-garage": { name: "Grant Garage", address: "96 Orange Street, New Haven, CT", rate: 175 },
  "11-orange": { name: "11 Orange Street Surface Lot", address: "11 Orange Street, New Haven, CT", rate: 100 },
} as const;
export type MonthlyLocation = keyof typeof monthlyLocations;
export const isMonthlyLocation = (value: unknown): value is MonthlyLocation =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(monthlyLocations, value);
export const applicationFields = [
  { name: "name", label: "Full name", autoComplete: "name", maxLength: 120, required: true },
  { name: "email", label: "Email address", type: "email", autoComplete: "email", maxLength: 254, required: true },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", maxLength: 30, required: true },
  { name: "plate", label: "License plate", maxLength: 15, required: true },
  { name: "state", label: "Plate state / province", maxLength: 30, required: true },
  { name: "make", label: "Vehicle make", maxLength: 60, required: true },
  { name: "model", label: "Vehicle model", maxLength: 60, required: true },
  { name: "color", label: "Vehicle color", maxLength: 40, required: true },
] as const;
export const localToday = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

export function validateMonthlyApplication(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  const clean = (key: string, max: number) => typeof body[key] === "string" &&
    (body[key] as string).trim().length <= max && !/[\r\n\x00-\x1f\x7f]/.test(body[key] as string)
    ? (body[key] as string).trim() : "";
  if (!isMonthlyLocation(body.location) || body.acknowledged !== true || body.website) return null;
  const details = Object.fromEntries(applicationFields.map(f => [f.name, clean(f.name, f.maxLength)]));
  if (applicationFields.some(f => !details[f.name])) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email) || !/^[+\d\s().-]{7,30}$/.test(details.phone) || details.phone.replace(/\D/g,"").length < 7) return null;
  const startDate = clean("startDate", 10);
  const parsed = new Date(startDate + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== startDate || startDate < localToday()) return null;
  const billingPreference = body.billingPreference;
  if (billingPreference !== "manual" && billingPreference !== "automatic") return null;
  return { ...details, location: body.location, startDate, billingPreference: billingPreference as BillingPreference, plate: details.plate.toUpperCase(), state: details.state.toUpperCase(), acknowledged: true };
}

// Calendar-month billing: count the requested start day and all remaining days.
export function monthlyBillingQuote(location: MonthlyLocation, startDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return null;
  const date = new Date(startDate + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== startDate) return null;
  const year = date.getUTCFullYear(), month = date.getUTCMonth(), day = date.getUTCDate();
  const last = new Date(date.getTime());
  last.setUTCMonth(month + 1, 0);
  const next = new Date(date.getTime());
  next.setUTCMonth(month + 1, 1);
  const daysInMonth = last.getUTCDate();
  const billableDays = daysInMonth - day + 1;
  const monthlyCents = monthlyLocations[location].rate * 100;
  return {
    firstPaymentCents: Math.round(monthlyCents * billableDays / daysInMonth),
    monthlyCents, billableDays, daysInMonth,
    periodStart: startDate, periodEnd: last.toISOString().slice(0, 10),
    nextDueDate: next.toISOString().slice(0, 10),
  };
}
export const displayMoney = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
export const billingPreferences = { manual: "Monthly payment link", automatic: "Automatic payment (separate authorization required)" } as const;
export type BillingPreference = keyof typeof billingPreferences;

import { sizes, packages } from "./velor-menu";

// Canonical one-time checkout prices. Never accept a client-supplied total.
// Owner-approved menu prices include Connecticut sales tax.
export const VELOR_CHECKOUT_TAX_POLICY = "included" as const;
export type VelorTaxPolicy = "added" | "included";
export const VELOR_CT_TAX_BASIS_POINTS = 635;
export const VELOR_CHECKOUT_SERVICES = sizes.flatMap(size =>
  packages.map((service, index) => ({
    code: size.id + "-" + ["exterior", "interior", "complete"][index],
    name: size.name + " — " + service.name,
    menuCents: size.prices[index] * 100,
  }))
);

export function velorCheckoutQuote(code: string, taxPolicy: VelorTaxPolicy) {
  const service = VELOR_CHECKOUT_SERVICES.find(item => item.code === code);
  if (!service || !["added", "included"].includes(taxPolicy)) return null;
  const subtotalCents = taxPolicy === "included"
    ? Math.round(service.menuCents * 10000 / (10000 + VELOR_CT_TAX_BASIS_POINTS))
    : service.menuCents;
  const taxCents = taxPolicy === "included"
    ? service.menuCents - subtotalCents
    : Math.round(subtotalCents * VELOR_CT_TAX_BASIS_POINTS / 10000);
  return { ...service, subtotalCents, taxCents, amountCents: subtotalCents + taxCents };
}

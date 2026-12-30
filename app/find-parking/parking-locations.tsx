"use client";

import Link from "next/link";
import { useState } from "react";

const rates = {
  garage: [
    { label: "Hourly", price: "$5", unit: "per hour", note: "$20 max until 5 PM" },
    { label: "Daily", price: "$20", unit: "daily maximum", note: "Until 5 PM" },
    { label: "Monthly", price: "$175", unit: "per month", note: "Tax included" },
  ],
  lot: [
    { label: "Daily", price: "$10", unit: "per day", note: "" },
    { label: "Monthly", price: "$100", unit: "per month", note: "Tax included" },
  ],
};

function GaragePhoto() {
  const [inside, setInside] = useState(false);
  return (
    <div className="find-photo">
      {/* The original 640px photos are served directly from the existing public assets. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={inside ? "/images/96-orange-interior.jpeg" : "/images/96-orange-exterior.jpeg"}
        alt={inside ? "Interior driving area of the 96 Orange Street parking garage" : "Street entrance to the 96 Orange Street parking garage"}
        width="640"
        height="360"
      />
      <button type="button" onClick={() => setInside(!inside)}>
        {inside ? "View entrance" : "View interior"}
      </button>
    </div>
  );
}

function GarageDetails() {
  return (
    <details className="find-details">
      <summary>More rates &amp; hours</summary>
      <dl>
        <div><dt>2 hours</dt><dd>$10</dd></div>
        <div><dt>3 hours</dt><dd>$15</dd></div>
        <div><dt>Evening</dt><dd>$10 flat rate</dd></div>
        <div><dt>Overnight</dt><dd>$20 · Exit by 9 AM</dd></div>
      </dl>
      <h3>Operating hours</h3>
      <p>Monday–Thursday: 6:00 AM–9:00 PM<br />
        Friday–Saturday: 6:00 AM–10:00 PM<br />
        Sunday: Closed
      </p>
    </details>
  );
}

function LocationCard({ type }: { type: keyof typeof rates }) {
  const [selected, setSelected] = useState(0);
  const garage = type === "garage";
  const title = garage ? "Grant Garage" : "11 Orange Street";
  const rate = rates[type][selected];
  const monthly = rate.label === "Monthly";
  const application = garage ? "/monthly-parking?location=grant-garage" : "/monthly-parking?location=11-orange";
  const directions = garage
    ? "https://www.google.com/maps/search/?api=1&query=96+Orange+Street+New+Haven+CT+06510"
    : "https://www.google.com/maps/search/?api=1&query=11+Orange+Street+New+Haven+CT";
  const primary = monthly ? "monthly" : garage ? "pay" : "directions";
  const actions = [
    { id: "monthly", href: application, label: "Apply for monthly parking" },
    ...(garage ? [{ id: "pay", href: "/pay/grant-garage", label: "Pay & start parking" }] : []),
    { id: "directions", href: directions, label: "Get directions" },
  ];

  return (
    <article className="find-location" aria-labelledby={type + "-title"}>
      <h2 id={type + "-title"}><span aria-hidden="true">P</span>{title}</h2>
      {garage && <GaragePhoto />}
      <div className="find-info">
        <p>{garage ? "96 Orange Street · Covered parking" : "Open surface lot"}</p>
        <div className="find-options" role="group" aria-label={title + " rates"}>
          {rates[type].map((option, index) => (
            <button type="button" key={option.label} aria-pressed={selected === index} onClick={() => setSelected(index)}>
              {option.label}
            </button>
          ))}
        </div>
        <div className="find-price" aria-live="polite" aria-atomic="true">
          <strong>{rate.price}</strong> <span>{rate.unit}</span>
          {rate.note && <small>{rate.note}</small>}
        </div>
        {monthly && <p className="find-availability">Subject to availability{garage ? "." : " and approval."}</p>}
        {garage && <GarageDetails />}
        <div className="find-actions">
          {actions.sort((a, b) => Number(b.id === primary) - Number(a.id === primary)).map(({ id, href, label }) => {
            const className = id === primary ? "find-primary" : "find-secondary";
            return id === "directions"
              ? <a key={id} className={className} href={href} target="_blank" rel="noreferrer">{label}</a>
              : <Link key={id} className={className} href={href}>{label}</Link>;
          })}
        </div>
      </div>
    </article>
  );
}

export default function ParkingLocations() {
  return (
    <>
      <LocationCard type="garage" />
      <LocationCard type="lot" />
    </>
  );
}

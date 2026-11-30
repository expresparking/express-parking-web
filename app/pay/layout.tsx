export default function ParkingLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="parking-payment-layout">
      {children}
    </div>
  );
}

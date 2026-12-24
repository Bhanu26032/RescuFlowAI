import "./globals.css";
export const metadata = {
  title: "RescueFlow AI · Operations",
  referrer: "no-referrer" as const,
  description: "Review failed deliveries, customer conversations and shipment outcomes.",
};
export const viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content" as const,
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

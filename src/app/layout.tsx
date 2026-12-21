import "./globals.css";
export const metadata = {
  title: "RescueFlow AI · Delivery assistance",
  referrer: "no-referrer" as const,
  description: "Every failed delivery deserves a second chance.",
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

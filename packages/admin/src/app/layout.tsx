import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Concierge Platform Admin",
  description: "Platform operations console for Concierge AI",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

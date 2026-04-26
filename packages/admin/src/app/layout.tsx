import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kynes Platform Admin",
  description: "Platform operations console for Kynes MAP",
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

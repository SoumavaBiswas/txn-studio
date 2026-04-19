import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Txn Orchestrator",
  description: "Chat-based real estate transaction builder",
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

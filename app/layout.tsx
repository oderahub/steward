import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Steward — talk to your vault",
  description:
    "An AI CFO for your Stacks wallet: plain English compiled into FlowVault lock / split / hold orders. It only proposes — you always sign.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}

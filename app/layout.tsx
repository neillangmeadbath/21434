import "./globals.css";

import type { Metadata } from "next";
import { ReactNode } from "react";

export const metadata: Metadata = {
  title: "ISO 21434 Compliance Assistant",
  description:
    "Guided checklist and gap analysis for ISO/SAE 21434 cybersecurity compliance."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

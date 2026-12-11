import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import { kanit } from "./fonts";

export const metadata: Metadata = {
  title: "RAKA Dashboard",
  description: "Back-office dashboard for RAKA GADGET",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={kanit.variable}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
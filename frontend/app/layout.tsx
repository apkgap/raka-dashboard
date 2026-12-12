import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import { kanit } from "./fonts";
import { ThemeProvider } from "@/components/layout/theme-provider";

export const metadata: Metadata = {
  title: "RAKA Dashboard",
  description: "Back-office dashboard for RAKA GADGET",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the pre-paint script adds the `dark` class and
    // color-scheme before React hydrates, so these attributes intentionally
    // differ from the server render.
    <html
      lang="th"
      className={`${kanit.variable} ${kanit.className}`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies the stored theme before React so the first paint is right. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=localStorage.getItem("raka-theme");var d=s==="dark"||((!s||s==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`,
          }}
        />
      </head>
      <body className={`font-sans ${kanit.className}`}>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
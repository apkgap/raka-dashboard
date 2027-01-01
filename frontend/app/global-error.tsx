"use client";
import "./globals.css";
import { kanit } from "./fonts";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { ErrorPage } from "@/components/layout/error-page";
export default function GlobalError() {
  return (
    <html lang="th" className={kanit.className}>
      <body>
        <ThemeProvider>
          <ErrorPage code="500" />
        </ThemeProvider>
      </body>
    </html>
  );
}

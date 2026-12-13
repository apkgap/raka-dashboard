import localFont from "next/font/local";

// Kanit is bundled, not fetched from a CDN: the dashboard is an internal tool
// that must render Thai text even when the host has no access to Google Fonts.
// The TTF files carry the Thai and Latin subsets together.
export const kanit = localFont({
  src: [
    { path: "../public/fonts/kanit/Kanit-Light.ttf", weight: "300", style: "normal" },
    { path: "../public/fonts/kanit/Kanit-Regular.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/kanit/Kanit-Medium.ttf", weight: "500", style: "normal" },
    { path: "../public/fonts/kanit/Kanit-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../public/fonts/kanit/Kanit-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-kanit",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

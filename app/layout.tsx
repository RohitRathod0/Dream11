import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Display face for numbers and headings (scoreboard look). Not a variable font, so weights are listed.
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["600", "700", "800"] });

export const metadata: Metadata = {
  title: "Team India Live",
  description: "India's medal race, what's needed, catch-up and rules: a replay of India's final day at Aichi-Nagoya 2026.",
};

export const viewport: Viewport = { themeColor: "#0A0F1E", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${barlow.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}

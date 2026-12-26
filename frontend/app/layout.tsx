import type { Metadata, Viewport } from "next";
import {
  Instrument_Serif,
  JetBrains_Mono,
  Noto_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Tamil,
  Noto_Serif_Devanagari,
  Noto_Serif_Tamil,
} from "next/font/google";
import "./globals.css";

// Body
const notoSans = Noto_Sans({ subsets: ["latin"], variable: "--font-noto-sans", display: "swap" });
// Display (cinematic serif) + slate labels (mono)
const instrument = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });
// Indian scripts load only when their glyphs appear (unicode-range), so no preload.
const notoTamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-noto-tamil", display: "swap", preload: false });
const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-devanagari",
  display: "swap",
  preload: false,
});
const serifTamil = Noto_Serif_Tamil({ subsets: ["tamil"], variable: "--font-serif-tamil", display: "swap", preload: false });
const serifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-serif-devanagari",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Voice Acting Coach",
  description: "Get a short scene, hear the other character, act your line, and see how well your voice carried it.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050405",
  colorScheme: "dark",
};

const fontVars = [notoSans, instrument, jetbrains, notoTamil, notoDevanagari, serifTamil, serifDevanagari]
  .map((f) => f.variable)
  .join(" ");

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fontVars} h-full`}>
      <body className="min-h-full font-sans">
        {/* The set: key light, haze, vignette, grain. Purely decorative. */}
        <div className="atmos" aria-hidden="true">
          <div className="atmos__haze" />
          <div className="atmos__beam" />
          <div className="atmos__vignette" />
          <div className="atmos__grain" />
        </div>
        {children}
      </body>
    </html>
  );
}

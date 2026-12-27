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
import { APP_COPY } from "@/constants";
import "./globals.css";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  variable: "--font-noto-sans",
  display: "swap",
});

const instrument = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  variable: "--font-noto-tamil",
  display: "swap",
  preload: false,
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-noto-devanagari",
  display: "swap",
  preload: false,
});

const serifTamil = Noto_Serif_Tamil({
  subsets: ["tamil"],
  variable: "--font-serif-tamil",
  display: "swap",
  preload: false,
});

const serifDevanagari = Noto_Serif_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-serif-devanagari",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: APP_COPY.metaTitle,
  description: APP_COPY.metaDescription,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#eaf4fd",
  colorScheme: "light",
};

const fontVariables = [
  notoSans,
  instrument,
  jetbrains,
  notoTamil,
  notoDevanagari,
  serifTamil,
  serifDevanagari,
]
  .map((font) => font.variable)
  .join(" ");

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${fontVariables} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

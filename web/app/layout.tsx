import type { Metadata } from "next";
import { Epilogue, IBM_Plex_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const epilogue = Epilogue({ variable: "--font-epilogue", subsets: ["latin"], weight: ["400", "600", "700"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400"] });

export const metadata: Metadata = {
  title: { default: "InvestOptics", template: "%s · InvestOptics" },
  metadataBase: new URL("https://investoptics.vercel.app"),
  description:
    "Your Al Meezan mutual fund investments, shaped into a dashboard: what you put in, what it earned, and how each holding grew. Not affiliated with Al Meezan. Not financial advice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${epilogue.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <Toaster position="bottom-right" />
      </body>
    </html>
  );
}

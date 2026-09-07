import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/Providers";
import { IconSprite } from "@/components/icons";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TradieMate | Know where to go. Get paid fast.",
  description:
    "Built for Australian tradies — plumbers, electricians, carpenters, and more. Manage your business from your pocket.",
};

export const viewport: Viewport = {
  themeColor: "#FAFAF8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU" className={`${inter.variable} antialiased`}>
      <body className="bg-base text-ink">
        <IconSprite />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

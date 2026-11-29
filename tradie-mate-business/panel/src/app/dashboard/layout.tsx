import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { DashboardLinksProvider } from "@tradiemate/ui";
import { editorHref, webHomeHref } from "./_links";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "TradieMate Business",
    template: "%s | TradieMate Business",
  },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${inter.variable} antialiased`}>
      <DashboardLinksProvider editorHref={editorHref} backHref={webHomeHref}>
        {children}
      </DashboardLinksProvider>
    </div>
  );
}

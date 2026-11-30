import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { DashboardShell } from "./DashboardShell";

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
    <div className={`${inter.variable} h-full min-h-0 antialiased`}>
      <DashboardShell>{children}</DashboardShell>
    </div>
  );
}

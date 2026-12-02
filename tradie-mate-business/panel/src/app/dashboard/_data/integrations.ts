// Sample data for the Integrations board (design/SiteIntegrations.dc.html).
// Prototype only — no API (ADR-0033).
import type { IconName } from "@tradiemate/ui";

export interface IntegrationSample {
  key: string;
  name: string;
  description: string;
  icon: IconName;
  detail?: string;
  connected?: boolean;
  later?: boolean;
  locked?: boolean;
}

export const integrations: IntegrationSample[] = [
  { key: "stripe", name: "Stripe", description: "Card payments and payouts to your bank.", icon: "card", connected: true, detail: "Payouts to account ending 4821", locked: true },
  { key: "xero", name: "Xero", description: "Sends every invoice and payment to your books.", icon: "chart", connected: true, detail: "Last synced today, 9:02 am" },
  { key: "myob", name: "MYOB", description: "Same as Xero, for businesses that use MYOB.", icon: "chart" },
  { key: "google", name: "Google Business Profile", description: "Show your hours and reviews when people search on Google.", icon: "mapPin" },
  { key: "cal", name: "Calendar", description: "Jobs show up in Google or Apple Calendar, with the time and suburb only.", icon: "calendar" },
  { key: "fb", name: "Facebook page", description: "Post your recent work and reviews to your page.", icon: "message" },
  { key: "hooks", name: "Webhooks and API", description: "Send new enquiries and paid invoices to other tools. For larger businesses.", icon: "puzzle", later: true },
];
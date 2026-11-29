// Dev-only catalogue of src/components/dash (Site* dashboard components).
// Returns 404 in production and is never indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ds";
import { DashLayout, PageHeader, Sidebar, type SidebarGroup } from "@/components/dash";
import { Demo } from "./Demo";

export const metadata: Metadata = {
  title: "Dashboard design catalog · TradieMate",
  robots: { index: false, follow: false },
};

const NAV: SidebarGroup[] = [
  {
    label: "RUN THE BUSINESS",
    items: [
      { label: "Overview", href: "/dash-design", icon: "home" },
      { label: "Enquiries", href: "#enquiries", icon: "mail", badge: 3 },
      { label: "Customers", href: "#customers", icon: "user" },
      { label: "Schedule", href: "#schedule", icon: "calendar", badge: 2 },
      { label: "Payments", href: "#payments", icon: "receipt", dot: "warning" },
      { label: "Reviews", href: "#reviews", icon: "star" },
    ],
  },
  {
    label: "WEBSITE",
    items: [
      { label: "Traffic", href: "#traffic", icon: "analytics" },
      { label: "Edit site", href: "#edit", icon: "window" },
      { label: "Domain", href: "#domain", icon: "globe" },
    ],
  },
  {
    label: "BUSINESS",
    items: [
      { label: "Team", href: "#team", icon: "users" },
      { label: "Reports", href: "#reports", icon: "chart" },
      { label: "Integrations", href: "#integrations", icon: "puzzle" },
      { label: "Settings", href: "#settings", icon: "settings" },
      { label: "Plan and billing", href: "#plan", icon: "card" },
    ],
  },
];

export default function DashDesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <DashLayout
      sidebar={
        <Sidebar
          groups={NAV}
          currentHref="/dash-design"
          workspace={{ name: "Dave's Plumbing", initials: "DP", meta: "3 people", href: "#settings" }}
        />
      }
    >
      <PageHeader
        title="Dave's Plumbing"
        status={{ tone: "positive", label: "Live · last published today, 9:14 am" }}
        actions={
          <>
            <ButtonLink href="#" size="sm" variant="secondary" icon="externalLink" iconPosition="end">
              View site
            </ButtonLink>
            <ButtonLink href="#edit" size="sm">
              Edit site
            </ButtonLink>
          </>
        }
      />
      <div className="mt-8">
        <Demo />
      </div>
    </DashLayout>
  );
}

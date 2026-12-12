import type { SidebarGroup } from "./Sidebar";

export const dashboardWorkspace = {
  name: "Dave's Plumbing",
  initials: "DP",
  meta: "3 people · Brisbane",
  href: "/dashboard/settings",
};

/** Control-panel routes that use the OS shell (ADR-0033, Domain added by
 *  ADR-0048). Builder and customer-preview routes keep the comfortable shell. */
const OS_ROUTES = [
  "/dashboard/enquiries",
  "/dashboard/quotes",
  "/dashboard/schedule",
  "/dashboard/customers",
  "/dashboard/payments",
  "/dashboard/reviews",
  "/dashboard/traffic",
  "/dashboard/domain",
  "/dashboard/insights",
  "/dashboard/team",
  "/dashboard/reports",
  "/dashboard/integrations",
  "/dashboard/settings",
  "/dashboard/plan",
];

export function isOsPanelRoute(pathname: string): boolean {
  if (pathname === "/dashboard") return true;
  return OS_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

export function dashboardNav(editorHref = "/edit-site"): SidebarGroup[] {
  return [
    {
      label: "Run the business",
      items: [
        { label: "Overview", href: "/dashboard", icon: "home" },
        { label: "Enquiries", href: "/dashboard/enquiries", icon: "message", badge: 3 },
        { label: "Quotes", href: "/dashboard/quotes", icon: "document", badge: 4 },
        { label: "Schedule", href: "/dashboard/schedule", icon: "calendar", badge: 2 },
        { label: "Customers", href: "/dashboard/customers", icon: "users" },
        { label: "Payments", href: "/dashboard/payments", icon: "receipt", dot: "warning" },
        { label: "Reviews", href: "/dashboard/reviews", icon: "star" },
      ],
    },
    {
      label: "Website",
      items: [
        { label: "Traffic", href: "/dashboard/traffic", icon: "chart" },
        {
          label: "Edit site",
          href: editorHref,
          icon: "pen",
          related: [
            { label: "Website add-on", href: "/dashboard/intro", icon: "globe" },
            { label: "Choose a style", href: "/dashboard/templates", icon: "window" },
            { label: "Template store", href: "/dashboard/templates/store", icon: "window" },
            { label: "Template preview", href: "/dashboard/templates/preview", icon: "window" },
            { label: "Template purchase", href: "/dashboard/templates/buy", icon: "card" },
            { label: "Published site", href: "/dashboard/published", icon: "externalLink" },
          ],
        },
        {
          label: "Domain",
          href: "/dashboard/domain",
          icon: "globe",
          related: [
            { label: "Customer texts", href: "/dashboard/sms", icon: "message" },
            // /dashboard/track removed (ADR-0042 Phase D): not job tracking; do not wire to POST /public/track.
          ],
        },
      ],
    },
    {
      label: "Business",
      items: [
        {
          label: "Insights",
          href: "/dashboard/insights",
          icon: "analytics",
          related: [
            { label: "Where work comes from", href: "/dashboard/insights/leads", icon: "chart" },
            { label: "Crew", href: "/dashboard/insights/crew", icon: "users" },
            { label: "Repeat work", href: "/dashboard/insights/repeat", icon: "sync" },
          ],
        },
        { label: "Team", href: "/dashboard/team", icon: "users" },
        {
          label: "Reports",
          href: "/dashboard/reports",
          icon: "chart",
          related: [{ label: "Weekly digest", href: "/dashboard/digest", icon: "mail" }],
        },
        { label: "Integrations", href: "/dashboard/integrations", icon: "puzzle" },
        { label: "Settings", href: "/dashboard/settings", icon: "settings" },
        { label: "Plan and billing", href: "/dashboard/plan", icon: "card" },
      ],
    },
  ];
}
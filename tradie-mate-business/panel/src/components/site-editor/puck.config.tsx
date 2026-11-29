// Puck config for the tradie website editor (SiteEditor).
// Blocks are ds/-based components; Puck only provides drag-drop + the field forms.
import type { Config, Data } from "@measured/puck";
import { webAppUrl } from "../../config/web-url";
import {
  Contact,
  type ContactProps,
  Hero,
  type HeroProps,
  Reviews,
  type ReviewsProps,
  Services,
  type ServicesProps,
} from "./blocks";

export type Props = {
  Hero: HeroProps;
  Services: ServicesProps;
  Reviews: ReviewsProps;
  Contact: ContactProps;
};

export const puckConfig: Config<Props> = {
  root: {
    fields: {},
    render: ({ children }) => <div className="bg-tm-canvas text-tm-ink">{children}</div>,
  },
  components: {
    Hero: {
      label: "Hero",
      fields: {
        eyebrow: { type: "text", label: "Eyebrow" },
        title: { type: "text", label: "Heading" },
        lead: { type: "textarea", label: "Lead text" },
        ctaLabel: { type: "text", label: "Button label" },
        ctaHref: { type: "text", label: "Button link" },
      },
      defaultProps: {
        eyebrow: "Licensed plumber · Brisbane",
        title: "Fast, tidy plumbing in Brisbane's inner west",
        lead: "Blocked drains, hot water and bathroom jobs. Upfront quotes, same-week bookings.",
        ctaLabel: "Request a booking",
        ctaHref: "#contact",
      },
      render: Hero,
    },
    Services: {
      label: "Services / price list",
      fields: {
        title: { type: "text", label: "Heading" },
        items: {
          type: "array",
          label: "Services",
          arrayFields: {
            name: { type: "text", label: "Service" },
            detail: { type: "text", label: "Detail" },
            price: { type: "text", label: "Price" },
          },
          defaultItemProps: { name: "New service", detail: "", price: "$0" },
          getItemSummary: (item) => item.name || "Service",
        },
      },
      defaultProps: {
        title: "What I do",
        items: [
          { name: "Blocked drain", detail: "From", price: "$180" },
          { name: "Hot water service", detail: "From", price: "$420" },
          { name: "Tap or toilet repair", detail: "From", price: "$140" },
        ],
      },
      render: Services,
    },
    Reviews: {
      label: "Reviews",
      fields: {
        title: { type: "text", label: "Heading" },
        items: {
          type: "array",
          label: "Reviews",
          arrayFields: {
            quote: { type: "textarea", label: "Quote" },
            author: { type: "text", label: "Author" },
            rating: { type: "number", label: "Rating (1-5)", min: 1, max: 5 },
          },
          defaultItemProps: { quote: "Great job, on time and tidy.", author: "Customer", rating: 5 },
          getItemSummary: (item) => item.author || "Review",
        },
      },
      defaultProps: {
        title: "What customers say",
        items: [
          { quote: "Came same day, fixed the hot water fast. Tidy and fair price.", author: "Sarah K, Paddington", rating: 5 },
          { quote: "Cleared a blocked drain and explained everything. Will use again.", author: "Tom R, Bardon", rating: 5 },
        ],
      },
      render: Reviews,
    },
    Contact: {
      label: "Contact / book",
      fields: {
        title: { type: "text", label: "Heading" },
        body: { type: "textarea", label: "Body" },
        ctaLabel: { type: "text", label: "Button label" },
        ctaHref: { type: "text", label: "Button link" },
      },
      defaultProps: {
        title: "Need a plumber?",
        body: "Send a booking request and I'll reply with a quote.",
        ctaLabel: "Request a booking",
        ctaHref: new URL("/book", webAppUrl).href,
      },
      render: Contact,
    },
  },
};

/** Starter page data (used by the editor and the <Render> preview). */
export const starterData: Data<Props> = {
  root: { props: {} },
  content: [
    { type: "Hero", props: { id: "hero-1", ...puckConfig.components.Hero.defaultProps! } },
    { type: "Services", props: { id: "services-1", ...puckConfig.components.Services.defaultProps! } },
    { type: "Reviews", props: { id: "reviews-1", ...puckConfig.components.Reviews.defaultProps! } },
    { type: "Contact", props: { id: "contact-1", ...puckConfig.components.Contact.defaultProps! } },
  ],
};

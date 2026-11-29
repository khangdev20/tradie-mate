// Public website preview — renders the saved Puck data with <Render>.
// Server component (uses @measured/puck/rsc). Prototype uses the starter data.
import type { Metadata } from "next";
import { Render } from "@measured/puck/rsc";
import { puckConfig, starterData } from "@/components/site-editor/puck.config";

export const metadata: Metadata = {
  title: "Dave's Plumbing | TradieMate site preview",
  description: "Preview of a tradie website built with the editor.",
};

export default function SitePreviewPage() {
  return <Render config={puckConfig} data={starterData} />;
}

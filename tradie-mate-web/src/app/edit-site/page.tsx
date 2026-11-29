// SiteEditor route — Puck drag-drop editor (prototype, no API). Dev/admin tool: noindex.
import type { Metadata } from "next";
import { Editor } from "./Editor";

export const metadata: Metadata = {
  title: "Edit your site | TradieMate",
  robots: { index: false, follow: false },
};

export default function EditSitePage() {
  return <Editor />;
}

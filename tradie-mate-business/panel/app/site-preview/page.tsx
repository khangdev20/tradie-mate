// Server-rendered preview of a design template pack, using the same Puck config as the editor.
import type { Metadata } from "next";
import { Render } from "@measured/puck/rsc";
import { createPuckConfig } from "../../components/site-editor/puck.config";
import { PAGE_KEYS, getPack, packPageToData, type PackPageKey } from "../../components/site-editor/packs";

export const metadata: Metadata = {
  title: "Site preview | TradieMate",
  description: "Preview a tradie website template pack.",
  robots: { index: false, follow: false },
};

export default async function SitePreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ pack?: string; page?: string }>;
}) {
  const params = await searchParams;
  const pack = getPack(params.pack);
  const requested = params.page;
  const page = requested && (PAGE_KEYS as readonly string[]).includes(requested)
    ? (requested as PackPageKey)
    : "home";
  const config = createPuckConfig(pack);

  return <Render config={config} data={packPageToData(pack, page) as never} />;
}

import { DashboardNote, DashboardPage, ButtonLink } from "@tradiemate/ui";
import { TemplateCatalog } from "./TemplateCatalog";
import { editorHref } from "../../_links";
import { SampleDataTag } from "../../../../components/states";

export const metadata = { title: "Template store" };

export default function TemplateStorePage() {
  return (
    <DashboardPage currentHref="/dashboard/templates/store" title="Templates"
      lead="Try any template with your own words, photos and prices. You only pay to publish a paid one, once, and it is yours to keep."
      actions={<><SampleDataTag /><ButtonLink variant="outline" size="sm" href={editorHref}>Back to editor</ButtonLink></>}>
      <div className="mt-6">
        <DashboardNote icon="check" tone="positive">Your site uses <strong className="font-semibold">Local services</strong>. Switching keeps everything you have written; only the layout and style change.</DashboardNote>
      </div>
      <TemplateCatalog />
    </DashboardPage>
  );
}

import { DashboardPage, Eyebrow, ButtonLink } from "@tradiemate/ui";
import { TemplatePicker } from "./TemplatePicker";

export const metadata = { title: "Choose a starting point" };

export default function TemplatesPage() {
  return (
    <DashboardPage currentHref="/dashboard/templates" title="Choose a starting point"
      beforeHeader={<Eyebrow className="mb-1">STEP 1 OF 3</Eyebrow>}
      lead="We fill it in from your profile: name, trade, licences, photos and reviews. You can change any of it, and the order, on the next screen."
      actions={<ButtonLink variant="outline" size="sm" href="/dashboard">Cancel</ButtonLink>}>
      <TemplatePicker />
    </DashboardPage>
  );
}

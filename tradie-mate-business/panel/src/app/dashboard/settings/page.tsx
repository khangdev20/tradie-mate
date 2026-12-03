import { DashboardPage } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";
import { SettingsForms } from "./SettingsForms";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <DashboardPage currentHref="/dashboard/settings" title="Settings" actions={<SampleDataTag />} lead="The details behind the business, your website and who can get in.">
      <SettingsForms />
    </DashboardPage>
  );
}

import { DashboardPage } from "@tradiemate/ui";
import { DomainSetup } from "./DomainSetup";

export const metadata = { title: "Your domain" };

export default function DomainPage() {
  return (
    <DashboardPage currentHref="/dashboard/domain" title="Your domain" lead="Use your own web address, like davesplumbing.com.au.">
      <DomainSetup />
    </DashboardPage>
  );
}

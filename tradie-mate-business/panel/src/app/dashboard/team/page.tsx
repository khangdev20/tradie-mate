import { DashboardPage, SampleAction } from "@tradiemate/ui";
import { TeamDirectory } from "./TeamDirectory";

export const metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <DashboardPage currentHref="/dashboard/team" title="Team"
      lead="Everyone who works under Dave's Plumbing. Each person keeps their own licences."
      actions={<SampleAction size="sm" icon="plus">Invite a person</SampleAction>}>
      <TeamDirectory />
    </DashboardPage>
  );
}

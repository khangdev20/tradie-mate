import { DashboardPage, SampleAction } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";
import { TeamDirectory } from "./TeamDirectory";

export const metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <DashboardPage currentHref="/dashboard/team" title="Team"
      lead="Everyone who works under Dave's Plumbing. Each person keeps their own licences."
      actions={<><SampleDataTag /><SampleAction size="sm">Invite a person</SampleAction></>}>
      <TeamDirectory />
    </DashboardPage>
  );
}

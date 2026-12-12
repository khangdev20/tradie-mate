import { DashboardPage } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";
import { PlanBoard } from "./PlanBoard";

export const metadata = { title: "Plan and billing" };

export default function PlanPage() {
  return (
    <DashboardPage currentHref="/dashboard/plan" title="Plan and billing" actions={<SampleDataTag />} lead="One plan, one bill. The website is an add-on to your TradieMate plan.">
      <PlanBoard />
    </DashboardPage>
  );
}
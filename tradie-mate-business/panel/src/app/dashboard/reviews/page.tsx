import { DashboardPage, SampleAction } from "@tradiemate/ui";
import { ReviewBoard } from "./ReviewBoard";

export const metadata = { title: "Reviews" };

export default function ReviewsPage() {
  return (
    <DashboardPage currentHref="/dashboard/reviews" title="Reviews"
      lead="What customers say about the business. Reply in your own words."
      actions={<SampleAction variant="outline" size="sm" icon="share">Share a review link</SampleAction>}>
      <ReviewBoard />
    </DashboardPage>
  );
}

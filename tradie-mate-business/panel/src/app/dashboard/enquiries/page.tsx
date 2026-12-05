import { DashboardPage } from "@tradiemate/ui";
import { EnquiryInbox } from "./EnquiryInbox";

export const metadata = { title: "Enquiries" };

export default function EnquiriesPage() {
  return (
    <DashboardPage currentHref="/dashboard/enquiries" title="Enquiries"
      lead="Booking and quote requests from your site. When you accept one, the person joins your Customers in the app.">
      <EnquiryInbox />
    </DashboardPage>
  );
}

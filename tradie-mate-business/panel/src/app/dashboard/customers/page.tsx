import { DashboardPage, SampleAction } from "@tradiemate/ui";
import { CustomerDirectory } from "./CustomerDirectory";

export const metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <DashboardPage currentHref="/dashboard/customers" title="Customers"
      lead="Everyone you have worked for. People from your website join here when you accept their job."
      actions={<><SampleAction size="sm" variant="outline">Export CSV</SampleAction><SampleAction size="sm">Add customer</SampleAction></>}>
      <CustomerDirectory />
    </DashboardPage>
  );
}

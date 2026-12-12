import { Suspense } from "react";
import { CustomerDirectory } from "./CustomerDirectory";

export const metadata = { title: "Customers" };

export default function CustomersPage() {
  // CustomerDirectory reads ?customer= (View customer deep link), so it needs a Suspense boundary.
  return (
    <Suspense>
      <CustomerDirectory />
    </Suspense>
  );
}

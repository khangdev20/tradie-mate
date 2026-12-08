import { BusinessBadge, DashboardPage, MessageBubble } from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";

export const metadata = { title: "Customer texts" };

export default function SiteSmsPage() {
  return (
    <DashboardPage currentHref="/dashboard/sms" title="DavesPlumb" width="phone" actions={<SampleDataTag />} lead="Text message · replies not supported"
      titleClassName="text-lg!" className="justify-center px-4 text-center"
      contentClassName="overflow-hidden rounded-tm-feature border border-tm-hairline bg-tm-surface"
      beforeHeader={<div className="mb-2 flex justify-center pt-5"><BusinessBadge /></div>}>
      <ol aria-label="Example texts from Dave’s Plumbing" className="mt-4 space-y-4 px-4 pb-4">
        <MessageBubble date="Mon 1 Dec, 4:12 pm">Booking confirmed: Tue 2 Dec, 8 to 10 am. Details: <span className="break-all font-medium text-tm-workspace">davesplumbing.com.au/q/R7c2</span></MessageBubble>
        <MessageBubble date="Tue 2 Dec, 7:58 am" linkPreview={
          <span className="inline-flex max-w-[92%] items-start gap-2 rounded-tm-control border border-tm-hairline px-3 py-2 text-left text-[13px]">
            <BusinessBadge /><span><strong className="block font-semibold">Dave&apos;s Plumbing</strong><span className="block">Dave is on his way</span><span className="block text-[12px] text-tm-muted">davesplumbing.com.au</span></span>
          </span>
        }>Dave is on his way, about 25 min. Follow him live: <span className="break-all font-medium text-tm-workspace">davesplumbing.com.au/t/8fK2</span></MessageBubble>
        <MessageBubble date="Tue 2 Dec, 11:40 am">Invoice INV 1042, $286.00 incl. GST. Pay by card: <span className="break-all font-medium text-tm-workspace">davesplumbing.com.au/pay/K3v9</span></MessageBubble>
        <MessageBubble date="Thu 4 Dec, 10:00 am">How did we go? Leave a review: <span className="break-all font-medium text-tm-workspace">davesplumbing.com.au/r/Lp9</span></MessageBubble>
      </ol>
      <p className="border-t border-tm-hairline bg-tm-fill px-4 py-4 text-[13px] text-tm-muted">Every link opens on davesplumbing.com.au because Dave connected his own domain. Without one, links use daves-plumbing.tradiemate.site.</p>
    </DashboardPage>
  );
}

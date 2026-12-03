import {
  BusinessBadge,
  DashboardPage,
  Meter,
  SampleAction,
  TrackingMap,
  WebsiteAddress,
  Avatar,
  StatusText,
} from "@tradiemate/ui";
import { SampleDataTag } from "../../../components/states";

export const metadata = { title: "Customer tracking" };

export default function SiteTrackPage() {
  return (
    <DashboardPage currentHref="/dashboard/track" title="Dave's Plumbing" width="phone"
      titleClassName="text-[15px]! tracking-normal!"
      contentClassName="overflow-hidden rounded-tm-feature border border-tm-hairline bg-tm-surface"
      className="items-center! gap-3! px-4 py-2"
      beforeHeader={<div className="bg-tm-fill p-2"><WebsiteAddress>davesplumbing.com.au</WebsiteAddress></div>}
      leading={<BusinessBadge />}
      actions={<><SampleDataTag /><p className="text-[12px] text-tm-muted">Booking 2 Dec</p></>}>
      <TrackingMap />
      <div className="relative -mt-6 rounded-t-tm-feature bg-tm-surface px-5 pb-5 pt-6">
        <h2 className="text-tm-small text-tm-muted">Arriving in <strong className="block text-[44px] font-semibold leading-tight tracking-tight text-tm-ink">8 min</strong></h2>
        <div className="mt-3"><Meter value={72} /></div>
        <div className="mt-5 flex items-center gap-3">
          <Avatar name="Dave" size={48} tone="soft" />
          <div><p className="text-tm-body font-semibold">Dave Mitchell</p><p className="text-[13px] text-tm-muted">4.8 rating · White Hilux, 123 ABC</p></div>
        </div>
        <p className="mt-3"><StatusText emphasis="quiet">Licence and insurance checked 12 Nov</StatusText></p>
        <div className="mt-6">
          <SampleAction fullWidth className="bg-tm-workspace!">Call Dave</SampleAction>
          <SampleAction variant="text" fullWidth size="sm" className="text-tm-danger-text!">Change or cancel</SampleAction>
          <p className="text-center text-[12px] text-tm-muted">Dave&apos;s Plumbing, ABN 51 824 753 556, is an independent business. Tracking by TradieMate.</p>
        </div>
      </div>
    </DashboardPage>
  );
}

import {
  CardHeading,
  DashCard,
  DashboardPage,
  DayTimeline,
  Eyebrow,
  Meter,
  Photo,
  SampleAction,
  SearchInput,
  TextLink,
  ButtonLink,
  Icon,
  Pill,
  StatusText,
  type IconName,
} from "@tradiemate/ui";
import { editorHref } from "./_links";

export const metadata = { title: "Overview" };

const today = [
  { name: "Dave", jobs: [
    { title: "Hot water", note: "Paddington", start: 5, length: 15 },
    { title: "Blocked drain", note: "Milton · On site", start: 25, length: 22, current: true },
    { title: "Tap repair", note: "Red Hill", start: 60, length: 15 },
  ] },
  { name: "Minh", jobs: [
    { title: "Bathroom", note: "Ashgrove", start: 10, length: 20 },
    { title: "Toilet", note: "8 min away", start: 40, length: 16, current: true },
    { title: "Grease trap", note: "Waiting on reply", start: 75, length: 22, waiting: true },
  ] },
];

const tasks: { title: string; detail: string; href: string; action: string; icon: IconName }[] = [
  { title: "3 new enquiries", detail: "Sarah K. wants hot water fixed tomorrow", href: "/dashboard/enquiries", action: "Reply", icon: "message" },
  { title: "2 jobs nobody has", detail: "Outdoor tap, Red Hill · Cooktop, Ashgrove", href: "/dashboard/schedule", action: "Give out", icon: "calendar" },
  { title: "$860.00 overdue", detail: "Hamilton Cafe · Priya N.", href: "/dashboard/payments", action: "Remind", icon: "receipt" },
  { title: "Minh's licence ends 16 Dec", detail: "He can upload the new one in the app", href: "/dashboard/team", action: "Nudge", icon: "document" },
  { title: "2 reviews to reply to", detail: "Tom R. · George H.", href: "/dashboard/reviews", action: "Reply", icon: "star" },
];

export default function OverviewPage() {
  return (
    <DashboardPage currentHref="/dashboard" title="Morning, Dave. Two jobs on the go." titleClassName="text-[28px]!"
      beforeHeader={<p className="mb-1 text-[13px] text-tm-muted">Saturday 29 November</p>}
      actions={<><SearchInput label="Search jobs, customers, invoices" placeholder="Search jobs, customers, invoices" type="search" className="w-[295px]!" readOnly /><ButtonLink href="/dashboard/schedule" icon="plus" size="sm">New job</ButtonLink></>}>
      <div className="mt-5 grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.2fr_1.25fr_minmax(242px,0.8fr)]">
        <DashCard tone="outline" className="flex min-h-[291px] flex-col bg-tm-surface!">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Eyebrow>PAID THIS MONTH</Eyebrow>
            <Pill tone="soft" className="bg-tm-cta-tint! text-tm-cta-tint-text!">+18% on October</Pill>
          </div>
          <p className="mt-3 text-[52px] font-semibold leading-none tracking-[-2px]"><span className="align-top text-[32px]">$</span>12,480</p>
          <p className="mt-2 text-[13px] text-tm-muted">Includes GST · $3,420.00 still owed to you</p>
          <div className="mt-auto pt-5">
            <Meter value={92} />
            <div className="mt-2 flex flex-wrap justify-between gap-1 text-[13px]"><span><strong className="font-semibold">$11,484</strong> is yours</span><span className="text-tm-warn-text"><strong className="font-semibold">$996</strong> keep for BAS</span></div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 border-t border-tm-hairline text-[13px]">
              <span>Next 30 days: <strong className="font-semibold">+$9,860</strong> in · <strong className="font-semibold">$2,410</strong> out</span>
              <TextLink href="/dashboard/insights">Insights</TextLink>
            </div>
          </div>
        </DashCard>
        <DashCard as="section" className="relative flex min-h-[291px] flex-col justify-between overflow-hidden bg-tm-ink! p-5 text-tm-surface">
          <Photo name="drain" alt="" className="absolute! inset-0 opacity-45" />
          <StatusText tone="positive" className="relative self-start rounded-full bg-tm-surface px-3 py-1">LIVE · Dave on site</StatusText>
          <div className="relative">
            <h2 className="text-[24px] font-semibold tracking-tight">Blocked kitchen drain</h2>
            <p className="mt-1 text-tm-small">Priya N. · Milton · started 9:42 am</p>
            <div className="mt-3 flex flex-wrap gap-2"><ButtonLink href="/dashboard/schedule" size="sm" variant="onForest">Open job</ButtonLink><SampleAction size="sm" variant="outlineOnForest">Call Dave</SampleAction></div>
          </div>
        </DashCard>
        <DashCard as="section" tone="outline" className="overflow-hidden bg-tm-surface! p-0!">
          <div className="relative">
            <Photo name="van" alt="" className="h-[133px]" sizes="280px" />
            <ButtonLink href="/dashboard/published" variant="onForest" size="sm" className="absolute left-3 top-3 rounded-full! px-3!" icon="externalLink">davesplumbing.com.au</ButtonLink>
          </div>
          <div className="p-4">
            <h2 className="sr-only">Your website</h2>
            <p className="flex items-baseline gap-2 text-[13px] text-tm-muted"><strong className="text-3xl font-semibold text-tm-ink">412</strong> visits · 9 booking requests</p>
            <div className="mt-4 flex flex-wrap gap-2"><ButtonLink href={editorHref} size="sm" variant="secondary">Edit site</ButtonLink><ButtonLink href="/dashboard/traffic" size="sm" variant="secondary">Traffic</ButtonLink></div>
          </div>
        </DashCard>
      </div>
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(315px,0.6fr)]">
        <div className="min-w-0 space-y-4">
          <DashCard as="section" tone="outline" className="bg-tm-surface! p-4">
            <div className="flex items-center justify-between"><CardHeading>Today</CardHeading><ButtonLink href="/dashboard/schedule" size="sm" variant="secondary">Week view</ButtonLink></div>
            <DayTimeline crews={today} now={{ label: "10:24", position: 36 }} />
          </DashCard>
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2"><CardHeading lead="Shows on your site">Recent work</CardHeading><ButtonLink href={editorHref} size="sm" variant="secondary">Choose photos</ButtonLink></div>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <figure>
                <Photo name="sink" alt="" className="h-[115px] rounded-tm-control" sizes="240px" />
                <figcaption className="mt-1"><p className="font-medium">Kitchen sink trap</p><p className="text-[13px] text-tm-muted">Paddington · Tue</p><StatusText>Paid $180.00</StatusText></figcaption>
              </figure>
              <DashCard tone="outline" className="flex flex-col items-center justify-center border-dashed p-3 text-center">
                <Icon name="camera" size={22} />
                <TextLink href={editorHref}>Add photos from a job</TextLink>
                <p className="text-[12px] text-tm-muted">Jobs with photos get more bookings</p>
              </DashCard>
              <figure>
                <Photo name="bathroom" alt="" className="h-[115px] rounded-tm-control" sizes="240px" />
                <figcaption className="mt-1"><p className="font-medium">Bathroom rough-in</p><p className="text-[13px] text-tm-muted">Ashgrove · Fri</p><StatusText>Paid $1,960.00</StatusText></figcaption>
              </figure>
            </div>
          </section>
        </div>
        <DashCard as="section" tone="outline" className="bg-tm-surface! p-4">
          <div className="flex items-center justify-between"><CardHeading>Needs you</CardHeading><Pill tone="soft" className="bg-tm-danger-tint! text-tm-danger-text!">5 things</Pill></div>
          <ul className="mt-2 divide-y divide-tm-hairline">
            {tasks.map((task) => (
              <li key={task.href} className="flex items-center gap-2.5 py-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-tm-fill"><Icon name={task.icon} size={18} /></span>
                <div className="flex-1"><p className="font-semibold">{task.title}</p><p className="text-[13px] text-tm-muted">{task.detail}</p></div>
                <ButtonLink href={task.href} variant="secondary" size="sm" aria-label={`${task.action}: ${task.title}`}>{task.action}</ButtonLink>
              </li>
            ))}
          </ul>
        </DashCard>
      </div>
      <div className="mt-4 flex w-fit max-w-full flex-wrap items-center gap-3 rounded-tm-card bg-tm-ink px-4 py-2 text-tm-surface xl:ml-auto">
        <span className="grid size-9 place-items-center rounded-lg bg-tm-cta"><Icon name="check" size={18} /></span>
        <div><p className="font-semibold">Paid $286.00</p><p className="text-[13px]">Sarah K. · INV 1042 · by card</p></div>
        <ButtonLink href="/dashboard/payments" variant="outlineOnForest" size="sm" aria-label="View Sarah K.’s payment">View</ButtonLink>
      </div>
    </DashboardPage>
  );
}

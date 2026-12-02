import {
  ButtonLink,
  DashboardPage,
  Group,
  GroupHeader,
  GroupRow,
  Icon,
  SearchInput,
  StatBand,
  Tag,
} from "@tradiemate/ui";
import { editorHref } from "./_links";
import {
  overviewDateLine,
  overviewPayments,
  overviewStats,
  overviewTasks,
  overviewToday,
  overviewWebsite,
} from "./_data/overview";

export const metadata = { title: "Overview" };

const CHIP: Record<(typeof overviewTasks)[number]["chip"], string> = {
  green: "bg-tm-os-tag-green-bg text-tm-forest",
  neutral: "bg-tm-os-row-line text-tm-os-tag-neutral-text",
  red: "bg-tm-danger-tint text-tm-danger-text",
  amber: "bg-tm-os-tag-amber-bg text-tm-os-tag-amber-text",
};

const SUB_TONE = { positive: "text-tm-cta", warning: "text-tm-warn-text" } as const;

export default function OverviewPage() {
  return (
    <DashboardPage
      title="Overview"
      actions={
        <>
          <SearchInput label="Search jobs, customers, invoices" placeholder="Search jobs, customers, invoices" type="search" readOnly />
          <ButtonLink href="/dashboard/schedule" icon="plus">New job</ButtonLink>
        </>
      }
    >
      <p className="mb-3 text-[13px] text-tm-os-muted">{overviewDateLine}</p>
      <StatBand
        items={overviewStats.map(({ label, value, sub, subTone }) => ({
          label,
          value,
          sub: subTone ? <span className={SUB_TONE[subTone]}>{sub}</span> : sub,
        }))}
      />
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Group aria-label="Today">
            <GroupHeader actions={<ButtonLink href="/dashboard/schedule" size="sm" variant="secondary">Week view</ButtonLink>}>
              Today
            </GroupHeader>
            {overviewToday.map((job) => (
              <GroupRow key={`${job.time}-${job.work}`}>
                <span className="w-14 shrink-0 text-tm-os-muted tabular-nums">{job.time}</span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {job.work} <span className="font-normal text-tm-os-muted">· {job.suburb}</span>
                </span>
                <span className="hidden w-16 shrink-0 text-tm-os-muted sm:block">{job.person}</span>
                <span className="flex w-[132px] shrink-0 justify-end">
                  <Tag tone={job.tone}>{job.status}</Tag>
                </span>
              </GroupRow>
            ))}
          </Group>
          <Group aria-label="Your website">
            <GroupHeader
              actions={
                <>
                  <ButtonLink href={editorHref} size="sm" variant="secondary">Edit site</ButtonLink>
                  <ButtonLink href="/dashboard/traffic" size="sm" variant="secondary">Traffic</ButtonLink>
                </>
              }
            >
              Your website
            </GroupHeader>
            <GroupRow>
              <span className="flex-1">Visits this month</span>
              <span className="font-medium tabular-nums">{overviewWebsite.visits}</span>
            </GroupRow>
            <GroupRow>
              <span className="flex-1">Booking requests</span>
              <span className="font-medium tabular-nums">{overviewWebsite.requests}</span>
            </GroupRow>
            <GroupRow>
              <span className="flex-1">Last published</span>
              <span className="text-tm-os-muted">{overviewWebsite.published}</span>
            </GroupRow>
          </Group>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Group aria-label="Needs you">
            <GroupHeader actions={<Tag tone="danger" dot={false}>5 things</Tag>}>Needs you</GroupHeader>
            {overviewTasks.map((task) => (
              <GroupRow key={task.href} className="min-h-[52px]!">
                <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-[7px] ${CHIP[task.chip]}`}>
                  <Icon name={task.icon} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{task.title}</span>
                  <span className="mt-px block truncate text-[12px] text-tm-os-muted">{task.detail}</span>
                </span>
                <ButtonLink href={task.href} size="sm" variant="secondary" aria-label={`${task.action}: ${task.title}`}>
                  {task.action}
                </ButtonLink>
              </GroupRow>
            ))}
          </Group>
          <Group aria-label="Recent payments">
            <GroupHeader actions={<ButtonLink href="/dashboard/payments" size="sm" variant="secondary">All payments</ButtonLink>}>
              Recent payments
            </GroupHeader>
            {overviewPayments.map((payment) => (
              <GroupRow key={payment.meta}>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium">{payment.name}</span>{" "}
                  <span className="text-tm-os-muted">· {payment.meta}</span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{payment.amount}</span>
                <span className="w-14 shrink-0 text-right text-tm-os-muted">{payment.when}</span>
              </GroupRow>
            ))}
          </Group>
        </div>
      </div>
    </DashboardPage>
  );
}
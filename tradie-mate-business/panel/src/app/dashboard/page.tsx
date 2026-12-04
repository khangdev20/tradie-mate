'use client'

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
import { useOverview } from "../../lib/queries/facade";
import { overviewTiles, overviewToday, overviewTasks, overviewPayments, overviewWebsite } from "../../lib/adapters/wave23";
import { ErrorState, LoadingState } from "../../components/states";
import { BUSINESS_TZ } from "../../lib/format";
import { editorHref } from "./_links";

const CHIP: Record<string, string> = {
  green: "bg-tm-os-tag-green-bg text-tm-forest",
  neutral: "bg-tm-os-row-line text-tm-os-tag-neutral-text",
  red: "bg-tm-danger-tint text-tm-danger-text",
  amber: "bg-tm-os-tag-amber-bg text-tm-os-tag-amber-text",
};

/** Revenue-style deltas: up is good (CTA), down is bad (danger). Words stay in the note. */
const REVENUE_SUB_TONE = { positive: "text-tm-cta", warning: "text-tm-danger-text" } as const;
const WARN_SUB = "text-tm-warn-text";

function overviewDateLine(now = new Date()): string {
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: BUSINESS_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

export default function OverviewPage() {
  const overview = useOverview();
  // `/v1/overview` sends `{ core, native }` (ADR-0042 D1).
  const data = overview.data?.core;
  const native = overview.data?.native;
  const tiles = data ? overviewTiles(data) : [];
  const website = native ? overviewWebsite(native) : null;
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
      {overview.isLoading && <LoadingState label="Loading overview" />}
      {overview.error && <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />}
      {data && (
        <>
          <p className="mb-3 text-[13px] text-tm-os-muted">{overviewDateLine()}</p>
          {tiles.length ? (
            <StatBand
              items={tiles.map(({ label, value, sub, subTone }) => ({
                label,
                value,
                sub: subTone === "warning" && label === "Owed to you"
                  ? <span className={WARN_SUB}>{sub}</span>
                  : subTone
                    ? <span className={REVENUE_SUB_TONE[subTone]}>{sub}</span>
                    : sub,
              }))}
            />
          ) : null}
          <div className={`${tiles.length ? "mt-4 " : ""}grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]`}>
            <div className="flex min-w-0 flex-col gap-4">
              <Group aria-label="Today">
                <GroupHeader actions={<ButtonLink href="/dashboard/schedule" size="sm" variant="secondary">Week view</ButtonLink>}>
                  Today
                </GroupHeader>
                {overviewToday(data).map((job) => (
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
                {!data.today.length && <GroupRow><span className="text-tm-os-muted">No jobs today.</span></GroupRow>}
              </Group>
              {website && website.length ? (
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
                  {website.map((stat) => (
                    <GroupRow key={stat.label}>
                      <span className="min-w-0 flex-1 truncate text-tm-os-muted">{stat.label}</span>
                      <span className="shrink-0 font-medium tabular-nums">{stat.value}</span>
                    </GroupRow>
                  ))}
                </Group>
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <Group aria-label="Needs you">
                <GroupHeader actions={<Tag tone="danger" dot={false}>{data.needsAttention.length} things</Tag>}>Needs you</GroupHeader>
                {overviewTasks(data).map((task) => (
                  <GroupRow key={task.title} className="min-h-[52px]!">
                    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-[7px] ${CHIP[task.chip]}`}>
                      <Icon name={task.icon} size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{task.title}</span>
                      {task.detail ? <span className="mt-px block truncate text-[12px] text-tm-os-muted">{task.detail}</span> : null}
                    </span>
                    <ButtonLink href={task.href} size="sm" variant="secondary" aria-label={`${task.action}: ${task.title}`}>
                      {task.action}
                    </ButtonLink>
                  </GroupRow>
                ))}
                {!data.needsAttention.length && <GroupRow><span className="text-tm-os-muted">Nothing needs you right now.</span></GroupRow>}
              </Group>
              {data.money ? (
              <Group aria-label="Recent payments">
                <GroupHeader actions={<ButtonLink href="/dashboard/payments" size="sm" variant="secondary">All payments</ButtonLink>}>
                  Recent payments
                </GroupHeader>
                {overviewPayments(data).map((payment) => (
                  <GroupRow key={`${payment.name}-${payment.when}`}>
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{payment.name}</span>
                      {payment.meta ? <span className="text-tm-os-muted"> · {payment.meta}</span> : null}
                    </span>
                    <span className="shrink-0 font-medium tabular-nums">{payment.amount}</span>
                    <span className="w-14 shrink-0 text-right text-tm-os-muted">{payment.when}</span>
                  </GroupRow>
                ))}
                {!data.recentPayments.length && <GroupRow><span className="text-tm-os-muted">No recent payments.</span></GroupRow>}
              </Group>
              ) : null}
            </div>
          </div>
        </>
      )}
    </DashboardPage>
  );
}

import { Avatar, ButtonLink, DashboardNote, StackedBar } from "@tradiemate/ui";
import { InsightsPage } from "../InsightsPage";
import { crewInsights } from "../../_data/insights";

export const metadata = { title: "Crew insights" };

export default function InsightsCrewPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/crew">
      <div className="grid items-start gap-[18px] lg:grid-cols-2 xl:grid-cols-3">
        {crewInsights.map((person) => (
          <section key={person.name} className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-6! py-[22px]!">
            <div className="flex items-center gap-3">
              <Avatar name={person.name} size={40} className={person.avatarClass} />
              <div>
                <h2 className="font-semibold">{person.name}</h2>
                <p className="text-[13px] text-tm-muted">{person.role}</p>
              </div>
            </div>
            <div className="mt-[18px]">
              <p className="flex justify-between gap-2 text-[13px]">
                <span>Time paid for by customers</span>
                <strong className="font-semibold">{person.share}%</strong>
              </p>
              <StackedBar
                legend={false}
                barClassName="mt-2! h-3.5! rounded-[5px]!"
                parts={[
                  { label: `On the job ${person.hours}h`, share: person.share, colorClassName: "bg-tm-forest" },
                  { label: `Driving ${person.driving}h`, share: person.driveShare, colorClassName: "bg-tm-os-labour" },
                ]}
              />
              <p className="mt-1.5 flex flex-wrap gap-4 text-[12px] text-tm-muted">
                <span>On the job {person.hours}h</span>
                <span>Driving {person.driving}h</span>
                <span>Other {person.other}h</span>
              </p>
            </div>
            <dl className="mt-[18px] grid grid-cols-2 gap-3">
              <div><dt className="text-[13px] text-tm-muted">Work done</dt><dd className="text-[20px]! font-semibold tabular-nums">{person.work}</dd></div>
              <div><dt className="text-[13px] text-tm-muted">Call-backs to fix</dt><dd className="text-[20px]! font-semibold tabular-nums">{person.callbacks}</dd></div>
            </dl>
            <p className="mt-3 text-[13px] leading-[19px] text-tm-muted">{person.note}</p>
          </section>
        ))}
        <div className="flex flex-col gap-3">
          <DashboardNote tone="positive" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <span className="flex-1"><strong className="font-semibold">Dave drives 96 hours a quarter, 20% of his time.</strong> 11 of his jobs were in Hamilton or Bardon on the same days as Minh. Grouping by area would free about 25 hours.</span>
            <ButtonLink href="/dashboard/schedule" size="sm" variant="secondary" className="shrink-0">Open schedule</ButtonLink>
          </DashboardNote>
          <DashboardNote tone="warning" icon="alert" className="rounded-tm-card! px-5! py-[18px]! leading-[21px]">
            <span className="flex-1"><strong className="font-semibold">Minh&apos;s licence ends 16 Dec.</strong> After that he cannot be given gas or drainage jobs.</span>
            <ButtonLink href="/dashboard/team" size="sm" variant="secondary" className="shrink-0">Nudge</ButtonLink>
          </DashboardNote>
          <section className="tm-metric rounded-tm-card border border-tm-hairline bg-tm-surface px-5 py-[18px]">
            <h2 className="text-[13px]! font-semibold">Not counted yet</h2>
            <p className="mt-1.5 text-[13px] leading-[19px] text-tm-muted">Luke Kelly has not accepted his invite. Jess Rowe works in the office, so her hours are not job hours.</p>
          </section>
        </div>
      </div>
      <p className="mt-4 text-[12px] text-tm-muted">Hours come from starting and finishing jobs in the app, and driving from arrival tracking. Nobody is tracked outside a job.</p>
    </InsightsPage>
  );
}
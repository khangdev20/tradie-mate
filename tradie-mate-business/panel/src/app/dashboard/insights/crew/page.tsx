import { CardHeading, DashCard, DashboardNote, StackedBar, TextLink, Avatar } from "@tradiemate/ui";
import { InsightsPage } from "../InsightsPage";

export const metadata = { title: "Crew insights" };

const crew = [
  { name: "Dave Mitchell", role: "Owner · Plumber", share: 67, hours: 312, driving: 96, driveShare: 21, other: 60,
    work: "$18,940", callbacks: "1 of 61", note: 'Also does quotes and phone calls. 60 of his "other" hours are office work.' },
  { name: "Minh Tran", role: "Plumber", share: 79, hours: 356, driving: 71, driveShare: 16, other: 25,
    work: "$16,110", callbacks: "3 of 58", note: "Most of the drain jobs. Two of the call-backs were the same blocked drain in Milton." },
];

export default function InsightsCrewPage() {
  return (
    <InsightsPage currentHref="/dashboard/insights/crew">
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {crew.map((person) => (
          <DashCard as="section" key={person.name} tone="outline" className="bg-tm-surface!">
            <div className="flex items-center gap-3"><Avatar name={person.name} size={40} className="bg-tm-cta!" /><CardHeading lead={person.role}>{person.name}</CardHeading></div>
            <p className="mb-2 mt-5 flex justify-between gap-2">Time paid for by customers <strong className="font-semibold">{person.share}%</strong></p>
            <StackedBar parts={[
              { label: `On the job ${person.hours}h`, share: person.share, tone: "green" },
              { label: `Driving ${person.driving}h`, share: person.driveShare, tone: "warm" },
              { label: `Other ${person.other}h`, share: 100 - person.share - person.driveShare, tone: "neutral" },
            ]} />
            <dl className="mt-4 grid grid-cols-2 gap-2">
              <div><dt className="text-[13px] text-tm-muted">Work done</dt><dd className="text-2xl font-semibold">{person.work}</dd></div>
              <div><dt className="text-[13px] text-tm-muted">Call-backs to fix</dt><dd className="text-2xl font-semibold">{person.callbacks}</dd></div>
            </dl>
            <p className="mt-3 text-[13px] text-tm-muted">{person.note}</p>
          </DashCard>
        ))}
        <div className="space-y-3">
          <DashboardNote tone="positive"><strong className="font-semibold">Dave drives 96 hours a quarter, 20% of his time.</strong> 11 of his jobs were in Hamilton or Bardon on the same days as Minh. Grouping by area would free about 25 hours.<div><TextLink href="/dashboard/schedule">Open schedule</TextLink></div></DashboardNote>
          <DashboardNote tone="warning" icon="alert"><strong className="font-semibold">Minh&apos;s licence ends 16 Dec.</strong> After that he cannot be given gas or drainage jobs.<div><TextLink href="/dashboard/team">Nudge</TextLink></div></DashboardNote>
          <DashCard><CardHeading lead="Luke Kelly has not accepted his invite. Jess Rowe works in the office, so her hours are not job hours.">Not counted yet</CardHeading></DashCard>
        </div>
      </div>
      <p className="mt-4 text-[13px] text-tm-muted">Hours come from starting and finishing jobs in the app, and driving from arrival tracking. Nobody is tracked outside a job.</p>
    </InsightsPage>
  );
}

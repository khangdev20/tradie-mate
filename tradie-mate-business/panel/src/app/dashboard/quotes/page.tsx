import {
  CardHeading,
  DashCard,
  DashboardNote,
  DashboardPage,
  LeaderRow,
  Meter,
  MetricCards,
  SampleAction,
  TextLink,
  ButtonLink,
  StatusText,
} from "@tradiemate/ui";
import { editorHref } from "../_links";

export const metadata = { title: "Quotes" };

const unopened = [
  { name: "Mark Lim", job: "Gas cooktop · Ashgrove", amount: "$680.00", age: "Sent 8 days ago", note: "Text went to 0417 889 205. Try a call." },
  { name: "Unit 4, 22 Lang Pde", job: "Blocked drain · Toowong", amount: "$300.00", age: "Sent 9 days ago" },
];
const opened = [
  { name: "Tom Ridley", job: "Ensuite renovation · Bardon", amount: "$14,200.00", age: "6 days", note: "Opened again last night at 9:40 pm. He is close to deciding." },
  { name: "Alex Patel", job: "Hot water replacement · Kelvin Grove", amount: "$2,450.00", age: "Today" },
  { name: "Hamilton Cafe", job: "Backflow test · Hamilton", amount: "$220.00", age: "7 days" },
  { name: "Nora Brook", job: "Shower mixer · Paddington", amount: "$400.00", age: "2 days" },
  { name: "Jen Wallace", job: "Tap and toilet · Red Hill", amount: "$390.00", age: "Yesterday" },
];
const won = [
  ["Sarah Kowalski · hot water", "$2,380.00"], ["Milton Court BC · roof drain", "$540.00"],
  ["George Hall · 3 toilets", "$1,960.00"], ["Priya Nair · drain", "$220.00"], ["3 more", "$4,220.00"],
];

export default function QuotesPage() {
  return (
    <DashboardPage currentHref="/dashboard/quotes" title="Quotes" lead="Every price you have sent, and who still has to say yes."
      actions={<><ButtonLink href={editorHref} variant="outline" size="sm">Price list</ButtonLink><SampleAction size="sm">New quote</SampleAction></>}>
      <div className="mt-6">
        <MetricCards items={[
          { label: "Win rate this month", value: "34%", note: "↓ from 41% in October" },
          { label: "Waiting on a yes", value: "$18,640", note: "7 quotes" },
          { label: "Time to first reply", value: "2h 10m", note: "Average for new enquiries" },
          { label: "Average won quote", value: "$1,331", note: "Up from $1,120" },
        ]} />
      </div>
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[1fr_1fr_minmax(270px,340px)]">
        <section className="space-y-3">
          <CardHeading>Not opened <span className="text-tm-muted">2</span></CardHeading>
          {unopened.map((quote) => <QuoteCard key={quote.name} quote={quote} status="Not opened" />)}
          <DashCard className="space-y-3 p-4">
            <CardHeading lead="Share of quotes won, by how fast you first replied (last 90 days)">Fast replies win</CardHeading>
            {[["Within 1 hour", 58], ["Same day", 37], ["Next day or later", 19]].map(([label, value]) => (
              <div key={label}><LeaderRow label={label} value={`${value}%`} /><Meter value={Number(value)} /></div>
            ))}
          </DashCard>
        </section>
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <CardHeading>Opened <span className="text-tm-muted">5</span></CardHeading>
            <SampleAction size="sm" variant="text">Nudge the 4 older than 5 days</SampleAction>
          </div>
          {opened.map((quote) => <QuoteCard key={quote.name} quote={quote} status={quote.note ? "Opened 3 times" : "Opened"} />)}
        </section>
        <div className="space-y-4">
          <DashCard>
            <CardHeading lead="7 quotes · $9,320.00">Won this month</CardHeading>
            {won.map(([label, amount]) => <LeaderRow key={label} label={label} value={amount} />)}
          </DashCard>
          <DashCard>
            <CardHeading>Why you lost 6</CardHeading>
            <LeaderRow label="Price" value="3" /><LeaderRow label="Went quiet" value="2" /><LeaderRow label="Chose someone faster" value="1" />
            <div className="mt-3"><DashboardNote tone="warning">All 3 lost on price were over $3,000. Try offering a payment plan on big jobs.</DashboardNote></div>
          </DashCard>
        </div>
      </div>
    </DashboardPage>
  );
}

function QuoteCard({ quote, status }: { quote: (typeof opened)[number]; status: string }) {
  return (
    <DashCard tone="outline" className="p-4">
      <div className="flex flex-wrap justify-between gap-1">
        <div><h3 className="font-semibold">{quote.name}</h3><p className="text-[13px] text-tm-muted">{quote.job}</p></div>
        <strong className="font-semibold">{quote.amount}</strong>
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-2">
        <p className="text-[13px] text-tm-muted">{quote.age}</p>
        <StatusText tone={status === "Not opened" ? "warning" : "positive"}>{status}</StatusText>
      </div>
      {quote.note ? <p className="mt-3 border-t border-tm-hairline pt-2 text-[13px] text-tm-muted">{quote.note}</p> : null}
      {quote.name === "Tom Ridley" ? <TextLink href="/dashboard/customers">View customer</TextLink> : null}
    </DashCard>
  );
}

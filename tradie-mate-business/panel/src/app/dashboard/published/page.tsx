import {
  CardHeading,
  DashCard,
  DashInput,
  DashboardPage,
  Eyebrow,
  LeaderRow,
  SampleAction,
  TextLink,
  TornPanel,
  ButtonLink,
  Icon,
  StatusText,
} from "@tradiemate/ui";
import { editorHref } from "../_links";
import { SampleDataTag } from "../../../components/states";

export const metadata = { title: "Dave's Plumbing" };

const services = [
  ["Hot water", "From $180"], ["Blocked drains", "From $150"], ["Bathrooms", "Quote"],
  ["Gas fitting", "Quote"], ["Emergency call-outs", "From $250"],
];
const recent = ["Hot water unit", "Blocked drain", "Kitchen tap", "Bathroom"];
const reviews = [
  ["Fixed my hot water on the same day and left the place spotless.", "Sarah K. · Paddington"],
  ["Quote was exactly what I paid. Turned up when he said he would.", "Tom R. · Bardon"],
  ["Cleared a drain two others could not. Would call again.", "Priya N. · Milton"],
];

export default function PublishedSitePage() {
  return (
    <DashboardPage currentHref="/dashboard/published"
      title="Hot water, drains and bathrooms in Brisbane's inner west"
      lead="Licensed plumber. I give you a fixed quote before I start, and I text you when I am on my way."
      beforeHeader={<PublishedHeader />}
      titleClassName="text-[39px]! leading-[1.05]! tracking-[-1.6px]! xl:text-[56px]!"
      leadClassName="mt-4! max-w-[530px] text-tm-body! leading-relaxed"
      className="grid items-start gap-6 py-8 xl:grid-cols-[1.6fr_1fr] xl:gap-10 xl:py-12"
      belowLead={<div className="mt-5 flex flex-wrap gap-2"><ButtonLink href="#booking">Request booking</ButtonLink><SampleAction variant="secondary">Call 0412 345 678</SampleAction></div>}
      actions={<TornPanel className="w-full max-w-[380px]"><Eyebrow className="border-b border-dashed border-tm-hairline-strong pb-3">LICENSED AND INSURED</Eyebrow>
        <div className="mt-2">
          {["Trade licence", "Public liability insurance", "White Card"].map((item) => (
            <LeaderRow key={item} label={item} value={<StatusText>Checked 12 Nov</StatusText>} />
          ))}
        </div>
        <p className="mt-3 text-[13px] text-tm-muted">Supplied by Dave. Documents checked by TradieMate on 12 Nov. This is not a recommendation.</p>
      </TornPanel>}>
      <section id="services" className="grid gap-5 border-t border-tm-hairline pt-6 sm:grid-cols-[1fr_2fr]">
        <div><h2 className="text-2xl font-semibold tracking-tight">What I do</h2><p className="mt-2 text-tm-small text-tm-muted">Prices are a guide. You get a fixed quote before any work starts.</p></div>
        <div>{services.map(([name, price]) => <LeaderRow key={name} className="border-b border-dashed border-tm-hairline-strong py-3" label={name} value={price} />)}</div>
      </section>
      <section id="work" className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight">Recent work</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {recent.map((name) => <figure key={name}><div aria-hidden className="h-32 rounded-tm-card bg-tm-fill-button lg:h-40" /><figcaption className="mt-2 text-[13px] text-tm-muted">{name}</figcaption></figure>)}
        </div>
      </section>
      <section id="reviews" className="mt-12">
        <h2 className="text-2xl font-semibold tracking-tight">What customers say</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {reviews.map(([quote, author]) => <DashCard key={author}><Eyebrow>5 STARS</Eyebrow><blockquote className="mt-2">{quote}</blockquote><p className="mt-3 text-[13px] text-tm-muted">{author}</p></DashCard>)}
        </div>
      </section>
      <section id="booking" className="mt-12">
        <DashCard className="grid items-center gap-6 sm:grid-cols-2">
          <div><h2 className="text-2xl font-semibold tracking-tight">Book a job or pay an invoice</h2><p className="mt-2 text-tm-small text-tm-muted">Tell Dave what needs fixing and when. Already had work done? Pay your invoice by card here.</p>
            <div className="mt-4 flex flex-wrap gap-2"><SampleAction size="sm">Request booking</SampleAction><SampleAction variant="outline" size="sm">Pay an invoice</SampleAction></div></div>
          <div><DashInput label="Invoice number" defaultValue="INV 1042" /><p className="mt-2 text-[13px] text-tm-muted">You pay Dave directly, not TradieMate.</p></div>
        </DashCard>
      </section>
      <section className="mt-12 grid gap-5 sm:grid-cols-2">
        <div><CardHeading lead="Within 25 km of Paddington QLD. Emergency call-outs on weekends.">Where I work</CardHeading><p className="mt-2 text-tm-muted">0412 345 678</p><p className="break-all text-tm-muted">dave@davesplumbing.com.au</p></div>
        <div className="grid min-h-[155px] place-items-center rounded-tm-card bg-tm-fill-button text-tm-muted"><p className="flex items-center gap-2"><Icon name="mapPin" size={18} />Map of service area</p></div>
      </section>
      <footer className="mt-12 border-t border-tm-hairline pt-4 text-[13px] text-tm-muted">
        <p className="font-semibold text-tm-ink">Dave&apos;s Plumbing · ABN 51 824 753 556</p>
        <p className="mt-1">Dave&apos;s Plumbing is an independent business. Documents shown are supplied by Dave and checked by TradieMate on the date shown.</p>
        <div className="mt-1 flex flex-wrap gap-x-5"><span>Privacy</span><span>Terms</span><span>Website by TradieMate</span></div>
      </footer>
    </DashboardPage>
  );
}

function PublishedHeader() {
  return (
    <header>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-tm-control bg-tm-fill px-4 py-1"><StatusText>davesplumbing.com.au</StatusText><span className="flex items-center gap-2"><SampleDataTag /><TextLink href={editorHref}>Back to editor</TextLink></span></div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-tm-hairline pb-2">
        <p className="text-xl font-semibold tracking-tight">Dave&apos;s Plumbing</p>
        <nav aria-label="Dave’s Plumbing website" className="flex flex-wrap items-center gap-x-4">
          <TextLink href="#services">Services</TextLink><TextLink href="#work">Work</TextLink><TextLink href="#reviews">Reviews</TextLink><ButtonLink href="#booking" size="sm">Book Dave</ButtonLink>
        </nav>
      </div>
    </header>
  );
}

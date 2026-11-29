import { cn } from "../ds/cn";
import { Photo } from "./DashboardContent";

const styles = {
  local: { panel: "bg-tm-cta-tint text-tm-forest", headline: "Your local plumber", image: null, layout: "columns" },
  clean: { panel: "bg-tm-fill text-tm-ink", headline: "Plumbing that shows up", image: null, layout: "center" },
  photo: { panel: "bg-tm-ink text-tm-surface", headline: "Work that speaks for itself", image: "sink", layout: "cover" },
  harbour: { panel: "bg-tm-workspace text-tm-surface", headline: "Hot water, drains and bathrooms", image: "van", layout: "split" },
  night: { panel: "bg-tm-ink text-tm-surface", headline: "Emergency call-outs 24/7", image: null, layout: "center" },
  ironbark: { panel: "bg-tm-warn-tint text-tm-ink", headline: "Built to last", image: "bathroom", layout: "split" },
  bright: { panel: "bg-tm-warn-tint text-tm-ink", headline: "Safe, tidy electrical work", image: null, layout: "columns" },
  garden: { panel: "bg-tm-cta-tint text-tm-forest", headline: "A better place outside", image: "drain", layout: "center" },
} as const;

export type ThumbnailKind = keyof typeof styles;

export function TemplateThumbnail({ kind, className }: { kind: ThumbnailKind; className?: string }) {
  const { panel, headline, image, layout } = styles[kind];
  return (
    <div aria-hidden className={cn("overflow-hidden rounded-[10px] border border-tm-hairline bg-tm-surface p-2 text-left", className)}>
      <div className="flex h-5 items-center justify-between gap-2 px-1 text-[9px] font-semibold">
        <span>Dave&apos;s Plumbing</span><span className="h-2 w-8 rounded-sm bg-tm-fill-button" />
      </div>
      <div className={cn("relative mt-1 flex h-[100px] overflow-hidden rounded-md", panel, layout === "center" && "text-center")}>
        {layout === "cover" && image ? <Photo name={image} alt="" className="absolute! inset-0 opacity-40" sizes="240px" /> : null}
        <div className="relative flex flex-1 flex-col justify-center px-2 py-1">
          <p className="text-[14px] font-semibold leading-tight">{headline}</p>
          <span className={cn("mt-2 h-2.5 w-11 rounded-sm bg-current opacity-70", layout === "center" && "mx-auto")} />
        </div>
        {image && layout === "split" ? <Photo name={image} alt="" className="m-2 ml-0 w-2/5 rounded-md" sizes="140px" /> : null}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">{[0, 1, 2].map((i) => <span key={i} className="h-4 rounded-sm bg-tm-fill-button" />)}</div>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { Roadmap, type RoadmapItem } from "@/registry/roadmap";

const ITEMS: RoadmapItem[] = [
  {
    title: "Install",
    description: "One command writes the component, the theme and the fonts.",
    children: <pre className="m-0 overflow-x-auto border border-mpk-line bg-mpk-bg px-3 py-2 font-mpk-mono text-[12px] text-mpk-ink">npx mpkcn add roadmap</pre>,
  },
  {
    title: "Import it",
    description: "It's your code now, in components/mpkcn.",
    children: <pre className="m-0 overflow-x-auto border border-mpk-line bg-mpk-bg px-3 py-2 font-mpk-mono text-[12px] text-mpk-ink">{`import { Roadmap } from "@/components/mpkcn/roadmap";`}</pre>,
  },
  { title: "List your milestones", description: "A title, a line of text, and anything you like under it." },
  { title: "Scroll", description: "The path draws itself and each stop lights up as the marker reaches it." },
  { title: "Ship it", description: "Square corners, hairlines, amber and blue. Same look as the rest of your site." },
];

/** A scrollable box with a roadmap inside it, tracked with `root`. */
export function RoadmapDemo({ compact = false }: { compact?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(-1);
  const height = compact ? 240 : 420;

  return (
    <div className="relative w-full border border-mpk-line bg-mpk-bg" style={{ height }}>
      <div ref={box} className="h-full overflow-y-auto px-4" tabIndex={0} aria-label="Scrollable roadmap sample">
        <p className="pt-5 font-mpk-mono text-[11px] text-mpk-dim2">{"// scroll down ↓"}</p>
        <div style={{ height: compact ? 60 : 120 }} />
        <Roadmap items={ITEMS} root={box} offset={0.55} onStepChange={setStep} layout={compact ? "left" : "alternate"} />
        <div style={{ height: height * 0.6 }} />
      </div>
      <p className="pointer-events-none absolute bottom-0 left-0 z-10 border-t border-r border-mpk-line bg-mpk-bg px-3 py-1.5 font-mpk-mono text-[11px] text-mpk-dim2">
        step: <span className="text-mpk-blue">{step < 0 ? "none" : `${step + 1}/${ITEMS.length}`}</span>
      </p>
    </div>
  );
}

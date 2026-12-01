"use client";

import { useRef, useState } from "react";
import { ScrollTour, type ScrollTourProps, type ScrollTourStep } from "@/registry/scroll-tour";
import { ReducedMotionNote, usePrefersReducedMotion } from "./reduced-motion";

const SHOT = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/demos/tour-home.jpg`;

/** Three stops on a 1400 x 1027 screenshot of the mpkcn home page. */
const STEPS: ScrollTourStep[] = [
  {
    tag: "HERO",
    label: "The promise",
    title: "Say what it is, fast",
    description: "One headline: terminal-style components you copy, paste and own.",
    spot: { x: 20, y: 158, width: 690, height: 288 },
  },
  {
    tag: "CLI",
    label: "The terminal",
    title: "One command adds a component",
    description: "Real output: the files it created, the files it updated, and the import line.",
    spot: { x: 751, y: 217, width: 629, height: 457 },
  },
  {
    tag: "START",
    label: "Get started",
    title: "Copy the command and go",
    description: "The install command sits next to two clear buttons.",
    spot: { x: 20, y: 608, width: 600, height: 124 },
  },
];

/** A scrollable box with the tour pinned inside it, tracked with `root`. */
export function ScrollTourDemo({ compact = false, ...props }: Pick<ScrollTourProps, "length" | "blur" | "dim" | "tabs" | "captions"> & { compact?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(-1);
  const [force, setForce] = useState(false);
  const reduced = usePrefersReducedMotion();
  const height = compact ? 264 : 640;

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="relative w-full border border-mpk-line bg-mpk-bg" style={{ height }}>
        <div ref={box} className="h-full overflow-y-auto px-4" tabIndex={0} aria-label="Scrollable tour sample">
          <p className="pt-5 font-mpk-mono text-[11px] text-mpk-dim2">{"// scroll down ↓"}</p>
          <div style={{ height: compact ? 40 : 110 }} />
          <ScrollTour
            src={SHOT}
            alt="The mpkcn home page: a headline, a terminal running the add command, and the install command with two buttons."
            width={1400}
            height={1027}
            steps={STEPS}
            root={box}
            onStepChange={setStep}
            ignoreReducedMotion={force}
            captions={!compact}
            tabs={!compact}
            {...props}
          />
          <div style={{ height: compact ? 40 : 110 }} />
        </div>
        <p className="pointer-events-none absolute bottom-0 left-0 z-10 border-t border-r border-mpk-line bg-mpk-bg px-3 py-1.5 font-mpk-mono text-[11px] text-mpk-dim2">
          step: <span className="text-mpk-blue">{step < 0 ? "none" : `${step + 1}/${STEPS.length}`}</span>
        </p>
      </div>
      {!compact && reduced && !force && <ReducedMotionNote onPlay={() => setForce(true)} />}
    </div>
  );
}

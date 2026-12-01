"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";

export type ScrollTourStep = {
  /** Caption title. */
  title: ReactNode;
  /** One or two lines under the title. */
  description?: ReactNode;
  /** Short name on the step's tab. @default the title */
  label?: ReactNode;
  /** Word after the number on the tag: "HERO" reads "01 · HERO". */
  tag?: string;
  /** The part of the image to keep sharp, in pixels of the image. */
  spot: { x: number; y: number; width: number; height: number };
  /** Side of the spot the caption card sits on. @default "auto" */
  side?: "auto" | "left" | "right" | "top" | "bottom";
};

export type ScrollTourProps = {
  /** Image URL: a screenshot of your product. */
  src: string;
  /** Alt text describing the whole image. */
  alt: string;
  /** Width of the image in px. Every `spot` is measured against it. */
  width: number;
  /** Height of the image in px. */
  height: number;
  /** Stops of the tour, in order. */
  steps: ScrollTourStep[];
  /** Scroll distance per step, in viewport heights. @default 1.1 */
  length?: number;
  /** Blur of everything outside the spot, in image px. @default width / 200 */
  blur?: number;
  /** How much the blurred part is dimmed, 0 to 1. @default 0.45 */
  dim?: number;
  /** Show the title and description of the current step. @default true */
  captions?: boolean;
  /** Show the progress tabs under the image. @default true */
  tabs?: boolean;
  /** Scroll container that holds the tour. Omit to track the window. */
  root?: RefObject<HTMLElement | null>;
  /** Called with the index of the step in focus (-1 before the first and after the last). */
  onStepChange?: (index: number) => void;
  /** Pin and animate even when the user prefers reduced motion. @default false */
  ignoreReducedMotion?: boolean;
  /** Accessible name of the section. @default "Product tour" */
  ariaLabel?: string;
  className?: string;
};

const QUERY = "(prefers-reduced-motion: reduce)";
function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function useReduced() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

function cx(...parts: (string | false | undefined | null)[]): string {
  return parts.filter(Boolean).join(" ");
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const two = (n: number) => String(n).padStart(2, "0");

// The timeline, in its own time units: blur in, then per step (caption in, hold, caption out), a move between steps, blur out.
const IN = 0.6;
const CAP_IN = 0.35;
const HOLD = 1;
const CAP_OUT = 0.3;
const MOVE = 0.6;
const OUT = 0.5;
const STEP = CAP_IN + HOLD + CAP_OUT;

type Spot = [x: number, y: number, w: number, h: number];
type Side = NonNullable<ScrollTourStep["side"]>;
type Frame = { x: number; y: number; w: number; h: number; veil: number; cap: number; index: number };

/** Where the tour is at time `t`: the sharp rectangle, how strong the blur and the caption are, and the step in focus. */
function frameAt(t: number, spots: Spot[], W: number, H: number): Frame {
  const full: Spot = [0, 0, W, H];
  const at = (a: Spot, b: Spot, k: number, veil: number, cap: number, index: number): Frame => ({
    x: mix(a[0], b[0], k),
    y: mix(a[1], b[1], k),
    w: mix(a[2], b[2], k),
    h: mix(a[3], b[3], k),
    veil,
    cap,
    index,
  });
  if (t < IN) {
    const k = ease(clamp(t / IN));
    return at(full, spots[0], k, k, 0, 0);
  }
  const last = spots.length - 1;
  const i = Math.min(last, Math.floor((t - IN) / (STEP + MOVE)));
  const v = t - IN - i * (STEP + MOVE);
  if (v <= STEP) {
    const cap = v < CAP_IN ? ease(v / CAP_IN) : v < CAP_IN + HOLD ? 1 : 1 - ease((v - CAP_IN - HOLD) / CAP_OUT);
    return at(spots[i], spots[i], 0, 1, cap, i);
  }
  if (i < last) return at(spots[i], spots[i + 1], ease(clamp((v - STEP) / MOVE)), 1, 0, i + 1);
  const k = ease(clamp((v - STEP) / OUT));
  return at(spots[last], full, k, 1 - k, 0, last);
}

/** Caption card and leader line for one spot, in image px. The card goes where there is room. */
function place([x, y, w, h]: Spot, side: Side, W: number, H: number) {
  const cardW = W * 0.34;
  const gap = W * 0.05;
  const m = W * 0.02;
  const cardH = H * 0.3; // a guess, only used to keep the card inside the frame
  let s = side;
  if (s === "auto") {
    if (W - (x + w) >= cardW + gap + m) s = "right";
    else if (x >= cardW + gap + m) s = "left";
    else s = H - (y + h) >= y ? "bottom" : "top";
  }
  if (s === "right" || s === "left") {
    const dot = { x: s === "right" ? x + w : x, y: y + h / 2 };
    const top = clamp(dot.y + H * 0.03, m, H - cardH - m);
    const left = s === "right" ? x + w + gap : x - gap - cardW;
    const edge = s === "right" ? left : left + cardW;
    const elbow = s === "right" ? edge - gap * 0.4 : edge + gap * 0.4;
    return { dot, left, top, above: false, d: `M ${dot.x} ${dot.y} L ${elbow} ${top + H * 0.035} H ${edge}` };
  }
  const dot = { x: x + w / 2, y: s === "bottom" ? y + h : y };
  const top = s === "bottom" ? y + h + H * 0.05 : y - H * 0.05;
  return { dot, left: clamp(dot.x - cardW / 2, m, W - cardW - m), top, above: s === "top", d: `M ${dot.x} ${dot.y} V ${top}` };
}

const CORNER = "absolute size-3 border-mpk-ink";

/**
 * A scroll-driven tour of one screenshot. The section pins while you scroll, the image blurs and
 * dims, and a sharp rectangle moves from one part to the next, with corner brackets, a tag, a
 * leader line and a caption. The blur is a second copy of the image behind an SVG mask, so the
 * whole tour is one picture and a list of rectangles. Reduced motion gets the image and a plain
 * list of the steps instead. Works with the window or any scroll container (`root`).
 */
export function ScrollTour({
  src,
  alt,
  width,
  height,
  steps,
  length = 1.1,
  blur,
  dim = 0.45,
  captions = true,
  tabs = true,
  root,
  onStepChange,
  ignoreReducedMotion = false,
  ariaLabel = "Product tour",
  className,
}: ScrollTourProps) {
  const still = useReduced() && !ignoreReducedMotion;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const wrap = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const hole = useRef<SVGRectElement>(null);
  const veil = useRef<SVGGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const leader = useRef<SVGPathElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLDivElement>(null);
  const fills = useRef<(HTMLSpanElement | null)[]>([]);
  const stepRef = useRef(onStepChange);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    stepRef.current = onStepChange;
  }, [onStepChange]);

  // Geometry as a string, so a new `steps` array with the same numbers does not restart anything.
  const key = JSON.stringify(steps.map((s) => [s.spot.x, s.spot.y, s.spot.width, s.spot.height, s.side ?? "auto"]));
  const { spots, layout } = useMemo(() => {
    const rows = JSON.parse(key) as [number, number, number, number, Side][];
    return {
      spots: rows.map(([x, y, w, h]): Spot => [x, y, w, h]),
      layout: rows.map(([x, y, w, h, side]) => place([x, y, w, h], side, width, height)),
    };
  }, [key, width, height]);

  const count = spots.length;
  const total = IN + count * STEP + Math.max(0, count - 1) * MOVE + OUT;
  const holdAt = (i: number) => IN + i * (STEP + MOVE) + CAP_IN + HOLD / 2;

  // Follow the scroll: read the position, ease towards it, and write the frame straight to the DOM.
  useEffect(() => {
    const el = wrap.current;
    const pin = stage.current;
    if (!el || !pin || still || !count) return;
    const scroller = root?.current ?? null;

    const sync = () => {
      if (scroller) el.style.setProperty("--mpk-tour-vh", `${scroller.clientHeight}px`);
    };
    const read = () => {
      const rect = el.getBoundingClientRect();
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      const range = rect.height - pin.offsetHeight;
      return range > 0 ? clamp((top - rect.top) / range) : 0;
    };

    let shown = -1;
    let active: number | null = null;
    const draw = (p: number) => {
      const t = p * total;
      const f = frameAt(t, spots, width, height);
      const lay = layout[f.index];
      hole.current?.setAttribute("x", `${f.x}`);
      hole.current?.setAttribute("y", `${f.y}`);
      hole.current?.setAttribute("width", `${f.w}`);
      hole.current?.setAttribute("height", `${f.h}`);
      if (veil.current) veil.current.style.opacity = `${f.veil}`;
      if (box.current) {
        const o = width * 0.004;
        const s = box.current.style;
        s.left = `${((f.x - o) / width) * 100}%`;
        s.top = `${((f.y - o) / height) * 100}%`;
        s.width = `${((f.w + o * 2) / width) * 100}%`;
        s.height = `${((f.h + o * 2) / height) * 100}%`;
        s.opacity = `${f.veil}`;
      }
      if (pointer.current) pointer.current.style.opacity = `${f.cap}`;
      if (leader.current) leader.current.style.strokeDashoffset = `${1 - f.cap}`;
      if (card.current) {
        card.current.style.opacity = `${f.cap}`;
        card.current.style.transform = `translateY(calc(${lay.above ? "-100%" : "0%"} + ${((1 - f.cap) * 10).toFixed(2)}px))`;
      }
      if (below.current) below.current.style.opacity = `${0.3 + 0.7 * f.cap}`;
      fills.current.forEach((n, i) => {
        if (!n) return;
        const a = i === 0 ? 0 : IN + i * (STEP + MOVE) - MOVE;
        const b = i < count - 1 ? IN + (i + 1) * (STEP + MOVE) - MOVE : total - OUT;
        n.style.transform = `scaleX(${clamp((t - a) / (b - a))})`;
      });
      if (shown !== f.index) {
        shown = f.index;
        setIndex(f.index);
      }
      const now = f.veil > 0.5 ? f.index : -1;
      if (active !== now) {
        active = now;
        stepRef.current?.(now);
      }
    };

    sync();
    let target = read();
    let cur = target;
    let raf = 0;
    const tick = () => {
      cur += (target - cur) * 0.16;
      if (Math.abs(target - cur) < 0.0004) cur = target;
      draw(cur);
      raf = cur === target ? 0 : requestAnimationFrame(tick);
    };
    const onScroll = () => {
      target = read();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onResize = () => {
      sync();
      onScroll();
    };
    draw(cur);

    const host: HTMLElement | Window = scroller ?? window;
    host.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(scroller ?? el);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [spots, layout, width, height, count, total, root, still]);

  const go = (i: number) => {
    const el = wrap.current;
    const pin = stage.current;
    if (!el || !pin) return;
    const scroller = root?.current ?? null;
    const rect = el.getBoundingClientRect();
    const top = scroller ? scroller.getBoundingClientRect().top : 0;
    const range = rect.height - pin.offsetHeight;
    (scroller ?? window).scrollBy({ top: range * (holdAt(i) / total) - (top - rect.top), behavior: "smooth" });
  };

  const picture = (
    // A plain <img> keeps the component framework-agnostic; swap in next/image if you like.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} draggable={false} className="block h-auto w-full select-none" />
  );

  // Reduced motion, or nothing to tour: the image and a plain list of the steps. Nothing pins.
  if (still || !count) {
    return (
      <section aria-label={ariaLabel} className={className}>
        <div className="border border-mpk-line bg-mpk-bg-soft">{picture}</div>
        {count > 0 && (
          <ol className="m-0 mt-5 grid list-none gap-4 p-0">
            {steps.map((s, i) => (
              <li key={i} className="grid gap-1">
                <span className="font-mpk-mono text-[11px] tracking-[0.12em] text-mpk-amber">
                  {two(i + 1)}
                  {s.tag ? ` · ${s.tag}` : ""}
                </span>
                <span className="font-mpk-sans text-[16px] font-semibold leading-snug text-mpk-ink">{s.title}</span>
                {s.description && <span className="text-[14px] leading-relaxed text-mpk-dim">{s.description}</span>}
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  }

  const step = steps[Math.min(index, count - 1)];
  const lay = layout[Math.min(index, count - 1)];
  const tagBelow = step.spot.y < height * 0.07;
  const reserve = 40 + (tabs ? 62 : 0) + (captions ? 100 : 0);
  const caption = (
    <>
      <div className="font-mpk-mono text-[10px] tracking-[0.14em] text-mpk-amber">
        {two(index + 1)} / {two(count)}
      </div>
      <div className="mt-1 font-mpk-sans text-[15px] font-semibold leading-tight text-mpk-ink">{step.title}</div>
      {step.description && <div className="mt-1 text-[12.5px] leading-snug text-mpk-dim">{step.description}</div>}
    </>
  );

  return (
    <section
      ref={wrap}
      aria-label={ariaLabel}
      className={cx("relative", className)}
      style={{ height: `calc(var(--mpk-tour-vh, 100dvh) * ${(count * length + 1).toFixed(2)})` }}
    >
      {/* What screen readers get: every step, in order. The moving parts below are decoration. */}
      <ol className="sr-only">
        {steps.map((s, i) => (
          <li key={i}>
            {s.title}
            {s.description && <>: {s.description}</>}
          </li>
        ))}
      </ol>

      <div ref={stage} className="sticky top-0 flex flex-col justify-center overflow-hidden py-5" style={{ height: "var(--mpk-tour-vh, 100dvh)" }}>
        <div className="@container mx-auto w-full" style={{ maxWidth: `calc((var(--mpk-tour-vh, 100dvh) - ${reserve}px) * ${(width / height).toFixed(4)})` }}>
          <div className="relative overflow-hidden border border-mpk-line bg-mpk-bg-soft">
            {picture}

            <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
              <defs>
                {/* Mask values, not colors: white keeps the blurred copy, black cuts the sharp hole. */}
                <mask id={`${uid}-mask`}>
                  <rect width={width} height={height} fill="white" />
                  <rect ref={hole} width={width} height={height} fill="black" />
                </mask>
                <filter id={`${uid}-blur`} x="-5%" y="-5%" width="110%" height="110%">
                  <feGaussianBlur stdDeviation={blur ?? width / 200} />
                </filter>
              </defs>
              <g ref={veil} mask={`url(#${uid}-mask)`} className="opacity-0">
                <image href={src} width={width} height={height} preserveAspectRatio="none" filter={`url(#${uid}-blur)`} />
                <rect width={width} height={height} fillOpacity={dim} className="fill-mpk-bg" />
              </g>
              {captions && (
                <g ref={pointer} className="hidden opacity-0 @xl:block">
                  <path
                    ref={leader}
                    d={lay.d}
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1}
                    fill="none"
                    strokeWidth={width / 600}
                    className="stroke-mpk-ink"
                  />
                  <rect
                    x={lay.dot.x - width * 0.005}
                    y={lay.dot.y - width * 0.005}
                    width={width * 0.01}
                    height={width * 0.01}
                    strokeWidth={width / 700}
                    className="fill-mpk-amber stroke-mpk-bg"
                  />
                </g>
              )}
            </svg>

            <div ref={box} aria-hidden="true" className="pointer-events-none absolute opacity-0">
              <span className={cx(CORNER, "top-0 left-0 border-t-2 border-l-2")} />
              <span className={cx(CORNER, "top-0 right-0 border-t-2 border-r-2")} />
              <span className={cx(CORNER, "bottom-0 left-0 border-b-2 border-l-2")} />
              <span className={cx(CORNER, "right-0 bottom-0 border-r-2 border-b-2")} />
              <span
                className={cx(
                  "absolute left-0 bg-mpk-amber px-1.5 py-0.5 font-mpk-mono text-[10px] font-semibold tracking-[0.12em] whitespace-nowrap text-mpk-bg",
                  tagBelow ? "top-full mt-1.5" : "bottom-full mb-1.5",
                )}
              >
                {two(index + 1)}
                {step.tag ? ` · ${step.tag}` : ""}
              </span>
            </div>

            {captions && (
              <div
                ref={card}
                aria-hidden="true"
                className="pointer-events-none absolute hidden w-[34%] border border-mpk-line bg-mpk-bg/85 p-3 opacity-0 backdrop-blur-md @xl:block"
                style={{ left: `${(lay.left / width) * 100}%`, top: `${(lay.top / height) * 100}%` }}
              >
                {caption}
              </div>
            )}
          </div>

          {captions && (
            <div ref={below} aria-hidden="true" className="mt-3 min-h-[84px] @xl:hidden">
              {caption}
            </div>
          )}

          {tabs && (
            <nav aria-label={`${ariaLabel} steps`}>
              <ol className="m-0 mt-4 grid list-none gap-3 p-0" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
                {steps.map((s, i) => (
                  <li key={i} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => go(i)}
                      aria-current={i === index ? "step" : undefined}
                      className="group block w-full cursor-pointer text-left outline-offset-4 focus-visible:outline focus-visible:outline-1 focus-visible:outline-mpk-blue"
                    >
                      <span aria-hidden="true" className="block h-[2px] overflow-hidden bg-mpk-line">
                        <span
                          ref={(n) => {
                            fills.current[i] = n;
                          }}
                          className="block h-full origin-left scale-x-0 bg-mpk-amber"
                        />
                      </span>
                      <span className="mt-2 flex min-w-0 items-baseline gap-2">
                        <span className={cx("font-mpk-mono text-[11px]", i === index ? "text-mpk-amber" : "text-mpk-dim2")}>{two(i + 1)}</span>
                        <span
                          className={cx(
                            "truncate font-mpk-sans text-[13px] font-semibold transition-colors duration-300",
                            i === index ? "text-mpk-ink" : "text-mpk-dim group-hover:text-mpk-ink",
                          )}
                        >
                          {s.label ?? s.title}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}

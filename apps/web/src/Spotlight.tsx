import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from "react";

import styles from "./Guide.module.css";
import type { Guide } from "./guides";

const MARGIN = 12;
const RING = 4;
/** How long the light takes to glide to the next target; the card does the same in Guide.module.css. */
const GLIDE_MS = 280;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Light extends Box {
  radius: number;
}

interface Spot {
  left: number;
  top: number;
}

/** What is on the screen now, which the next step starts from. */
interface Drawn {
  guide?: Guide;
  target?: Element | null;
  light?: Light;
  spot?: Spot;
  /** Where the light glides from, and since when. */
  from?: Light;
  since: number;
  /** What it was last drawn for. */
  goal: string;
  inputs: string;
}

export interface SpotlightProps {
  /** Every guide of the tour, and which one shows. */
  guides: readonly Guide[];
  index: number;
  /** What to light up; null when the fit has none, and undefined when it is not known. */
  target: Element | null | undefined;
  /** Still looking for the target; the light stays where it was. */
  looking: boolean;
  /** The user is trying it out: the page is lit, and the card waits. */
  trying: boolean;
  onShow: (index: number) => void;
  /** Called when the user goes on with the page itself, such as what the guide points at. */
  onTry: () => void;
  onEnd: () => void;
  onList: () => void;
  /** Shows the guide in the example fit; undefined when that would not help. */
  onExample?: () => void;
}

/** Dims the page but for `target`, with the guide next to it; stays while the tour goes from one to the next. */
export function Spotlight(props: SpotlightProps) {
  const { guides, index, target, looking, trying, onShow, onTry, onEnd, onList, onExample } = props;
  const guide = guides[index]!;
  const id = useId();
  const dim = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const drawn = useRef<Drawn>({ since: 0, goal: "", inputs: "" });

  const draw = useEffectEvent((now: number) => {
    if (looking) return;
    const last = drawn.current;
    // Not the first time, as it would then fly in from the corner.
    if (last.spot !== undefined) card.current!.dataset.glides = "";
    const next = last.guide !== guide || last.target !== target;
    if (next) Object.assign(last, { guide, target, from: last.light, since: now });

    const goal = target?.isConnected ? lightOn(target) : undefined;
    const others = [...document.querySelectorAll(":popover-open")].filter((open) => open !== card.current);
    const menus = others.map((open) => open.getBoundingClientRect());
    const { offsetWidth: width, offsetHeight: height } = card.current!;
    const glided = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 1
      : Math.min(1, (now - last.since) / GLIDE_MS);
    const inputs = JSON.stringify([goal, menus, width, height, innerWidth, innerHeight, glided]);
    if (!next && inputs === last.inputs) return;
    last.inputs = inputs;

    last.light = goal && between(last.from ?? grow(goal, 24), goal, 1 - (1 - glided) ** 3);
    ring.current!.hidden = last.light === undefined;
    dim.current!.style.clipPath = "";
    if (last.light !== undefined) {
      const { left, top, right, bottom, radius } = last.light;
      Object.assign(ring.current!.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${right - left}px`,
        height: `${bottom - top}px`,
        borderRadius: `${radius}px`,
      });
      dim.current!.style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${outline(last.light)}")`;
    }

    // Who tries something out does not want the card to run off, unless it is in the way.
    const moved = JSON.stringify([goal, innerWidth, innerHeight]);
    const stays = !next && (trying || moved === last.goal);
    last.goal = moved;
    if (!stays || last.spot === undefined || inTheWay(last.spot, width, height, goal, menus)) {
      last.spot = place(goal, menus, width, height);
      card.current!.style.translate = `${last.spot.left}px ${last.spot.top}px`;
      card.current!.dataset.placed = "";
    }
  });

  /** For a click, and for a right-click. */
  const onClick = useEffectEvent((event: MouseEvent) => {
    // Not the clicks with which a guide opens things.
    if (event.isTrusted && !isIn(card.current, event)) onTry();
  });
  const onDrag = useEffectEvent((event: DragEvent) => {
    if (isIn(card.current, event)) return;
    onTry();
    card.current!.dataset.dragging = "";
  });
  const onPaste = useEffectEvent(() => onTry());
  const onHover = useEffectEvent((event: PointerEvent) => {
    if (guide.hover && !looking && !trying && isIn(target, event)) onTry();
  });
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // It then closes what the user opened, or stops what they type, and not also the tour.
    if (event.target instanceof Element && event.target.matches("input, textarea, select")) return;
    if (document.querySelector("dialog:modal") !== null) return;
    if (trying && [...document.querySelectorAll(":popover-open")].some((open) => open !== card.current)) return;
    onEnd();
  });

  useEffect(() => {
    let frame = requestAnimationFrame(function follow(now) {
      frame = requestAnimationFrame(follow);
      draw(now);
    });
    const onDrop = () => delete card.current?.dataset.dragging;
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    window.addEventListener("click", (event) => onClick(event), options);
    window.addEventListener("contextmenu", (event) => onClick(event), options);
    window.addEventListener("dragstart", (event) => onDrag(event), options);
    window.addEventListener("dragend", onDrop, options);
    window.addEventListener("drop", onDrop, options);
    window.addEventListener("paste", () => onPaste(), options);
    window.addEventListener("pointermove", (event) => onHover(event), options);
    window.addEventListener("keydown", (event) => onKeyDown(event), options);
    return () => {
      cancelAnimationFrame(frame);
      listening.abort();
    };
  }, []);

  const raise = useEffectEvent(() => {
    // Shown again, it is on top of the menu the guide opened.
    if (card.current!.matches(":popover-open")) card.current!.hidePopover();
    card.current!.showPopover();
    if (!trying) main.current?.focus({ preventScroll: true });
  });
  // Before it is drawn, as that measures it.
  useLayoutEffect(() => {
    if (!looking) raise();
  }, [looking]);

  const isLast = index === guides.length - 1;
  return (
    <>
      <div ref={dim} className={styles.dim} data-trying={trying || undefined} data-testid="guide-dim" />
      <div ref={ring} className={styles.ring} data-trying={trying || undefined} data-testid="guide-ring" hidden />
      <div
        ref={card}
        popover="manual"
        className={styles.spotlight}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The page does not take a paste in a <dialog>.
        role="dialog"
        aria-labelledby={id}
        data-guide-card
      >
        <div className={styles.header}>
          <span className={styles.chapter}>{guide.group}</span>
          {guides.length > 1 && (
            <span className={styles.step}>
              {index + 1} of {guides.length}
            </span>
          )}
          <button type="button" className={styles.close} aria-label="End the tour" onClick={onEnd}>
            ×
          </button>
        </div>
        {guides.length > 1 && <Chapters guides={guides} index={index} onShow={onShow} />}
        <div key={guide.id} className={styles.content} aria-live="polite">
          <h2 id={id} className={styles.title}>
            {guide.title}
          </h2>
          <p>{guide.text}</p>
          {!looking && target === null && guide.missing !== undefined && (
            <p className={styles.where}>
              {guide.missing}{" "}
              {onExample && (
                <button type="button" className={styles.textButton} onClick={onExample}>
                  Show it in an example fit
                </button>
              )}
            </p>
          )}
        </div>
        <div className={styles.buttons}>
          <button type="button" className={`${styles.textButton} ${styles.allGuides}`} onClick={onList}>
            All guides
          </button>
          {index > 0 && (
            <button type="button" className={styles.action} onClick={() => onShow(index - 1)}>
              Back
            </button>
          )}
          <button
            ref={main}
            type="button"
            className={styles.action}
            data-main
            onClick={isLast ? onEnd : () => onShow(index + 1)}
          >
            {isLast ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </>
  );
}

/** How far the tour is, as a bar for each group; clicking one goes to its first guide. */
function Chapters({ guides, index, onShow }: Pick<SpotlightProps, "guides" | "index" | "onShow">) {
  const names = [...new Set(guides.map((guide) => guide.group))];
  return (
    <div className={styles.chapters}>
      {names.map((name) => {
        const first = guides.findIndex((guide) => guide.group === name);
        const count = guides.filter((guide) => guide.group === name).length;
        const done = Math.max(0, Math.min(1, (index + 1 - first) / count));
        return (
          <button
            key={name}
            type="button"
            aria-label={`Go to ${name}`}
            aria-current={guides[index]!.group === name ? "step" : undefined}
            title={name}
            style={{ flexGrow: count }}
            onClick={() => onShow(first)}
          >
            <span style={{ scale: `${done} 1` }} />
          </button>
        );
      })}
    </div>
  );
}

function isIn(element: Element | null | undefined, { target }: Event): boolean {
  return target instanceof Node && element?.contains(target) === true;
}

/** Around `target`; what is about as wide as high, as a module on the wheel, gets a circle. */
function lightOn(target: Element): Light {
  const { left, top, right, bottom, width, height } = target.getBoundingClientRect();
  const round = Math.abs(width - height) < 0.2 * Math.max(width, height);
  return grow({ left, top, right, bottom, radius: round ? Math.min(width, height) / 2 : 2 }, RING);
}

function grow({ left, top, right, bottom, radius }: Light, by: number): Light {
  return { left: left - by, top: top - by, right: right + by, bottom: bottom + by, radius: radius + by };
}

function between(a: Light, b: Light, part: number): Light {
  const mix = (from: number, to: number) => from + (to - from) * part;
  return {
    left: mix(a.left, b.left),
    top: mix(a.top, b.top),
    right: mix(a.right, b.right),
    bottom: mix(a.bottom, b.bottom),
    radius: mix(a.radius, b.radius),
  };
}

/** As an SVG path. */
function outline({ left, top, right, bottom, radius }: Light): string {
  const r = Math.min(radius, (right - left) / 2, (bottom - top) / 2);
  const corner = (x: number, y: number) => `a${r} ${r} 0 0 1 ${x} ${y}`;
  return (
    `M${left + r} ${top}H${right - r}${corner(r, r)}V${bottom - r}${corner(-r, r)}` +
    `H${left + r}${corner(-r, -r)}V${top + r}${corner(r, -r)}Z`
  );
}

function inTheWay({ left, top }: Spot, width: number, height: number, light: Box | undefined, menus: readonly Box[]) {
  const outside = left + width > innerWidth || top + height > innerHeight;
  return (
    outside ||
    [...(light ? [light] : []), ...menus].some(
      (box) => box.left < left + width && box.right > left && box.top < top + height && box.bottom > top,
    )
  );
}

/** Where a card of this size goes: next to the target and the menus, or else at least off the menus. */
function place(target: Box | undefined, menus: readonly Box[], width: number, height: number): Spot {
  const all = target === undefined ? menus : [target, ...menus];
  if (all.length === 0) return { left: (innerWidth - width) / 2, top: (innerHeight - height) / 2 };
  return beside(all, width, height) ?? beside(menus, width, height) ?? { left: MARGIN, top: lowest(height) };
}

const lowest = (height: number) => Math.max(MARGIN, innerHeight - height - MARGIN);

/** Next to all of `boxes`; undefined when there is no room on any side. */
function beside(boxes: readonly Box[], width: number, height: number): Spot | undefined {
  if (boxes.length === 0) return undefined;
  const maxLeft = innerWidth - width - MARGIN;
  const maxTop = lowest(height);
  const box = {
    left: Math.min(...boxes.map((each) => each.left)),
    top: Math.min(...boxes.map((each) => each.top)),
    right: Math.max(...boxes.map((each) => each.right)),
    bottom: Math.max(...boxes.map((each) => each.bottom)),
  };
  const left = Math.max(MARGIN, Math.min(box.left, maxLeft));
  const top = Math.max(MARGIN, Math.min(box.top, maxTop));
  if (box.left - width - MARGIN >= MARGIN) return { left: box.left - width - MARGIN, top };
  if (box.right + MARGIN <= maxLeft) return { left: box.right + MARGIN, top };
  if (box.bottom + MARGIN <= maxTop) return { left, top: box.bottom + MARGIN };
  if (box.top - height - MARGIN >= MARGIN) return { left, top: box.top - height - MARGIN };
  return undefined;
}

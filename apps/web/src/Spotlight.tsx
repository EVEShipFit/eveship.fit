import { useEffect, useEffectEvent, useId, useRef } from "react";

import styles from "./Guide.module.css";
import type { Guide } from "./guides";

const MARGIN = 12;
const RING = 4;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface SpotlightProps {
  guide: Guide;
  /** What to light up; without one, only the text shows. */
  target: Element | undefined;
  /** Which of several guides this is. */
  step?: { index: number; count: number };
  onNext?: () => void;
  onDone: () => void;
  /** Called when the user goes on with the page itself, such as what the guide points at. */
  onLeave: () => void;
  onBack: () => void;
}

/** Dims the page but for `target`, with the guide next to it. */
export function Spotlight({ guide, target, step, onNext, onDone, onLeave, onBack }: SpotlightProps) {
  const id = useId();
  const dim = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const leave = useEffectEvent(onLeave);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    // After the menu the guide opened, so it is on top of that.
    card.current?.showPopover();
    main.current?.focus({ preventScroll: true });

    // The target moves as panels slide, the page scrolls or the window changes size.
    let last = "";
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const lit = target?.isConnected ? grow(target.getBoundingClientRect(), RING) : undefined;
      const { offsetWidth: width, offsetHeight: height } = card.current!;
      const opened = [...document.querySelectorAll(":popover-open")].filter((open) => open !== card.current);
      const menus = opened.map((open) => open.getBoundingClientRect());
      const now = JSON.stringify([lit, menus, width, height, innerWidth, innerHeight]);
      if (now === last) return;
      last = now;

      ring.current!.hidden = lit === undefined;
      dim.current!.style.clipPath = "";
      if (lit !== undefined) {
        Object.assign(ring.current!.style, {
          left: `${lit.left}px`,
          top: `${lit.top}px`,
          width: `${lit.right - lit.left}px`,
          height: `${lit.bottom - lit.top}px`,
        });
        const hole = `M${lit.left} ${lit.top}H${lit.right}V${lit.bottom}H${lit.left}Z`;
        dim.current!.style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${hole}")`;
      }
      const { left, top } = place(lit, menus, width, height);
      card.current!.style.left = `${left}px`;
      card.current!.style.top = `${top}px`;
    };
    follow();

    const onAway = (event: Event) => {
      if (!(event.target instanceof Node && card.current?.contains(event.target))) leave();
    };
    const onPaste = () => leave();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") done();
    };
    window.addEventListener("click", onAway, true);
    window.addEventListener("dragstart", onAway, true);
    window.addEventListener("paste", onPaste, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("click", onAway, true);
      window.removeEventListener("dragstart", onAway, true);
      window.removeEventListener("paste", onPaste, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [target]);

  return (
    <>
      <div ref={dim} className={styles.dim} />
      <div ref={ring} className={styles.ring} data-testid="guide-ring" hidden />
      <div
        ref={card}
        popover="manual"
        className={styles.spotlight}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The page does not take a paste in a <dialog>.
        role="dialog"
        aria-labelledby={id}
      >
        <h2 id={id} className={styles.title}>
          {guide.title}
        </h2>
        <p>{guide.text}</p>
        {target === undefined && guide.missing !== undefined && <p className={styles.where}>{guide.missing}</p>}
        <div className={styles.buttons}>
          <button ref={main} type="button" className={styles.action} data-main onClick={onNext ?? onDone}>
            {onNext ? "Next" : step ? "Done" : "Got it"}
          </button>
          {step === undefined ? (
            <button type="button" className={styles.action} onClick={onBack}>
              Back to the guide
            </button>
          ) : (
            onNext && (
              <button type="button" className={styles.action} onClick={onDone}>
                Stop
              </button>
            )
          )}
          {step !== undefined && (
            <span className={styles.step}>
              {step.index + 1} of {step.count}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

function grow({ left, top, right, bottom }: Box, by: number): Box {
  return { left: left - by, top: top - by, right: right + by, bottom: bottom + by };
}

interface Spot {
  left: number;
  top: number;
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

import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from "react";

import styles from "./Guide.module.css";
import { MARK, type Guide, type Target } from "./guides";

const MARGIN = 12;
const RING = 4;
/** How long the light takes to glide to the next target; the card does the same in Guide.module.css. */
const GLIDE_MS = 280;
/** How long the second light then takes to open. */
const ALSO_MS = 200;
/** On the root while the card glides: what is over the page waits, so the card does not go under it. */
const MOVING = "data-guide-moving";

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
  target?: Target | null;
  light?: Light;
  spot?: Spot;
  /** Where the light glides from, and since when. */
  from?: Light;
  since: number;
  /** When the card last went somewhere else. */
  moved: number;
  /** What it was last drawn for. */
  goal: string;
  inputs: string;
  /** The size of the window when the target was found. */
  size: string;
}

/**
 * Where a click lands: on the `card`; on what `works` during the tour; on what is only `shown`; or `outside` of all that,
 * which ends the tour.
 */
type Zone = "card" | "works" | "shown" | "outside";

export interface SpotlightProps {
  /** Every guide of the tour, and which one shows. */
  guides: readonly Guide[];
  index: number;
  /** What to light up; undefined while it is looked for, as the light then stays where it was, and null when there is none. */
  target: Target | null | undefined;
  onShow: (index: number) => void;
  onEnd: () => void;
  /** Called before the page takes what the user pastes. */
  onPaste: () => void;
  onList: () => void;
}

/** Dims the page but for `target`, with the guide next to it; stays while the tour goes from one to the next. */
export function Spotlight({ guides, index, target, onShow, onEnd, onPaste, onList }: SpotlightProps) {
  const guide = guides[index]!;
  const looking = target === undefined;
  const id = useId();
  const dim = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const alsoRing = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const drawn = useRef<Drawn>({ since: 0, moved: 0, goal: "", inputs: "", size: "" });
  /** The popovers that the guide opened; what the user opens from there works. */
  const opened = useRef<ReadonlySet<Element>>(new Set());
  /** Where the user pressed the mouse, and how many popovers there were, as that can close them. */
  const pressed = useRef<{ zone: Zone; popovers: number }>({ zone: "outside", popovers: 0 });
  /** While the mouse is down on the card, it stays where it is, or the click would be lost. */
  const held = useRef(false);
  const toRaise = useRef(false);
  /** From the press on what can be dragged until it is let go. */
  const dragging = useRef(false);
  /** What had the focus last on the card, as opening things takes it. */
  const focused = useRef<HTMLElement>(null);

  const raise = useEffectEvent(() => {
    toRaise.current = false;
    opened.current = new Set(openPopovers());
    // Shown again, it is on top of the menu the guide opened.
    if (card.current!.matches(":popover-open")) card.current!.hidePopover();
    card.current!.showPopover();
    const last = focused.current;
    (last && card.current!.contains(last) ? last : main.current)?.focus({ preventScroll: true });
  });

  const draw = useEffectEvent((now: number) => {
    if (target === undefined || held.current) return;
    if (toRaise.current) raise();
    const last = drawn.current;
    // Not the first time, as it would then fly in from the corner.
    if (last.spot !== undefined) card.current!.dataset.glides = "";
    const next = last.target !== target;
    const size = `${innerWidth} ${innerHeight}`;
    if (next) Object.assign(last, { target, from: last.light, since: now, size });
    // Another layout has the target anew.
    if (target !== null && last.size !== size && !target.elements.some((element) => element.isConnected)) {
      onShow(index);
      return;
    }

    // What the user did can take the target away, such as moving it to the cargo; the light then stays.
    const goal = target === null ? undefined : (lightOn(target.elements) ?? last.light);
    const also = target?.also && lightOn([target.also()]);
    const open = openPopovers();
    const menus = open.map((each) => each.getBoundingClientRect());
    const { offsetWidth: width, offsetHeight: height } = card.current!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const part = (since: number, length: number) => (still ? 1 : Math.max(0, Math.min(1, (now - since) / length)));
    const glided = part(last.since, GLIDE_MS);
    const widened = part(last.since + GLIDE_MS, ALSO_MS);
    if (glided === 1 && part(last.moved, GLIDE_MS) === 1) document.documentElement.removeAttribute(MOVING);
    const inputs = JSON.stringify([goal, also, menus, width, height, innerWidth, innerHeight, glided, widened]);
    if (!next && inputs === last.inputs) return;
    last.inputs = inputs;

    last.light = goal && between(last.from ?? grow(goal, 24), goal, eased(glided));
    const second = also && widened > 0 ? between(middleOf(also), also, eased(widened)) : undefined;
    drawRing(ring.current!, last.light);
    drawRing(alsoRing.current!, second);
    const holes = [last.light, second].map((light) => light && outline(light)).join("");
    dim.current!.style.clipPath = `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${holes}")`;

    const moved = JSON.stringify([goal, innerWidth, innerHeight]);
    const stays = !next && moved === last.goal;
    last.goal = moved;
    // Not for the tooltips that come and go under the mouse.
    const blocking = open.flatMap((each, at) => (each.getAttribute("popover") === "hint" ? [] : [menus[at]!]));
    if (stays && last.spot !== undefined && !inTheWay(last.spot, width, height, blocking)) return;
    const spot = place(goal, also, menus, target?.room ?? [], width, height);
    if (spot.left === last.spot?.left && spot.top === last.spot.top) return;
    if (last.spot !== undefined && !still) {
      last.moved = now;
      document.documentElement.setAttribute(MOVING, "");
    }
    last.spot = spot;
    card.current!.style.translate = `${spot.left}px ${spot.top}px`;
    card.current!.dataset.placed = "";
  });

  const zoneOf = (at: EventTarget | null): Zone => {
    if (!(at instanceof Element)) return "outside";
    if (card.current?.contains(at)) return "card";
    if (at.closest(`dialog:modal, [${MARK}], [${MARK}] + div`) !== null) return "works";
    const popover = at.closest(":popover-open");
    if (popover !== null) return guide.live || !opened.current.has(popover) ? "works" : "shown";
    const live = guide.live === undefined ? null : at.closest(guide.live);
    if (live !== null && target?.elements.some((element) => element.contains(live))) return "works";
    if (target?.elements.some((element) => element.contains(at))) return "shown";
    return target?.also?.()?.contains(at) || isLit(at, drawn.current.light) ? "shown" : "outside";
  };

  const hold = useEffectEvent(() => {
    held.current = true;
    // It can be on its way.
    const { translate } = getComputedStyle(card.current!);
    if (drawn.current.spot !== undefined) card.current!.style.translate = translate;
  });
  const release = useEffectEvent((type: string) => {
    // A drag cancels the press.
    if (dragging.current && type !== "pointercancel") {
      dragging.current = false;
      main.current?.focus({ preventScroll: true });
    }
    const { spot } = drawn.current;
    if (!held.current) return;
    held.current = false;
    if (spot === undefined) return;
    drawn.current.moved = performance.now();
    card.current!.style.translate = `${spot.left}px ${spot.top}px`;
  });

  const onPointer = useEffectEvent((event: Event) => {
    // Not what the guide does itself, to open things.
    if (!event.isTrusted) return;
    const zone = zoneOf(event.target);
    // A drag also needs the press that starts it.
    const drags =
      guide.drags === true &&
      ["pointerdown", "mousedown", "dragstart"].includes(event.type) &&
      target?.elements.some((element) => element.contains(event.target as Node)) === true;
    if (event.type === "pointerdown") {
      pressed.current = { zone, popovers: openPopovers().length };
      if (zone === "card") hold();
      dragging.current = drags;
    }
    const onPage = event.target instanceof Element && event.target.closest(":popover-open, dialog:modal") === null;
    // What the guide opened is then in the way.
    if (drags && event.type === "dragstart") for (const open of openPopovers()) open.hidePopover();
    const passes =
      drags || (zone === "works" && !(onPage && (event.type === "contextmenu" || event.type === "dragstart")));
    if (zone !== "card" && !passes) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    if (event.type !== "click" && event.type !== "contextmenu") return;
    if (zone === "outside") {
      // Not for the rest of a double-click, or when what was clicked just went; nor for a selection that ends here.
      const moving = looking || document.documentElement.hasAttribute(MOVING);
      if (!moving && (event as MouseEvent).detail <= 1 && pressed.current.zone === "outside") onEnd();
    }
    // Such a click closes a menu, while the guide is still about that.
    else if (
      (zone === "shown" || (zone === "card" && !(event.target as Element).closest("button"))) &&
      openPopovers().length < pressed.current.popovers
    )
      onShow(index);
  });
  const onPasted = useEffectEvent((event: ClipboardEvent) => {
    if (event.target instanceof Element && event.target.closest("input, textarea, select, dialog") !== null) return;
    onPaste();
  });
  const onFocus = useEffectEvent((event: FocusEvent) => {
    const zone = zoneOf(event.target);
    if (zone === "card") focused.current = event.target as HTMLElement;
    // Taking the focus stops a drag before it starts.
    if (looking || dragging.current) return;
    if (zone === "shown" || zone === "outside") main.current?.focus({ preventScroll: true });
  });
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // A dialog closes first.
    if (event.key === "Escape" && document.querySelector("dialog:modal") === null) onEnd();
  });

  useEffect(() => {
    let frame = requestAnimationFrame(function follow(now) {
      frame = requestAnimationFrame(follow);
      draw(now);
    });
    const listening = new AbortController();
    const options = { capture: true, signal: listening.signal };
    for (const type of ["pointerdown", "mousedown", "click", "dblclick", "contextmenu", "dragstart"])
      window.addEventListener(type, (event) => onPointer(event), options);
    for (const type of ["pointerup", "pointercancel", "dragend", "drop"])
      window.addEventListener(type, () => release(type), options);
    window.addEventListener("paste", (event) => onPasted(event), options);
    window.addEventListener("focusin", (event) => onFocus(event), options);
    window.addEventListener("keydown", (event) => onKeyDown(event), options);
    return () => {
      cancelAnimationFrame(frame);
      listening.abort();
      document.documentElement.removeAttribute(MOVING);
    };
  }, []);

  // Before it is drawn, as that measures it.
  useLayoutEffect(() => {
    toRaise.current = !looking;
    if (looking) document.documentElement.setAttribute(MOVING, "");
    else if (!held.current) raise();
  }, [looking]);

  const isLast = index === guides.length - 1;
  return (
    <>
      <div ref={dim} className={styles.dim} data-testid="guide-dim" />
      <div ref={ring} className={styles.ring} data-testid="guide-ring" hidden />
      <div ref={alsoRing} className={styles.ring} hidden />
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
          {target === null && guide.missing !== undefined && <p className={styles.where}>{guide.missing}</p>}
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

/** All but the card. */
const openPopovers = () => [...document.querySelectorAll<HTMLElement>(":popover-open:not([data-guide-card])")];

const eased = (part: number) => 1 - (1 - part) ** 3;

function middleOf({ left, top, right, bottom }: Light): Light {
  const x = (left + right) / 2;
  const y = (top + bottom) / 2;
  return { left: x, right: x, top: y, bottom: y, radius: 0 };
}

function isLit(element: Element, light: Light | undefined): boolean {
  if (light === undefined) return false;
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return left >= light.left && right <= light.right && top >= light.top && bottom <= light.bottom;
}

function drawRing(ring: HTMLElement, light: Light | undefined) {
  ring.hidden = light === undefined;
  if (light === undefined) return;
  Object.assign(ring.style, {
    left: `${light.left}px`,
    top: `${light.top}px`,
    width: `${light.right - light.left}px`,
    height: `${light.bottom - light.top}px`,
    borderRadius: `${light.radius}px`,
  });
}

/** Around all of `elements`; what is about as wide as high, as a module on the wheel, gets a circle. */
function lightOn(elements: readonly (Element | undefined)[]): Light | undefined {
  const boxes = elements.flatMap((element) => (element?.isConnected ? [element.getBoundingClientRect()] : []));
  if (boxes.length === 0) return undefined;
  const box = around(boxes);
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  const round = Math.abs(width - height) < 0.2 * Math.max(width, height);
  return grow({ ...box, radius: round ? Math.min(width, height) / 2 : 2 }, RING);
}

function around(boxes: readonly Box[]): Box {
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    top: Math.min(...boxes.map((box) => box.top)),
    right: Math.max(...boxes.map((box) => box.right)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  };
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

function overlap(a: Box, b: Box): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

function boxAt({ left, top }: Spot, width: number, height: number): Box {
  return { left, top, right: left + width, bottom: top + height };
}

function inTheWay(spot: Spot, width: number, height: number, menus: readonly Box[]): boolean {
  const box = boxAt(spot, width, height);
  return menus.some((menu) => overlap(box, menu) > 0);
}

/** Where a card of this size goes: the first spot that covers nothing, or else the one that covers the least. */
function place(
  light: Box | undefined,
  also: Box | undefined,
  menus: readonly Box[],
  room: readonly Box[],
  width: number,
  height: number,
): Spot {
  const lit = light ? [light] : [];
  const spots: Spot[] = [];
  if (room.length > 0) spots.push(...beside(around([...lit, ...menus, ...room]), width, height));
  if (lit.length + menus.length > 0) spots.push(...beside(around([...lit, ...menus]), width, height));
  if (light !== undefined) spots.push(...beside(light, width, height));
  if (menus.length > 0) spots.push(...beside(around(menus), width, height));
  if (room.length > 0) spots.push(...beside(around(room), width, height));
  if (spots.length === 0) return { left: (innerWidth - width) / 2, top: (innerHeight - height) / 2 };

  /** A menu is worse to cover than the target, and that is worse than where the user sees what it does. */
  const covers = (spot: Spot) => {
    const box = boxAt(spot, width, height);
    const all = (boxes: readonly Box[]) => boxes.reduce((sum, each) => sum + overlap(box, each), 0);
    return 100 * all(menus) + 10 * all(lit) + 5 * all(room) + all(also ? [also] : []);
  };
  let best = spots[0]!;
  for (const spot of spots) if (covers(spot) < covers(best)) best = spot;
  return best;
}

/** Left, right, below and above `box`, moved to where the card is in the window. */
function beside(box: Box, width: number, height: number): Spot[] {
  const inside = ({ left, top }: Spot): Spot => ({
    left: Math.max(MARGIN, Math.min(left, innerWidth - width - MARGIN)),
    top: Math.max(MARGIN, Math.min(top, innerHeight - height - MARGIN)),
  });
  return [
    { left: box.left - width - MARGIN, top: box.top },
    { left: box.right + MARGIN, top: box.top },
    { left: box.left, top: box.bottom + MARGIN },
    { left: box.left, top: box.top - height - MARGIN },
  ].map(inside);
}

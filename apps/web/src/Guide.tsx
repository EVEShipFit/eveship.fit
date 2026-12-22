import { useEngine, useFitStore } from "@eveshipfit/react-hooks";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import app from "./App.module.css";
import styles from "./Guide.module.css";
import { keepAnnounced, keepSeen, keptAnnounced, keptSeen } from "./guide-seen";
import type { ExampleFit } from "./example-fit";
import { guides, MARK, type Guide as GuideEntry } from "./guides";
import { GuideIcon } from "./icons";
import { Spotlight } from "./Spotlight";

/** With more new guides than this, they stay in their own groups. */
const NEW_GROUP_LIMIT = 5;

interface Shown {
  guides: readonly GuideEntry[];
  index: number;
  /** Null when the fit has none; undefined when it is not known. */
  target: Element | null | undefined;
  /** Still looking for its target. */
  looking: boolean;
  /** The user went on with the page itself; the tour waits. */
  trying: boolean;
}

/** Looking for what a guide points at. */
interface Search {
  controller: AbortController;
  ended: Promise<void>;
}

/** The Guide button, the list of guides it pops up, and what it points at on the page; needs the `EveShipFitProvider`. */
export function Guide({ example }: { example: ExampleFit }) {
  const engine = useEngine();
  const store = useFitStore();
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [seen, setSeen] = useState(keptSeen);
  const [announced, setAnnounced] = useState(keptAnnounced);
  const [shown, setShown] = useState<Shown>();
  const finding = useRef<Search>(undefined);

  const isNew = (guide: GuideEntry) => !seen.has(guide.id);
  const count = guides.filter(isNew).length;
  const news = announced === "all" ? [] : guides.filter((guide) => isNew(guide) && !announced?.has(guide.id));

  const announce = () => {
    keepAnnounced(guides.map((guide) => guide.id));
    setAnnounced("all");
  };

  const see = (ids: string[]) => {
    const kept = keepSeen(ids);
    // Also what this page has seen, as the browser may not keep it.
    setSeen((before) => new Set([...before, ...kept]));
  };

  /** Stops looking, and runs `next` after that, as what was looking may still have opened a menu. */
  const after = (next: (signal: AbortSignal) => Promise<void> | void) => {
    const before = finding.current;
    before?.controller.abort();
    const controller = new AbortController();
    const run = async () => {
      await before?.ended;
      if (!controller.signal.aborted) await next(controller.signal);
    };
    finding.current = { controller, ended: run().catch(console.error) };
  };

  /** Shows a guide of `list`; the others are its tour. */
  const start = (list: readonly GuideEntry[], index: number) => {
    const guide = list[index]!;
    announce();
    tidy();
    if (guide.withoutFit) example.putBack();
    else if (!store.hasFit) example.show();
    see([guide.id]);
    setShown({ guides: list, index, target: undefined, looking: true, trying: false });
    after(async (signal) => {
      // Let React draw the fit, and take away what was closed.
      await new Promise((resolve) => setTimeout(resolve, 50));
      if (signal.aborted) return;
      tidy();
      const target = await guide.find({ engine, store, signal }).catch((error: unknown) => {
        console.error(error);
        return undefined;
      });
      if (signal.aborted) return;
      // A menu without what the guide is about says nothing.
      if (target === undefined) tidy();
      target?.scrollIntoView({ block: "nearest" });
      setShown((now) => now && { ...now, target: target ?? null, looking: false });
    });
  };

  /** Leaves the page to the user; what was still looking does not open anything over it anymore. */
  const letTry = () => {
    if (shown?.looking) after(() => {});
    setShown((now) => now && { ...now, looking: false, trying: true });
  };

  /** Ends the tour, and runs `next` once all that was over the page is gone. */
  const end = (next?: () => void) => {
    tidy();
    after(() => {
      tidy();
      next?.();
    });
    example.putBack();
    setShown(undefined);
  };

  const unseen = guides.findIndex(isNew);
  const tourLabel = count === guides.length ? "Take the tour" : count > 0 ? "Continue the tour" : "Take the tour again";
  const startTour = () => start(guides, Math.max(0, unseen));

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = guides.filter((guide) => {
    const text = `${guide.title} ${guide.where} ${guide.group} ${guide.words}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const apart = count <= NEW_GROUP_LIMIT ? found.filter(isNew) : [];
  const groups = [
    { name: "New", guides: apart },
    ...[...new Set(guides.map((guide) => guide.group))].map((name) => ({
      name,
      guides: found.filter((guide) => guide.group === name && !apart.includes(guide)),
    })),
  ].filter((group) => group.guides.length > 0);

  const row = (guide: GuideEntry) => (
    <li key={guide.id}>
      <button type="button" className={styles.row} onClick={() => start(guides, guides.indexOf(guide))}>
        <span className={styles.about}>
          <span className={styles.name}>
            {guide.title}
            {isNew(guide) && " "}
            {isNew(guide) && <span className={styles.new}>New</span>}
          </span>
          <span className={styles.where}>{guide.where}</span>
        </span>
        <span className={styles.showMe} aria-hidden>
          Show me
        </span>
      </button>
    </li>
  );

  return (
    <>
      <button ref={button} type="button" className={`${app.link} ${styles.button}`} popoverTarget={id}>
        <GuideIcon />
        <span className={app.text}>Guide</span>
        {count > 0 && (
          <span className={styles.count} title={`${count} you have not seen yet`}>
            {count}
          </span>
        )}
      </button>
      <dialog
        ref={panel}
        id={id}
        popover="auto"
        className={styles.card}
        aria-labelledby={`${id}-title`}
        onToggle={(event) => {
          if (event.newState === "open") {
            announce();
            search.current?.focus();
          } else setQuery("");
        }}
      >
        <div className={styles.header}>
          <h2 id={`${id}-title`} className={styles.title}>
            Guide
          </h2>
          <button type="button" className={styles.action} onClick={startTour}>
            {tourLabel}
          </button>
        </div>
        <input
          ref={search}
          type="search"
          className={styles.search}
          aria-label="Find a feature"
          placeholder="Find a feature, such as “mutate” or “ehp”"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className={styles.list}>
          {groups.map((group) => (
            <section key={group.name} aria-label={group.name}>
              <h3 className={styles.group}>{group.name}</h3>
              <ul>{group.guides.map(row)}</ul>
            </section>
          ))}
          {groups.length === 0 && (
            <p className={styles.none}>
              Nothing found. Ask us on{" "}
              <a href="https://discord.gg/S5V5BkvNf7" target="_blank">
                Discord
              </a>
              .
            </p>
          )}
        </div>
        {count > 0 && (
          <button
            type="button"
            className={`${styles.textButton} ${styles.markSeen}`}
            onClick={() => see(guides.map((guide) => guide.id))}
          >
            Mark all as seen
          </button>
        )}
      </dialog>
      {news.length > 0 && shown === undefined && (
        <News title={announced === undefined ? "New: a guide to EVEShip.fit" : "New since your last visit"}>
          {announced === undefined ? (
            <>
              <p>
                See where everything is, in {guides.length} short steps. Try things as you go: the tour waits for you.
                Stop whenever you like, and continue later.
              </p>
              <div className={styles.buttons}>
                <button type="button" className={styles.action} data-main onClick={startTour}>
                  Take the tour
                </button>
                <button type="button" className={styles.action} onClick={announce}>
                  Not now
                </button>
              </div>
            </>
          ) : (
            <>
              <ul>{news.map(row)}</ul>
              <div className={styles.buttons}>
                {news.length > 1 && (
                  <button type="button" className={styles.action} data-main onClick={() => start(news, 0)}>
                    Show me all
                  </button>
                )}
                <button type="button" className={styles.action} onClick={announce}>
                  Dismiss
                </button>
              </div>
            </>
          )}
        </News>
      )}
      {shown !== undefined &&
        createPortal(
          <Spotlight
            guides={shown.guides}
            index={shown.index}
            target={shown.target}
            looking={shown.looking}
            trying={shown.trying}
            onShow={(index) => start(shown.guides, index)}
            onTry={letTry}
            onEnd={() => {
              end(() => button.current?.focus());
            }}
            onList={() => {
              end(() => panel.current?.showPopover());
            }}
            onExample={
              shown.guides[shown.index]!.noExample || example.isUntouched
                ? undefined
                : () => {
                    example.show();
                    start(shown.guides, shown.index);
                  }
            }
          />,
          document.body,
        )}
    </>
  );
}

/** Closes what a guide opened, and all else that is over the page. */
function tidy() {
  for (const marked of document.querySelectorAll(`[${MARK}]`)) marked.removeAttribute(MARK);
  for (const open of document.querySelectorAll<HTMLElement>(":popover-open:not([data-guide-card])")) open.hidePopover();
}

/** A card under the Guide button, that leaves the page as it is. */
function News({ title, children }: { title: string; children: ReactNode }) {
  const card = useRef<HTMLElement>(null);

  // Not over what the page opened with, such as why logging in failed: it waits until that closes.
  useEffect(() => {
    const show = () => {
      if (document.querySelector('[popover="auto"]:popover-open, dialog:modal') !== null) return;
      if (card.current?.matches(":popover-open") === false) card.current.showPopover();
    };
    show();
    document.addEventListener("toggle", show, true);
    document.addEventListener("close", show, true);
    return () => {
      document.removeEventListener("toggle", show, true);
      document.removeEventListener("close", show, true);
    };
  }, []);

  return (
    <section ref={card} popover="manual" className={`${styles.card} ${styles.news}`} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </section>
  );
}

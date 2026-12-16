import { useEngine, useFitStore } from "@eveshipfit/react-hooks";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import app from "./App.module.css";
import styles from "./Guide.module.css";
import { keepAnnounced, keepSeen, keptAnnounced, keptSeen } from "./guide-seen";
import { EXAMPLE_FIT, guides, MARK, type Guide as GuideEntry } from "./guides";
import { GuideIcon } from "./icons";
import { Spotlight } from "./Spotlight";

/** With more new guides than this, they stay in their own groups. */
const NEW_GROUP_LIMIT = 5;

const tour = guides.filter((guide) => guide.tour);

interface Shown {
  guides: readonly GuideEntry[];
  index: number;
  target: Element | undefined;
  /** The popovers that were open before the guide opened its own. */
  before: ReadonlySet<Element>;
}

/** The Guide button, the list of guides it pops up, and what it points at on the page; needs the `EveShipFitProvider`. */
export function Guide() {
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
  /** Counts what was asked for, as finding one guide may end after the next was asked for. */
  const asked = useRef(0);

  const isNew = (guide: GuideEntry) => !seen.has(guide.id);
  const count = guides.filter(isNew).length;
  const news = announced === "all" ? [] : guides.filter((guide) => isNew(guide) && !announced?.has(guide.id));

  const announce = () => {
    keepAnnounced(guides.map((guide) => guide.id));
    setAnnounced("all");
  };

  /** Ends the guide, and closes what it opened unless `leaveOpen`. */
  const close = (leaveOpen = false) => {
    asked.current++;
    unmark();
    if (shown !== undefined && !leaveOpen) closeOthers(shown.before);
    setShown(undefined);
  };

  const see = (ids: string[]) => {
    const kept = keepSeen(ids);
    // Also what this page has seen, as the browser may not keep it.
    setSeen((before) => new Set([...before, ...kept]));
  };

  const show = async (list: readonly GuideEntry[], index: number) => {
    const guide = list[index]!;
    announce();
    close();
    panel.current?.hidePopover();
    const request = ++asked.current;
    if (!guide.withoutFit && !store.hasFit) store.replace(engine.loadText(EXAMPLE_FIT, store.character));
    // Let React draw the example fit, and take away what was closed.
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (request !== asked.current) return;
    const before = new Set(openPopovers());
    // Finding it can take a while; by then, the user may have gone on with something else.
    const looking = new AbortController();
    const cancel = () => {
      asked.current++;
      unmark();
      closeOthers(before);
    };
    const options = { capture: true, signal: looking.signal };
    window.addEventListener("pointerdown", cancel, options);
    window.addEventListener("keydown", (event) => event.key === "Escape" && cancel(), options);
    const target = await guide
      .find({ engine, store })
      .catch((error: unknown) => {
        console.error(error);
        return undefined;
      })
      .finally(() => looking.abort());
    if (request !== asked.current) return;
    target?.scrollIntoView({ block: "nearest" });
    see([guide.id]);
    setShown({ guides: list, index, target, before });
  };
  const start = (list: readonly GuideEntry[], index = 0) => void show(list, index).catch(console.error);

  const done = () => {
    close();
    button.current?.focus();
  };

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
      <button type="button" className={styles.row} onClick={() => start([guide])}>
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
          <button type="button" className={styles.action} onClick={() => start(tour)}>
            Take the tour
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
          <button type="button" className={styles.markSeen} onClick={() => see(guides.map((guide) => guide.id))}>
            Mark all as seen
          </button>
        )}
      </dialog>
      {news.length > 0 && shown === undefined && (
        <News title={announced === undefined ? "New: a guide to EVEShip.fit" : "New since your last visit"}>
          {announced === undefined ? (
            <>
              <p>See where everything is, in {tour.length} short steps.</p>
              <div className={styles.buttons}>
                <button type="button" className={styles.action} data-main onClick={() => start(tour)}>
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
                  <button type="button" className={styles.action} data-main onClick={() => start(news)}>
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
            key={shown.guides[shown.index]!.id}
            guide={shown.guides[shown.index]!}
            target={shown.target}
            step={shown.guides.length > 1 ? { index: shown.index, count: shown.guides.length } : undefined}
            onNext={shown.index + 1 < shown.guides.length ? () => start(shown.guides, shown.index + 1) : undefined}
            onDone={done}
            onLeave={() => close(true)}
            onBack={() => {
              close();
              panel.current?.showPopover();
            }}
          />,
          document.body,
        )}
    </>
  );
}

function unmark() {
  for (const marked of document.querySelectorAll(`[${MARK}]`)) marked.removeAttribute(MARK);
}

function openPopovers(): NodeListOf<HTMLElement> {
  return document.querySelectorAll<HTMLElement>(":popover-open");
}

function closeOthers(keep: ReadonlySet<Element>) {
  for (const open of openPopovers()) if (!keep.has(open)) open.hidePopover();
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

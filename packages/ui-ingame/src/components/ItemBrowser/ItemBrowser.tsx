import { useBrowse } from "@eveshipfit/react";
import { Activity, useDeferredValue, useId, useState, type ReactNode } from "react";

import { handleSearchTreeKeyDown } from "../../primitives/TreeList/TreeList";
import { Charges } from "./Charges";
import { Effects } from "./Effects";
import { FitActions } from "./FitActions";
import { HullsAndFits } from "./HullsAndFits";
import { Implants } from "./Implants";
import styles from "./ItemBrowser.module.css";
import { Modules } from "./Modules";

export interface ItemBrowserProps {
  label?: string;
  /** Opens a fit pasted anywhere on the page. */
  pasteToOpen?: boolean;
}

type Tab = "hulls" | "modules" | "charges" | "implants" | "effects";

interface TabDefinition {
  tab: Tab;
  label: string;
  panel: ReactNode;
}

const NO_TABS: ReadonlySet<Tab> = new Set();

/** EVE's browser of hulls and fits, modules, charges, and implants, left of the fitting wheel. */
export function ItemBrowser({ label = "Item Browser", pasteToOpen = false }: ItemBrowserProps) {
  const [tab, setTab] = useState<Tab>("hulls");
  const [opened, setOpened] = useState<ReadonlySet<Tab>>(() => new Set([tab]));
  if (!opened.has(tab)) setOpened(new Set([...opened, tab]));
  const rendered = useDeferredValue(opened, NO_TABS);
  const { request } = useBrowse();
  const [browsed, setBrowsed] = useState(request);
  const [handled] = useState(request);
  if (request !== browsed) {
    setBrowsed(request);
    if (request !== undefined) setTab(typeof request.target === "string" ? "modules" : "implants");
  }
  const id = useId();

  const tabRows: { id: string; tabs: TabDefinition[] }[] = [
    {
      id: "eve",
      tabs: [
        { tab: "hulls", label: "Hulls & Fits", panel: <HullsAndFits /> },
        { tab: "modules", label: "Modules", panel: <Modules handled={handled} /> },
        { tab: "charges", label: "Charges", panel: <Charges /> },
      ],
    },
    {
      id: "extensions",
      tabs: [
        { tab: "implants", label: "Implants", panel: <Implants handled={handled} /> },
        { tab: "effects", label: "Effects", panel: <Effects /> },
      ],
    },
  ];
  const tabs = tabRows.flatMap((row) => row.tabs);

  return (
    <section className={styles.browser} aria-label={label}>
      <div className={styles.tabs} role="tablist">
        {tabRows.map((row) => (
          <div key={row.id} className={styles.tabRow} role="presentation">
            {row.tabs.map((each) => (
              <button
                key={each.tab}
                type="button"
                id={`${id}-${each.tab}-tab`}
                className={styles.tab}
                role="tab"
                aria-selected={tab === each.tab}
                aria-controls={`${id}-${each.tab}-panel`}
                onClick={() => setTab(each.tab)}
              >
                {each.label}
              </button>
            ))}
          </div>
        ))}
      </div>
      {tabs.map((each) => (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Handles the keys of its search and tree.
        <div
          key={each.tab}
          id={`${id}-${each.tab}-panel`}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={`${id}-${each.tab}-tab`}
          hidden={tab !== each.tab}
          onKeyDown={handleSearchTreeKeyDown}
        >
          {rendered.has(each.tab) ? (
            <Activity mode={tab === each.tab ? "visible" : "hidden"}>{each.panel}</Activity>
          ) : (
            <p className={styles.empty}>Loading…</p>
          )}
        </div>
      ))}
      <FitActions pasteToOpen={pasteToOpen} />
    </section>
  );
}

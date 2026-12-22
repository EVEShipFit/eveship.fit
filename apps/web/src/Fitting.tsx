import type { FitStore } from "@eveshipfit/fitting";
import {
  DamageProfiles,
  EveShipFitProvider,
  HologramProvider,
  ImagesProvider,
  TextsProvider,
  useHasFit,
} from "@eveshipfit/react-hooks";
import type { Images } from "@eveshipfit/images";
import { Dialog, FittingWindow, FittingWindowLoading, ItemBrowser, ShipStatistics } from "@eveshipfit/ui-ingame";
import { ZKillboard } from "@eveshipfit/zkillboard";
import { Activity, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import styles from "./App.module.css";
import { linkInUrl, type Data } from "./data";
import type { Layout } from "./layout";
import { keepFit } from "./login";
import { Guide } from "./Guide";
import { ScaleGrip } from "./ScaleGrip";
import { Skills } from "./Skills";

const zkillboard = new ZKillboard();
/** Apart from the user's own, and not kept. */
const tourProfiles = new DamageProfiles({ storage: { getItem: () => null, setItem: () => {} } });

export interface FittingProps {
  data: Data | null;
  layout: Layout;
  /** Where to show the skills dropdown. */
  skills: HTMLElement | null;
  /** Where to show the Guide button. */
  guide: HTMLElement | null;
  /** Called when the window is dragged to another UI scale. */
  onScale: (scale: number) => void;
}

/** The fitting window, with its item browser and statistics. */
export function Fitting({ data, layout, skills, guide, onScale }: FittingProps) {
  /** The fit of the tour, which has a window of its own; the user's waits as it was. */
  const [tourFit, setTourFit] = useState<FitStore>();
  if (data === null) {
    return <p className={styles.message}>EVEShip.fit could not load. Please reload the page.</p>;
  }

  const scale = { "--esf-scale": layout.scale } as CSSProperties;

  return (
    <EveShipFitProvider
      engine={data.engine}
      fit={data.fit}
      localFits={data.localFits}
      characters={data.characters}
      importedCharacters={data.importedCharacters}
      character={data.character}
      beforeLogin={() => {
        if (data.fit.hasFit) keepFit(data.fit.getSnapshot().fit);
      }}
      zkillboard={zkillboard}
    >
      <ImagesProvider images={data.images}>
        <HologramProvider hologram={data.hologram}>
          <TextsProvider texts={data.texts}>
            {skills !== null &&
              createPortal(
                <Skills loginError={data.login.error} esiCharacters={data.characters} skillLink={data.skillLink} />,
                skills,
              )}
            {guide !== null && createPortal(<Guide onFit={setTourFit} />, guide)}
            {data.linkError !== undefined && (
              <div className={styles.contents} style={scale}>
                <LinkError error={data.linkError} />
              </div>
            )}
            <Activity mode={tourFit === undefined ? "visible" : "hidden"}>
              <Windows layout={layout} onScale={onScale} />
            </Activity>
            {tourFit !== undefined && (
              // With what the user does in it apart too, such as the filters and the damage profile.
              <EveShipFitProvider
                engine={data.engine}
                fit={tourFit}
                localFits={data.localFits}
                zkillboard={zkillboard}
                damageProfiles={tourProfiles}
              >
                <Windows layout={layout} onScale={onScale} />
              </EveShipFitProvider>
            )}
          </TextsProvider>
        </HologramProvider>
      </ImagesProvider>
    </EveShipFitProvider>
  );
}

/** The fitting window, item browser and statistics, as the layout has them. */
function Windows({ layout, onScale }: Pick<FittingProps, "layout" | "onScale">) {
  const scale = { "--esf-scale": layout.scale } as CSSProperties;
  const panelScale = { "--esf-scale": layout.panelScale } as CSSProperties;
  const placeholder = layout.stacked
    ? "To start, right-click a hull below and pick Simulate Ship."
    : "To start, drag a hull here from the left,\nor right-click it and pick Simulate Ship.";

  return layout.stacked ? (
    <>
      <div className={`${styles.panel} ${styles.window}`} style={scale}>
        <FittingWindow placeholder={placeholder} />
      </div>
      <div className={styles.panels}>
        <div className={`${styles.panel} ${styles.browser}`} style={panelScale}>
          <ItemBrowser pasteToOpen />
        </div>
        <StackedStatistics style={panelScale} />
      </div>
    </>
  ) : (
    <SideBySide scale={layout.scale}>
      <FittingWindow browser={<ItemBrowser pasteToOpen />} statistics={<ShipStatistics />} placeholder={placeholder} />
      {layout.maxScale !== undefined && <ScaleGrip scale={layout.scale} maxScale={layout.maxScale} onScale={onScale} />}
    </SideBySide>
  );
}

/** The empty fitting window while the data loads. */
export function FittingLoading({ images, layout }: { images: Images; layout: Layout }) {
  const scale = { "--esf-scale": layout.scale } as CSSProperties;
  const panelScale = { "--esf-scale": layout.panelScale } as CSSProperties;
  const linked = linkInUrl(new URL(location.href)) !== undefined;

  return (
    <ImagesProvider images={images}>
      {layout.stacked ? (
        <div className={`${styles.panel} ${styles.window}`} style={scale}>
          <FittingWindowLoading text="Loading ships…" />
        </div>
      ) : (
        <SideBySide scale={layout.scale}>
          <FittingWindowLoading text="Loading ships…" browser statistics={linked} />
        </SideBySide>
      )}
      {layout.stacked && (
        <div className={styles.panels}>
          <div className={`${styles.panel} ${styles.browser} ${styles.loadingBrowser}`} style={panelScale} />
        </div>
      )}
    </ImagesProvider>
  );
}

/** The window with its item browser and statistics slid out next to it. */
function SideBySide({ scale, children }: { scale: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef(scale);

  useLayoutEffect(() => {
    if (shown.current === scale) return;
    shown.current = scale;
    const element = ref.current!;
    element.dataset.rescaling = "";
    element.getBoundingClientRect();
    delete element.dataset.rescaling;
  }, [scale]);

  return (
    <div
      ref={ref}
      className={`${styles.panel} ${styles.window} ${styles.sideBySide}`}
      style={{ "--esf-scale": scale } as CSSProperties}
    >
      {children}
    </div>
  );
}

function StackedStatistics({ style }: { style: CSSProperties }) {
  if (!useHasFit()) return null;
  return (
    <div className={styles.panel} style={style}>
      <ShipStatistics />
    </div>
  );
}

function LinkError({ error }: { error: string }) {
  const [open, setOpen] = useState(true);

  return (
    <Dialog open={open} title="Broken Fit Link" onClose={() => setOpen(false)}>
      <div className={styles.linkError}>
        <p>This link has a fit that EVEShip.fit could not load.</p>
        <p className={styles.reason}>{error}</p>
      </div>
    </Dialog>
  );
}

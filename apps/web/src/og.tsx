import { fitPriceItems } from "@eveshipfit/fitting";
import type { Pricer } from "@eveshipfit/pricing";
import { EveShipFitProvider, HologramProvider, ImagesProvider, TextsProvider } from "@eveshipfit/react-hooks";
import { FittingWindow, ShipStatistics } from "@eveshipfit/ui-ingame";
import { StrictMode, Suspense, use, useEffect } from "react";
import { createRoot } from "react-dom/client";

import "@fontsource-variable/noto-sans";
import "@eveshipfit/ui-ingame/theme.css";
import "./og.css";

import { createEsi, createPricer, loadGame } from "./data";
import styles from "./Og.module.css";

type Loaded = Awaited<ReturnType<typeof loadOg>>;

const PRICE_WAIT = 3_000;

/** The linked fit, flown with All L5; null when it could not load. */
async function loadOg() {
  try {
    const esi = createEsi();
    const pricer = createPricer(esi);
    const warm = pricer.warm().catch(console.error);
    const game = loadGame(esi);
    const [engine, images, hologram, texts] = await Promise.all([game.engine, game.images, game.hologram, game.texts]);
    const link = new URL(location.href).searchParams.get("fit");
    if (link === null) throw new Error("The link has no fit");
    const fit = engine.createFit(await engine.loadLink(link));
    const types = fitPriceItems(engine.sde, fit.getSnapshot().fit, () => undefined).map((item) => item.typeId);
    return { engine, images, hologram, texts, fit, pricer, warm, types };
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** The OG image of the linked fit: its fitting window and statistics, at 1200 by 630. */
function Og({ data }: { data: Promise<Loaded> }) {
  const loaded = use(data);

  useEffect(() => {
    if (loaded === null) {
      void ready("error");
    } else {
      void Promise.race([priced(loaded.pricer, loaded.warm, loaded.types), sleep(PRICE_WAIT)]).then(() =>
        ready("true"),
      );
    }
  }, [loaded]);

  if (loaded === null) return <p className={styles.broken}>This fit could not load.</p>;

  return (
    <EveShipFitProvider engine={loaded.engine} fit={loaded.fit} pricer={loaded.pricer}>
      <ImagesProvider images={loaded.images}>
        <HologramProvider hologram={loaded.hologram}>
          <TextsProvider texts={loaded.texts}>
            <div className={styles.window}>
              <FittingWindow statistics={<ShipStatistics />} preview />
            </div>
          </TextsProvider>
        </HologramProvider>
      </ImagesProvider>
    </EveShipFitProvider>
  );
}

/** Once every price for the fit (ESI and any zKillboard fallbacks) has settled and rendered. */
async function priced(pricer: Pricer, warm: Promise<void>, types: readonly number[]) {
  await warm;
  if (!pricer.getSnapshot().ready) return;
  await Promise.all(types.map((typeId) => pricer.price(typeId).catch(console.error)));
  await nextFrame();
  await nextFrame();
}

/** Tells the screenshotter the image is done, once its fonts and images are in. */
async function ready(state: "true" | "error") {
  await document.fonts.ready;
  const shown = [...document.images].filter((image) => image.checkVisibility());
  await Promise.all(shown.map((image) => image.decode().catch(() => undefined)));
  document.body.dataset.ready = state;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

const data = loadOg();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense>
      <Og data={data} />
    </Suspense>
  </StrictMode>,
);

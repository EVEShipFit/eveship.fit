import wasmUrl from "@eveshipfit/dogma-engine/esf_dogma_engine_bg.wasm?url";
import { Esi, Sso } from "@eveshipfit/esi";
import { createEngine, type Engine, type Fit, type FitStore } from "@eveshipfit/fitting";
import { loadHologram, type Hologram } from "@eveshipfit/hologram";
import hologramUrl from "@eveshipfit/hologram/dist/hologram.dat?url";
import { loadImages, type Images } from "@eveshipfit/images";
import imagesUrl from "@eveshipfit/images/dist/images.dat?url";
import sdeUrl from "@eveshipfit/sde/dist/sde.dat?url";
import textsUrl from "@eveshipfit/sde/dist/texts.dat?url";
import { EsiCharacters, findSkillLink, ImportedCharacters, LocalFits } from "@eveshipfit/react-hooks";
import { loadSde, loadTexts, type Sde, type Texts } from "@eveshipfit/sde-loader";

import { keptCharacter } from "./character";
import { finishLogin, type Login } from "./login";
import { moveV1Fits } from "./v1-fits";

export interface Data {
  engine: Engine;
  sde: Sde;
  images: Images;
  /** Undefined when it could not load; the wheel shows EVE's render of the ship then. */
  hologram?: Hologram;
  texts: Texts;
  fit: FitStore;
  localFits: LocalFits;
  characters?: EsiCharacters;
  /** Undefined where the browser blocks storage. */
  importedCharacters?: ImportedCharacters;
  /** Who flies the fit at first, as `useCharacters` lists it. */
  character?: string;
  login: Login;
  /** Why the fit in the link could not load. */
  linkError?: string;
  /** The skill link the page opened with, to import. */
  skillLink?: string;
}

/** Everything the fitting window needs; null when any of it failed to load. */
export async function loadData(esi: Esi, game: Game): Promise<Data | null> {
  try {
    const localFits = new LocalFits();
    moveV1Fits(localFits).catch(console.error);
    const characters = loadCharacters(esi, game.engine, localFits);
    const importedCharacters = loadImportedCharacters();
    const skillLink = takeSkillLink();
    const login = finishLogin(characters).then((result) => {
      characters?.loadAll();
      return result;
    });
    const [sde, engine, images, hologram, texts] = await Promise.all([
      game.sde,
      game.engine,
      game.images,
      game.hologram,
      game.texts,
    ]);
    const [linked, loggedIn] = await Promise.all([loadLinkedFit(engine), login]);
    const fit = linked.fit ?? keptFit(engine, loggedIn.fit) ?? engine.createFit();
    keepInUrl(engine, fit, linked.error !== undefined);
    const character = loggedIn.character ?? keptCharacter(characters, importedCharacters);
    return {
      engine,
      sde,
      images,
      hologram,
      texts,
      fit,
      localFits,
      characters,
      importedCharacters,
      character,
      login: loggedIn,
      linkError: linked.error,
      skillLink,
    };
  } catch (error) {
    console.error(error);
    return null;
  }
}

export function createEsi(): Esi {
  return new Esi({
    userAgent: `EVEShip.fit/${import.meta.env.EVESHIPFIT_VERSION} (info@eveship.fit; +https://eveship.fit)`,
  });
}

export type Game = ReturnType<typeof loadGame>;

/** The SDE, the engine, the images, the hologram and the texts, each loading. */
export function loadGame(esi: Esi) {
  const sde = loadSde({ url: sdeUrl });
  const wasm = WebAssembly.compileStreaming(fetch(wasmUrl));
  return {
    sde,
    engine: sde.then((loaded) => createEngine(loaded, { wasm, esi })),
    // vite.config.ts serves the images at /images/.
    images: loadImages({ url: imagesUrl }, { baseUrl: "/images/" }),
    // vite.config.ts serves its files at /hologram/.
    hologram: loadHologram({ url: hologramUrl }, { baseUrl: "/hologram/" }).catch((error: unknown) => {
      console.error(error);
      return undefined;
    }),
    texts: loadTexts({ url: textsUrl }),
  };
}

/** Undefined without a client ID, or where the browser blocks storage. */
function loadCharacters(esi: Esi, engine: Promise<Engine>, localFits: LocalFits): EsiCharacters | undefined {
  const clientId = import.meta.env.VITE_ESI_CLIENT_ID;
  if (!clientId) return undefined;
  try {
    return new EsiCharacters({
      esi,
      sso: new Sso({ clientId, redirectUri: new URL("/", location.href).href }),
      engine,
      localFits,
    });
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

function loadImportedCharacters(): ImportedCharacters | undefined {
  try {
    return new ImportedCharacters();
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

/** The skill link in `#skills:`, taken out of the URL so a reload does not ask again. */
export function takeSkillLink(): string | undefined {
  if (!location.hash.startsWith("#skills:") || findSkillLink(location.href) === undefined) return undefined;
  const link = location.href;
  const url = new URL(location.href);
  url.hash = "";
  history.replaceState(history.state, "", url);
  return link;
}

function keptFit(engine: Engine, fit: Fit | undefined): FitStore | undefined {
  if (fit === undefined) return undefined;
  try {
    return engine.createFit(fit);
  } catch (error) {
    console.error(error);
    return undefined;
  }
}

async function loadLinkedFit(engine: Engine): Promise<{ fit?: FitStore; error?: string }> {
  const link = linkInUrl(new URL(location.href));
  if (link === undefined) return {};

  try {
    return { fit: engine.createFit(await engine.loadLink(link)) };
  } catch (error) {
    console.error(error);
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** The fit link in `?fit=`, or in a v1 `#fit:`. */
export function linkInUrl(url: URL): string | undefined {
  const link = url.searchParams.get("fit");
  if (link !== null) return link;
  if (url.hash.startsWith("#fit:")) return url.hash.slice("#fit:".length);
  return undefined;
}

/** Writes the fit into the URL whenever it changes; `keepLink` leaves the link as is until then. */
function keepInUrl(engine: Engine, store: FitStore, keepLink: boolean) {
  let fit = keepLink && store.hasFit ? store.getSnapshot().fit : undefined;
  const update = () => {
    if (!store.hasFit) return;
    const snapshot = store.getSnapshot();
    if (snapshot.fit === fit) return;
    fit = snapshot.fit;

    const url = new URL(location.href);
    url.searchParams.delete("fit");
    if (url.hash.startsWith("#fit:")) url.hash = "";
    try {
      url.search += `${url.search === "" ? "" : "&"}fit=${engine.saveLink(fit)}`;
    } catch (error) {
      console.error(error);
    }
    history.replaceState(history.state, "", url);
  };
  if ("requestIdleCallback" in window) requestIdleCallback(update);
  else setTimeout(update);
  store.subscribe(update);
}

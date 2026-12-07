import type { Character, Engine, Fit } from "@eveshipfit/fitting";
import type { Hologram } from "@eveshipfit/hologram";
import type { Images } from "@eveshipfit/images";
import {
  DamageProfiles,
  EsiCharacters,
  EveShipFitProvider,
  HologramProvider,
  ImagesProvider,
  LocalFits,
  TextsProvider,
  type NamedDamageProfile,
} from "@eveshipfit/react-hooks";
import type { Texts } from "@eveshipfit/sde-loader";
import type { Decorator, Preview } from "@storybook/react-vite";
import { IDBFactory } from "fake-indexeddb";
import { useState, type ReactNode } from "react";

import "@eveshipfit/ui-ingame/theme.css";
import "./preview.css";

import { loadEngine } from "./engine";
import { loadAllHologram } from "./hologram";
import { loadAllImages } from "./images";
import { loadAllTexts } from "./texts";

/**
 * Every story gets a fresh fit (`parameters.fit`, an empty Rifter, or none for `null`), `parameters.character`, `parameters.localFits`
 * and `parameters.damageProfiles`.
 */
const withFit: Decorator = (Story, { loaded, parameters }) => (
  <WithFit
    engine={loaded.engine as Engine}
    esiCharacters={parameters.esiCharacters}
    flying={parameters.flying}
    beforeLogin={parameters.beforeLogin}
    fit={parameters.fit}
    character={parameters.character}
    localFits={parameters.localFits}
    damageProfiles={parameters.damageProfiles}
  >
    <Story />
  </WithFit>
);

const withImages: Decorator = (Story, { loaded }) => (
  <ImagesProvider images={loaded.images as Images}>
    <Story />
  </ImagesProvider>
);

/** Without, for `parameters.hologram` false. */
const withHologram: Decorator = (Story, { loaded, parameters }) => (
  <HologramProvider hologram={parameters.hologram === false ? undefined : (loaded.hologram as Hologram)}>
    <Story />
  </HologramProvider>
);

const withTexts: Decorator = (Story, { loaded }) => (
  <TextsProvider texts={loaded.texts as Texts}>
    <Story />
  </TextsProvider>
);

/** A character logged in through EVE's login, for `parameters.esiCharacters`. */
interface StoryEsiCharacter {
  id: number;
  name: string;
  /** `ready` when left out. */
  status?: "ready" | "loading" | "expired" | "failed";
  /** True when left out. */
  canReadFits?: boolean;
  canWriteFits?: boolean;
  fits?: Fit[];
}

interface WithFitProps {
  engine: Engine;
  esiCharacters?: StoryEsiCharacter[];
  /** Who flies the fit, as `useCharacters` lists it. */
  flying?: string;
  beforeLogin?: () => void;
  fit?: Fit | { ship: number } | null;
  character?: Character;
  localFits?: Fit[];
  damageProfiles?: NamedDamageProfile[];
  children: ReactNode;
}

function WithFit({
  engine,
  esiCharacters,
  flying,
  beforeLogin,
  fit,
  character,
  localFits = [],
  damageProfiles = [],
  children,
}: WithFitProps) {
  const [store] = useState(() => engine.createFit(fit === null ? undefined : (fit ?? { ship: 587 }), character));
  const [saved] = useState(() => {
    const fits = new LocalFits({ factory: new IDBFactory(), name: crypto.randomUUID() });
    for (const one of localFits) void fits.save(one);
    return fits;
  });
  const [profiles] = useState(() => {
    const items = new Map<string, string>();
    const made = new DamageProfiles({
      storage: { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) },
    });
    for (const one of damageProfiles) made.save(one);
    return made;
  });
  const [logins] = useState(() => esiCharacters && fakeEsiCharacters(engine, saved, esiCharacters));
  return (
    <EveShipFitProvider
      engine={engine}
      fit={store}
      localFits={saved}
      characters={logins}
      character={flying}
      beforeLogin={beforeLogin}
      damageProfiles={profiles}
    >
      {children}
    </EveShipFitProvider>
  );
}

const READ_FITS = ["esi-skills.read_skills.v1", "esi-skills.read_skillqueue.v1", "esi-fittings.read_fittings.v1"];
const WRITE_FITS = "esi-fittings.write_fittings.v1";

/** Characters that never reach EVE: a login never leaves, `loading` stays loading and `failed` fails. */
function fakeEsiCharacters(engine: Engine, localFits: LocalFits, characters: StoryEsiCharacter[]): EsiCharacters {
  const items = new Map<string, string>();
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
  storage.setItem(
    "eveshipfit.characters",
    JSON.stringify(
      characters.map(({ id, name, status = "ready", canReadFits = true, canWriteFits = false }) => ({
        id,
        name,
        refreshToken: status === "expired" ? undefined : status,
        scopes: [...(canReadFits ? READ_FITS : READ_FITS.slice(0, 2)), ...(canWriteFits ? [WRITE_FITS] : [])],
        skills: {},
        fitsChanged: Date.now(),
      })),
    ),
  );
  const never = new Promise<never>(() => {});
  const made = new EsiCharacters({
    esi: {} as never,
    sso: {
      authorize: () => never,
      refresh: (token: string) => (token === "failed" ? Promise.reject(new Error("EVE is offline")) : never),
    } as never,
    engine: Promise.resolve(engine),
    localFits,
    storage,
    session: storage,
    locks: { request: (_name, task) => task() },
  });
  for (const { id, status, fits = [] } of characters) {
    void localFits.setCharacterFits(id, new Map(fits.map((one, index) => [index + 1, one])));
    if (status === "loading" || status === "failed") made.refresh(id);
  }
  return made;
}

const preview: Preview = {
  loaders: [
    async () => {
      const [engine, images, hologram, texts] = await Promise.all([
        loadEngine(),
        loadAllImages(),
        loadAllHologram(),
        loadAllTexts(),
      ]);
      return { engine, images, hologram, texts };
    },
  ],
  decorators: [withFit, withImages, withHologram, withTexts],
  parameters: {
    backgrounds: { disable: true },
  },
};

export default preview;

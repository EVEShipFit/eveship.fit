import { DEFAULT_CHARACTERS_KEY, DEFAULT_TOKEN_KEY_PREFIX, EsiCharacters } from "@eveshipfit/characters";
import type { Character, Engine, Fit, IncomingSource } from "@eveshipfit/fitting";
import type { Hologram } from "@eveshipfit/hologram";
import type { Images } from "@eveshipfit/images";
import { EveShipFitProvider, HologramProvider, ImagesProvider, TextsProvider } from "@eveshipfit/react";
import type { Texts } from "@eveshipfit/sde-loader";
import type { LocalFits, NamedDamageProfile } from "@eveshipfit/storage";
import * as memoryStorage from "@eveshipfit/storage/memory";
import type { Decorator, Preview } from "@storybook/react-vite";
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
    onLogin={parameters.onLogin}
    fit={parameters.fit}
    character={parameters.character}
    incoming={parameters.incoming}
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
  onLogin?: (url: string) => void;
  fit?: Fit | { ship: number } | null;
  character?: Character;
  incoming?: readonly IncomingSource[];
  localFits?: Fit[];
  damageProfiles?: NamedDamageProfile[];
  children: ReactNode;
}

function WithFit({
  engine,
  esiCharacters,
  flying,
  onLogin,
  fit,
  character,
  incoming,
  localFits = [],
  damageProfiles = [],
  children,
}: WithFitProps) {
  const [store] = useState(() =>
    engine.createFit(fit === null ? undefined : (fit ?? { ship: 587 }), character, incoming),
  );
  const [saved] = useState(() => {
    const fits = memoryStorage.localFits();
    for (const one of localFits) void fits.save(one);
    return fits;
  });
  const [profiles] = useState(() => {
    const made = memoryStorage.damageProfiles();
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
      onLogin={onLogin ?? noop}
      damageProfiles={profiles}
    >
      {children}
    </EveShipFitProvider>
  );
}

const READ_FITS = ["esi-skills.read_skills.v1", "esi-skills.read_skillqueue.v1", "esi-fittings.read_fittings.v1"];
const WRITE_FITS = "esi-fittings.write_fittings.v1";

const noop = () => {};

/** Characters that never reach EVE: `loading` stays loading and `failed` fails. */
function fakeEsiCharacters(engine: Engine, localFits: LocalFits, characters: StoryEsiCharacter[]): EsiCharacters {
  const storage = memoryStorage.keyValueStorage();
  storage.setItem(
    DEFAULT_CHARACTERS_KEY,
    JSON.stringify(
      characters.map(({ id, name, status = "ready", canReadFits = true, canWriteFits = false }) => ({
        id,
        name,
        expired: status === "expired",
        scopes: [...(canReadFits ? READ_FITS : READ_FITS.slice(0, 2)), ...(canWriteFits ? [WRITE_FITS] : [])],
        skills: {},
        fitsChanged: Date.now(),
      })),
    ),
  );
  const secrets = memoryStorage.secretStorage(
    characters
      .filter(({ status = "ready" }) => status !== "expired")
      .map(({ id, status = "ready" }) => [`${DEFAULT_TOKEN_KEY_PREFIX}${id}`, status] as const),
  );
  const never = new Promise<never>(() => {});
  const made = new EsiCharacters({
    esi: {} as never,
    sso: {
      authorize: async () => ({ url: "https://login.eveonline.com/", state: "state", verifier: "verifier" }),
      refresh: (token: string) => (token === "failed" ? Promise.reject(new Error("EVE is offline")) : never),
    } as never,
    engine: Promise.resolve(engine),
    localFits,
    storage,
    session: memoryStorage.keyValueStorage(),
    secrets,
    locks: memoryStorage.lockProvider(),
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

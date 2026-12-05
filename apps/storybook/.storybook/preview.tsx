import type { Character, Engine, Fit } from "@eveshipfit/fitting";
import type { Hologram } from "@eveshipfit/hologram";
import type { Images } from "@eveshipfit/images";
import {
  DamageProfiles,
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

interface WithFitProps {
  engine: Engine;
  fit?: Fit | { ship: number } | null;
  character?: Character;
  localFits?: Fit[];
  damageProfiles?: NamedDamageProfile[];
  children: ReactNode;
}

function WithFit({ engine, fit, character, localFits = [], damageProfiles = [], children }: WithFitProps) {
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
  return (
    <EveShipFitProvider engine={engine} fit={store} localFits={saved} damageProfiles={profiles}>
      {children}
    </EveShipFitProvider>
  );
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

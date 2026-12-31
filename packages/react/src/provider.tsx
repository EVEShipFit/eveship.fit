import type { EsiCharacters, ImportedCharacters } from "@eveshipfit/characters";
import type { Engine, FitStore, Preview } from "@eveshipfit/fitting";
import { Pricer, esiPrices } from "@eveshipfit/pricing";
import type { DamageProfiles, FitOwner, LocalFits } from "@eveshipfit/storage";
import * as memoryStorage from "@eveshipfit/storage/memory";
import { useContext, useMemo, useRef, useState, type ReactNode } from "react";

import {
  BrowseContext,
  CharacterContext,
  DamageProfileContext,
  DamageProfilesContext,
  DragContext,
  EngineContext,
  EsiCharactersContext,
  FitContext,
  ImportedCharactersContext,
  InfoContext,
  LocalFitsContext,
  MutateContext,
  OnLoginContext,
  PreviewContext,
  PricerContext,
  RefusalContext,
  useRequiredContext,
  type BrowseRequest,
  type DragItem,
  type PreviewState,
  type Refusal,
  type ShownInfo,
  type ShownMutation,
} from "./context.js";
import { ALL_SKILLS_V, useFlyCharacter } from "./hooks/characters.js";
import { useApplyDamageProfile } from "./hooks/damage-profiles.js";
import { useEngine } from "./hooks/sde.js";

const RIFTER = 587;

export interface EngineProviderProps {
  engine: Engine;
  /** Where saved fits live; in-memory when left out. Pass `localFits()` from `@eveshipfit/storage/web` to persist in the browser. */
  localFits?: LocalFits;
  /** Characters logged in through EVE's login. */
  characters?: EsiCharacters;
  /** Characters imported from a share link or a skill list. */
  importedCharacters?: ImportedCharacters;
  /** Opens EVE's SSO login URL (e.g. `location.assign(url)` on the web). Required for `useCharacters().login`. */
  onLogin?: (url: string) => void;
  /** Where the damage profiles people made live; in-memory when left out. Pass `damageProfiles()` from `@eveshipfit/storage/web` to persist in the browser. */
  damageProfiles?: DamageProfiles;
  /** Prices types in ISK; defaults to ESI's market prices when `engine.esi` is set. */
  pricer?: Pricer;
  children?: ReactNode;
}

/** App-wide services shared across fits: engine, pricer, saved fits, damage profiles, and characters. */
export function EngineProvider({
  engine,
  localFits,
  characters,
  importedCharacters,
  onLogin,
  damageProfiles,
  pricer,
  children,
}: EngineProviderProps) {
  const [ownLocalFits] = useState(() => localFits ?? memoryStorage.localFits());
  const [ownDamageProfiles] = useState(() => damageProfiles ?? memoryStorage.damageProfiles());
  const ownPricer = useMemo(
    () => (pricer === undefined && engine.esi !== undefined ? new Pricer([esiPrices(engine.esi)]) : undefined),
    [pricer, engine.esi],
  );

  return (
    <EngineContext value={engine}>
      <LocalFitsContext value={localFits ?? ownLocalFits}>
        <DamageProfilesContext value={damageProfiles ?? ownDamageProfiles}>
          <EsiCharactersContext value={characters}>
            <ImportedCharactersContext value={importedCharacters}>
              <OnLoginContext value={onLogin}>
                <PricerContext value={pricer ?? ownPricer}>{children}</PricerContext>
              </OnLoginContext>
            </ImportedCharactersContext>
          </EsiCharactersContext>
        </DamageProfilesContext>
      </LocalFitsContext>
    </EngineContext>
  );
}

export interface FitProviderProps {
  /** The fit to show and edit; an empty Rifter when left out. */
  fit?: FitStore;
  /** Who flies the fit at first, as `useCharacters` lists it; All L5 when left out. */
  character?: string;
  /** The damage profile the ehp is for at first; uniform when left out. */
  damageProfile?: string;
  children?: ReactNode;
}

/** Per-fit state and editor coordination; nestable inside an `<EngineProvider>` (or `<EveShipFitProvider>`). */
export function FitProvider({
  fit,
  character: firstCharacter,
  damageProfile: firstDamageProfile,
  children,
}: FitProviderProps) {
  const engine = useEngine();
  const damageProfiles = useRequiredContext(DamageProfilesContext, "EngineProvider");
  const characters = useContext(EsiCharactersContext);
  const importedCharacters = useContext(ImportedCharactersContext);
  const [ownFit] = useState(() => fit ?? engine.createFit({ ship: RIFTER }));
  const activeFit = fit ?? ownFit;
  const [preview, setPreview] = useState<Preview>();
  const previewTarget = useRef<string>(undefined);
  const previewState: PreviewState = {
    preview,
    show: (next, target) => {
      previewTarget.current = target;
      setPreview(next);
    },
    clear: (target) => {
      if (target !== undefined && previewTarget.current !== target) return;
      previewTarget.current = undefined;
      setPreview(undefined);
    },
  };
  const [dragging, setDragging] = useState<DragItem>();
  const [browse, setBrowse] = useState<BrowseRequest>();
  const [refusal, setRefusal] = useState<Refusal>();
  const [info, setInfo] = useState<ShownInfo>();
  const [mutating, setMutating] = useState<ShownMutation>();
  const [character, setCharacter] = useState(firstCharacter ?? ALL_SKILLS_V);
  const [saveTo, setSaveTo] = useState<FitOwner>();
  useFlyCharacter(engine, activeFit, characters, importedCharacters, character, firstCharacter !== undefined);
  const [damageProfile, setDamageProfile] = useState<string | undefined>(firstDamageProfile);
  useApplyDamageProfile(activeFit, damageProfiles, damageProfile);

  return (
    <FitContext value={activeFit}>
      <CharacterContext value={{ current: character, setCurrent: setCharacter, saveTo, setSaveTo }}>
        <PreviewContext value={previewState}>
          <DragContext value={{ dragging, setDragging }}>
            <BrowseContext value={{ request: browse, setRequest: setBrowse }}>
              <RefusalContext value={{ refusal, setRefusal }}>
                <InfoContext value={{ shown: info, setShown: setInfo }}>
                  <MutateContext value={{ shown: mutating, setShown: setMutating }}>
                    <DamageProfileContext value={{ current: damageProfile, setCurrent: setDamageProfile }}>
                      {children}
                    </DamageProfileContext>
                  </MutateContext>
                </InfoContext>
              </RefusalContext>
            </BrowseContext>
          </DragContext>
        </PreviewContext>
      </CharacterContext>
    </FitContext>
  );
}

export interface EveShipFitProviderProps extends EngineProviderProps, FitProviderProps {}

/** Convenience wrapper composing `<EngineProvider>` and `<FitProvider>` for single-fit embeds. */
export function EveShipFitProvider({
  engine,
  localFits,
  characters,
  importedCharacters,
  onLogin,
  damageProfiles,
  pricer,
  fit,
  character,
  damageProfile,
  children,
}: EveShipFitProviderProps) {
  return (
    <EngineProvider
      engine={engine}
      localFits={localFits}
      characters={characters}
      importedCharacters={importedCharacters}
      onLogin={onLogin}
      damageProfiles={damageProfiles}
      pricer={pricer}
    >
      <FitProvider fit={fit} character={character} damageProfile={damageProfile}>
        {children}
      </FitProvider>
    </EngineProvider>
  );
}

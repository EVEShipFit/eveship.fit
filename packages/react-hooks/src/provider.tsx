import type { Engine, FitStore, Preview } from "@eveshipfit/fitting";
import { Pricer, esiPrices } from "@eveshipfit/pricing";
import type { DamageProfiles, FitOwner, LocalFits } from "@eveshipfit/storage";
import { webDamageProfiles, webLocalFits } from "@eveshipfit/storage/web";
import { useMemo, useRef, useState, type ReactNode } from "react";

import {
  BrowseContext,
  InfoContext,
  CharacterContext,
  DamageProfileContext,
  DamageProfilesContext,
  DragContext,
  RefusalContext,
  EngineContext,
  EsiCharactersContext,
  FitContext,
  ImportedCharactersContext,
  LocalFitsContext,
  MutateContext,
  PreviewContext,
  PricerContext,
  type BrowseRequest,
  type ShownInfo,
  type ShownMutation,
  type DragItem,
  type Refusal,
  type PreviewState,
} from "./context.js";
import type { EsiCharacters } from "./esi-characters.js";
import type { ImportedCharacters } from "./imported-characters.js";
import { ALL_SKILLS_V, useFlyCharacter } from "./hooks/characters.js";
import { useApplyDamageProfile } from "./hooks/damage-profiles.js";

const RIFTER = 587;

export interface EveShipFitProviderProps {
  engine: Engine;
  /** The fit to show and edit; an empty Rifter when left out. */
  fit?: FitStore;
  /** Where saved fits live; IndexedDB when left out. */
  localFits?: LocalFits;
  /** Characters logged in through EVE's login. */
  characters?: EsiCharacters;
  /** Characters imported from a share link or a skill list. */
  importedCharacters?: ImportedCharacters;
  /** Who flies the fit at first, as `useCharacters` lists it; All L5 when left out. */
  character?: string;
  /** Called just before the browser leaves for EVE's login. */
  beforeLogin?: () => void;
  /** Where the damage profiles people made live; `localStorage` when left out. */
  damageProfiles?: DamageProfiles;
  /** Prices types in ISK; defaults to ESI's market prices when `engine.esi` is set. */
  pricer?: Pricer;
  children?: ReactNode;
}

export function EveShipFitProvider({
  engine,
  fit,
  localFits,
  characters,
  importedCharacters,
  character: firstCharacter,
  beforeLogin,
  damageProfiles,
  pricer,
  children,
}: EveShipFitProviderProps) {
  const [ownFit] = useState(() => fit ?? engine.createFit({ ship: RIFTER }));
  const [ownLocalFits] = useState(() => localFits ?? webLocalFits());
  const [ownDamageProfiles] = useState(() => damageProfiles ?? webDamageProfiles());
  const ownPricer = useMemo(
    () => (pricer === undefined && engine.esi !== undefined ? new Pricer([esiPrices(engine.esi)]) : undefined),
    [pricer, engine.esi],
  );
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
  useFlyCharacter(engine, fit ?? ownFit, characters, importedCharacters, character, firstCharacter !== undefined);
  const [damageProfile, setDamageProfile] = useState<string>();
  useApplyDamageProfile(fit ?? ownFit, damageProfiles ?? ownDamageProfiles, damageProfile);

  return (
    <EngineContext value={engine}>
      <FitContext value={fit ?? ownFit}>
        <LocalFitsContext value={localFits ?? ownLocalFits}>
          <EsiCharactersContext value={characters}>
            <ImportedCharactersContext value={importedCharacters}>
              <CharacterContext
                value={{ current: character, setCurrent: setCharacter, beforeLogin, saveTo, setSaveTo }}
              >
                <PreviewContext value={previewState}>
                  <DragContext value={{ dragging, setDragging }}>
                    <BrowseContext value={{ request: browse, setRequest: setBrowse }}>
                      <RefusalContext value={{ refusal, setRefusal }}>
                        <InfoContext value={{ shown: info, setShown: setInfo }}>
                          <MutateContext value={{ shown: mutating, setShown: setMutating }}>
                            <DamageProfilesContext value={damageProfiles ?? ownDamageProfiles}>
                              <DamageProfileContext value={{ current: damageProfile, setCurrent: setDamageProfile }}>
                                <PricerContext value={pricer ?? ownPricer}>{children}</PricerContext>
                              </DamageProfileContext>
                            </DamageProfilesContext>
                          </MutateContext>
                        </InfoContext>
                      </RefusalContext>
                    </BrowseContext>
                  </DragContext>
                </PreviewContext>
              </CharacterContext>
            </ImportedCharactersContext>
          </EsiCharactersContext>
        </LocalFitsContext>
      </FitContext>
    </EngineContext>
  );
}

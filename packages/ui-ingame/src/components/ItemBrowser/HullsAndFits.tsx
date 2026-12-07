import type { Fit } from "@eveshipfit/fitting";
import {
  canSaveFits,
  type EsiCharacter,
  useCharacters,
  useDrag,
  useFitStore,
  useHullTree,
  useImages,
  useLocalFits,
  useMissingSkills,
  usePersonalFits,
  useShowInfo,
  useSnapshotIfAny,
} from "@eveshipfit/react-hooks";
import type { SdeType } from "@eveshipfit/sde-loader";
import { Fragment, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";

import { useContextMenu } from "../../primitives/ContextMenu/ContextMenu";
import { Dialog } from "../../primitives/Dialog/Dialog";
import { FilterToggle } from "../../primitives/FilterToggle/FilterToggle";
import { Icon, useIconUrl, type IconName } from "../../primitives/Icon/Icon";
import { Tooltip } from "../../primitives/Tooltip/Tooltip";
import { TreeGroup, TreeLeaf, TreeList } from "../../primitives/TreeList/TreeList";
import { ShipBonuses } from "../ShipBonuses/ShipBonuses";
import styles from "./ItemBrowser.module.css";
import { useCopyFit } from "./copyFit";
import { useSaveFit } from "./saveFit";
import { Search } from "./Search";

interface Listed {
  fit: Fit;
  kind: "fits-browser" | "fits-personal";
  /** The characters with the fit in EVE; empty for a fit in the browser. */
  owners: readonly EsiCharacter[];
}

interface Deleting {
  fit: Fit;
  /** Who to delete it from in EVE; empty for a fit in the browser. */
  owners: readonly EsiCharacter[];
}

const noOwners: readonly EsiCharacter[] = [];
/** More portraits than this in front of a fit only crowd its name. */
const MAX_PORTRAITS = 3;

const noFits: readonly Listed[] = [];
const SHIPS_MARKET_GROUP_ID = 4;

/** The Hulls & Fits tab of the `ItemBrowser`: EVE's hulls by group and race, with the fits saved for each. */
export function HullsAndFits() {
  const fitShipId = useSnapshotIfAny()?.fit.ship.type_id;
  const noHullSelected = fitShipId === undefined;
  const images = useImages();
  const store = useFitStore();
  const missingSkills = useMissingSkills();
  const { fits, remove } = useLocalFits();
  const { show: showInfo } = useShowInfo();
  const { open, menu } = useContextMenu();
  const { copy, dialog: copyDialog } = useCopyFit();
  const { characters: logins, save: saveFit, dialog: saveDialog } = useSaveFit();
  const { login } = useCharacters();
  const [deleting, setDeleting] = useState<Deleting>();
  const [deleteFailed, setDeleteFailed] = useState(false);
  const personal = usePersonalFits();
  const { start, end } = useDrag();
  const [search, setSearch] = useState("");
  const [browserFits, setBrowserFits] = useState(false);
  const [personalFits, setPersonalFits] = useState(false);
  const [currentHull, setCurrentHull] = useState(false);
  const [flyable, setFlyable] = useState(false);
  const [collapses, setCollapses] = useState(0);

  const hints = usePersonalHints(!browserFits && fits.length > 0, () => setBrowserFits(true));
  const shownHints = personalFits ? hints : [];
  const hintInstead =
    shownHints.length === 1 && !browserFits && shownHints[0]!.keepList !== true ? shownHints[0] : undefined;
  const hintsAbove = hintInstead === undefined ? shownHints : [];
  const query = search.trim().toLowerCase();
  const anySource = browserFits || personalFits;
  const currentShipId = currentHull && !noHullSelected ? fitShipId : undefined;

  const { browserByHull, personalByHull, shownFits } = useMemo(() => {
    const matches = (name: string | undefined) => (name ?? "").toLowerCase().includes(query);
    const listed: Listed[] = [
      ...(!anySource || browserFits
        ? fits.map((fit) => ({ fit, kind: "fits-browser" as const, owners: noOwners }))
        : []),
      ...(!anySource || personalFits
        ? personal.fits.map(({ fit, owners }) => ({ fit, kind: "fits-personal" as const, owners }))
        : []),
    ].toSorted((a, b) => (a.fit.name ?? "").localeCompare(b.fit.name ?? ""));
    const fitsByHull = Map.groupBy(listed, ({ fit }) => fit.ship.type_id);
    return {
      browserByHull: Map.groupBy(fits, (fit) => fit.ship.type_id),
      personalByHull: Map.groupBy(personal.fits, ({ fit }) => fit.ship.type_id),
      shownFits: (ship: { id: number; name: string }) => {
        const saved = fitsByHull.get(ship.id) ?? noFits;
        const kept = flyable ? saved.filter(({ fit }) => missingSkills(fit).length === 0) : saved;
        return matches(ship.name) ? kept : kept.filter(({ fit }) => matches(fit.name));
      },
    };
  }, [query, anySource, browserFits, personalFits, fits, personal.fits, flyable, missingSkills]);

  const keep = useMemo(() => {
    if (query === "" && !currentHull && !anySource && !flyable) return undefined;
    return (ship: SdeType) => {
      if (currentShipId !== undefined && ship.id !== currentShipId) return false;
      if (flyable && missingSkills([ship.id]).length > 0) return false;
      const shown = shownFits(ship);
      if (anySource && shown.length === 0 && !currentHull) return false;
      return ship.name.toLowerCase().includes(query) || shown.length > 0;
    };
  }, [query, currentHull, anySource, flyable, currentShipId, missingSkills, shownFits]);
  const groups = useHullTree(keep);

  const simulate = (shipTypeId: number) => store.replace({ ship: { type_id: shipTypeId }, items: [] });

  const hullMenu = (event: MouseEvent<HTMLElement>, ship: SdeType) => {
    const anchor = event.currentTarget;
    open(event, [
      {
        label: "Show Info",
        icon: "module-info",
        onSelect: () => showInfo({ typeId: ship.id }, { element: anchor, side: "right" }),
      },
      "separator",
      { label: "Simulate Ship", onSelect: () => simulate(ship.id) },
    ]);
  };

  const fitMenu = (event: MouseEvent<HTMLElement>, { fit, kind, owners }: Listed) => {
    const deletable = owners.filter(canSaveFits);
    const deleteFrom = (from: readonly EsiCharacter[]) => () => setDeleting({ fit, owners: from });
    open(event, [
      { label: "Simulate Fitting", onSelect: () => store.replace(fit) },
      "separator",
      ...(kind === "fits-browser"
        ? (logins ?? []).map((character) =>
            canSaveFits(character)
              ? { label: `Save to ${character.name}`, onSelect: () => saveFit(fit, { to: character }) }
              : login !== undefined && {
                  label: `Save to ${character.name}`,
                  note: character.status === "expired" ? "Log in again" : "Allow saving",
                  onSelect: () => login(true),
                },
          )
        : []),
      { label: "Copy as EFT", onSelect: () => copy(fit, "eft") },
      { label: "Copy as esf/1", onSelect: () => copy(fit, "esf") },
      "separator",
      kind === "fits-browser" && { label: "Delete Fitting", onSelect: deleteFrom(noOwners) },
      owners.length === 1 && deletable.length === 1 && { label: "Delete Fitting", onSelect: deleteFrom(deletable) },
      owners.length > 1 && {
        label: "Delete Fitting",
        submenu: [
          ...owners.map((owner) =>
            canSaveFits(owner)
              ? { label: `From ${owner.name}`, onSelect: deleteFrom([owner]) }
              : login !== undefined && {
                  label: `From ${owner.name}`,
                  note: owner.status === "expired" ? "Log in again" : "Allow saving",
                  onSelect: () => login(true),
                },
          ),
          "separator",
          deletable.length > 1 &&
            deletable.length === owners.length && {
              label: owners.length === 2 ? "From Both" : "From All",
              onSelect: deleteFrom(deletable),
            },
        ],
      },
    ]);
  };

  return (
    <>
      <Search value={search} onChange={setSearch} onCollapse={() => setCollapses(collapses + 1)} />
      <fieldset className={styles.filters} aria-label="Filters">
        <FilterToggle
          icon="fits-browser"
          label="Browser Fittings"
          pressed={browserFits}
          onPressedChange={setBrowserFits}
        />
        <FilterToggle
          icon="fits-personal"
          label="Personal Fittings"
          pressed={personalFits}
          onPressedChange={setPersonalFits}
        />
        <FilterToggle icon="fits-corporation" label="Corporation Fittings" />
        <FilterToggle icon="fits-alliance" label="Alliance Fittings" />
        <FilterToggle icon="fits-community" label="Community Fittings" />
        <FilterToggle
          icon="current-hull"
          label="Current Hull"
          pressed={currentHull}
          disabled={noHullSelected}
          onPressedChange={setCurrentHull}
        />
        <FilterToggle icon="skills" label="Skills" pressed={flyable} onPressedChange={setFlyable} />
      </fieldset>
      {hintsAbove.map((hint) => (
        <Notice key={hint.key} hint={hint} />
      ))}
      <div className={styles.tree}>
        {hintInstead ? (
          <Empty hint={hintInstead} />
        ) : groups.length === 0 ? (
          <p className={styles.empty}>No hulls found</p>
        ) : null}
        {groups.length > 0 && hintInstead === undefined && (
          <TreeList key={collapses} label="Hulls">
            {groups.map(({ group, races }) => (
              <TreeGroup key={group.id} label={group.name}>
                {() =>
                  races.map(({ race, factionId, ships }) => (
                    <TreeGroup
                      key={race}
                      label={`${raceName(race)} [${ships.length}]`}
                      icon={
                        factionId === undefined
                          ? images.marketGroupIcon(SHIPS_MARKET_GROUP_ID)
                          : images.factionIcon(factionId)
                      }
                    >
                      {() =>
                        ships.map((ship) => {
                          const shown = shownFits(ship);
                          const simulateShip = (
                            <Tooltip label="Simulate Ship">
                              <button
                                type="button"
                                className={styles.simulate}
                                aria-label={`Simulate ${ship.name}`}
                                onClick={() => simulate(ship.id)}
                              >
                                <Icon name="simulate" />
                              </button>
                            </Tooltip>
                          );

                          return (
                            <TreeGroup
                              key={ship.id}
                              label={<span className={styles.hull}>{ship.name}</span>}
                              description={
                                shown.length > 0 ? (
                                  <Counts
                                    browserFits={browserByHull.get(ship.id)?.length ?? 0}
                                    personalFits={personalByHull.get(ship.id)?.length ?? 0}
                                  />
                                ) : undefined
                              }
                              typeId={ship.id}
                              renderIconTooltip={() => <ShipBonuses typeId={ship.id} />}
                              after={simulateShip}
                              onDragStart={(event) => {
                                event.dataTransfer.effectAllowed = "copy";
                                event.dataTransfer.setData("text/plain", ship.name);
                                start({ type: "hull", typeId: ship.id });
                              }}
                              onDragEnd={end}
                              onContextMenu={(event) => hullMenu(event, ship)}
                            >
                              {() =>
                                shown.length === 0 ? (
                                  <TreeLeaf label="No Item" />
                                ) : (
                                  shown.map((listed, index) => {
                                    const { fit, kind, owners } = listed;
                                    return (
                                      <TreeLeaf
                                        key={`${kind}:${fit.name ?? ""}:${index}`}
                                        icon={kind === "fits-browser" ? <BrowserTile /> : <Portraits owners={owners} />}
                                        label={fit.name || ship.name}
                                        description={
                                          kind === "fits-browser"
                                            ? "Browser Fittings"
                                            : `Personal Fittings: ${ownerNames(owners)}`
                                        }
                                        onActivate={() => store.replace(fit)}
                                        onContextMenu={(event) => fitMenu(event, listed)}
                                        activateOnClick
                                        after={<Flyable fit={fit} />}
                                      />
                                    );
                                  })
                                )
                              }
                            </TreeGroup>
                          );
                        })
                      }
                    </TreeGroup>
                  ))
                }
              </TreeGroup>
            ))}
          </TreeList>
        )}
      </div>
      {menu}
      {copyDialog}
      {saveDialog}
      <Dialog open={deleting !== undefined} title="Delete Fitting?" onClose={() => setDeleting(undefined)}>
        <div className={styles.confirm}>
          <p>
            Delete the fit &quot;{deleting?.fit.name || "Unnamed"}&quot; from{" "}
            {deleting === undefined || deleting.owners.length === 0 ? (
              "this browser"
            ) : (
              <>
                <Names characters={deleting.owners} /> in EVE
              </>
            )}
            ?
          </p>
          <div className={styles.dialogButtons}>
            <button type="button" className={styles.action} onClick={() => setDeleting(undefined)}>
              Cancel
            </button>
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                if (deleting?.owners.length === 0) remove(deleting.fit);
                else if (deleting) {
                  Promise.all(deleting.owners.map((owner) => personal.remove(deleting.fit, owner))).catch(
                    (error: unknown) => {
                      console.error(error);
                      setDeleteFailed(true);
                    },
                  );
                }
                setDeleting(undefined);
              }}
            >
              Delete
            </button>
          </div>
        </div>
      </Dialog>
      <Dialog open={deleteFailed} title="Delete Fitting" onClose={() => setDeleteFailed(false)}>
        <div className={styles.confirm}>
          <p>EVE did not delete this fit. Please try again.</p>
          <div className={styles.dialogButtons}>
            <button type="button" className={styles.action} onClick={() => setDeleteFailed(false)}>
              Close
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function Counts({ browserFits, personalFits }: { browserFits: number; personalFits: number }) {
  return (
    <span className={styles.counts}>
      <Count icon="fits-browser" label="Browser Fittings" count={browserFits} />
      <Count icon="fits-personal" label="Personal Fittings" count={personalFits} />
      <Count icon="fits-corporation" label="Corporation Fittings" count={0} />
      <Count icon="fits-community-small" label="Community Fittings" count={0} />
      <Count icon="fits-alliance-small" label="Alliance Fittings" count={0} />
    </span>
  );
}

function Count({ icon, label, count }: { icon: IconName; label: string; count: number }) {
  return (
    <span className={styles.count}>
      <Icon name={icon} />
      <span className={styles.unseen}>{label}: </span>
      {count}
    </span>
  );
}

/** In front of a fit saved in the browser; framed like a portrait, so the names line up. */
function BrowserTile() {
  return (
    <span className={styles.kind}>
      <span className={styles.tile}>
        <Icon name="fits-browser" />
      </span>
    </span>
  );
}

/** In front of a fit in EVE: who has it, dimmed for a character whose fits may be out of date. */
function Portraits({ owners }: { owners: readonly EsiCharacter[] }) {
  const shown = owners.slice(0, MAX_PORTRAITS);
  return (
    <Tooltip label={ownerNames(owners)}>
      <span className={styles.kind}>
        {shown.map((owner, index) => (
          <img
            key={owner.id}
            className={styles.portrait}
            src={portraitUrl(owner.id)}
            alt=""
            draggable={false}
            data-stale={isStale(owner) || undefined}
            style={{ "--behind": shown.length - 1 - index } as CSSProperties}
          />
        ))}
      </span>
    </Tooltip>
  );
}

function portraitUrl(characterId: number): string {
  return `https://images.evetech.net/characters/${characterId}/portrait?size=64`;
}

/** Its fits are from the last time EVE could be asked. */
function isStale(character: EsiCharacter): boolean {
  return character.status === "expired" || character.status === "failed";
}

function ownerNames(owners: readonly EsiCharacter[]): string {
  return owners
    .map(({ name, status }) =>
      status === "expired" ? `${name} (login expired)` : status === "failed" ? `${name} (EVE not reached)` : name,
    )
    .join(", ");
}

function Flyable({ fit }: { fit: Fit }) {
  const missing = useMissingSkills()(fit).length;
  const texture = useIconUrl(missing === 0 ? "checkmark" : "close");
  const label = missing === 0 ? "Can fly" : `Missing skills: ${missing}`;

  return (
    <Tooltip label={label}>
      <span
        className={styles.flyable}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- An <img> cannot be tinted.
        role="img"
        aria-label={label}
        data-missing={missing > 0 || undefined}
        style={{ "--texture": `url(${texture})` } as CSSProperties}
      />
    </Tooltip>
  );
}

interface Hint {
  key: string;
  /** Leads the text when the hint takes the place of the list. */
  title?: string;
  text: ReactNode;
  /** In place of `text` above the list. */
  short?: ReactNode;
  actions: readonly { label: string; onClick: () => void }[];
  /** Only for when the hint takes the place of the list. */
  showBrowser?: { label: string; onClick: () => void };
  warning?: boolean;
  loading?: boolean;
  /** The list has fits to show, so the hint goes above it. */
  keepList?: boolean;
}

function are(who: readonly EsiCharacter[]): string {
  return who.length === 1 ? "is" : "are";
}

/** The characters by name, as "A", "A and B" or "A, B and C". */
function Names({ characters }: { characters: readonly EsiCharacter[] }) {
  return characters.map((character, index) => (
    <Fragment key={character.id}>
      {index === 0 ? "" : index === characters.length - 1 ? " and " : ", "}
      <span className={styles.who}>{character.name}</span>
    </Fragment>
  ));
}

/**
 * Why Personal Fittings shows no fits, or what about the fits it shows is off, for all logged-in characters;
 * empty when it shows them as it should.
 */
function usePersonalHints(offerBrowser: boolean, showBrowser: () => void): readonly Hint[] {
  const { fits, characters } = usePersonalFits();
  const { login, refresh } = useCharacters();

  if (characters.length === 0) {
    return [
      {
        key: "login",
        title: "Personal Fittings live in EVE",
        text: "Log in with EVE Online to see the fittings of your characters.",
        actions: login === undefined ? [] : [{ label: "Log in", onClick: () => login() }],
      },
    ];
  }

  const logInAgain = (who: readonly EsiCharacter[]) =>
    login === undefined ? [] : [{ label: "Log in again", onClick: () => login(who.some((one) => one.canWriteFits)) }];
  const readers = characters.filter((one) => one.canReadFits);
  const blind = characters.filter((one) => !one.canReadFits);
  const expired = readers.filter((one) => one.status === "expired");
  const failed = readers.filter((one) => one.status === "failed");
  const tryAgain = [{ label: "Try again", onClick: () => failed.forEach((one) => refresh(String(one.id))) }];
  const noAccess = (
    <>
      <Names characters={blind} /> {are(blind)} logged in without access to fittings.
    </>
  );

  if (readers.length === 0) {
    return [{ key: "access", title: "No access to fittings", text: noAccess, actions: logInAgain(blind) }];
  }

  if (fits.length > 0) {
    const owners = new Set(fits.flatMap((one) => one.owners));
    const lastVisit = (who: readonly EsiCharacter[]) =>
      who.some((one) => owners.has(one)) ? " Showing fittings from your last visit." : "";
    const hints: Hint[] = [];
    if (expired.length > 0) {
      hints.push({
        key: "expired",
        text: (
          <>
            Login of <Names characters={expired} /> expired.{lastVisit(expired)}
          </>
        ),
        actions: logInAgain(expired),
        warning: true,
        keepList: true,
      });
    }
    if (failed.length > 0) {
      hints.push({
        key: "failed",
        text: (
          <>
            EVE could not be reached for <Names characters={failed} />.{lastVisit(failed)}
          </>
        ),
        actions: tryAgain,
        warning: true,
        keepList: true,
      });
    }
    if (blind.length > 0) {
      hints.push({ key: "access", text: noAccess, actions: logInAgain(blind), keepList: true });
    }
    return hints;
  }

  const loading = readers.filter((one) => one.status === "loading");
  if (loading.length > 0) {
    const text =
      loading.length === 1 ? (
        <>
          Loading <span className={styles.who}>{loading[0]!.name}</span>&rsquo;s fittings from EVE&hellip;
        </>
      ) : (
        <>Loading fittings from EVE&hellip;</>
      );
    return [{ key: "loading", text, actions: [], loading: true }];
  }

  const browser = offerBrowser ? { label: "Show Browser Fittings", onClick: showBrowser } : undefined;
  const ready = readers.filter((one) => !isStale(one));
  const unreachable = (
    <>
      {expired.length > 0 && (
        <>
          The login of <Names characters={expired} /> expired. Log in again to see{" "}
          {expired.length === 1 ? "its" : "their"} fittings.
        </>
      )}
      {expired.length > 0 && failed.length > 0 && " "}
      {failed.length > 0 && (
        <>
          EVE could not be reached to load the fittings of <Names characters={failed} />.
        </>
      )}
    </>
  );
  const unreachableActions = [
    ...(expired.length > 0 ? logInAgain(expired) : []),
    ...(failed.length > 0 ? tryAgain : []),
  ];
  if (ready.length === 0) {
    return [
      {
        key: "unreachable",
        title: "No Personal Fittings",
        text: unreachable,
        short:
          expired.length > 0 ? (
            <>
              The login of <Names characters={expired} /> expired
            </>
          ) : (
            <>EVE could not be reached</>
          ),
        actions: unreachableActions,
        showBrowser: browser,
        warning: true,
      },
    ];
  }

  const has = ready.length === 1 ? "has" : "have";
  const savers = ready.filter(canSaveFits);
  const short = (
    <>
      <Names characters={ready} /> {has} no Personal Fittings yet
    </>
  );
  return [
    savers.length > 0
      ? {
          key: "none",
          title: "No Personal Fittings",
          text: (
            <>
              <Names characters={ready} /> {has} no fittings saved in EVE yet. Right-click a fit and pick{" "}
              <i>Save to {savers.length === 1 ? savers[0]!.name : "…"}</i>.
              {ready.length < readers.length && <> {unreachable}</>}
            </>
          ),
          short,
          actions: unreachableActions,
          showBrowser: browser,
        }
      : {
          key: "none",
          title: "No Personal Fittings",
          text: (
            <>
              <Names characters={ready} /> {has} no fittings saved in EVE yet, and can only view fittings, not save
              them.
              {ready.length < readers.length && <> {unreachable}</>}
            </>
          ),
          short,
          actions: [
            ...unreachableActions,
            ...(login === undefined ? [] : [{ label: "Allow saving", onClick: () => login(true) }]),
          ],
          showBrowser: browser,
        },
  ];
}

/** A hint in place of the list. */
function Empty({ hint }: { hint: Hint }) {
  const actions = hint.showBrowser === undefined ? hint.actions : [...hint.actions, hint.showBrowser];
  return (
    <output className={styles.hint}>
      {hint.loading && <span className={styles.spinner} aria-hidden="true" />}
      {hint.title !== undefined && <span className={styles.hintTitle}>{hint.title}</span>}
      <span className={styles.hintText}>{hint.text}</span>
      {actions.length > 0 && (
        <span className={styles.hintActions}>
          {actions.map(({ label, onClick }) => (
            <button key={label} type="button" className={styles.action} onClick={onClick}>
              {label}
            </button>
          ))}
        </span>
      )}
    </output>
  );
}

/** A hint above the list. */
function Notice({ hint }: { hint: Hint }) {
  return (
    <output className={styles.notice} data-warning={hint.warning || undefined}>
      {hint.loading && <span className={styles.spinner} aria-hidden="true" />}
      <span className={styles.noticeText}>{hint.short ?? hint.text}</span>
      {hint.actions.map(({ label, onClick }) => (
        <button key={label} type="button" className={`${styles.action} ${styles.noticeAction}`} onClick={onClick}>
          {label}
        </button>
      ))}
    </output>
  );
}

function raceName(race: string): string {
  return race === "other" ? "Non-Empire" : race.charAt(0).toUpperCase() + race.slice(1);
}

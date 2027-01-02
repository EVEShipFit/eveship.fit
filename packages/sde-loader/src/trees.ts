import type { SdeGroup, SdeMarketGroup, SdeType } from "./records.js";

export interface MarketGroupNode {
  readonly group: SdeMarketGroup;
  readonly children: readonly MarketGroupNode[];
  readonly types: readonly SdeType[];
}

/** A folder EVE shows after the other types of a market group. */
export type MetaFolder = "faction" | "officer" | "deadspace";

export interface ModuleFolderNode {
  readonly folder: MetaFolder;
  readonly types: readonly SdeType[];
}

export interface MetaSortedTypes {
  readonly types: readonly SdeType[];
  readonly folders: readonly ModuleFolderNode[];
}

export interface ModuleGroupNode extends MetaSortedTypes {
  readonly group: SdeMarketGroup;
  readonly children: readonly ModuleGroupNode[];
}

export type ShipRace = "amarr" | "caldari" | "gallente" | "minmatar" | "other";

export interface ShipRaceNode {
  readonly race: ShipRace;
  /** The empire of the race; `undefined` for `other`. */
  readonly factionId: number | undefined;
  readonly ships: readonly SdeType[];
}

export interface ShipGroupNode {
  readonly group: SdeGroup;
  readonly races: readonly ShipRaceNode[];
}

export type BeaconCategory = "wormhole" | "abyssal-weather" | "abyssal-hazard" | "storm" | "incursion";

export interface BeaconEntry {
  readonly type: SdeType;
  /** Curated display name for the beacon (replaces internal SDE names on unpublished abyssal weathers). */
  readonly label: string;
  readonly category: BeaconCategory;
}

export interface BeaconGroupNode {
  readonly id: string;
  readonly name: string;
  readonly category: BeaconCategory;
  readonly children: readonly BeaconGroupNode[];
  readonly beacons: readonly BeaconEntry[];
}

/** Ship and structure. */
export const HULL_CATEGORY_IDS: ReadonlySet<number> = new Set([6, 65]);
const CHARGE_CATEGORY_ID = 8;
const IMPLANT_CATEGORY_ID = 20;
/** Module, drone, subsystem, structure module and fighter. */
const FITTABLE_CATEGORY_IDS: ReadonlySet<number> = new Set([7, 18, 32, 66, 87]);

const empireFactions: Record<number, ShipRace> = {
  500001: "caldari",
  500002: "minmatar",
  500003: "amarr",
  500004: "gallente",
};

const SHIP_EQUIPMENT_MARKET_GROUP_ID = 9;
const DRONES_MARKET_GROUP_ID = 157;
const RIGS_MARKET_GROUP_ID = 1111;
const SUBSYSTEMS_MARKET_GROUP_ID = 1112;
const STRUCTURE_EQUIPMENT_MARKET_GROUP_ID = 2202;
const STRUCTURE_MODIFICATIONS_MARKET_GROUP_ID = 2203;
const CHARGES_MARKET_GROUP_ID = 11;
const IMPLANTS_AND_BOOSTERS_MARKET_GROUP_ID = 24;
const FESTIVAL_MARKET_GROUP_ID = 1663;

/** Structure meta groups sort and go in folders as their ship counterparts do. */
const shipMetaGroups: Partial<Record<number, number>> = { 52: 4, 53: 2, 54: 1 };
const metaFolders: Partial<Record<number, MetaFolder>> = { 3: "faction", 4: "faction", 5: "officer", 6: "deadspace" };
const folderOrder: readonly MetaFolder[] = ["faction", "officer", "deadspace"];

function metaGroup(type: SdeType): number {
  return shipMetaGroups[type.metaGroupId ?? 0] ?? type.metaGroupId ?? 0;
}

const raceFactions = new Map(Object.entries(empireFactions).map(([id, race]) => [race, Number(id)]));

const raceOrder: readonly ShipRace[] = ["amarr", "caldari", "gallente", "minmatar", "other"];

export function shipRace(ship: SdeType): ShipRace {
  return (ship.factionId !== undefined ? empireFactions[ship.factionId] : undefined) ?? "other";
}

export function buildMarketTree(
  marketGroups: Iterable<SdeMarketGroup>,
  types: Iterable<SdeType>,
): readonly MarketGroupNode[] {
  const children = new Map<number | undefined, SdeMarketGroup[]>();
  for (const group of marketGroups) {
    pushTo(children, group.parentGroupId, group);
  }

  const typesByGroup = new Map<number | undefined, SdeType[]>();
  for (const type of types) {
    if (!type.published || type.marketGroupId === undefined) continue;
    pushTo(typesByGroup, type.marketGroupId, type);
  }

  const build = (group: SdeMarketGroup): MarketGroupNode => ({
    group,
    children: (children.get(group.id) ?? []).toSorted(byName).map(build),
    types: (typesByGroup.get(group.id) ?? []).toSorted(byName),
  });
  return (children.get(undefined) ?? []).toSorted(byName).map(build);
}

export type MetaLevel = (type: SdeType) => number;

export function sortByMeta(types: Iterable<SdeType>, metaLevel: MetaLevel): MetaSortedTypes {
  return sortInFolders(types, byMetaOf(metaLevel));
}

function sortInFolders(types: Iterable<SdeType>, compare: (a: SdeType, b: SdeType) => number): MetaSortedTypes {
  const byFolder = Map.groupBy(types, (type) => metaFolders[metaGroup(type)]);
  return {
    types: (byFolder.get(undefined) ?? []).toSorted(compare),
    folders: folderOrder.flatMap((folder) => {
      const folderTypes = byFolder.get(folder);
      return folderTypes === undefined ? [] : [{ folder, types: folderTypes.toSorted(compare) }];
    }),
  };
}

export function buildModuleTree(market: readonly MarketGroupNode[], metaLevel: MetaLevel): readonly ModuleGroupNode[] {
  const byId = indexMarket(market);

  const build = (node: MarketGroupNode): ModuleGroupNode[] => {
    const children = node.children.flatMap(build);
    const { types, folders } = sortByMeta(node.types, metaLevel);
    if (children.length === 0 && types.length === 0 && folders.length === 0) return [];
    return [{ group: node.group, children, types, folders }];
  };

  const roots = [
    ...(byId.get(SHIP_EQUIPMENT_MARKET_GROUP_ID)?.children ?? []),
    ...[
      DRONES_MARKET_GROUP_ID,
      RIGS_MARKET_GROUP_ID,
      SUBSYSTEMS_MARKET_GROUP_ID,
      STRUCTURE_EQUIPMENT_MARKET_GROUP_ID,
      STRUCTURE_MODIFICATIONS_MARKET_GROUP_ID,
    ].flatMap((id) => byId.get(id) ?? []),
  ];
  return roots.flatMap(build).toSorted((a, b) => byName(a.group, b.group));
}

export function buildModuleSearch(market: readonly MarketGroupNode[]): readonly ModuleGroupNode[] {
  return buildSearch(market, FITTABLE_CATEGORY_IDS);
}

export function buildChargeSearch(market: readonly MarketGroupNode[]): readonly ModuleGroupNode[] {
  return buildSearch(market, new Set([CHARGE_CATEGORY_ID]));
}

function buildSearch(market: readonly MarketGroupNode[], categoryIds: ReadonlySet<number>): readonly ModuleGroupNode[] {
  const within = (node: MarketGroupNode): SdeType[] => [
    ...node.types.filter((type) => categoryIds.has(type.categoryId)),
    ...node.children.flatMap(within),
  ];

  return market.flatMap((root) => {
    const types = within(root);
    return types.length === 0 ? [] : [{ group: root.group, children: [], ...sortInFolders(types, byName) }];
  });
}

export function buildChargeTree(market: readonly MarketGroupNode[], metaLevel: MetaLevel): readonly MarketGroupNode[] {
  const byId = indexMarket(market);
  const build = categoryTree(CHARGE_CATEGORY_ID, metaLevel);

  const charges = byId.get(CHARGES_MARKET_GROUP_ID)?.children.flatMap(build).toSorted(groupsFirst) ?? [];
  const festival = byId.get(FESTIVAL_MARKET_GROUP_ID);
  return [...charges, ...(festival === undefined ? [] : build(festival))];
}

export function buildImplantSearch(market: readonly MarketGroupNode[]): readonly ModuleGroupNode[] {
  return buildSearch(market, new Set([IMPLANT_CATEGORY_ID]));
}

export function buildImplantTree(market: readonly MarketGroupNode[], metaLevel: MetaLevel): readonly MarketGroupNode[] {
  const byId = indexMarket(market);
  const build = categoryTree(IMPLANT_CATEGORY_ID, metaLevel);
  return byId.get(IMPLANTS_AND_BOOSTERS_MARKET_GROUP_ID)?.children.flatMap(build).toSorted(groupsFirst) ?? [];
}

/** A market group cut down to the types of one category; empty for a group left without any. */
function categoryTree(categoryId: number, metaLevel: MetaLevel): (node: MarketGroupNode) => MarketGroupNode[] {
  const byMeta = byMetaOf(metaLevel);
  const build = (node: MarketGroupNode): MarketGroupNode[] => {
    const children = node.children.flatMap(build).toSorted(groupsFirst);
    const types = node.types.filter((type) => type.categoryId === categoryId).toSorted(byMeta);
    if (children.length === 0 && types.length === 0) return [];
    return [{ group: node.group, children, types }];
  };
  return build;
}

function groupsFirst(a: MarketGroupNode, b: MarketGroupNode): number {
  return Number(a.children.length === 0) - Number(b.children.length === 0) || byName(a.group, b.group);
}

export function byMetaOf(metaLevel: MetaLevel): (a: SdeType, b: SdeType) => number {
  return (a, b) => metaGroup(a) - metaGroup(b) || metaLevel(a) - metaLevel(b) || byName(a, b);
}

function indexMarket(market: readonly MarketGroupNode[]): Map<number, MarketGroupNode> {
  const byId = new Map<number, MarketGroupNode>();
  const index = (nodes: readonly MarketGroupNode[]) => {
    for (const node of nodes) {
      byId.set(node.group.id, node);
      index(node.children);
    }
  };
  index(market);
  return byId;
}

export function buildShipTree(
  types: Iterable<SdeType>,
  group: (id: number) => SdeGroup | undefined,
  metaLevel: MetaLevel,
): readonly ShipGroupNode[] {
  const byMeta = byMetaOf(metaLevel);
  const shipsByGroup = new Map<number, SdeType[]>();
  for (const type of types) {
    if (!HULL_CATEGORY_IDS.has(type.categoryId) || !type.published || type.marketGroupId === undefined) continue;
    pushTo(shipsByGroup, type.groupId, type);
  }

  const nodes: ShipGroupNode[] = [];
  for (const [groupId, ships] of shipsByGroup) {
    const shipGroup = group(groupId);
    if (shipGroup === undefined) continue;

    const byRace = Map.groupBy(ships, shipRace);
    nodes.push({
      group: shipGroup,
      races: raceOrder.flatMap((race) => {
        const raceShips = byRace.get(race);
        if (raceShips === undefined) return [];
        return [{ race, factionId: raceFactions.get(race), ships: raceShips.toSorted(byMeta) }];
      }),
    });
  }
  return nodes.toSorted((a, b) => byName(a.group, b.group));
}

// Case-insensitive, locale-independent comparison so the order does not depend on Intl or the host machine.
function byName(a: { name: string }, b: { name: string }): number {
  const lowerA = a.name.toLowerCase();
  const lowerB = b.name.toLowerCase();
  if (lowerA !== lowerB) return lowerA < lowerB ? -1 : 1;
  return a.name === b.name ? 0 : a.name < b.name ? -1 : 1;
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);
  else list.push(value);
}

interface BeaconSpec {
  readonly id: number;
  readonly label?: string;
}

interface BeaconGroupSpec {
  readonly id: string;
  readonly name: string;
  readonly category: BeaconCategory;
  readonly children?: readonly BeaconGroupSpec[];
  readonly beacons?: readonly BeaconSpec[];
}

/** Curated celestial environment beacons; module types (e.g. Titan Phenomena Generators) are intentionally excluded. */
const beaconCatalog: readonly BeaconGroupSpec[] = [
  {
    id: "wormholes",
    name: "Wormholes",
    category: "wormhole",
    children: [
      {
        id: "wormhole-black-hole",
        name: "Black Hole",
        category: "wormhole",
        beacons: [
          { id: 30845, label: "Class 1 Black Hole" },
          { id: 30850, label: "Class 2 Black Hole" },
          { id: 30851, label: "Class 3 Black Hole" },
          { id: 30852, label: "Class 4 Black Hole" },
          { id: 30853, label: "Class 5 Black Hole" },
          { id: 30854, label: "Class 6 Black Hole" },
        ],
      },
      {
        id: "wormhole-cataclysmic-variable",
        name: "Cataclysmic Variable",
        category: "wormhole",
        beacons: [
          { id: 30846, label: "Class 1 Cataclysmic Variable" },
          { id: 30880, label: "Class 2 Cataclysmic Variable" },
          { id: 30881, label: "Class 3 Cataclysmic Variable" },
          { id: 30884, label: "Class 4 Cataclysmic Variable" },
          { id: 30883, label: "Class 5 Cataclysmic Variable" },
          { id: 30882, label: "Class 6 Cataclysmic Variable" },
        ],
      },
      {
        id: "wormhole-magnetar",
        name: "Magnetar",
        category: "wormhole",
        beacons: [
          { id: 30847, label: "Class 1 Magnetar" },
          { id: 30860, label: "Class 2 Magnetar" },
          { id: 30861, label: "Class 3 Magnetar" },
          { id: 30862, label: "Class 4 Magnetar" },
          { id: 30863, label: "Class 5 Magnetar" },
          { id: 30864, label: "Class 6 Magnetar" },
        ],
      },
      {
        id: "wormhole-pulsar",
        name: "Pulsar",
        category: "wormhole",
        beacons: [
          { id: 30844, label: "Class 1 Pulsar" },
          { id: 30865, label: "Class 2 Pulsar" },
          { id: 30866, label: "Class 3 Pulsar" },
          { id: 30867, label: "Class 4 Pulsar" },
          { id: 30868, label: "Class 5 Pulsar" },
          { id: 30869, label: "Class 6 Pulsar" },
        ],
      },
      {
        id: "wormhole-red-giant",
        name: "Red Giant",
        category: "wormhole",
        beacons: [
          { id: 30848, label: "Class 1 Red Giant" },
          { id: 30870, label: "Class 2 Red Giant" },
          { id: 30871, label: "Class 3 Red Giant" },
          { id: 30872, label: "Class 4 Red Giant" },
          { id: 30873, label: "Class 5 Red Giant" },
          { id: 30874, label: "Class 6 Red Giant" },
        ],
      },
      {
        id: "wormhole-wolf-rayet",
        name: "Wolf-Rayet",
        category: "wormhole",
        beacons: [
          { id: 30849, label: "Class 1 Wolf-Rayet" },
          { id: 30875, label: "Class 2 Wolf-Rayet" },
          { id: 30876, label: "Class 3 Wolf-Rayet" },
          { id: 30877, label: "Class 4 Wolf-Rayet" },
          { id: 30878, label: "Class 5 Wolf-Rayet" },
          { id: 30879, label: "Class 6 Wolf-Rayet" },
        ],
      },
    ],
  },
  {
    id: "abyssal-weather",
    name: "Abyssal Weather",
    category: "abyssal-weather",
    children: [
      {
        id: "abyssal-dark",
        name: "Dark",
        category: "abyssal-weather",
        beacons: [
          { id: 47378, label: "Dark Weather (Tier 1)" },
          { id: 47379, label: "Dark Weather (Tier 2)" },
          { id: 47380, label: "Dark Weather (Tier 3)" },
        ],
      },
      {
        id: "abyssal-electrical",
        name: "Electrical",
        category: "abyssal-weather",
        beacons: [
          { id: 47381, label: "Electrical Weather (Tier 1)" },
          { id: 47382, label: "Electrical Weather (Tier 2)" },
          { id: 47383, label: "Electrical Weather (Tier 3)" },
        ],
      },
      {
        id: "abyssal-exotic",
        name: "Exotic",
        category: "abyssal-weather",
        beacons: [
          { id: 47384, label: "Exotic Weather (Tier 1)" },
          { id: 47385, label: "Exotic Weather (Tier 2)" },
          { id: 47386, label: "Exotic Weather (Tier 3)" },
        ],
      },
      {
        id: "abyssal-gamma",
        name: "Gamma",
        category: "abyssal-weather",
        beacons: [
          { id: 47387, label: "Gamma Weather (Tier 1)" },
          { id: 47388, label: "Gamma Weather (Tier 2)" },
          { id: 47389, label: "Gamma Weather (Tier 3)" },
        ],
      },
      {
        id: "abyssal-firestorm",
        name: "Firestorm",
        category: "abyssal-weather",
        beacons: [
          { id: 47390, label: "Firestorm Weather (Tier 1)" },
          { id: 47391, label: "Firestorm Weather (Tier 2)" },
          { id: 47392, label: "Firestorm Weather (Tier 3)" },
        ],
      },
      {
        id: "abyssal-pvp",
        name: "Proving Grounds",
        category: "abyssal-weather",
        beacons: [{ id: 49766, label: "Abyssal PvP Weather" }],
      },
    ],
  },
  {
    id: "abyssal-hazards",
    name: "Abyssal Hazards & Pylons",
    category: "abyssal-hazard",
    children: [
      {
        id: "abyssal-clouds",
        name: "Abyssal Clouds",
        category: "abyssal-hazard",
        beacons: [
          { id: 47439 },
          { id: 47440 },
          { id: 47441 },
          { id: 47436 },
          { id: 47467 },
          { id: 47468 },
          { id: 47620 },
          { id: 47472 },
          { id: 47473 },
        ],
      },
      {
        id: "abyssal-pylons",
        name: "Triglavian Pylons",
        category: "abyssal-hazard",
        beacons: [{ id: 47469 }, { id: 47470 }],
      },
    ],
  },
  {
    id: "storms",
    name: "Metaliminal & Volatile Storms",
    category: "storm",
    children: [
      {
        id: "metaliminal-storms",
        name: "Metaliminal Storms",
        category: "storm",
        beacons: [
          { id: 56064 },
          { id: 56057 },
          { id: 56058 },
          { id: 56059 },
          { id: 56060 },
          { id: 56061 },
          { id: 56062 },
          { id: 56063 },
        ],
      },
      {
        id: "volatile-ice-storms",
        name: "Volatile Ice Storms",
        category: "storm",
        beacons: [{ id: 56997 }, { id: 56967 }],
      },
    ],
  },
  {
    id: "incursions-and-events",
    name: "Incursions & System Events",
    category: "incursion",
    children: [
      {
        id: "sansha-incursions",
        name: "Sansha Incursions",
        category: "incursion",
        beacons: [{ id: 3072 }, { id: 3076 }],
      },
      {
        id: "drifter-incursions",
        name: "Drifter Incursions",
        category: "incursion",
        beacons: [{ id: 35799 }, { id: 35800 }, { id: 35801 }, { id: 35802 }, { id: 35803 }, { id: 35804 }],
      },
      {
        id: "triglavian-invasion",
        name: "Triglavian Invasion",
        category: "incursion",
        beacons: [{ id: 52247 }, { id: 52248 }, { id: 52249 }],
      },
      {
        id: "edencom-observatories",
        name: "EDENCOM Stellar Observatories",
        category: "incursion",
        beacons: [{ id: 54330 }, { id: 54331 }, { id: 54332 }, { id: 54333 }],
      },
      {
        id: "system-events",
        name: "System Events",
        category: "incursion",
        beacons: [{ id: 74002 }, { id: 87294 }, { id: 54215 }],
      },
    ],
  },
];

export function buildBeaconTree(lookup: (id: number) => SdeType | undefined): {
  tree: readonly BeaconGroupNode[];
  labels: ReadonlyMap<number, string>;
} {
  const labels = new Map<number, string>();
  const build = (spec: BeaconGroupSpec): BeaconGroupNode[] => {
    const children = (spec.children ?? []).flatMap(build);
    const beacons: BeaconEntry[] = [];
    for (const item of spec.beacons ?? []) {
      const type = lookup(item.id);
      if (type === undefined) continue;
      const label = item.label ?? type.name;
      labels.set(type.id, label);
      beacons.push({ type, label, category: spec.category });
    }
    if (children.length === 0 && beacons.length === 0) return [];
    return [{ id: spec.id, name: spec.name, category: spec.category, children, beacons }];
  };
  return { tree: beaconCatalog.flatMap(build), labels };
}

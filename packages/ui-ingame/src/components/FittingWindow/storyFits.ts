export const types = {
  Rifter: 587,
  "200mm AutoCannon II": 2889,
  "EMP S": 185,
  "Rocket Launcher II": 10631,
  "1MN Afterburner II": 438,
  "Small Shield Extender II": 380,
  "Damage Control II": 2048,
  "Gyrostabilizer II": 519,
  "Small Projectile Burst Aerator I": 31668,
  "Medium Projectile Burst Aerator I": 31670,
  "Prototype Cloaking Device I": 11370,
  "Nanite Repair Paste": 28668,
  "Hobgoblin II": 2456,
  Tristan: 593,
  "Hammerhead II": 2185,
  "Warrior II": 2488,
  Keepstar: 35834,
  "Standup Market Hub I": 35892,
  "Standup Cloning Center I": 35894,
  "Standup Anticapital Missile Launcher I": 35921,
  "Standup XL Cruise Missile": 37844,
  "Standup Templar I": 47035,
  Nyx: 23913,
  "Templar II": 40556,
  "Antaeus II": 40562,
  "Cyclops II": 40563,
  "Gungnir II": 40564,
};

export const rifter = {
  name: "Storybook Rifter",
  ship: { type_id: types.Rifter },
  items: [
    {
      type_id: types["200mm AutoCannon II"],
      slot: { type: "high", index: 0 },
      state: "active",
      charge: { type_id: types["EMP S"] },
    },
    { type_id: types["200mm AutoCannon II"], slot: { type: "high", index: 1 }, state: "overload" },
    { type_id: types["Rocket Launcher II"], slot: { type: "high", index: 2 }, state: "active" },
    { type_id: types["1MN Afterburner II"], slot: { type: "medium", index: 0 }, state: "active" },
    { type_id: types["Small Shield Extender II"], slot: { type: "medium", index: 1 }, state: "active" },
    { type_id: types["Damage Control II"], slot: { type: "low", index: 0 }, state: "active" },
    { type_id: types["Gyrostabilizer II"], slot: { type: "low", index: 1 }, state: "offline" },
    { type_id: types["Small Projectile Burst Aerator I"], slot: { type: "rig", index: 0 }, state: "active" },
    { type_id: types["Nanite Repair Paste"], slot: { type: "cargo" }, quantity: 30, state: "offline" },
  ],
};

/** One error: the rig size. Four warnings: cargo hold, drone bay, drone bandwidth and launched drones. */
export const broken = {
  ...rifter,
  items: [
    ...rifter.items.filter((item) => item.slot.type !== "cargo"),
    { type_id: types["Medium Projectile Burst Aerator I"], slot: { type: "rig", index: 1 }, state: "active" },
    { type_id: types["Nanite Repair Paste"], slot: { type: "cargo" }, quantity: 20000, state: "offline" },
    { type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, quantity: 1, state: "active" },
  ],
};

export const keepstar = {
  name: "Storybook Keepstar",
  ship: { type_id: types.Keepstar },
  items: [
    {
      type_id: types["Standup Anticapital Missile Launcher I"],
      slot: { type: "high", index: 0 },
      state: "active",
      charge: { type_id: types["Standup XL Cruise Missile"] },
    },
    { type_id: types["Standup Market Hub I"], slot: { type: "service", index: 0 }, state: "online" },
    { type_id: types["Standup Cloning Center I"], slot: { type: "service", index: 1 }, state: "offline" },
    { type_id: types["Standup XL Cruise Missile"], slot: { type: "cargo" }, quantity: 16, state: "offline" },
    { type_id: types["Standup Templar I"], slot: { type: "fighter_bay" }, quantity: 9, state: "offline" },
  ],
};

export const nyx = {
  name: "Storybook Nyx",
  ship: { type_id: types.Nyx },
  items: [
    { type_id: types["Antaeus II"], slot: { type: "fighter_tube", index: 0 }, quantity: 6, state: "active" },
    { type_id: types["Cyclops II"], slot: { type: "fighter_tube", index: 2 }, quantity: 3, state: "active" },
    { type_id: types["Gungnir II"], slot: { type: "fighter_bay" }, quantity: 6, state: "offline" },
    { type_id: types["Templar II"], slot: { type: "fighter_bay" }, quantity: 12, state: "offline" },
  ],
};

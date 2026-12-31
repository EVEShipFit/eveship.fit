import type { Rule, Violation } from "../types.js";

/** `error` cannot be flown as fitted, `notice` flies but overloads a bay or launch limit, `skill` is a missing pilot skill. */
export type ViolationKind = "skill" | "error" | "notice";

type Resource = Extract<Rule, { type: "resource" }>["resource"];

const byRule: Record<Exclude<Rule["type"], "resource">, ViolationKind> = {
  skill: "skill",
  slots: "error",
  wrong_slot: "error",
  not_a_module: "error",
  not_a_drone: "error",
  not_a_fighter: "error",
  not_an_implant: "error",
  slot_taken: "error",
  wrong_slot_index: "error",
  subsystem_taken: "error",
  no_pilot: "error",
  rig_size: "error",
  ship_restricted: "error",
  capital_item: "error",
  structure_item: "error",
  ship_item: "error",
  max_group: "error",
  max_type: "error",
  active_while_cloaked: "error",
  cannot_cloak: "error",
  activation_blocked: "error",
  not_a_hull: "error",
  not_a_mode: "error",
  not_a_skill: "error",
  charge_group: "error",
  charge_size: "error",
};

const byResource: Record<Resource, ViolationKind> = {
  cpu: "error",
  powergrid: "error",
  calibration: "error",
  charge_capacity: "error",
  cargo_bay: "notice",
  drone_bay: "notice",
  drone_bandwidth: "notice",
  launched_drones: "notice",
  fighter_bay: "notice",
  fighter_tubes: "notice",
  light_fighter_tubes: "notice",
  support_fighter_tubes: "notice",
  heavy_fighter_tubes: "notice",
};

export function violationKind(rule: Rule): ViolationKind {
  return rule.type === "resource" ? byResource[rule.resource] : byRule[rule.type];
}

/** Each missing skill counts once. */
export function countViolations(violations: readonly Violation[]): Record<ViolationKind, number> {
  const skills = new Set<number>();
  const counts: Record<ViolationKind, number> = { skill: 0, error: 0, notice: 0 };
  for (const { rule } of violations) {
    if (rule.type === "skill") skills.add(rule.type_id);
    else counts[violationKind(rule)] += 1;
  }
  counts.skill = skills.size;
  return counts;
}

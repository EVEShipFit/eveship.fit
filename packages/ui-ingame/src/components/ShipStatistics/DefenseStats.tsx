import { hitpoints, unit, useAttribute, useDamageProfiles, useStats } from "@eveshipfit/react";

import { Stat } from "../../primitives/Stat/Stat";
import { StatsSection } from "../../primitives/StatsSection/StatsSection";
import { AttributeText } from "./AttributeText";
import { AttributeTooltip } from "./AttributeTooltip";
import { DamageIcons, DamageProfilePicker, DamageShares } from "./DamageProfilePicker";
import { RepairRate } from "./RepairRate";
import { Resistances } from "./Resistances";
import styles from "./ShipStatistics.module.css";

export function DefenseStats() {
  const ehp = useAttribute("ehp", { decimals: 0, rounding: "down", format: unit(" ehp") });
  const shield = useAttribute("shieldCapacity", { decimals: 0, rounding: "down", format: hitpoints });
  const shieldRecharge = useAttribute("shieldRechargeRate", { decimals: 0, rounding: "down" });
  const armor = useAttribute("armorHP", { decimals: 0, rounding: "down", format: hitpoints });
  const structure = useAttribute("hp", { decimals: 0, rounding: "down", format: hitpoints });
  const recharges = !useStats().structure;
  const { profile } = useDamageProfiles();

  return (
    <StatsSection title="Defense" summary={<AttributeText value={ehp} />} action={<DamageProfilePicker />}>
      <div className={styles.defense}>
        <div className={`${styles.defenseRow} ${styles.defenseIconsRow}`}>
          <span className={styles.defenseLead}>
            <RepairRate />
          </span>
          <DamageIcons profile={profile} />
        </div>
        <div className={`${styles.defenseRow} ${styles.defenseSharesRow}`}>
          <span className={styles.defenseLead} />
          <DamageShares profile={profile} />
        </div>
        <div className={styles.defenseRow}>
          <span className={styles.defenseLead}>
            <Stat
              icon="stat-shield-hp"
              label={recharges ? "Shield Hitpoints / Recharge Time" : "Shield Hitpoints"}
              tooltip={
                <>
                  <AttributeTooltip attribute="shieldCapacity" />
                  {recharges && <AttributeTooltip attribute="shieldRechargeRate" />}
                </>
              }
            >
              <span className={styles.lines}>
                <AttributeText value={shield} />
                {recharges && <AttributeText value={shieldRecharge} />}
              </span>
            </Stat>
          </span>
          <Resistances layer="shield" />
        </div>
        <div className={styles.defenseRow}>
          <span className={styles.defenseLead}>
            <Stat icon="stat-armor-hp" label="Armor Hitpoints" tooltip={<AttributeTooltip attribute="armorHP" />}>
              <AttributeText value={armor} />
            </Stat>
          </span>
          <Resistances layer="armor" />
        </div>
        <div className={styles.defenseRow}>
          <span className={styles.defenseLead}>
            <Stat icon="stat-structure-hp" label="Structure Hitpoints" tooltip={<AttributeTooltip attribute="hp" />}>
              <AttributeText value={structure} />
            </Stat>
          </span>
          <Resistances layer="structure" />
        </div>
      </div>
    </StatsSection>
  );
}

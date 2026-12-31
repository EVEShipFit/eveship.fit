import type { ItemRef } from "@eveshipfit/fitting";
import { useImages, useModuleLines, useSde, type ModuleLine } from "@eveshipfit/react";
import { Fragment, type CSSProperties, type ReactNode } from "react";

import type { SlotState } from "../../../primitives/Wheel/WheelSlot";
import styles from "../ModuleTooltip.module.css";

export interface LineProps {
  itemRef: ItemRef;
  typeId: number;
  state: SlotState;
}

/** Tooltip lines from the effects of a module. */
export function ModuleLines({ itemRef, typeId, state }: LineProps) {
  return <ModuleLineList lines={useModuleLines(itemRef, typeId, state)} />;
}

/** Renders structured tooltip lines from `useModuleLines`, `useDroneLines`, or `useFighterLines`. */
export function ModuleLineList({ lines }: { lines: readonly ModuleLine[] }) {
  return lines.map((line, index) => <ModuleLineView key={index} line={line} />);
}

function ModuleLineView({ line }: { line: ModuleLine }) {
  const images = useImages();

  switch (line.kind) {
    case "attribute":
      return (
        <Attribute name={line.icon}>
          {line.lines.length === 1 ? (
            line.lines[0]
          ) : (
            <span className={styles.block}>
              {line.lines.map((text, index) => (
                <span key={index}>{text}</span>
              ))}
            </span>
          )}
        </Attribute>
      );
    case "info":
      return (
        <span className={styles.line}>
          <span
            className={styles.info}
            style={{ "--texture": `url(${images.uiTexture("eveicon/control_icons/show_info_16px")})` } as CSSProperties}
          />
          {line.text}
        </span>
      );
    case "damage":
      return (
        <Fragment>
          <span className={styles.iconless}>{line.label}</span>
          <span className={styles.values}>
            {line.values.map(({ icon, text }) => (
              <Bonus key={icon} name={icon} text={text} />
            ))}
          </span>
        </Fragment>
      );
    case "resistances": {
      const values = (
        <span className={styles.values}>
          {line.values.map(({ icon, text }) => (
            <Bonus key={icon} name={icon} text={text} />
          ))}
        </span>
      );
      return (
        <span className={styles.block}>
          <span className={styles.iconless}>{line.label}</span>
          {line.icon !== undefined ? <Attribute name={line.icon}>{values}</Attribute> : values}
        </span>
      );
    }
    case "bonuses":
      return (
        <span className={styles.block}>
          {line.label}
          <span className={styles.bonuses}>
            {line.values.map(({ icon, text }) => (
              <Bonus key={icon} name={icon} text={text} />
            ))}
          </span>
        </span>
      );
  }
}

/** A tooltip line with an icon. */
function Line({
  src,
  className = styles.line,
  children,
}: {
  src: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={className}>
      {src === undefined ? (
        <span className={styles.noIcon} />
      ) : (
        <img className={styles.icon} src={src} width={24} height={24} alt="" draggable={false} />
      )}
      {children}
    </span>
  );
}

/** A tooltip line with the icon of an attribute. */
function Attribute({ name, children }: { name: string; children: ReactNode }) {
  return <Line src={useAttributeIcon(name)}>{children}</Line>;
}

/** One value in a row of values, with the icon of its attribute. */
function Bonus({ name, text }: { name: string; text: string }) {
  return (
    <Line src={useAttributeIcon(name)} className={styles.bonus}>
      {text}
    </Line>
  );
}

function useAttributeIcon(name: string) {
  const sde = useSde();
  const images = useImages();
  const id = sde.attributeId(name);
  return id === undefined ? undefined : images.attributeIcon(id);
}

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import { showHologram } from "./hologram.ts";

export interface HologramHullProps {
  typeId: number;
  /** Where the files of `pipeline/build.ts` are. */
  baseUrl: string;
  /** Shown while the hologram loads, and when it cannot. */
  children?: ReactNode;
}

/** As big on the wheel as in EVE: 550 of its 572 pixels. */
const style: CSSProperties = {
  borderRadius: "50%",
  inset: `${(11 / 572) * 100}%`,
  overflow: "hidden",
  pointerEvents: "none",
  position: "absolute",
  zIndex: -1,
};

/** The hull of a ship as a hologram, for on a `Wheel`. */
export function HologramHull(props: HologramHullProps) {
  const [losses, setLosses] = useState(0);
  return <Hologram key={losses} {...props} onLost={setLosses} />;
}

interface HologramProps extends HologramHullProps {
  onLost: Dispatch<SetStateAction<number>>;
}

function Hologram({ typeId, baseUrl, children, onLost }: HologramProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const stop = new AbortController();
    const element = ref.current!;
    const lose = () => onLost((losses) => losses + 1);
    showHologram(element, element.parentElement!, typeId, baseUrl, lose, stop.signal).then(
      () => setShown(true),
      (error: unknown) => {
        if (!stop.signal.aborted) console.error(error);
      },
    );
    return () => {
      stop.abort();
      setShown(false);
    };
  }, [typeId, baseUrl, onLost]);

  return (
    <>
      {!shown && children}
      <div ref={ref} style={style} />
    </>
  );
}

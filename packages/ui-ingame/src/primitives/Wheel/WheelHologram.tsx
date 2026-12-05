import { showShip } from "@eveshipfit/hologram";
import { useHologram } from "@eveshipfit/react-hooks";
import { useEffect, useState } from "react";

import styles from "./WheelHologram.module.css";
import { WheelHull } from "./WheelHull";

export interface WheelHologramProps {
  typeId: number;
  /** Where dragging rotates the ship, and scrolling zooms; the canvas when null. */
  controls: HTMLElement | null;
}

/** The ship in 3D; its picture while it loads, or when it cannot show. */
export function WheelHologram({ typeId, controls }: WheelHologramProps) {
  const hologram = useHologram();
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [shown, setShown] = useState<number>();
  const [losses, setLosses] = useState(0);

  useEffect(() => {
    if (box === null || hologram === undefined) return;
    // Each try takes a canvas of its own, as stopping one frees its WebGL context.
    const canvas = document.createElement("canvas");
    canvas.className = styles.canvas!;
    box.append(canvas);
    const controller = new AbortController();
    const { signal } = controller;
    showShip(canvas, hologram, typeId, { signal, controls: controls ?? canvas, glide: false }).then(
      () => {
        canvas.dataset.shown = "";
        setShown(typeId);
        // Only a ship that showed is tried again; one that failed to load would fail again.
        canvas.addEventListener(
          "webglcontextlost",
          () => {
            setShown(undefined);
            setLosses((count) => count + 1);
          },
          { signal, once: true },
        );
      },
      (error: unknown) => {
        if (!signal.aborted) console.error(error);
      },
    );
    return () => {
      controller.abort();
      canvas.remove();
    };
  }, [box, hologram, typeId, controls]);

  return (
    <>
      {shown !== typeId && <WheelHull typeId={typeId} />}
      {/* A new one after the WebGL context is lost, to try again. */}
      <div key={losses} ref={setBox} className={styles.hologram} />
    </>
  );
}

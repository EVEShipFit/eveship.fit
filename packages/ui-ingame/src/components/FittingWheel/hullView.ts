import { useState } from "react";

import type { HullView } from "../../primitives/Wheel/WheelHullView";

const KEY = "eveshipfit.hull-view";

/** The view last picked; else 3D, unless the browser cannot draw it or asks for less motion. */
function initialView(): HullView {
  if (typeof window === "undefined") return "2d";
  try {
    const kept = localStorage.getItem(KEY);
    if (kept === "2d" || kept === "3d") return kept;
  } catch {
    // Storage can be blocked; then the default it is.
  }
  if (typeof WebGL2RenderingContext === "undefined") return "2d";
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return "2d";
  return "3d";
}

/** Whether the wheel shows the ship as a picture or in 3D; kept for the next visit. */
export function useHullView(): [HullView, (view: HullView) => void] {
  const [view, setView] = useState(initialView);
  return [
    view,
    (next) => {
      setView(next);
      try {
        localStorage.setItem(KEY, next);
      } catch (error) {
        console.error(error);
      }
    },
  ];
}

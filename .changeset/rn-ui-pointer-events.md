---
"@eveshipfit/ui-ingame": patch
---

Isolate RN-compatible `pointerEvents` hit-testing boundaries (`box-none` / `box-only`) on `WheelSlot`, `ServiceSlot`, `WheelAugmentationSlot`, and bay buttons, and attach `onSlotContextMenu` directly to interactive hit surfaces rather than `pointer-events: none` wrappers.

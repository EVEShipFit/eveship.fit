---
"@eveshipfit/ui-ingame": patch
---

Extract HTML5 drag-and-drop (`draggable`, `dataTransfer`, `setDragImage`, `Ctrl`/`Alt` copy modifiers) out of `components/` and slot/tree primitives behind a platform-agnostic `DragDrop` adapter with a coordinate-based `DropZoneRegistry` contract for pointer-capture runtimes.

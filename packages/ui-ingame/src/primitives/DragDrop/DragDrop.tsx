import type { FitStore } from "@eveshipfit/fitting";
import { usePreview, type DragItem } from "@eveshipfit/react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  type DragEvent,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from "react";

import {
  DropZoneRegistry,
  type DragModifiers,
  type DragSourceSpec,
  type DropZoneSpec,
  type RegisteredDropZone,
} from "./registry";

export {
  DropZoneRegistry,
  type DragImageSpec,
  type DragModifiers,
  type DragSourceSpec,
  type DropEffect,
  type DropZoneRect,
  type DropZoneSpec,
  type RegisteredDropZone,
} from "./registry";

const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** The key that makes dragging a module or bay item copy it. */
export const copyKey = mac ? "⌥" : "Ctrl";

/** Whether a pointer/drag/keyboard modifier snapshot holds the platform copy key. */
export function holdsCopyKey(event: { altKey: boolean; ctrlKey: boolean }): boolean {
  return mac ? event.altKey : event.ctrlKey;
}

/**
 * Chrome on Wayland reports the keys held only on `dragstart`; every event after it says none are. So a drag
 * remembers whether the copy key was held as it started, and whether its later events report that key.
 */
const dragState: { copyAtStart: boolean; reportsKeys?: boolean } = { copyAtStart: false };
if (typeof document !== "undefined") {
  document.addEventListener(
    "dragstart",
    (event) => {
      dragState.copyAtStart = holdsCopyKey(event);
      dragState.reportsKeys = undefined;
    },
    true,
  );
}

function modifiersOf(event: DragEvent): DragModifiers {
  const held = holdsCopyKey(event);
  // Started with the key held but the first event after it says it is not: the browser does not report keys.
  dragState.reportsKeys ??= held || !dragState.copyAtStart;
  return { copy: dragState.reportsKeys ? held : dragState.copyAtStart };
}

/** Whether dropping a dragged type moves it out of the bay it came from. */
export function movesOut(dragging: DragItem, copy: boolean): boolean {
  return dragging.type === "type" && dragging.from !== undefined && !copy;
}

/** The preview of a drop on `target`, shown again whenever the copy modifier toggles over it. */
export function useDropPreview(target: string) {
  const { show, clear } = usePreview();
  const shown = useRef<boolean>(undefined);
  return {
    show: (copy: boolean, edit: (draft: FitStore, copy: boolean) => void) => {
      if (shown.current === copy) return;
      shown.current = copy;
      show((draft) => edit(draft, copy), target);
    },
    /** Only when this showed a preview. */
    clear: () => {
      if (shown.current === undefined) return;
      shown.current = undefined;
      clear(target);
    },
  };
}

/** Props spread onto a draggable DOM element on web. */
export type DragSourceProps = Pick<HTMLAttributes<HTMLElement>, "draggable" | "onDragStart" | "onDragEnd">;

/** Applies a `DragSourceSpec` to a DOM `dragstart` event on web. */
export function startDrag(event: DragEvent<HTMLElement>, spec: DragSourceSpec): void {
  if (spec.onStart() === false) {
    event.preventDefault();
    return;
  }
  const image = spec.dragImage?.();
  if (image !== undefined) {
    event.dataTransfer.setDragImage(image.element, image.offsetX, image.offsetY);
  }
  event.dataTransfer.effectAllowed = spec.effect ?? "copy";
  event.dataTransfer.setData("text/plain", spec.label ?? "");
}

/** Converts a platform-agnostic `DragSourceSpec` into props for a draggable element. */
export function dragSourceProps(spec: DragSourceSpec | undefined): DragSourceProps {
  if (spec === undefined) return {};
  return {
    draggable: true,
    onDragStart: (event: DragEvent<HTMLElement>) => startDrag(event, spec),
    onDragEnd: () => spec.onEnd?.(),
  };
}

/** Hook wrapper around `dragSourceProps` for components that prefer hook style. */
export function useDraggable(spec: DragSourceSpec | undefined): DragSourceProps {
  return dragSourceProps(spec);
}

export interface DraggableProps extends Omit<
  HTMLAttributes<HTMLSpanElement>,
  "draggable" | "onDragStart" | "onDragEnd"
> {
  ref?: Ref<HTMLSpanElement>;
  /** When omitted, renders an ordinary non-draggable container. */
  spec?: DragSourceSpec;
  children?: ReactNode;
}

/** A platform-agnostic draggable wrapper element. */
export function Draggable({ ref, spec, children, ...props }: DraggableProps) {
  return (
    <span ref={ref} {...props} {...dragSourceProps(spec)}>
      {children}
    </span>
  );
}

/** Marks a subtree that blocks an ancestor drop zone with a matching `exclude` name. */
export function dropZoneBarrierProps(name: string) {
  return { "data-drop-barrier": name } as const;
}

function insideBarrier(event: DragEvent, exclude: string | undefined): boolean {
  if (exclude === undefined) return false;
  return (
    event.target instanceof Element && event.target.closest(`[data-drop-barrier="${CSS.escape(exclude)}"]`) !== null
  );
}

/** Props spread onto a drop-zone element on web. */
export type DropZoneProps = Pick<HTMLAttributes<HTMLElement>, "onDragEnter" | "onDragLeave" | "onDragOver" | "onDrop">;

const DropZoneRegistryContext = createContext<DropZoneRegistry | undefined>(undefined);

/** Provides a coordinate-based `DropZoneRegistry` for pointer-capture runtimes and tests. */
export function DragDropProvider({ registry, children }: { registry: DropZoneRegistry; children: ReactNode }) {
  return <DropZoneRegistryContext value={registry}>{children}</DropZoneRegistryContext>;
}

/** Returns the surrounding `DropZoneRegistry`, if any. */
export function useDropZoneRegistry(): DropZoneRegistry | undefined {
  return useContext(DropZoneRegistryContext);
}

export interface UseDropZoneOptions extends DropZoneSpec {
  /** Optional bounds callback for pointer-capture coordinate registration. */
  readonly getBounds?: RegisteredDropZone["getBounds"];
  /** Optional custom hit tester (e.g. polar wheel coordinates). */
  readonly contains?: RegisteredDropZone["contains"];
}

/**
 * Registers a platform-agnostic drop zone with any surrounding `DropZoneRegistry` and returns
 * web drag-and-drop event handlers for the drop target element.
 */
export function useDropZone(options: UseDropZoneOptions): DropZoneProps {
  const registry = useContext(DropZoneRegistryContext);
  const id = useId();
  const latest = useRef(options);

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    if (registry === undefined) return;
    return registry.register({
      id,
      priority: options.priority ?? 0,
      getBounds: () => latest.current.getBounds?.() ?? null,
      contains: options.contains === undefined ? undefined : (x, y) => latest.current.contains!(x, y),
      getSpec: () => latest.current,
    });
  }, [registry, id, options.priority, options.contains]);

  const { exclude, canDrop, dropEffect, onEnter, onRejectedEnter, onOver, onLeave, onDrop } = options;

  return {
    onDragEnter: (event) => {
      if (insideBarrier(event, exclude)) return;
      const modifiers = modifiersOf(event);
      if (canDrop(modifiers)) onEnter?.(modifiers);
      else onRejectedEnter?.(modifiers);
    },
    onDragLeave: (event) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      onLeave?.();
    },
    onDragOver: (event) => {
      if (insideBarrier(event, exclude)) {
        onLeave?.();
        return;
      }
      const modifiers = modifiersOf(event);
      if (!canDrop(modifiers)) {
        onLeave?.();
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = dropEffect?.(modifiers) ?? "copy";
      onOver?.(modifiers);
    },
    onDrop: (event) => {
      if (insideBarrier(event, exclude)) return;
      const modifiers = modifiersOf(event);
      if (!canDrop(modifiers)) return;
      event.preventDefault();
      onDrop(modifiers);
    },
  };
}

export interface DropZoneRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface DragModifiers {
  /** Whether the platform copy modifier (`Ctrl` on Windows/Linux, `⌥` on macOS) is held. */
  readonly copy: boolean;
}

export type DropEffect = "copy" | "move";

export interface DragImageSpec {
  readonly element: Element;
  readonly offsetX: number;
  readonly offsetY: number;
}

export interface DragSourceSpec {
  /** Plain-text label for the dragged item. */
  readonly label?: string;
  /** Allowed drag operation on web (`"copy"` or `"copyMove"`). */
  readonly effect?: "copy" | "copyMove";
  /** Optional custom drag preview image on web. */
  readonly dragImage?: () => DragImageSpec | undefined;
  /** Called when the drag begins; return `false` to prevent the drag from starting. */
  readonly onStart: () => boolean | void;
  /** Called when the drag ends (dropped or cancelled). */
  readonly onEnd?: () => void;
}

export interface DropZoneSpec {
  /** Higher priority wins when overlapping zones contain the same `(pageX, pageY)` point. */
  readonly priority?: number;
  /** Barrier name inside which events are ignored by this zone (e.g. fighter tubes inside fighter bay). */
  readonly exclude?: string;
  /** Whether this zone accepts the currently dragged item under `modifiers`. */
  readonly canDrop: (modifiers: DragModifiers) => boolean;
  /** Visual drop effect while hovering an accepted drag. */
  readonly dropEffect?: (modifiers: DragModifiers) => DropEffect;
  /** Called when an accepted drag enters this zone. */
  readonly onEnter?: (modifiers: DragModifiers) => void;
  /** Called when a rejected drag enters this zone (e.g. to show a refusal notice). */
  readonly onRejectedEnter?: (modifiers: DragModifiers) => void;
  /** Called while an accepted drag moves or toggles modifiers over this zone. */
  readonly onOver?: (modifiers: DragModifiers) => void;
  /** Called when a drag leaves this zone or ceases to be accepted over it. */
  readonly onLeave?: () => void;
  /** Called when an accepted drag is released over this zone. */
  readonly onDrop: (modifiers: DragModifiers) => void;
}

export interface RegisteredDropZone {
  readonly id: string;
  readonly priority: number;
  /** Returns screen/page bounds for rectangular hit-testing, or `null` when unmounted/hidden. */
  readonly getBounds?: () => DropZoneRect | null;
  /** Optional custom hit test (e.g. polar wheel coordinates); overrides rectangular `getBounds` when provided. */
  readonly contains?: (pageX: number, pageY: number) => boolean;
  readonly getSpec: () => DropZoneSpec;
}

function pointInRect(x: number, y: number, rect: DropZoneRect): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

function zoneContains(zone: RegisteredDropZone, pageX: number, pageY: number): boolean {
  if (zone.contains !== undefined) return zone.contains(pageX, pageY);
  const rect = zone.getBounds?.();
  return rect != null && pointInRect(pageX, pageY, rect);
}

/**
 * Coordinate-based `(pageX, pageY)` drop-zone registry for pointer-capture runtimes
 * (such as `react-native-gpui`, iOS, and Android) where pointer capture stays on the drag source
 * until `pointerUp` and drop targets cannot rely on DOM `onDrop` event bubbling.
 */
export class DropZoneRegistry {
  #zones = new Map<string, RegisteredDropZone>();
  #hovered: { zone: RegisteredDropZone; accepted: boolean } | undefined;

  register(zone: RegisteredDropZone): () => void {
    this.#zones.set(zone.id, zone);
    return () => {
      this.#zones.delete(zone.id);
      if (this.#hovered?.zone.id === zone.id) {
        this.#hovered = undefined;
      }
    };
  }

  /** Returns the highest-priority zone containing `(pageX, pageY)`. */
  hitTest(pageX: number, pageY: number): RegisteredDropZone | undefined {
    let best: RegisteredDropZone | undefined;
    for (const zone of this.#zones.values()) {
      if (!zoneContains(zone, pageX, pageY)) continue;
      if (best === undefined || zone.priority > best.priority) best = zone;
    }
    return best;
  }

  /** Dispatches enter / over / leave transitions as the pointer moves or copy modifiers change. */
  move(pageX: number, pageY: number, modifiers: DragModifiers): void {
    const target = this.hitTest(pageX, pageY);
    const previous = this.#hovered;

    if (target?.id !== previous?.zone.id) {
      previous?.zone.getSpec().onLeave?.();
      if (target === undefined) {
        this.#hovered = undefined;
        return;
      }
      const spec = target.getSpec();
      const accepted = spec.canDrop(modifiers);
      this.#hovered = { zone: target, accepted };
      if (accepted) spec.onEnter?.(modifiers);
      else spec.onRejectedEnter?.(modifiers);
      return;
    }

    if (target === undefined) return;
    const spec = target.getSpec();
    const accepted = spec.canDrop(modifiers);
    if (!accepted) {
      if (previous?.accepted) spec.onLeave?.();
      this.#hovered = { zone: target, accepted: false };
      return;
    }
    this.#hovered = { zone: target, accepted: true };
    if (previous?.accepted) spec.onOver?.(modifiers);
    else spec.onEnter?.(modifiers);
  }

  /** Completes a pointer drag at `(pageX, pageY)`; returns `true` if a zone accepted the drop. */
  drop(pageX: number, pageY: number, modifiers: DragModifiers): boolean {
    const target = this.hitTest(pageX, pageY);
    const previous = this.#hovered;
    this.#hovered = undefined;

    if (previous !== undefined && previous.zone.id !== target?.id) {
      previous.zone.getSpec().onLeave?.();
    }
    if (target === undefined) return false;
    const spec = target.getSpec();
    if (!spec.canDrop(modifiers)) {
      spec.onLeave?.();
      return false;
    }
    spec.onDrop(modifiers);
    return true;
  }

  /** Cancels an active pointer drag, notifying any currently hovered zone. */
  cancel(): void {
    const previous = this.#hovered;
    this.#hovered = undefined;
    previous?.zone.getSpec().onLeave?.();
  }
}

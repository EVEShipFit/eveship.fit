import { createContext, useContext, useEffect, useEffectEvent, type ReactNode } from "react";

export interface ClipboardAdapter {
  readText: () => Promise<string>;
  writeText: (text: string) => Promise<void>;
  /** Subscribes to global paste events when no text input is focused; returns an unsubscribe function. */
  subscribePaste?: (onPaste: (text: string) => void) => () => void;
}

/** Browser clipboard and document paste listener. */
export const webClipboard: ClipboardAdapter = {
  readText: () => Promise.resolve().then(() => navigator.clipboard.readText()),
  writeText: (text) => Promise.resolve().then(() => navigator.clipboard.writeText(text)),
  subscribePaste: (onPaste) => {
    if (typeof document === "undefined") return () => {};
    const listener = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.isContentEditable) return;
      if (target instanceof Element && target.closest("input, textarea, select, dialog")) return;
      const text = event.clipboardData?.getData("text/plain").trim() ?? "";
      if (text === "") return;
      event.preventDefault();
      onPaste(text);
    };
    document.addEventListener("paste", listener);
    return () => document.removeEventListener("paste", listener);
  },
};

const ClipboardContext = createContext<ClipboardAdapter>(webClipboard);

export interface ClipboardProviderProps {
  adapter: ClipboardAdapter;
  children: ReactNode;
}

/** Overrides the platform clipboard and global paste adapter for descendant components. */
export function ClipboardProvider({ adapter, children }: ClipboardProviderProps) {
  return <ClipboardContext value={adapter}>{children}</ClipboardContext>;
}

/** Returns the active platform clipboard adapter. */
export function useClipboard(): ClipboardAdapter {
  return useContext(ClipboardContext);
}

/** Calls `onPaste` with trimmed pasted text when `enabled` and a global paste occurs outside text inputs. */
export function useGlobalPaste(enabled: boolean, onPaste: (text: string) => void): void {
  const { subscribePaste } = useClipboard();
  const handle = useEffectEvent(onPaste);

  useEffect(() => {
    if (!enabled || subscribePaste === undefined) return;
    return subscribePaste((text) => handle(text));
  }, [enabled, subscribePaste]);
}

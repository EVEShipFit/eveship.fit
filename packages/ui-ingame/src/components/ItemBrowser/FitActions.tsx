import {
  failedLine,
  parseItemLink,
  parseMutationText,
  type Engine,
  type FitStore,
  type TextFormat,
} from "@eveshipfit/fitting";
import {
  canSaveFits,
  useCharacters,
  useEngine,
  useFitStore,
  useHasFit,
  type EsiCharacter,
  type FitOwner,
} from "@eveshipfit/react";
import { useEffect, useId, useRef, useState } from "react";

import { useClipboard, useGlobalPaste } from "../../primitives/Clipboard/Clipboard";
import { Dialog } from "../../primitives/Dialog/Dialog";
import { Icon } from "../../primitives/Icon/Icon";
import { Popover, usePopover } from "../../primitives/Popover/Popover";
import { Tooltip } from "../../primitives/Tooltip/Tooltip";
import { useCopyFit, useFlash } from "./copyFit";
import styles from "./ItemBrowser.module.css";
import { useSaveFit } from "./saveFit";

interface Draft {
  text: string;
  error?: string;
  /** The line of `text`, from 1, that `error` is about. */
  line?: number;
}

/** The buttons under the `ItemBrowser`: save the fit in the browser, import one, or copy it out. */
export function FitActions({ pasteToOpen }: { pasteToOpen: boolean }) {
  const engine = useEngine();
  const store = useFitStore();
  const noHullSelected = !useHasFit();
  const copyMenu = usePopover();
  const [saved, flashSaved] = useFlash();
  const [copied, flashCopied] = useFlash();
  const [importing, setImporting] = useState<Draft>();
  const { copy: copyFit, dialog: copyDialog } = useCopyFit();

  const saver = useSaveFit();
  const [savedTo, setSavedTo] = useState("");
  const saveCurrent = () => {
    const where = saver.target?.name ?? "browser";
    saver.save(store.getSnapshot().fit, {
      onStart: (named) => store.setName(named.name ?? ""),
      onSaved: () => {
        setSavedTo(where);
        flashSaved();
      },
    });
  };

  useGlobalPaste(pasteToOpen, (text) => {
    const pasted = noHullSelected ? undefined : parseMutationText(engine.sde, text);
    if (pasted !== undefined) {
      if (store.fitMutated(pasted) === undefined) setImporting({ text, error: "This module does not fit on the ship" });
      return;
    }
    const item = engine.esi === undefined || noHullSelected ? undefined : parseItemLink(text);
    if (item !== undefined) {
      void fitMutated(engine, store, item.typeId, item.itemId).catch((failure: unknown) =>
        setImporting({ text, error: messageOf(failure) }),
      );
      return;
    }
    try {
      store.replace(engine.loadText(text, store.character));
    } catch (failure) {
      setImporting({ text, error: messageOf(failure), line: failedLine(text, failure) });
    }
  });

  const copy = (format: TextFormat) => {
    copyMenu.close();
    copyFit(store.getSnapshot().fit, format, flashCopied);
  };

  return (
    <div className={styles.actions}>
      {saver.characters === undefined ? (
        <button type="button" className={styles.action} disabled={noHullSelected} onClick={saveCurrent}>
          {saved ? "Saved" : "Save"}
        </button>
      ) : (
        <SaveSplit saver={saver} savedTo={saved ? savedTo : undefined} disabled={noHullSelected} onSave={saveCurrent} />
      )}
      <button type="button" className={styles.action} onClick={() => setImporting({ text: "" })}>
        Import…
      </button>
      <span className={styles.copyAnchor} {...copyMenu.anchorProps}>
        <Tooltip label={copied ? "Copied" : "Copy"}>
          <button
            type="button"
            className={`${styles.action} ${styles.copy}`}
            aria-label="Copy"
            {...copyMenu.triggerProps}
            disabled={noHullSelected}
          >
            <Icon name={copied ? "checkmark" : "export"} />
          </button>
        </Tooltip>
      </span>
      <Popover controller={copyMenu} className={styles.menu} role="menu">
        <button type="button" role="menuitem" onClick={() => copy("eft")}>
          Copy as EFT
        </button>
        <button type="button" role="menuitem" onClick={() => copy("esf")}>
          Copy as esf/1
        </button>
      </Popover>
      <Dialog open={importing !== undefined} title="Import Fit" onClose={() => setImporting(undefined)}>
        <ImportForm draft={importing ?? { text: "" }} onDone={() => setImporting(undefined)} />
      </Dialog>
      {copyDialog}
      {saver.dialog}
    </div>
  );
}

function SaveSplit({
  saver: { characters, target, pick, saving },
  savedTo,
  disabled,
  onSave,
}: {
  saver: ReturnType<typeof useSaveFit>;
  savedTo: string | undefined;
  disabled: boolean;
  onSave: () => void;
}) {
  const menu = usePopover();
  const { current, login } = useCharacters();
  const where = target?.name ?? "browser";
  const choose = (owner: FitOwner) => {
    pick(owner);
    menu.close();
  };
  const logIn = (canSave: boolean) => {
    menu.close();
    login?.(canSave);
  };
  const row = (character: EsiCharacter) => {
    const writable = canSaveFits(character);
    return (
      <button
        key={character.id}
        type="button"
        role={writable ? "menuitemradio" : "menuitem"}
        aria-checked={writable ? character.id === target?.id : undefined}
        data-off={!writable || undefined}
        onClick={
          writable ? () => choose(character.id) : () => logIn(character.status !== "expired" || character.canWriteFits)
        }
      >
        <span className={styles.tick}>{character.id === target?.id && "✓"}</span>
        <Icon name="fits-personal" />
        <span className={styles.saveName}>{character.name}</span>
        {!writable && (
          <span className={styles.saveUpgrade}>{character.status === "expired" ? "Log in again" : "Allow saving"}</span>
        )}
        {writable && String(character.id) === current && <span className={styles.saveNote}>flying now</span>}
      </button>
    );
  };

  return (
    <>
      <span className={styles.saveAnchor} {...menu.anchorProps}>
        <button
          type="button"
          className={`${styles.action} ${styles.saveMain}`}
          disabled={disabled}
          aria-disabled={saving || undefined}
          onClick={onSave}
        >
          <Icon name={target === undefined ? "fits-browser" : "fits-personal"} />
          <span className={styles.saveName}>
            {savedTo === undefined ? `Save to ${where}` : `Saved to ${savedTo} ✓`}
          </span>
        </button>
        <button
          type="button"
          className={`${styles.action} ${styles.saveArrow}`}
          aria-label="Where to save"
          {...menu.triggerProps}
        >
          <svg className={styles.saveCaret} viewBox="0 0 8 5" aria-hidden>
            <path d="M0 0h8L4 5z" fill="currentColor" />
          </svg>
        </button>
      </span>
      <Popover controller={menu} className={`${styles.menu} ${styles.saveMenu}`} role="menu">
        <button type="button" role="menuitemradio" aria-checked={target === undefined} onClick={() => choose("local")}>
          <span className={styles.tick}>{target === undefined && "✓"}</span>
          <Icon name="fits-browser" />
          This browser
        </button>
        <hr className={styles.menuRule} />
        {characters?.map(row)}
        {characters?.length === 0 && login && (
          <button type="button" role="menuitem" onClick={() => logIn(true)}>
            <span className={styles.tick} />
            <span className={styles.saveUpgrade}>Log in and allow saving</span>
          </button>
        )}
      </Popover>
    </>
  );
}

function ImportForm({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const clipboard = useClipboard();
  const engine = useEngine();
  const store = useFitStore();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(draft.text);
  const [error, setError] = useState(draft.error);
  // An object per failure, so a failure on the same line selects it again.
  const [failed, setFailed] = useState({ line: draft.line });

  // Select the line the error is about, so it is the one to fix.
  useEffect(() => {
    const element = area.current;
    const { line } = failed;
    if (element === null || line === undefined) return;
    const lines = element.value.split("\n");
    if (line < 1 || line > lines.length) return;
    const start = lines.slice(0, line - 1).reduce((offset, before) => offset + before.length + 1, 0);
    element.focus();
    element.setSelectionRange(start, start + lines[line - 1]!.length);
  }, [failed]);

  useEffect(() => {
    if (draft.text !== "") return;
    clipboard.readText().then(
      (pasted) => setText((typed) => typed || pasted),
      () => {},
    );
  }, [clipboard, draft.text]);

  const load = () => {
    try {
      store.replace(engine.loadText(text, store.character));
      onDone();
    } catch (failure) {
      setError(messageOf(failure));
      setFailed({ line: failedLine(text, failure) });
    }
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        load();
      }}
    >
      <label htmlFor={id}>Paste a fit in EFT, DNA or esf/1 format, or an ESI fitting or killmail.</label>
      <textarea
        id={id}
        ref={area}
        rows={12}
        placeholder={"[Rifter, My Rifter]\nDamage Control II\n…"}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setError(undefined);
        }}
      />
      {error !== undefined && (
        <p className={styles.importError} role="alert">
          Could not import: {error}
        </p>
      )}
      <div className={styles.dialogButtons}>
        <button type="button" className={styles.action} onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className={styles.action} disabled={text.trim() === ""}>
          Import
        </button>
      </div>
    </form>
  );
}

function messageOf(failure: unknown): string {
  return failure instanceof Error ? failure.message : String(failure);
}

/** Fits a mutated item from the game in the first free slot of its rack, rolled as it is. */
async function fitMutated(engine: Engine, store: FitStore, typeId: number, itemId: number) {
  const roll = await engine.loadMutation(typeId, itemId);
  if (store.fitMutated(roll) === undefined) throw new Error("This item does not fit on the ship");
}

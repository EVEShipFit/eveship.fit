import type { EsiCharacter, EsiCharacters, ImportedCharacter } from "@eveshipfit/characters";
import { useCharacters, type CharacterChoice } from "@eveshipfit/react-hooks";
import { findSkillLink } from "@eveshipfit/skills";
import { useEffect, useId, useRef, useState } from "react";

import { ago } from "./ago";
import { takeSkillLink } from "./data";
import { keepCanSave, keepCharacter, keptCanSave } from "./character";
import { CloseIcon, RefreshIcon, ShareIcon } from "./icons";
import { ImportCharacter } from "./ImportCharacter";
import { ShareSkills } from "./ShareSkills";
import styles from "./Skills.module.css";

const descriptions: Record<string, string> = {
  "All L5": "Every skill at level V",
  "All L0": "No skills at all",
};

const accessLevels = [
  { canSave: false, title: "View only", detail: "Uses your skills and fittings." },
  { canSave: true, title: "View and save fits", detail: "Fits you save show up in game." },
];

const warnings = {
  expired: "Login expired",
  failed: "Could not reach EVE",
};

export interface SkillsProps {
  loginError?: string;
  /** The logged-in characters, to share their skills. */
  esiCharacters?: EsiCharacters;
  /** A skill link the page opened with, to import. */
  skillLink?: string;
}

/** The button to pick which character flies the fit, and the card it pops up. */
export function Skills({ loginError, esiCharacters, skillLink }: SkillsProps) {
  const id = useId();
  const card = useRef<HTMLDialogElement>(null);
  const { characters, current, select, login, refresh, remove, add } = useCharacters();
  const shown = characters.find((character) => character.id === current);
  const own = characters.filter((character) => character.login !== undefined);
  const imported = characters.filter((character) => character.imported !== undefined);
  const generic = characters.filter((character) => character.login === undefined && character.imported === undefined);
  const [importing, setImporting] = useState(add === undefined ? undefined : skillLink);
  const [sharing, setSharing] = useState<{ id: number; name: string }>();
  const startImport =
    add &&
    (() => {
      card.current?.hidePopover();
      setImporting("");
    });

  const [error, setError] = useState(loginError);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [open]);

  useEffect(() => keepCharacter(current), [current]);

  useEffect(() => {
    if (loginError !== undefined) card.current?.showPopover();
  }, [loginError]);

  useEffect(() => {
    if (add === undefined) return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.isContentEditable) return;
      if (target instanceof Element && target.closest("input, textarea, select, dialog")) return;
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (findSkillLink(text) === undefined) return;
      event.preventDefault();
      setImporting(text.trim());
    };
    // A link opened in a tab already on the site only changes the hash.
    const onHashChange = () => {
      const link = takeSkillLink();
      if (link !== undefined) setImporting(link);
    };
    // Before the item browser's listener, which opens pasted fits.
    document.addEventListener("paste", onPaste, { capture: true });
    window.addEventListener("hashchange", onHashChange);
    return () => {
      document.removeEventListener("paste", onPaste, { capture: true });
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [add]);

  const row = (character: CharacterChoice) => (
    <li key={character.id} className={character.id === current ? `${styles.row} ${styles.current}` : styles.row}>
      <button
        type="button"
        className={styles.pick}
        aria-current={character.id === current}
        onClick={() => {
          select(character.id);
          card.current?.hidePopover();
        }}
      >
        <span className={styles.name}>{character.name}</span>
        <small className={styles.detail}>
          {character.login !== undefined ? (
            <Status login={character.login} now={now} />
          ) : character.imported !== undefined ? (
            <Imported character={character.imported} now={now} />
          ) : (
            descriptions[character.name]
          )}
        </small>
      </button>
      {character.id === current && <span className={styles.check}>✓</span>}
      {character.login?.status === "expired" && login && (
        <button type="button" className={styles.relogin} onClick={() => login(character.login?.canWriteFits)}>
          Log in again
        </button>
      )}
      {character.login !== undefined &&
        character.login.status !== "expired" &&
        !character.login.canWriteFits &&
        login && (
          <button type="button" className={styles.allow} onClick={() => login(true)}>
            Allow saving
          </button>
        )}
      {character.login?.status === "ready" && character.login.skills !== undefined && esiCharacters !== undefined && (
        <button
          type="button"
          className={styles.refresh}
          aria-label={`Share ${character.name}'s skills`}
          title="Share skills"
          onClick={() => {
            card.current?.hidePopover();
            setSharing({ id: Number(character.id), name: character.name });
          }}
        >
          <ShareIcon />
        </button>
      )}
      {character.login !== undefined && character.login.status !== "expired" && (
        <button
          type="button"
          className={styles.refresh}
          aria-label={`Refresh ${character.name}`}
          title="Refresh from EVE"
          disabled={character.login.status === "loading"}
          onClick={() => refresh(character.id)}
        >
          <RefreshIcon />
        </button>
      )}
      {(character.login !== undefined || character.imported !== undefined) && (
        <button
          type="button"
          className={styles.remove}
          aria-label={`${character.login === undefined ? "Remove" : "Log out"} ${character.name}`}
          title={character.login === undefined ? "Remove" : "Log out"}
          onClick={() => remove(character.id)}
        >
          <CloseIcon />
        </button>
      )}
    </li>
  );

  return (
    <>
      <button type="button" className={styles.skills} popoverTarget={id}>
        <span className={styles.label}>Character</span>
        <span className={styles.shown}>{shown?.name}</span>
        {(shown?.login?.status === "expired" || shown?.login?.status === "failed") && (
          <span className={styles.warning} title={warnings[shown.login.status]}>
            ⚠
          </span>
        )}
      </button>
      <dialog
        ref={card}
        id={id}
        popover="auto"
        className={styles.card}
        aria-label="Character"
        onToggle={(event) => {
          setOpen(event.newState === "open");
          setNow(Date.now());
          if (event.newState === "closed") setError(undefined);
        }}
      >
        {error !== undefined && <p className={styles.error}>{error}</p>}
        {(own.length > 0 || login) && (
          <>
            <h2 className={styles.group}>Your characters</h2>
            {own.length > 0 ? (
              <ul className={styles.list}>{own.map(row)}</ul>
            ) : (
              <p className={styles.intro}>
                Log in with EVE Online to use your own skills and fittings. Only those are read, and everything stays in
                your browser.
              </p>
            )}
            {login &&
              (own.length > 0 ? (
                <LoginButton kind={styles.add} label="+ Add character" onLogin={login} />
              ) : (
                <LoginButton kind={styles.sso} label="Log in with EVE Online" onLogin={login} />
              ))}
            <hr className={styles.rule} />
          </>
        )}
        {(imported.length > 0 || add !== undefined) && (
          <>
            <h2 className={styles.group}>Other characters</h2>
            {imported.length > 0 ? (
              <ul className={styles.list}>{imported.map(row)}</ul>
            ) : (
              <p className={styles.intro}>Use someone else's skills, from a share link or a skill list.</p>
            )}
            <ImportButton onClick={startImport} />
            <hr className={styles.rule} />
          </>
        )}
        <h2 className={styles.group}>Generic</h2>
        <ul className={styles.list}>{generic.map(row)}</ul>
      </dialog>
      <span className={styles.separator} />
      <ImportCharacter open={importing !== undefined} text={importing ?? ""} onClose={() => setImporting(undefined)} />
      {esiCharacters !== undefined && (
        <ShareSkills characters={esiCharacters} character={sharing} onClose={() => setSharing(undefined)} />
      )}
    </>
  );
}

function LoginButton({
  kind,
  label,
  onLogin,
}: {
  kind: string | undefined;
  label: string;
  onLogin: (canSave: boolean) => void;
}) {
  const [canSave, setCanSave] = useState(keptCanSave);
  const [open, setOpen] = useState(false);
  const shown = accessLevels.find((level) => level.canSave === canSave);

  return (
    <>
      <div className={styles.split}>
        <button type="button" className={`${kind} ${styles.splitMain}`} onClick={() => onLogin(canSave)}>
          {label}
          <small className={styles.access}>{shown?.title}</small>
        </button>
        <button
          type="button"
          className={`${kind} ${styles.splitArrow}`}
          aria-label="What to allow"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      </div>
      {open && (
        <div className={styles.levels}>
          {accessLevels.map((level) => (
            <button
              key={level.title}
              type="button"
              className={styles.level}
              onClick={() => {
                setCanSave(level.canSave);
                keepCanSave(level.canSave);
                setOpen(false);
              }}
            >
              <span className={styles.levelCheck}>{level.canSave === canSave && "✓"}</span>
              <span>
                {level.title}
                <small className={styles.detail}>{level.detail}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Status({ login, now }: { login: EsiCharacter; now: number }) {
  switch (login.status) {
    case "loading":
      return "Loading skills…";
    case "expired":
    case "failed":
      return <span className={styles.expired}>{warnings[login.status]}</span>;
    case "ready": {
      const updated = login.updated === undefined ? "No skills yet" : `Updated ${ago(now - login.updated)}`;
      return `${updated} · ${login.canWriteFits ? "View and save fits" : "View only"}`;
    }
  }
}

function ImportButton({ onClick }: { onClick: (() => void) | undefined }) {
  if (onClick === undefined) return null;
  return (
    <button type="button" className={styles.add} onClick={onClick}>
      + Import someone's skills
    </button>
  );
}

function Imported({ character, now }: { character: ImportedCharacter; now: number }) {
  return `${character.characterId === undefined ? "Pasted" : "Shared"} ${ago(now - character.updated)}`;
}

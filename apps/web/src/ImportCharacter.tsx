import { parseSkillList } from "@eveshipfit/fitting";
import {
  findSkillLink,
  readSkillLink,
  SkillLinkError,
  useCharacters,
  useEngine,
  type SharedSkills,
  type SkillLink,
} from "@eveshipfit/react-hooks";
import { Dialog } from "@eveshipfit/ui-ingame";
import { useEffect, useId, useMemo, useState } from "react";

import styles from "./CharacterDialogs.module.css";
import { ago } from "./ago";

type Checked = { link: SkillLink; shared?: SharedSkills; error?: string; at: number };

/** Adds someone else's skills, from a share link or a skill list. */
export function ImportCharacter({ open, text, onClose }: { open: boolean; text: string; onClose: () => void }) {
  return (
    <Dialog open={open} title="Import Character" onClose={onClose}>
      <ImportForm key={text} initial={text} onDone={onClose} />
    </Dialog>
  );
}

function ImportForm({ initial, onDone }: { initial: string; onDone: () => void }) {
  const engine = useEngine();
  const { characters, add } = useCharacters();
  const textId = useId();
  const nameId = useId();
  const [text, setText] = useState(initial);
  const [name, setName] = useState("");
  const [checked, setChecked] = useState<Checked>();
  const [failed, setFailed] = useState(false);

  const link = useMemo(() => findSkillLink(text), [text]);
  const list = useMemo(
    () => (link === undefined && text.trim() !== "" ? parseSkillList(engine.sde, text) : undefined),
    [engine, link, text],
  );
  const listed = list === undefined ? 0 : Object.keys(list.skills).length;

  useEffect(() => {
    if (link === undefined) return;
    let current = true;
    const esi = engine.esi;
    const reading =
      esi === undefined
        ? Promise.reject(new SkillLinkError("Links cannot be checked here."))
        : readSkillLink(esi, link, Date.now(), engine.sde);
    reading.then(
      (shared) => current && setChecked({ link, shared, at: Date.now() }),
      (error: unknown) => {
        if (!(error instanceof SkillLinkError)) console.error(error);
        const message = error instanceof SkillLinkError ? error.message : "Could not read this link.";
        if (current) setChecked({ link, error: message, at: Date.now() });
      },
    );
    return () => {
      current = false;
    };
  }, [engine, link]);

  const shared = checked?.link === link ? checked?.shared : undefined;
  const replaces = shared !== undefined && characters.some((one) => one.imported?.characterId === shared.characterId);
  const canAdd =
    add !== undefined && (shared !== undefined || (list !== undefined && listed > 0 && name.trim() !== ""));

  const submit = () => {
    if (!canAdd) return;
    try {
      if (shared !== undefined) {
        add({ name: shared.name, characterId: shared.characterId, skills: shared.skills, updated: shared.shared });
      } else if (list !== undefined) {
        add({ name: name.trim(), skills: list.skills, updated: Date.now() });
      }
    } catch (error) {
      console.error(error);
      setFailed(true);
      return;
    }
    onDone();
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor={textId}>
        Paste a share link from EVEShip.fit or SkillQ, or a list with a skill and its level on each line.
      </label>
      <textarea
        id={textId}
        rows={8}
        placeholder={"https://skillq.net/#4…\n\nor\n\nGunnery 5\nSmall Hybrid Turret 4\n…"}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <output className={styles.status}>
        <Status link={link} checked={checked?.link === link ? checked : undefined} replaces={replaces} list={list} />
      </output>
      {list !== undefined && listed > 0 && (
        <div className={styles.field}>
          <label htmlFor={nameId}>Name</label>
          <input
            id={nameId}
            value={name}
            maxLength={50}
            placeholder="Whose skills these are"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
      )}
      {failed && (
        <p className={styles.error} role="alert">
          The browser did not let EVEShip.fit keep this character.
        </p>
      )}
      <div className={styles.buttons}>
        <button type="button" className={styles.action} onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className={styles.action} disabled={!canAdd}>
          {replaces ? "Update character" : "Add character"}
        </button>
      </div>
    </form>
  );
}

function Status({
  link,
  checked,
  replaces,
  list,
}: {
  link: SkillLink | undefined;
  checked: Checked | undefined;
  replaces: boolean;
  list: ReturnType<typeof parseSkillList> | undefined;
}) {
  if (link !== undefined) {
    if (checked?.error !== undefined) return <span className={styles.error}>{checked.error}</span>;
    if (checked?.shared === undefined) return "Checking the link with EVE…";
    const { name, skills, shared, queueCounted } = checked.shared;
    const when = ago(checked.at - shared);
    return (
      <span className={styles.found}>
        {name}: {Object.keys(skills).length} skills, shared {when}.{replaces && " This updates the one you have."}
        {!queueCounted && " What finished training since is not counted."}
      </span>
    );
  }
  if (list === undefined) return null;
  const count = Object.keys(list.skills).length;
  const skipped = list.unknown.length > 0 && (
    <span className={styles.skipped}>
      Skipped, not a skill: {list.unknown.slice(0, 3).join(", ")}
      {list.unknown.length > 3 && ` and ${list.unknown.length - 3} more`}
    </span>
  );
  if (count === 0) {
    return (
      <>
        <span className={styles.error}>No skills found. Each line needs a skill and its level, like “Gunnery 5”.</span>
        {skipped}
      </>
    );
  }
  return (
    <>
      <span className={styles.found}>
        {count} {count === 1 ? "skill" : "skills"} found.
      </span>
      {skipped}
    </>
  );
}

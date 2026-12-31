import type { EsiCharacters } from "@eveshipfit/react-hooks";
import { skillLinkUrl, skillqUrl, type SkillLink } from "@eveshipfit/skills";
import { Dialog } from "@eveshipfit/ui-ingame";
import { useEffect, useId, useState } from "react";

import styles from "./CharacterDialogs.module.css";

/** A link to a logged-in character's skills, to send to someone. */
export function ShareSkills({
  characters,
  character,
  onClose,
}: {
  characters: EsiCharacters;
  /** Undefined while closed. */
  character: { id: number; name: string } | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open={character !== undefined} title="Share Skills" onClose={onClose}>
      {character !== undefined && <ShareForm key={character.id} characters={characters} character={character} />}
    </Dialog>
  );
}

function ShareForm({ characters, character }: { characters: EsiCharacters; character: { id: number; name: string } }) {
  const id = useId();
  const [link, setLink] = useState<SkillLink>();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState<"eveshipfit" | "skillq">();

  useEffect(() => {
    let current = true;
    characters.shareLink(character.id).then(
      (made) => current && setLink(made),
      (failure: unknown) => {
        console.error(failure);
        if (current) setError("Could not make the link. Please try again.");
      },
    );
    return () => {
      current = false;
    };
  }, [characters, character.id]);

  const url = link === undefined ? "" : skillLinkUrl(link, location.href);
  const copy = (which: "eveshipfit" | "skillq") => {
    if (link === undefined) return;
    navigator.clipboard.writeText(which === "skillq" ? skillqUrl(link) : url).then(
      () => setCopied(which),
      () => document.getElementById(id)?.focus(),
    );
  };

  return (
    <div className={styles.form}>
      <p className={styles.hint}>
        Anyone with this link can see {character.name}'s skills as they are now. The link works for 30 days, on
        EVEShip.fit and on SkillQ.
      </p>
      <label htmlFor={id} className={styles.visuallyHidden}>
        Link
      </label>
      <input
        id={id}
        className={styles.link}
        readOnly
        value={error ?? (url || "Making the link…")}
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className={styles.buttons}>
        <button type="button" className={styles.action} disabled={link === undefined} onClick={() => copy("skillq")}>
          {copied === "skillq" ? "Copied" : "Copy SkillQ link"}
        </button>
        <button
          type="button"
          className={styles.action}
          disabled={link === undefined}
          onClick={() => copy("eveshipfit")}
        >
          {copied === "eveshipfit" ? "Copied" : "Copy link"}
        </button>
      </div>
    </div>
  );
}

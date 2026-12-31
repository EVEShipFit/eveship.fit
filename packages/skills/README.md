# @eveshipfit/skills

EVE Online skill lists, missing skills, and SkillQ / EVEShip.fit share links.

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/skills @eveshipfit/esi @eveshipfit/sde-loader @eveshipfit/sde
```

## Usage

### Skill lists and missing skills

`allSkills` builds a character with every published skill at one level; `parseSkillList` reads a list with a skill and
its level on each line; `missingSkills` finds which skills, and prerequisites of those skills, a character lacks to use
some types:

```ts
import { allSkills, missingSkills, parseSkillList } from "@eveshipfit/skills";

const allFive = allSkills(sde, 5);
const list = parseSkillList(sde, "Gunnery 5\nSpaceship Command IV");
const missing = missingSkills(sde, list, [587]); // skills needed for a Rifter
```

For a whole fit, pass `typesInUse(fit)` of [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting)
as the type IDs.

### Share links

Skill links use SkillQ's share format, so a link works on both sites: `https://eveship.fit/#skills:<data>` and
`https://skillq.net/#<data>`. Links from before December 2026 (`#skills:<characterId>/<data>` and
`https://skillq.net/share/<characterId>#<data>`) are still read.

```ts
import { findSkillLink, readSkillLink, skillLinkUrl, skillqUrl, writeSkillLink } from "@eveshipfit/skills";

const link = findSkillLink(pasted);
if (link !== undefined) {
  const shared = await readSkillLink(esi, link, Date.now(), sde);
  // shared.skills includes what the skill queue finished since sharing
}

const made = await writeSkillLink(esi, { characterId, skills, queue, totalSp }, Date.now(), sde);
skillLinkUrl(made, "https://eveship.fit/");
skillqUrl(made);
```

Like SkillQ, `readSkillLink` refuses links over 30 days old (`SKILL_LINK_MAX_AGE_MS`) and links whose signature no
longer matches the character's corporation, which it asks [`@eveshipfit/esi`](https://www.npmjs.com/package/@eveshipfit/esi)
for. Pass `sde` too: only older links can be read without it. `queueCounted` is false when the link has a skill queue
whose finished entries cannot be worked out.

For the binary snapshot inside a link directly, see `encodeSnapshot`, `decodeSnapshot`, `snapshotCharacterId`, and
`skillListOf`.

### Boundaries

`@eveshipfit/skills` owns pure EVE skill math (`allSkills`, `parseSkillList`, `missingSkills`) and SkillQ / EVEShip.fit
skill share link codecs and verification, with no DOM or React dependencies. Determining which types a fit uses lives
in [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting) (`typesInUse`); persisted pilot rosters
and ESI skill syncing live in [`@eveshipfit/characters`](https://www.npmjs.com/package/@eveshipfit/characters); React
hooks live in [`@eveshipfit/react`](https://www.npmjs.com/package/@eveshipfit/react).

## License

MIT

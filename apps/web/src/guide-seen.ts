const SEEN_KEY = "eveshipfit.guidesSeen";
const ANNOUNCED_KEY = "eveshipfit.guidesAnnounced";

function read(key: string): string[] | undefined {
  const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
  return Array.isArray(kept) ? kept.filter((id) => typeof id === "string") : undefined;
}

/** The guides this browser has seen. */
export function keptSeen(): ReadonlySet<string> {
  try {
    return new Set(read(SEEN_KEY));
  } catch (error) {
    console.error(error);
    return new Set();
  }
}

/** Adds to what is kept, as another tab may have seen others; returns all of them. */
export function keepSeen(seen: Iterable<string>): ReadonlySet<string> {
  const all = new Set([...keptSeen(), ...seen]);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
  } catch (error) {
    console.error(error);
  }
  return all;
}

/** The guides the page told about before; undefined when it never did, and "all" when the browser cannot keep it. */
export function keptAnnounced(): ReadonlySet<string> | "all" | undefined {
  try {
    const kept = read(ANNOUNCED_KEY);
    return kept && new Set(kept);
  } catch (error) {
    console.error(error);
    return "all";
  }
}

export function keepAnnounced(ids: Iterable<string>) {
  try {
    localStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...ids]));
  } catch (error) {
    console.error(error);
  }
}

// Reloads the page once when a file of this build is gone from the server, as a newer build replaced it.
// A tab the browser had discarded can come back with the old page from its cache, which then asks for
// scripts that are no longer there. That stops every script of the page, so this one lives outside the
// bundle, and outside /assets/, so a deploy never removes it.
// data.ts does the same for the data files, and forgets the reload once those are in.
(() => {
  const RELOADED_KEY = "eveshipfit.reloaded";
  let checked = false;

  /** A script or stylesheet that failed to load, or undefined. */
  function failedFile(target) {
    if (target instanceof HTMLScriptElement) return target.src;
    if (target instanceof HTMLLinkElement && (target.rel === "modulepreload" || target.rel === "stylesheet")) {
      return target.href;
    }
    return undefined;
  }

  /** Reloads if `url` is gone; checks again once back online if the server could not be asked. */
  function check(url) {
    // The error does not say why; only a file that is gone means a newer build.
    fetch(url, { method: "HEAD", cache: "no-store" }).then(
      (response) => {
        if (response.status !== 404) return;
        try {
          if (sessionStorage.getItem(RELOADED_KEY) !== null) return;
          sessionStorage.setItem(RELOADED_KEY, "true");
        } catch (error) {
          console.error(error);
          return;
        }
        location.reload();
      },
      (error) => {
        console.error(error);
        addEventListener("online", () => check(url), { once: true });
      },
    );
  }

  // Resource errors do not bubble, so listen as they go down.
  addEventListener(
    "error",
    (event) => {
      const url = failedFile(event.target);
      if (url === undefined || checked || new URL(url).pathname.indexOf("/assets/") !== 0) return;
      checked = true;
      check(url);
    },
    true,
  );
})();

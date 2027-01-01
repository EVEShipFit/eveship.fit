/** Calls `fetch` with an `AbortController` timeout, clearing the timer once `fetch` settles. */
export async function fetchWithTimeout(
  url: string,
  init: Omit<RequestInit, "signal">,
  timeout: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    const error = new Error("The operation timed out");
    error.name = "TimeoutError";
    controller.abort(error);
  }, timeout);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

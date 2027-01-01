---
"@eveshipfit/esi": patch
"@eveshipfit/pricing": patch
---

Replace `AbortSignal.timeout()` with an `AbortController` + `setTimeout` helper that clears its timer once `fetch` settles, for React Native runtime compatibility.

---
"@eveshipfit/fitting": patch
"@eveshipfit/skills": patch
---

Replace `DecompressionStream` and `Blob.stream()` with pure-JS `fflate` (`gunzipSync` / `unzlibSync`) for legacy fit and SkillQ link decompression, enabling React Native runtime compatibility.

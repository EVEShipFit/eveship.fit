# @eveshipfit/hologram

The ship in 3D, as EVE shows it while simulating a fit.

- `src/`: the viewer. `HologramHull` goes on a `Wheel` of `@eveshipfit/ui-ingame`.
- `pipeline/`: converts the hulls of all ships from the files of the live EVE client to `dist/`, which the website serves.

```sh
pnpm --filter @eveshipfit/hologram hulls
```

The first time this downloads about 1 GB, which it keeps in `.cache/`. Without the hulls, the website shows images.

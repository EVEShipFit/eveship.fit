# EVEShip.fit

[![npm fitting](https://img.shields.io/npm/v/%40eveshipfit%2Ffitting.svg?label=%40eveshipfit%2Ffitting)](https://www.npmjs.com/package/@eveshipfit/fitting)
[![npm react](https://img.shields.io/npm/v/%40eveshipfit%2Freact.svg?label=%40eveshipfit%2Freact)](https://www.npmjs.com/package/@eveshipfit/react)
[![npm ui-ingame](https://img.shields.io/npm/v/%40eveshipfit%2Fui-ingame.svg?label=%40eveshipfit%2Fui-ingame)](https://www.npmjs.com/package/@eveshipfit/ui-ingame)
[![npm sde-loader](https://img.shields.io/npm/v/%40eveshipfit%2Fsde-loader.svg?label=%40eveshipfit%2Fsde-loader)](https://www.npmjs.com/package/@eveshipfit/sde-loader)
[![npm esi](https://img.shields.io/npm/v/%40eveshipfit%2Fesi.svg?label=%40eveshipfit%2Fesi)](https://www.npmjs.com/package/@eveshipfit/esi)
[![npm pricing](https://img.shields.io/npm/v/%40eveshipfit%2Fpricing.svg?label=%40eveshipfit%2Fpricing)](https://www.npmjs.com/package/@eveshipfit/pricing)
[![npm skills](https://img.shields.io/npm/v/%40eveshipfit%2Fskills.svg?label=%40eveshipfit%2Fskills)](https://www.npmjs.com/package/@eveshipfit/skills)
[![npm storage](https://img.shields.io/npm/v/%40eveshipfit%2Fstorage.svg?label=%40eveshipfit%2Fstorage)](https://www.npmjs.com/package/@eveshipfit/storage)
[![npm characters](https://img.shields.io/npm/v/%40eveshipfit%2Fcharacters.svg?label=%40eveshipfit%2Fcharacters)](https://www.npmjs.com/package/@eveshipfit/characters)
[![CI](https://github.com/EVEShipFit/eveship.fit/actions/workflows/ci.yml/badge.svg)](https://github.com/EVEShipFit/eveship.fit/actions/workflows/ci.yml)

[![Discord](https://img.shields.io/badge/Discord-Join-5865F2?logo=discord&logoColor=white)](https://discord.gg/S5V5BkvNf7)

View, create and share EVE Online ship fits: [eveship.fit](https://eveship.fit).
Calculate fits from your AI assistant with the [EVEShip.fit MCP server](https://mcp.eveship.fit/).

This repository holds the website and the packages it is built from. The packages are published to npm, so you can use
them on your own site too.

## Using EVEShip.fit on your own site

- [docs/embedding.md](docs/embedding.md): show the fitting wheel on your own site, step by step.
- [docs/migration.md](docs/migration.md): move from `@eveshipfit/react` (v1) to the v2 packages.

## What's in here

### Packages

| Package                                         | What it does                                                   |
| ----------------------------------------------- | -------------------------------------------------------------- |
| [`@eveshipfit/fitting`](packages/fitting)       | Ship fits that recalculate themselves.                         |
| [`@eveshipfit/react`](packages/react)           | Headless React providers and hooks over `@eveshipfit/fitting`. |
| [`@eveshipfit/ui-ingame`](packages/ui-ingame)   | React components that look like the in-game fitting UI.        |
| [`@eveshipfit/sde-loader`](packages/sde-loader) | Typed lookups into EVE's static data (the SDE).                |
| [`@eveshipfit/esi`](packages/esi)               | A small client for ESI, EVE Online's API.                      |
| [`@eveshipfit/pricing`](packages/pricing)       | Prices for EVE Online types in ISK.                            |
| [`@eveshipfit/skills`](packages/skills)         | Skill lists, missing skills, and share links.                  |
| [`@eveshipfit/storage`](packages/storage)       | Storage primitives, saved fits, and damage profiles.           |
| [`@eveshipfit/characters`](packages/characters) | Logged-in ESI characters and imported skill rosters.           |

Each package has its own README with install and usage examples.

### Apps

| App                                | What it is                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| [`apps/web`](apps/web)             | The website, [eveship.fit](https://eveship.fit). Runs on Cloudflare Workers.   |
| [`apps/storybook`](apps/storybook) | The component gallery, [storybook.eveship.fit](https://storybook.eveship.fit). |

## Prerequisites

- [Node.js](https://nodejs.org/) 24 or newer.
- [pnpm](https://pnpm.io/) 10; `corepack enable` picks the right version.
- Chromium for the tests: `pnpm exec playwright install chromium` (after `pnpm install`).

## Development

```sh
pnpm install
pnpm dev         # the website, on http://localhost:5173/
pnpm storybook   # the component gallery
pnpm test        # unit and component tests
```

Before you open a pull request:

```sh
pnpm format      # format the code
pnpm lint
pnpm typecheck
```

### Adding a guide

For a feature that is hard to find, add a guide to `apps/web/src/guides.tsx`, next to its group. The Guide on the website
then lists it, has it in the tour, and shows it as new to everyone who has not seen it yet.

### Logging in with EVE locally

`pnpm dev` runs on `http://localhost:5173/`, the callback URL of the client ID in `apps/web/.env.development`, so
logging in with EVE works locally.

The website's build takes its client ID from `VITE_ESI_CLIENT_ID`.

## Releases and deploys

- Every pull request that changes a published package needs a changeset: run `pnpm changeset`. See
  [.changeset/README.md](.changeset/README.md).
- Every pull request gets a preview of the website and Storybook.
- A push to `main` deploys [next.eveship.fit](https://next.eveship.fit) and
  [storybook.eveship.fit](https://storybook.eveship.fit).
- Publishing a GitHub release deploys [eveship.fit](https://eveship.fit).
- A Singularity release of `@eveshipfit/sde`, `@eveshipfit/images` or `@eveshipfit/hologram` deploys
  [sisi.eveship.fit](https://sisi.eveship.fit). Run the Singularity workflow with `retire` to redirect it to eveship.fit.

## License

[MIT](LICENSE).

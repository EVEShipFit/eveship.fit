# @eveshipfit/ui-ingame

React components for EVE Online ship fitting that look like the in-game UI.

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/ui-ingame @eveshipfit/images react react-dom
```

## Usage

Load the theme once, then use the components:

```tsx
import "@eveshipfit/ui-ingame/theme.css";
import { TreeLeaf, TreeList } from "@eveshipfit/ui-ingame";

<TreeList label="Ships">
  <TreeLeaf label="Rifter" typeId={587} onActivate={() => console.log("Rifter")} />
</TreeList>;
```

Every colour and size is a CSS variable in `theme.css`; override them, or load your own theme instead. `--esf-scale` is
EVE's UI scale, `1` for 100%; the `FittingWindow`, `FittingWheel`, `ItemBrowser`, `ShipStatistics` and `HistoryBar` are
as big as EVE's at that scale.

Give the `FittingWindow` its browser and statistics to get the buttons that slide them out:
`<FittingWindow browser={<ItemBrowser />} statistics={<ShipStatistics />} />`.

Icons are drawn from `@eveshipfit/images`: put the components inside an `ImagesProvider` of
`@eveshipfit/react`. The tooltips of `ShipStatistics` come from `texts.dat` of `@eveshipfit/sde`: put it inside a
`TextsProvider` too. `ShipStatistics` shows the fit's price from the provider's `pricer` (or from `engine.esi` by
default).

### Boundaries

`@eveshipfit/ui-ingame` owns the visual components, CSS Modules, `theme.css`, and DOM interaction glue (HTML
drag-and-drop, popovers, context menus, and the WebGL hologram) that recreate EVE's in-game fitting UI. Headless React
providers, hooks, slot actions, structured tooltip data, and value formatting live in
[`@eveshipfit/react`](https://www.npmjs.com/package/@eveshipfit/react); pure fitting rules and simulation live in
[`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting).

## License

MIT

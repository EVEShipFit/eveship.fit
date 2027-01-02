# @eveshipfit/ui-ingame

## 3.0.2

### Patch Changes

- Replace `Intl.NumberFormat` with `formatNumber` and remove direct DOM queries from components ([#463](https://github.com/EVEShipFit/eveship.fit/pull/463))

- Extract clipboard access and global paste handling behind `ClipboardProvider` ([#462](https://github.com/EVEShipFit/eveship.fit/pull/462))

- Replace pseudo-elements, CSS gradients, color-mix, inset shorthands, and masked WheelGauge with React Native-compatible CSS and SVG ([#468](https://github.com/EVEShipFit/eveship.fit/pull/468))

- Extract HTML5 drag-and-drop behind a platform-agnostic `DragDrop` adapter ([#466](https://github.com/EVEShipFit/eveship.fit/pull/466))

- Replace CSS Grid and `display: contents` with Flexbox across components and portable primitives ([#467](https://github.com/EVEShipFit/eveship.fit/pull/467))

- Isolate `pointerEvents` hit-testing boundaries on slot primitives and attach context menus directly to hit surfaces ([#464](https://github.com/EVEShipFit/eveship.fit/pull/464))

- Unify anchored cards, bay panels, and dropdown menus behind a shared `Popover` primitive ([#465](https://github.com/EVEShipFit/eveship.fit/pull/465))

- Extract the custom mutation range `<input type="range">` into a standalone `Slider` primitive in `@eveshipfit/ui-ingame`. ([#461](https://github.com/EVEShipFit/eveship.fit/pull/461))
- Updated dependencies [[`41de0ac`](https://github.com/EVEShipFit/eveship.fit/commit/41de0ac25fe7d07821d034fd5a77822b566c20ca), [`9745b2c`](https://github.com/EVEShipFit/eveship.fit/commit/9745b2c9ce2c82cd9f0f98f69d9decdd632307eb)]:
  - @eveshipfit/fitting@4.0.1
  - @eveshipfit/react@1.0.2

## 3.0.1

### Patch Changes

- Updated dependencies [[`15d6afb`](https://github.com/EVEShipFit/eveship.fit/commit/15d6afbffdbaacca3bab83937f1dfd228fb23a97)]:
  - @eveshipfit/fitting@4.0.0
  - @eveshipfit/react@1.0.1

## 3.0.0

### Major Changes

- Depend on `@eveshipfit/react` instead of `@eveshipfit/react-hooks` ([#448](https://github.com/EVEShipFit/eveship.fit/pull/448))

### Patch Changes

- Move headless formatting, violation labels, tooltip lines, and slot actions to `@eveshipfit/react` ([#449](https://github.com/EVEShipFit/eveship.fit/pull/449))

- Use `"local"` instead of `"browser"` as the local `FitOwner` when saving fits ([#450](https://github.com/EVEShipFit/eveship.fit/pull/450))
- Updated dependencies [[`2f71b32`](https://github.com/EVEShipFit/eveship.fit/commit/2f71b3252571f67892a9601ebab6860895f8aa65), [`dee92af`](https://github.com/EVEShipFit/eveship.fit/commit/dee92afe1bf2986a05848dc8fb1b384ea4d5ca28), [`febef06`](https://github.com/EVEShipFit/eveship.fit/commit/febef06827e1bcbd36d8b8f2ba567d493eb963bb), [`2ee2ef0`](https://github.com/EVEShipFit/eveship.fit/commit/2ee2ef0a5b6d1b3f1b7fa16381bd42cd3d310722), [`113d2d2`](https://github.com/EVEShipFit/eveship.fit/commit/113d2d243de7e117b3c29492265b558ab1e2fb7d), [`db2537b`](https://github.com/EVEShipFit/eveship.fit/commit/db2537ba05a3239a5eedbfe5b427ba4506ecd0b5), [`db2537b`](https://github.com/EVEShipFit/eveship.fit/commit/db2537ba05a3239a5eedbfe5b427ba4506ecd0b5), [`db233cc`](https://github.com/EVEShipFit/eveship.fit/commit/db233cc204fc8e5e15c8d5f3f5e9a588b8b99c80), [`febef06`](https://github.com/EVEShipFit/eveship.fit/commit/febef06827e1bcbd36d8b8f2ba567d493eb963bb), [`4e8a5d2`](https://github.com/EVEShipFit/eveship.fit/commit/4e8a5d25e48b6d51be3e55293ee73dfabecfdf94)]:
  - @eveshipfit/react@1.0.0
  - @eveshipfit/fitting@3.0.0

## 2.3.9

### Patch Changes

- Updated dependencies [[`76ec3dd`](https://github.com/EVEShipFit/eveship.fit/commit/76ec3dd4369f4bc8a44860ea68fa2b8f1eb3c876)]:
  - @eveshipfit/fitting@2.13.3
  - @eveshipfit/react-hooks@3.3.3

## 2.3.8

### Patch Changes

- Show the new dogma-engine 16.2 violations ([#438](https://github.com/EVEShipFit/eveship.fit/pull/438))
- Updated dependencies [[`b490a52`](https://github.com/EVEShipFit/eveship.fit/commit/b490a52f98713b55ba3a9e734b841c5c7c8fab40)]:
  - @eveshipfit/fitting@2.13.2
  - @eveshipfit/react-hooks@3.3.2

## 2.3.7

### Patch Changes

- Updated dependencies [[`ddd3493`](https://github.com/EVEShipFit/eveship.fit/commit/ddd349349043c41764ab16d9710593f6e030b7b5)]:
  - @eveshipfit/fitting@2.13.1
  - @eveshipfit/react-hooks@3.3.1

## 2.3.6

### Patch Changes

- Updated dependencies [[`4b81145`](https://github.com/EVEShipFit/eveship.fit/commit/4b81145d0f6a5a48db1706b2277599e657a7e27d)]:
  - @eveshipfit/react-hooks@3.3.0

## 2.3.5

### Patch Changes

- Dragging a module with Ctrl held copies it in Chrome on Wayland too, which reports the key only as the drag starts ([#425](https://github.com/EVEShipFit/eveship.fit/pull/425))

- A mutated module or drone in the cargo has a row of its own, and fits back by a drag, a double click or its menu, keeping its roll ([#424](https://github.com/EVEShipFit/eveship.fit/pull/424))

- Mutate one of a row in the cargo, edit its mutation, or remove it, from the row's menu ([#426](https://github.com/EVEShipFit/eveship.fit/pull/426))

- A rig moves to the cargo too, by its menu or by dragging it onto the cargo hold ([#421](https://github.com/EVEShipFit/eveship.fit/pull/421))

- Dragging a module from the wheel shows its icon upright, instead of turned with the slot ([#422](https://github.com/EVEShipFit/eveship.fit/pull/422))
- Updated dependencies [[`d6356dc`](https://github.com/EVEShipFit/eveship.fit/commit/d6356dc20f380bb4cb287474f2bcc4615ccf9293), [`d6356dc`](https://github.com/EVEShipFit/eveship.fit/commit/d6356dc20f380bb4cb287474f2bcc4615ccf9293), [`38fa43b`](https://github.com/EVEShipFit/eveship.fit/commit/38fa43b725406bc03ab78f5c0cf744dccd167667), [`38fa43b`](https://github.com/EVEShipFit/eveship.fit/commit/38fa43b725406bc03ab78f5c0cf744dccd167667), [`c832f75`](https://github.com/EVEShipFit/eveship.fit/commit/c832f754390285159cf16d950ab8f03da9540b19)]:
  - @eveshipfit/fitting@2.13.0
  - @eveshipfit/react-hooks@3.2.0

## 2.3.4

### Patch Changes

- Dragging out of a bay moves the item; hold Ctrl (⌥ on a Mac) to copy it ([#413](https://github.com/EVEShipFit/eveship.fit/pull/413))

- An open bay stays open while clicking or double clicking in the item browser, so fighters, drones and cargo can be added one after another ([#419](https://github.com/EVEShipFit/eveship.fit/pull/419))

- Clicking an empty fighter tube filters the item browser to the fighters the hull takes ([#420](https://github.com/EVEShipFit/eveship.fit/pull/420))

- Hovering an item in the cargo previews fitting it, and Enter fits it ([#416](https://github.com/EVEShipFit/eveship.fit/pull/416))

- Drop on the open fighter bay, or any open bay, as on its button; a squadron dropped in the middle of the wheel goes back into the fighter bay instead of away ([#418](https://github.com/EVEShipFit/eveship.fit/pull/418))

- Double click an item in the cargo to fit it ([#410](https://github.com/EVEShipFit/eveship.fit/pull/410))

- Import any fit a user pastes, ESI fittings and killmails too ([#406](https://github.com/EVEShipFit/eveship.fit/pull/406))

- Move a fitted item to the cargo, by its menu or by dragging it onto the cargo hold, and unload a squadron to the fighter bay ([#414](https://github.com/EVEShipFit/eveship.fit/pull/414))

- Import selects the line a fit failed on ([#407](https://github.com/EVEShipFit/eveship.fit/pull/407))

- Strip to Cargo, next to Strip Fitting in the wheel's menu ([#415](https://github.com/EVEShipFit/eveship.fit/pull/415))
- Updated dependencies [[`71d6efe`](https://github.com/EVEShipFit/eveship.fit/commit/71d6efe415d8b7d42e05a9ecdc44d339c30cb285), [`6c3f6aa`](https://github.com/EVEShipFit/eveship.fit/commit/6c3f6aaa2fab49b0c13624a428479d58a5338463), [`6c3f6aa`](https://github.com/EVEShipFit/eveship.fit/commit/6c3f6aaa2fab49b0c13624a428479d58a5338463), [`d7d6b59`](https://github.com/EVEShipFit/eveship.fit/commit/d7d6b597f0112a0666031d7a71aaf33488aa245c), [`b89851f`](https://github.com/EVEShipFit/eveship.fit/commit/b89851fe610820f473039ada0c99f6fa82331674), [`3f2375f`](https://github.com/EVEShipFit/eveship.fit/commit/3f2375f459be7cb54ad1e87d996809201d91288e), [`fcf11ed`](https://github.com/EVEShipFit/eveship.fit/commit/fcf11eded1e5bdbd01e093898e408cc9824973c1), [`6eb07fd`](https://github.com/EVEShipFit/eveship.fit/commit/6eb07fd96125ad0fd7b642a0268ecd7964e2b84d)]:
  - @eveshipfit/react-hooks@3.1.0
  - @eveshipfit/fitting@2.12.0

## 2.3.3

### Patch Changes

- Only fit implants and boosters to a ship ([#399](https://github.com/EVEShipFit/eveship.fit/pull/399))

- Text along the wheel's rim no longer wobbles at small sizes ([#400](https://github.com/EVEShipFit/eveship.fit/pull/400))
- Updated dependencies [[`c467045`](https://github.com/EVEShipFit/eveship.fit/commit/c467045d4be808448f7d9c64689f7d0f564f2bf1)]:
  - @eveshipfit/fitting@2.11.0
  - @eveshipfit/react-hooks@3.0.2

## 2.3.2

### Patch Changes

- Accept a deployable, like a Small Mobile Siphon Unit, as a hull ([#397](https://github.com/EVEShipFit/eveship.fit/pull/397))
- Updated dependencies [[`de81388`](https://github.com/EVEShipFit/eveship.fit/commit/de813882cc4b4d5f87f2117e450fa9763a95c809)]:
  - @eveshipfit/fitting@2.10.3
  - @eveshipfit/react-hooks@3.0.1

## 2.3.1

### Patch Changes

- Fix a dialog closing right after reopening ([#394](https://github.com/EVEShipFit/eveship.fit/pull/394))

## 2.3.0

### Minor Changes

- Ask which character to delete a fit from, in a "Delete from" submenu ([#392](https://github.com/EVEShipFit/eveship.fit/pull/392))

### Patch Changes

- Show the Community Fittings filter before the Alliance Fittings filter, matching the order of the fit counts ([#390](https://github.com/EVEShipFit/eveship.fit/pull/390))

- Make the fit source icons recognisable, and give the browser icon a tooltip ([#388](https://github.com/EVEShipFit/eveship.fit/pull/388))

## 2.2.0

### Minor Changes

- Show the Personal Fittings of all logged-in characters, with their portraits ([#385](https://github.com/EVEShipFit/eveship.fit/pull/385))

- Explain why Personal Fittings is empty, and offer what to do about it ([#384](https://github.com/EVEShipFit/eveship.fit/pull/384))

### Patch Changes

- Updated dependencies [[`3f66531`](https://github.com/EVEShipFit/eveship.fit/commit/3f66531ebffe2c17fa523b795b134018c82fbb7e), [`edfe0d6`](https://github.com/EVEShipFit/eveship.fit/commit/edfe0d6180a79b223cf95f1bda6d3ba83769c4c3), [`b0c0345`](https://github.com/EVEShipFit/eveship.fit/commit/b0c03456e0f8a2ed744157e049ac982dc24a236c)]:
  - @eveshipfit/react-hooks@3.0.0
  - @eveshipfit/fitting@2.10.2

## 2.1.2

### Patch Changes

- Use thin, dark scrollbars in every scrolling list, so they no longer stand out on Chromium ([#380](https://github.com/EVEShipFit/eveship.fit/pull/380))
- Updated dependencies [[`1ed2413`](https://github.com/EVEShipFit/eveship.fit/commit/1ed241357fc858d32bf2ba33058927f074c65eaf)]:
  - @eveshipfit/fitting@2.10.1
  - @eveshipfit/react-hooks@2.11.1

## 2.1.1

### Patch Changes

- Updated dependencies [[`79401fa`](https://github.com/EVEShipFit/eveship.fit/commit/79401fa07b780bf5cea7f444ccf1d93400930c24), [`79401fa`](https://github.com/EVEShipFit/eveship.fit/commit/79401fa07b780bf5cea7f444ccf1d93400930c24)]:
  - @eveshipfit/fitting@2.10.0
  - @eveshipfit/react-hooks@2.11.0

## 2.1.0

### Minor Changes

- Show the ship in the fitting wheel in 3D, with a 2D/3D pick at the bottom of the wheel; a read-only wheel keeps the picture ([#367](https://github.com/EVEShipFit/eveship.fit/pull/367))

- Show the ship in the fitting wheel as a picture of its hologram, from `@eveshipfit/hologram` in a `HologramProvider` ([#371](https://github.com/EVEShipFit/eveship.fit/pull/371))

### Patch Changes

- Updated dependencies [[`a0adb74`](https://github.com/EVEShipFit/eveship.fit/commit/a0adb74abfbddf2c6d524cb319e27f8aedd0a732)]:
  - @eveshipfit/react-hooks@2.10.0

## 2.0.4

### Patch Changes

- Updated dependencies [[`31eba7f`](https://github.com/EVEShipFit/eveship.fit/commit/31eba7fe236664ca6e052721ca043ed2536145b3)]:
  - @eveshipfit/fitting@2.9.2
  - @eveshipfit/react-hooks@2.9.2

## 2.0.3

### Patch Changes

- Updated dependencies [[`d033663`](https://github.com/EVEShipFit/eveship.fit/commit/d0336638a5ae9c732e89d29c19221df9e47a4b55)]:
  - @eveshipfit/fitting@2.9.1
  - @eveshipfit/react-hooks@2.9.1

## 2.0.2

### Patch Changes

- Slide the item browser and statistics in without a jump on the first frame ([#358](https://github.com/EVEShipFit/eveship.fit/pull/358))

## 2.0.1

### Patch Changes

- `ItemBrowser` renders a tab the first time it is opened; tree rows are at least 24px tall on touch screens ([#355](https://github.com/EVEShipFit/eveship.fit/pull/355))

## 2.0.0

### Major Changes

- Add an empty fit store, `createFit()`, for before a hull is picked. `ItemBrowser` drops `noHullSelected`; `FittingWindow` shows its `placeholder` (by default "Pick a hull to start.") only while the store is empty, and ignores it otherwise ([#354](https://github.com/EVEShipFit/eveship.fit/pull/354))

### Minor Changes

- Add FittingWindowLoading, an empty fitting window to show while the fit loads ([#350](https://github.com/EVEShipFit/eveship.fit/pull/350))

### Patch Changes

- Updated dependencies [[`67018de`](https://github.com/EVEShipFit/eveship.fit/commit/67018dedd436898edd6bbbb8b7fd43ee0f5ccaed)]:
  - @eveshipfit/fitting@2.9.0
  - @eveshipfit/react-hooks@2.9.0

## 1.15.0

### Minor Changes

- Save fits to a character in EVE ([#342](https://github.com/EVEShipFit/eveship.fit/pull/342))

### Patch Changes

- Updated dependencies [[`0f8b1c6`](https://github.com/EVEShipFit/eveship.fit/commit/0f8b1c6858d58c61318af15da48627750d61ce81)]:
  - @eveshipfit/fitting@2.8.0
  - @eveshipfit/react-hooks@2.8.0

## 1.14.0

### Minor Changes

- Copy a link to the fit with the link icon next to its name ([#339](https://github.com/EVEShipFit/eveship.fit/pull/339))

- Mutate drones, one at a time or several at once ([#341](https://github.com/EVEShipFit/eveship.fit/pull/341))

### Patch Changes

- Updated dependencies [[`0c74537`](https://github.com/EVEShipFit/eveship.fit/commit/0c74537efd9f15da0d8ddbcd8595ce061703eae9)]:
  - @eveshipfit/fitting@2.7.0
  - @eveshipfit/react-hooks@2.7.0

## 1.13.0

### Minor Changes

- Mutate modules into abyssal ones ([#335](https://github.com/EVEShipFit/eveship.fit/pull/335))

### Patch Changes

- Updated dependencies [[`e83c6ea`](https://github.com/EVEShipFit/eveship.fit/commit/e83c6eabcd5c074e3499b995dc8bf030fc146883), [`e83c6ea`](https://github.com/EVEShipFit/eveship.fit/commit/e83c6eabcd5c074e3499b995dc8bf030fc146883)]:
  - @eveshipfit/fitting@2.6.0
  - @eveshipfit/react-hooks@2.6.0

## 1.12.0

### Minor Changes

- Drop a hull on the `FittingWindow` placeholder to pick it ([#332](https://github.com/EVEShipFit/eveship.fit/pull/332))

## 1.11.2

### Patch Changes

- Show the new dogma-engine 14 violations ([#329](https://github.com/EVEShipFit/eveship.fit/pull/329))
- Updated dependencies [[`562265b`](https://github.com/EVEShipFit/eveship.fit/commit/562265b105a49740eef2ea950fbda3722c5c491e)]:
  - @eveshipfit/fitting@2.5.1
  - @eveshipfit/react-hooks@2.5.1

## 1.11.1

### Patch Changes

- Show the fit's name in the `FittingWindow` preview ([#323](https://github.com/EVEShipFit/eveship.fit/pull/323))

## 1.11.0

### Minor Changes

- Right-click menus on modules, implants, boosters, the hull, items in the item browser, hulls and saved fits ([#314](https://github.com/EVEShipFit/eveship.fit/pull/314))

- Hovering the Simulation History previews that fit ([#308](https://github.com/EVEShipFit/eveship.fit/pull/308))

- Add `pasteToOpen` to `ItemBrowser`: paste a fit anywhere on the page to open it ([#310](https://github.com/EVEShipFit/eveship.fit/pull/310))

- Show a ship's bonuses when hovering its picture in the hull list, or the Show Info button of the fit ([#316](https://github.com/EVEShipFit/eveship.fit/pull/316))

- Scroll an open tooltip with the wheel, when its label is too long to show at once ([#316](https://github.com/EVEShipFit/eveship.fit/pull/316))

### Patch Changes

- Hovering the fit's price lists what it adds up ([#309](https://github.com/EVEShipFit/eveship.fit/pull/309))

- Hulls & Fits says "No hulls found" when nothing matches ([#298](https://github.com/EVEShipFit/eveship.fit/pull/298))

- The item browser refuses a module without a free slot, or a charge no fitted module loads, and the wheel says so ([#307](https://github.com/EVEShipFit/eveship.fit/pull/307))

- The buttons over a hovered slot are equally sharp ([#303](https://github.com/EVEShipFit/eveship.fit/pull/303))

- Make the statistics section headers stand out ([#305](https://github.com/EVEShipFit/eveship.fit/pull/305))

- Line up the tooltip's border with its notch ([#302](https://github.com/EVEShipFit/eveship.fit/pull/302))

- Wrap a long tooltip inside something that does not wrap ([#316](https://github.com/EVEShipFit/eveship.fit/pull/316))
- Updated dependencies [[`d805b5c`](https://github.com/EVEShipFit/eveship.fit/commit/d805b5c967665ca4f303f097f3621edf9b4272c2), [`8336fc4`](https://github.com/EVEShipFit/eveship.fit/commit/8336fc4aea6e90cbb8945a59a9fa73e429e6c17b), [`56b4b6a`](https://github.com/EVEShipFit/eveship.fit/commit/56b4b6a4140a48925a9cd164448cf13c7d4daff5), [`722bc02`](https://github.com/EVEShipFit/eveship.fit/commit/722bc0299b315e52617d6568667b4eb29a42cb10), [`d390b93`](https://github.com/EVEShipFit/eveship.fit/commit/d390b93c44788ef41da764236fa7bfb550dae6b5)]:
  - @eveshipfit/fitting@2.5.0
  - @eveshipfit/react-hooks@2.5.0

## 1.10.0

### Minor Changes

- `ItemBrowser` takes `noHullSelected` to turn off Save, Copy, fitting and the hull filters ([#291](https://github.com/EVEShipFit/eveship.fit/pull/291))

- Show Info on the hull, with the values on the fit ([#268](https://github.com/EVEShipFit/eveship.fit/pull/268))

### Patch Changes

- Hovering an implant or booster looks like hovering a module ([#266](https://github.com/EVEShipFit/eveship.fit/pull/266))

- Hide the actions of a previewed implant or booster slot. ([#284](https://github.com/EVEShipFit/eveship.fit/pull/284))

- Collapsing the statistics no longer makes the page scroll sideways ([#263](https://github.com/EVEShipFit/eveship.fit/pull/263))

- When the browser blocks the clipboard, Copy shows the fit to copy by hand ([#287](https://github.com/EVEShipFit/eveship.fit/pull/287))

- Dropping a charge on a module loads it again ([#273](https://github.com/EVEShipFit/eveship.fit/pull/273))

- Give items in a flat list the normal background, not the one of a group ([#267](https://github.com/EVEShipFit/eveship.fit/pull/267))

- Show a tooltip on the turret and launcher hardpoints ([#271](https://github.com/EVEShipFit/eveship.fit/pull/271))

- The wheel, the item browser and Variations refuse a module the hull cannot fit, and the wheel says so ([#292](https://github.com/EVEShipFit/eveship.fit/pull/292))

- Show only the implants when a search in By Slot finds a single slot ([#262](https://github.com/EVEShipFit/eveship.fit/pull/262))

- Import no longer crashes when the browser has no clipboard ([#289](https://github.com/EVEShipFit/eveship.fit/pull/289))

- The Item Browser no longer re-filters its tree on every hover ([#281](https://github.com/EVEShipFit/eveship.fit/pull/281))

- Screen readers name the slots of a read-only wheel ([#295](https://github.com/EVEShipFit/eveship.fit/pull/295))

- Add a Service Slot filter to the Modules tab, pressed when browsing an empty service slot. ([#290](https://github.com/EVEShipFit/eveship.fit/pull/290))

- Show the module tooltip when hovering a service slot. ([#293](https://github.com/EVEShipFit/eveship.fit/pull/293))

- Scale tooltips and dialogs with the UI scale ([#288](https://github.com/EVEShipFit/eveship.fit/pull/288))

- Drag a tree group in Firefox before 147. ([#285](https://github.com/EVEShipFit/eveship.fit/pull/285))

- Space activates a tree leaf, like Enter ([#294](https://github.com/EVEShipFit/eveship.fit/pull/294))

- Depend on @eveshipfit/fitting instead of bundling a copy ([#270](https://github.com/EVEShipFit/eveship.fit/pull/270))
- Updated dependencies [[`f522554`](https://github.com/EVEShipFit/eveship.fit/commit/f5225545ab5a12e4133ae7beb2975f0a7dd4097c), [`5287b0a`](https://github.com/EVEShipFit/eveship.fit/commit/5287b0a7f1fcd65dbaa80ae55bc5a5b3a6769e2b), [`13beee7`](https://github.com/EVEShipFit/eveship.fit/commit/13beee77af09e992478858864a4e8000b68b3450), [`719d4f4`](https://github.com/EVEShipFit/eveship.fit/commit/719d4f43d0cbdc1009a9103cebc6ef1e9d0540d5), [`e0c6f86`](https://github.com/EVEShipFit/eveship.fit/commit/e0c6f86199831dc3b71b81f55982e6a9c538c374), [`75a068f`](https://github.com/EVEShipFit/eveship.fit/commit/75a068f3209acb27da83f57c7d5db81d8cf6a529), [`ff59605`](https://github.com/EVEShipFit/eveship.fit/commit/ff596051c1297eee36e56e1a1f21bef8288d5b78), [`c4d52b0`](https://github.com/EVEShipFit/eveship.fit/commit/c4d52b09f5a1df05dbbe3f0a9d850b24a9c52ee6), [`37acfb4`](https://github.com/EVEShipFit/eveship.fit/commit/37acfb49e83d3f0e4acb85eade5fdcb69b66260c), [`91c4688`](https://github.com/EVEShipFit/eveship.fit/commit/91c4688807a0a4c42c9208ad0afd80d7b3e1d149), [`9a003be`](https://github.com/EVEShipFit/eveship.fit/commit/9a003be7f8bd1f07bc7132804f785fc23747ecc4), [`cdd4387`](https://github.com/EVEShipFit/eveship.fit/commit/cdd4387356f0a1124ac080641a3ea735b37a8b78), [`7b9be66`](https://github.com/EVEShipFit/eveship.fit/commit/7b9be668ff11140ec259c1a6b36f44691ab6c3d2)]:
  - @eveshipfit/fitting@2.4.1
  - @eveshipfit/react-hooks@2.4.0

## 1.9.0

### Minor Changes

- Show Info on fitted implants and boosters, and swap an implant for one of its variations ([#257](https://github.com/EVEShipFit/eveship.fit/pull/257))

- Walk the Item Browser with the arrow keys: Down from the search field enters the tree, Left and Right close and open groups ([#260](https://github.com/EVEShipFit/eveship.fit/pull/260))

### Patch Changes

- Point to the Character button when Personal Fittings needs a login ([#258](https://github.com/EVEShipFit/eveship.fit/pull/258))
- Updated dependencies []:
  - @eveshipfit/react-hooks@2.3.1

## 1.8.0

### Minor Changes

- Filter implants and boosters by kind and skills, list them by slot, and click an implant or booster slot to browse it ([#250](https://github.com/EVEShipFit/eveship.fit/pull/250))

- Clicking an empty slot shows the modules for that slot and hull in the item browser ([#244](https://github.com/EVEShipFit/eveship.fit/pull/244))

- Pick a damage profile for the ehp, or make your own ([#254](https://github.com/EVEShipFit/eveship.fit/pull/254))

- Copy a module by dragging it to another slot with Ctrl (⌥ on Mac) held ([#245](https://github.com/EVEShipFit/eveship.fit/pull/245))

- `FittingWindow` takes a `placeholder` to show an empty wheel with a text instead of the fit, and `FitStore.clearHistory()` forgets all but the current fit ([#251](https://github.com/EVEShipFit/eveship.fit/pull/251))

- Show Info has a Variations tab; on a fitted item, hovering one previews it, and double clicking fits it instead ([#255](https://github.com/EVEShipFit/eveship.fit/pull/255))

- Show Info on a module, charge or other item shows its attributes next to it, on the fit when fitted ([#248](https://github.com/EVEShipFit/eveship.fit/pull/248))

- Hovering a type in the item browser shows its name and estimated price ([#249](https://github.com/EVEShipFit/eveship.fit/pull/249))

### Patch Changes

- Hide a slot's actions while dragging a module ([#247](https://github.com/EVEShipFit/eveship.fit/pull/247))

- Simulation History entries have even gaps at any UI scale ([#252](https://github.com/EVEShipFit/eveship.fit/pull/252))

- Keep a slot's actions open across the full width of the slot ([#253](https://github.com/EVEShipFit/eveship.fit/pull/253))
- Updated dependencies [[`3fc613e`](https://github.com/EVEShipFit/eveship.fit/commit/3fc613e535c343b519d11666506912ba5c22e08b), [`e2f6552`](https://github.com/EVEShipFit/eveship.fit/commit/e2f6552b270b78e95940b6ec7e1d10e81e1eb868), [`48a5524`](https://github.com/EVEShipFit/eveship.fit/commit/48a552406d21adf612160aba1cb9795d70135712), [`b1d5ae3`](https://github.com/EVEShipFit/eveship.fit/commit/b1d5ae33ba3778a8514a4219a14c9cfcb8972ba9), [`e09a861`](https://github.com/EVEShipFit/eveship.fit/commit/e09a86169750542062ab0401ba38121519ca39f9), [`8c71b4c`](https://github.com/EVEShipFit/eveship.fit/commit/8c71b4c614f20ebc881a5e3ab554fc9dea1d8950)]:
  - @eveshipfit/react-hooks@2.3.0

## 1.7.0

### Minor Changes

- Add implants and boosters to the fitting wheel, and an Implants tab to the item browser ([#242](https://github.com/EVEShipFit/eveship.fit/pull/242))

### Patch Changes

- Space the statistics as far from the fitting wheel as the item browser ([#242](https://github.com/EVEShipFit/eveship.fit/pull/242))
- Updated dependencies [[`25d67af`](https://github.com/EVEShipFit/eveship.fit/commit/25d67af9a312533dd5cfd93bbeac1b117a87c061)]:
  - @eveshipfit/react-hooks@2.2.0

## 1.6.0

### Minor Changes

- Show the stats of warp disruption, electronic warfare and sensor modules in their tooltip ([#219](https://github.com/EVEShipFit/eveship.fit/pull/219))

- Show the stats of drones and fighters in their tooltip ([#229](https://github.com/EVEShipFit/eveship.fit/pull/229))

- Show the stats of tracking computers, tractor beams, smartbombs and more remote modules in their tooltip ([#217](https://github.com/EVEShipFit/eveship.fit/pull/217))

- Add `preview` to `FittingWindow`, which shows the fit without its name, warnings, history or anything to change it, and `actions` to `ServiceSlot` ([#237](https://github.com/EVEShipFit/eveship.fit/pull/237))

- Show the stats of mining, command burst, scanning, cloaking and compression modules in their tooltip ([#220](https://github.com/EVEShipFit/eveship.fit/pull/220))

- Show the stats of more modules in their tooltip ([#215](https://github.com/EVEShipFit/eveship.fit/pull/215))

- Show the stats of remote repairers, hull repairers, remote sensor boosters and remote tracking computers in their tooltip ([#216](https://github.com/EVEShipFit/eveship.fit/pull/216))

### Patch Changes

- Show how many charges are loaded in the tooltip of a module ([#213](https://github.com/EVEShipFit/eveship.fit/pull/213))

- Show the stats of normal cloaks and Emergency Hull Energizers in their tooltip ([#227](https://github.com/EVEShipFit/eveship.fit/pull/227))

- Drag items out of the cargo, drone bay and fighter bay onto the ship ([#223](https://github.com/EVEShipFit/eveship.fit/pull/223))

- Match the tooltips of drones, fighters, subsystems, charges and a few more modules to the game ([#236](https://github.com/EVEShipFit/eveship.fit/pull/236))

- Start up faster: find skills and modes without reading every type, and render hidden item browser tabs after the rest ([#240](https://github.com/EVEShipFit/eveship.fit/pull/240))

- Show the fit sooner: find charges by their groups, and fill the item browser after the rest ([#241](https://github.com/EVEShipFit/eveship.fit/pull/241))

- Sort fits by name in Hulls & Fits, and keep the current hull under the fit filters ([#234](https://github.com/EVEShipFit/eveship.fit/pull/234))

- Show the stats of doomsdays, breacher pod launchers, vorton projectors and more in their tooltip ([#228](https://github.com/EVEShipFit/eveship.fit/pull/228))

- Match the tooltips of special launchers, grapplers, point defense and modulated miners to the game ([#235](https://github.com/EVEShipFit/eveship.fit/pull/235))

- Drag a squadron to another fighter tube, swapping it with what is there ([#225](https://github.com/EVEShipFit/eveship.fit/pull/225))

- Show ranges below 10 km in meters in the tooltip of a module ([#218](https://github.com/EVEShipFit/eveship.fit/pull/218))

- Read the range of a module from its effect in its tooltip ([#238](https://github.com/EVEShipFit/eveship.fit/pull/238))

- Show the stats of structure modules in their tooltip ([#231](https://github.com/EVEShipFit/eveship.fit/pull/231))

- Show module tooltips more like the game does ([#230](https://github.com/EVEShipFit/eveship.fit/pull/230))

- Show an "Open on eveship.fit" link on the fitting wheel when not on eveship.fit ([#224](https://github.com/EVEShipFit/eveship.fit/pull/224))
- Updated dependencies [[`a9b0d40`](https://github.com/EVEShipFit/eveship.fit/commit/a9b0d40b7c1d7eaa730f3be8c316799b9e7ee872)]:
  - @eveshipfit/react-hooks@2.1.1

## 1.5.0

### Minor Changes

- Show the fittings of the logged-in character under Personal Fittings ([#199](https://github.com/EVEShipFit/eveship.fit/pull/199))

- Add Save, Import and Copy buttons under the `ItemBrowser` ([#195](https://github.com/EVEShipFit/eveship.fit/pull/195))

- Show just the fit with `<FittingWheel readOnly />`, and leave out its gauges with `hideStats` ([#202](https://github.com/EVEShipFit/eveship.fit/pull/202))

- Show a tooltip with the module, its charge and its state when hovering a slot of the fitting wheel ([#208](https://github.com/EVEShipFit/eveship.fit/pull/208))

- Show the max velocity in the tooltip of a microwarpdrive or afterburner ([#210](https://github.com/EVEShipFit/eveship.fit/pull/210))

- Rename the fit by clicking its name, and ask for a name when saving a fit without one ([#197](https://github.com/EVEShipFit/eveship.fit/pull/197))

- Show the resistance bonus in the tooltip of a hardener, amplifier, coating or membrane ([#211](https://github.com/EVEShipFit/eveship.fit/pull/211))

- Switch the mode of a tactical destroyer or Anhinga on the fitting wheel ([#207](https://github.com/EVEShipFit/eveship.fit/pull/207))

- Show range, damage and tracking in the tooltip of a turret ([#212](https://github.com/EVEShipFit/eveship.fit/pull/212))

### Patch Changes

- Load fits from DNA, in `loadText` and as a `dna:` link, and require `@eveshipfit/dogma-engine` 13.4.0 ([#206](https://github.com/EVEShipFit/eveship.fit/pull/206))

- Show drone bandwidth in red when over the limit ([#205](https://github.com/EVEShipFit/eveship.fit/pull/205))

- Load a fit in Hulls & Fits with a single click ([#200](https://github.com/EVEShipFit/eveship.fit/pull/200))

- Hide the fitting gauges until their texture is loaded ([#194](https://github.com/EVEShipFit/eveship.fit/pull/194))

- Use Noto Sans as the default font ([#201](https://github.com/EVEShipFit/eveship.fit/pull/201))

- Set an imported EFT or ESI fit to the states EVE gives it ([#204](https://github.com/EVEShipFit/eveship.fit/pull/204))

- Put rigs offline and back online on the fitting wheel, and require `@eveshipfit/dogma-engine` 13.5.0 ([#209](https://github.com/EVEShipFit/eveship.fit/pull/209))
- Updated dependencies [[`bf94f16`](https://github.com/EVEShipFit/eveship.fit/commit/bf94f1637c90c987517ec27e3f56537a124f75d4), [`1d62f20`](https://github.com/EVEShipFit/eveship.fit/commit/1d62f20580bb837e34f886d1b8d8849dea7f455c), [`0dd12de`](https://github.com/EVEShipFit/eveship.fit/commit/0dd12de0baf887771615a1c29addd345247b6ed8), [`9c446d6`](https://github.com/EVEShipFit/eveship.fit/commit/9c446d6a53091d739a846f0643f302e54ce9034d), [`3970335`](https://github.com/EVEShipFit/eveship.fit/commit/3970335be9da0aeca645b928656167ff5e122945), [`d59db39`](https://github.com/EVEShipFit/eveship.fit/commit/d59db39904b94227efa7ed205b8db86a59470276), [`e106f8a`](https://github.com/EVEShipFit/eveship.fit/commit/e106f8ab312bcbe64cd126e1aff6771bf10ea150)]:
  - @eveshipfit/react-hooks@2.1.0

## 1.4.0

### Minor Changes

- Drag a hull from the `ItemBrowser` to the middle of the fitting wheel to simulate it ([#177](https://github.com/EVEShipFit/eveship.fit/pull/177))

- Add the fighter bay to `FittingWindow`, with its tubes, for carriers and structures; Manage in `ShipStatistics` opens it ([#179](https://github.com/EVEShipFit/eveship.fit/pull/179))

- Show the fit's estimated price in `ShipStatistics` when the engine has an `esi` ([#182](https://github.com/EVEShipFit/eveship.fit/pull/182))

### Patch Changes

- Round stats the way EVE's fitting window does, and drop `roundingOf` ([#180](https://github.com/EVEShipFit/eveship.fit/pull/180))
- Updated dependencies [[`4df832a`](https://github.com/EVEShipFit/eveship.fit/commit/4df832ae816fa18a4301437da02bca95c812d508), [`6f9ad6d`](https://github.com/EVEShipFit/eveship.fit/commit/6f9ad6da7c7c85f76f098d25818bc9c7b9be07af), [`1ae802c`](https://github.com/EVEShipFit/eveship.fit/commit/1ae802c6695613aabc60e6e70ab5d720acbc3ec8), [`114f043`](https://github.com/EVEShipFit/eveship.fit/commit/114f043ac89f032d5fc8be978686440e3b920301)]:
  - @eveshipfit/react-hooks@2.0.0

## 1.3.0

### Minor Changes

- Add `tooltipTitle` to `HistoryBar` ([#173](https://github.com/EVEShipFit/eveship.fit/pull/173))

- Show hitpoints above 100,000 in millions and above 100 million in billions ([#173](https://github.com/EVEShipFit/eveship.fit/pull/173))

- Show structures in the Hulls & Fits tab of the `ItemBrowser`, and sort hulls by meta as modules are ([#175](https://github.com/EVEShipFit/eveship.fit/pull/175))

- Show structures as EVE does: a taller `FittingWindow` with service slots, ammo hold and fighter bay, and Fighters and Fuel in `ShipStatistics` ([#173](https://github.com/EVEShipFit/eveship.fit/pull/173))

- Show what is wrong when hovering the fitting errors, warnings and missing skills of `FittingWindow` ([#171](https://github.com/EVEShipFit/eveship.fit/pull/171))

### Patch Changes

- Updated dependencies [[`a76a21d`](https://github.com/EVEShipFit/eveship.fit/commit/a76a21db5a51bec86a2aaf5b6f495fc2ff995aaa), [`bb8232c`](https://github.com/EVEShipFit/eveship.fit/commit/bb8232cc0823bb4b8abe4ac3c5c236c0be614f53)]:
  - @eveshipfit/react-hooks@1.4.0

## 1.2.0

### Minor Changes

- Click the cargo hold of `FittingWindow` to list what is in it, change how many, and remove it ([#161](https://github.com/EVEShipFit/eveship.fit/pull/161))

- Click the drone bay of `FittingWindow` to pick active drones, change how many, and remove them ([#162](https://github.com/EVEShipFit/eveship.fit/pull/162))

- Drop anything on the cargo hold of `FittingWindow`, and drones on its drone bay ([#164](https://github.com/EVEShipFit/eveship.fit/pull/164))

- Search in the Modules and Charges tabs of `ItemBrowser` groups results by root market group, and opens no groups, as EVE does ([#165](https://github.com/EVEShipFit/eveship.fit/pull/165))

### Patch Changes

- Match EVE's margins around the FittingWindow ([#159](https://github.com/EVEShipFit/eveship.fit/pull/159))

- Show "No Item" under a hull without fits in `ItemBrowser` ([#166](https://github.com/EVEShipFit/eveship.fit/pull/166))

- Show EVE's coloured empire logos in the Hulls & Fits tab of `ItemBrowser`, and the Ships icon for Non-Empire ([#169](https://github.com/EVEShipFit/eveship.fit/pull/169))

- Keep the groups of Hulls & Fits in `ItemBrowser` closed on search and Current Hull ([#167](https://github.com/EVEShipFit/eveship.fit/pull/167))

- `ItemBrowser` shows a folder for a market group without an icon of its own ([#168](https://github.com/EVEShipFit/eveship.fit/pull/168))

- Centre the resistance text vertically in every font ([#158](https://github.com/EVEShipFit/eveship.fit/pull/158))

- Show a tooltip on the CPU and power grid of `FittingWindow` ([#163](https://github.com/EVEShipFit/eveship.fit/pull/163))

- Fix `Tooltip` throwing when a closing popover gives it focus ([#161](https://github.com/EVEShipFit/eveship.fit/pull/161))
- Updated dependencies [[`4acc8e3`](https://github.com/EVEShipFit/eveship.fit/commit/4acc8e351d6592a7f7d32170ecac2507d07cb5d7), [`afc982f`](https://github.com/EVEShipFit/eveship.fit/commit/afc982fa78202950eb5c91fba7dd3e5f55b68c4d), [`aab4579`](https://github.com/EVEShipFit/eveship.fit/commit/aab45798762874183375a639b10a6ce0f83cad9a), [`a2bb26f`](https://github.com/EVEShipFit/eveship.fit/commit/a2bb26f5e73db35ed87255caf8b357f60ec8ec4b)]:
  - @eveshipfit/react-hooks@1.3.0

## 1.1.0

### Minor Changes

- Add `CapacitorRing`, which `CapacitorStats` shows next to its values, and let `Stat` leave out its icon space with `icon={null}` ([#145](https://github.com/EVEShipFit/eveship.fit/pull/145))

- Add the Charges tab to `ItemBrowser`; `FilterToggle` takes `typeId` ([#156](https://github.com/EVEShipFit/eveship.fit/pull/156))

- Add resistances and a repair rate picker to `DefenseStats`, and `ResistanceBar` ([#144](https://github.com/EVEShipFit/eveship.fit/pull/144))

- Drag and drop modules on `FittingWheel` ([#154](https://github.com/EVEShipFit/eveship.fit/pull/154))

- Drop a charge on a module of `FittingWheel` to load it ([#156](https://github.com/EVEShipFit/eveship.fit/pull/156))

- Hover a module on the `FittingWheel` to unfit it, remove its charge, or put it online or offline ([#139](https://github.com/EVEShipFit/eveship.fit/pull/139))

- The `FittingWheel` is as big as EVE's at the UI scale in `--esf-scale`, 100% by default, and draws module icons as big as EVE does ([#140](https://github.com/EVEShipFit/eveship.fit/pull/140))

- Click a module on the `FittingWheel` to switch it to its next state, or shift-click for the one before; `WheelSlot` takes an `onPress` to become a button ([#135](https://github.com/EVEShipFit/eveship.fit/pull/135))

- Add `FittingWheel`: the fitting wheel of the fit in the surrounding `EveShipFitProvider` ([#134](https://github.com/EVEShipFit/eveship.fit/pull/134))

- Add `FittingWindow`: EVE's fitting window around the `FittingWheel`; and `HistoryBar` ([#142](https://github.com/EVEShipFit/eveship.fit/pull/142))

- Add EVE's filters and Simulate Ship to the Hulls & Fits tab of `ItemBrowser`, and `FilterToggle`; `TreeLeaf` now puts `after` beside its row, not in it ([#149](https://github.com/EVEShipFit/eveship.fit/pull/149))

- Show browser-saved fits under their hull in `ItemBrowser`; `TreeGroup` takes `typeId`, `description` and `after` ([#151](https://github.com/EVEShipFit/eveship.fit/pull/151))

- Show empire logos in Hulls & Fits ([#152](https://github.com/EVEShipFit/eveship.fit/pull/152))

- Add `ItemBrowser`, EVE's browser left of the wheel with its Hulls & Fits tab, which `FittingWindow` slides out as `browser`, and size `TreeList` by EVE's UI scale ([#148](https://github.com/EVEShipFit/eveship.fit/pull/148))

- Preview a hovered module in `FittingWheel`; a double click fits it ([#153](https://github.com/EVEShipFit/eveship.fit/pull/153))

- Add the Modules tab to `ItemBrowser` ([#152](https://github.com/EVEShipFit/eveship.fit/pull/152))

- Add `ShipStatistics`, which the `FittingWindow` slides out with its Statistics button ([#143](https://github.com/EVEShipFit/eveship.fit/pull/143))

- The Skills filter of `ItemBrowser`'s Hulls & Fits tab keeps the hulls the character can fly ([#150](https://github.com/EVEShipFit/eveship.fit/pull/150))

- The statistics show EVE's tooltips of their attributes, which need a `TextsProvider`; add `TooltipText`, and `tooltip` to `Stat` ([#146](https://github.com/EVEShipFit/eveship.fit/pull/146))

- Add `Tooltip`: a label above an element while it is hovered or has keyboard focus, like EVE's ([#138](https://github.com/EVEShipFit/eveship.fit/pull/138))

### Patch Changes

- Colour only the free CPU and power grid in a preview ([#157](https://github.com/EVEShipFit/eveship.fit/pull/157))

- Colour CPU and power grid in a preview ([#155](https://github.com/EVEShipFit/eveship.fit/pull/155))
- Updated dependencies [[`4a93066`](https://github.com/EVEShipFit/eveship.fit/commit/4a9306648a5a5ca2ebf947cbb368100df6e61f2a), [`dbd8d25`](https://github.com/EVEShipFit/eveship.fit/commit/dbd8d25761ff437b9072e04d29418231c64f3dde), [`8393231`](https://github.com/EVEShipFit/eveship.fit/commit/83932314911a0e36bbdc6d4a0dc809435e558592), [`7d8f133`](https://github.com/EVEShipFit/eveship.fit/commit/7d8f1338fb392600ca329f23949efdf77d23c65f), [`9b3e8c2`](https://github.com/EVEShipFit/eveship.fit/commit/9b3e8c2277bc1d89ff85f75077f6de350ec25fc2), [`22074fe`](https://github.com/EVEShipFit/eveship.fit/commit/22074fe43ed39e5464d8c5bf0b6d75d6f39287e2), [`2645240`](https://github.com/EVEShipFit/eveship.fit/commit/2645240608d9e0620598bcfed1464c57cab7ef22), [`badc425`](https://github.com/EVEShipFit/eveship.fit/commit/badc4251364c358dc118df08a5faaf243e51d01d), [`2ffedb8`](https://github.com/EVEShipFit/eveship.fit/commit/2ffedb891ac8ecdf56bae567d34856692ac26da5), [`9efea15`](https://github.com/EVEShipFit/eveship.fit/commit/9efea15cfd282fd5ab8e3273ea4a7279c503b477)]:
  - @eveshipfit/react-hooks@1.2.0

## 1.0.0

### Major Changes

- Add ui-ingame: a dialog, a tree list and type icons in the in-game style ([#118](https://github.com/EVEShipFit/eveship.fit/pull/118))

### Minor Changes

- Add `Icon`: EVE's interface icons by name, from `@eveshipfit/images` ([#126](https://github.com/EVEShipFit/eveship.fit/pull/126))

- Draw `TypeIcon` from `@eveshipfit/images`, with its tech level or faction marker; it takes the images from the `ImagesProvider` of `@eveshipfit/react-hooks` ([#128](https://github.com/EVEShipFit/eveship.fit/pull/128))

- Add `Wheel`: the rings of EVE's fitting wheel and the scales of its gauges, from EVE's own textures, for its slots and gauges to sit on ([#120](https://github.com/EVEShipFit/eveship.fit/pull/120))

- Add `WheelGauge`: the CPU, powergrid and calibration a fit uses, as arcs on the fitting wheel ([#124](https://github.com/EVEShipFit/eveship.fit/pull/124))

- Add `WheelHardpoints`: the turret and launcher hardpoints on the fitting wheel, used and free ([#123](https://github.com/EVEShipFit/eveship.fit/pull/123))

- Add `WheelHull`: the ship's render behind the fitting wheel ([#125](https://github.com/EVEShipFit/eveship.fit/pull/125))

- Add `slotAngle` and `rackSize` to place each rack's slots on the fitting wheel, and `WheelRackMarker` for the squares in front of the racks ([#122](https://github.com/EVEShipFit/eveship.fit/pull/122))

- Add `WheelSlot`: one slot on the fitting wheel, empty or with a module and its state ([#121](https://github.com/EVEShipFit/eveship.fit/pull/121))

### Patch Changes

- Updated dependencies [[`75c2d62`](https://github.com/EVEShipFit/eveship.fit/commit/75c2d62285cba3435cd89137fb4c449dbdcebb46)]:
  - @eveshipfit/react-hooks@1.1.0

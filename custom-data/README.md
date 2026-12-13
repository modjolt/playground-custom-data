# tensorflow/playground: Load your own points from a CSV or JSON file and train TensorFlow Playground on them

_In the author's words:_ Load your own data (tensorflow/playground issue #119 'Feature request: Custom data', with duplicates #20 'Allow user to choose or use their own training and testing data' and #111 'Upload of data': 'would be superb if a user could upload data with the same structure as used in the examples'): a 'Your data' tile in the Data column opens a CSV or JSON file of points (x, y, label); the points are shown exactly in the data view, split into training and test data with the existing ratio slider, and the network trains on them, for classification (labels -1/1 or 0/1) and regression. Built-in datasets, default training and the shared-URL state behave exactly as before.

## What it does

**Benefit:** in TensorFlow Playground, train the network on **your own 2-D points** instead of only the four built-in datasets. Click **Load your data** in the Data column (or the **+** tile), pick a CSV or JSON file, and your points appear in the data view; press play and the network learns them.

- **File format.** CSV: one point per line, `x, y, label` (comma, semicolon, tab or spaces; an optional header line; if the header names columns `x`, `y` and `label` they can be in any order, otherwise the first three columns are used; lines starting with `#` are skipped). JSON: an array of `{"x": .., "y": .., "label": ..}` objects or `[x, y, label]` arrays. 10 to 2000 points.
- **Classification** (the default problem type): a file with two label values (for example `-1`/`1`, `0`/`1`, `1`/`2`) shows the lower one orange and the higher one blue; with more values, positive is blue and the rest orange. **Regression:** the label is the value to learn, coloured on the usual orange-to-blue scale; values beyond -1..1 are divided by the largest one.
- Points that fit the -6..6 view are drawn **exactly where they are**. If any point is outside it, all points are moved and scaled by the same amount on both axes, so the shape of your data is kept; the message under the button says so.
- Your points are split into training and test data with the existing **Ratio of training to test data** slider; **Regenerate** reshuffles the split; *Show test data*, the features, layers, activation, learning rate and so on all work as usual. Noise does not apply to your data.
- With your data selected, a last batch smaller than **Batch size** is also learned from in each epoch, so a small file (say 6 training points with batch size 10) still trains. Built-in datasets train exactly as before.
- A file that can't be used is refused with a message naming the line (for example `Line 5: expected numbers x, y and label, got "0.4,two,0".`); the data you had stays.
- The last loaded file is kept in this browser (localStorage) and comes back after a reload. A shared link that asks for "Your data" opens the default dataset for someone who has none loaded.
- Built-in datasets, the page, the default training and the URL state are unchanged (checked against stock with a fixed seed).

Answers [tensorflow/playground#119 "Feature request: Custom data"](https://github.com/tensorflow/playground/issues/119), with its duplicates [#20 "Allow user to choose or use their own training and testing data"](https://github.com/tensorflow/playground/issues/20) and [#111 "Upload of data"](https://github.com/tensorflow/playground/issues/111).

![Two made-up half-moons loaded from a CSV file: exactly those 120 points in the data view](images/loaded.png)

![After 400 epochs the network separates the loaded points](images/trained.png)

![A file with a typo is refused with the line number; the loaded data stays](images/typo.png)

- **Verified on:** TensorFlow Playground `master` at commit **`02469bd37517`** (2022-06-06, the latest commit; the project has no release tags), macOS (darwin-arm64), **Node 22.22.1**. This changes your own copy of the Playground (the one you build and serve from the repository), not playground.tensorflow.org.

**Checks** (headless Chrome against the built app, offline: web fonts and analytics are refused):

- `data-loaded` (proof, fails without the mod: the stock Data column has no control to load data): clicks the visible **Load your data** button, which must open the browser's file chooser, and picks `points.csv` (20 points, labels -1/1). The data view then shows exactly those 20 points (read back from the drawn circles through the view's own axis ticks, within 0.06 units, in the label's colour), 10 training and 10 test at the 50% ratio, epoch back at 0. Playing 300 epochs (learning rate 0.3) at least halves the training loss and the decision boundary puts at most one of the 20 points on the wrong side. `broken.csv` (text on line 4) is refused with a visible message naming line 4 and the points stay. After a reload the 20 points are still shown. `wide.csv` (semicolons, a header with other names, 0/1 labels, values up to 100) is drawn inside the view with the same scale on both axes and every point where that scaling puts it. In regression, `measurements.json` (12 points, values -0.9..0.95) is drawn in each value's colour and 20 steps lower the loss.
- `stock-unchanged` (guard): with a fixed seed, for the default settings and every built-in dataset (circle, XOR, Gaussian, spiral with ReLU and 3 layers, plane, multi-Gaussian; with and without test data), plus switching dataset and Regenerate: the URL state, the header, the top controls, the Features, hidden-layer and Output columns, the article, the Data column's stock parts and the six built-in tiles (markup and pixels), the loss values, the epoch counter, every decision-boundary canvas and the drawn points after 0, 1 and 10 steps equal stock (`checks/stock-baseline.json`, recorded from stock with `data.mjs record`; recorded twice, byte-identical).
- The app's own tests: the Playground has no test suite; `modjolt test` ran the TypeScript type check (`tsc --noEmit`), which passes on the untouched commit and with the mod.

**Limits**

- 2-D points only (x, y), one label or value each; 10 to 2000 points. No click-to-draw points (see PR #125 below).
- Your data is kept only in this browser; a shared link does not carry it.
- Noise does not apply to your data. The small dataset thumbnails are drawn upside down compared with the data view, as the built-in ones already are in stock (issue #76).
- Classification uses the Playground's usual output (tanh with squared error), so classes must be two.
- The checks need Chrome or Chromium: set `CHROME` to its path.

## Get this feature

_No link to this mod has been added yet, so there is no request to paste. Its author adds one when they publish it (`modjolt export custom-data --url <its GitHub address, pinned to a commit>`)._

## What changes

- `index.html`
- `src/dataset.ts`
- `src/playground.ts`
- `src/state.ts`
- `styles.css`

## Compatibility and verification

| Field | Value |
|---|---|
| Upstream source | https://github.com/tensorflow/playground.git |
| Base / mod version | master at `02469bd37517` (no release tags) / mod `2928ab2716f3` |
| Last tested | VERIFIED on master `02469bd37517` · darwin-arm64 · Node 22.22.1 · 2026-12-12 |
| Behavioral checks | `data-loaded` (fail without the mod, pass with it); guards: `stock-unchanged` (must not change) |
| Application regression coverage | The Playground has no test suite. `modjolt test` run by the author on 2026-12-12 with the TypeScript type check (`tsc --noEmit`): passes on the untouched commit and with the mod |
| Runtime | `modjolt use --link` gives you a command that runs the last verified copy |
| Permissions and trust | Someone else's code. Nothing of it runs before your own approval. Its checks, dependency install and build then run in the macOS sandbox: your home folder, other projects and drives closed, writes only inside the app copy, no network (the dependency download alone reaches package registries, with no install scripts). The app then runs with your own rights |
| Dependencies | none |

Author-reported evidence; your agent runs every check again on your copy before the mod is used. A passing check proves the behaviour it tests, not that the code is safe or bug-free. This is not a security certification.

## Make it yours

```text
Extend this mod with my idea: <your idea>. Keep custom-data as a pinned parent, verify my new behavior independently and prepare my extension for sharing without publishing it yet.
```

## Update or remove

Ask your agent to update tensorflow/playground or remove this mod. An update carries the mod to the new release and checks it again; if it cannot be made green, your copy stays as it was. `modjolt undo` goes back one step. This covers the app's code only; data the app stored while the mod ran stays.

## Credits and license

- TensorFlow Playground is made by Google (the Big Picture and Brain teams) and its contributors (Apache-2.0, "Copyright 2016 Google Inc."). The request is #119 by datdinhquoc (2019, 13 thumbs-up), with #20 by xianxianzhang (2016, 7) and #111 by phildonaldson1968 (2019, 4).
- Prior work on the same request: [tensorflow/playground#125](https://github.com/tensorflow/playground/pull/125) by avnerkhan (open since 2020, no review) lets you click on the data view to add points; it is a different way in (drawing instead of a file) and could sit next to this mod. [#133](https://github.com/tensorflow/playground/pull/133) by quebin31 (a custom data loader draft) was closed unmerged. [#255](https://github.com/tensorflow/playground/pull/255) (open) lists custom CSV/JSON import as out of its scope. This mod is written from scratch and shares no code with them.
- Upstream: [tensorflow/playground](https://github.com/tensorflow/playground.git), Apache-2.0; its licence: [UPSTREAM-LICENSE](UPSTREAM-LICENSE). The repository has no NOTICE file; the source files carry "Copyright 2016 Google Inc." headers, which the patch keeps. The code change is a modification of tensorflow/playground and is shared under its licence.
- This mod: ModJolt
- Independent mod, not endorsed by the tensorflow/playground project or Google. Made with ModJolt (this line may be removed; licence notices stay).

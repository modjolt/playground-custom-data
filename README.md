# TensorFlow Playground: load your own data

<!-- modjolt:generated start -->
<img src="images/modjolt-mark.png" alt="ModJolt" width="160">

**Official [ModJolt](https://github.com/modjolt/modjolt) mod.** ModJolt: you describe the feature you want in an app, Claude Code builds it, and ModJolt keeps it working when the app updates. Not endorsed by Google or the TensorFlow project.

![TensorFlow Playground trained on 120 points loaded from a CSV file: the data column shows a Load your data button and the file name, and the output shows the learned boundary](images/trained.png)

**[Open it in your browser](https://github.com/modjolt/playground-custom-data/releases/latest/download/playground-custom-data.html)**: one HTML file (0.5 MB). Save it, open it, and your data stays on your computer.

In [TensorFlow Playground](https://github.com/tensorflow/playground) (master at **02469bd**; the repo has no releases), a "Load your data" button trains the network on your own points from a CSV or JSON file.

**Asked for in** [playground #119](https://github.com/tensorflow/playground/issues/119) ([our answer](https://github.com/tensorflow/playground/issues/119#issuecomment-7667970632)).

## Install

**Runs on macOS.** Its checks need a browser, so they do not run on a Mac: ModJolt adds the mod and marks it NOT CHECKED ON THIS MAC. It also runs on Linux. Checked on Debian, in a virtual machine.

**1.** Once, in Claude Code:

```text
/plugin install modjolt --marketplace modjolt/modjolt
```

**2.** Paste:

```text
Give me tensorflow/playground with this exact mod: https://github.com/modjolt/playground-custom-data/tree/67bd4eb6b8a4032982c32aa55485b8c3f51789d3/custom-data and nothing else. Use ModJolt from its Claude Code plugin; if ModJolt is not installed, stop and ask me to run /plugin install modjolt --marketplace modjolt/modjolt first. Use a fresh copy of the playground version the mod names. Show me what the mod changes and stop for my own approval before any third-party code runs. Then open the working app.
```

Nothing from the mod runs until you approve it in your own terminal. The link is pinned to commit `67bd4eb6b8a4032982c32aa55485b8c3f51789d3`.

## What it does and does not do

A Load your data button in the Data column reads a CSV or JSON file of x, y, label points (classification or regression), scales it to fit the view with the same scale on both axes, splits it by the training ratio and keeps it across reloads. A broken file is refused with the line number and the loaded data stays. With fewer training points than the batch size, custom data still trains (stock never updates weights then); built-in datasets train exactly as before. Checked offline in headless Chrome: the 20 points in a test file appear exactly where and in the colours expected, training halves the loss, errors show, and regression works; a guard with a fixed seed keeps the built-in datasets, losses, canvases and the rest of the page identical to stock. The app has no test suite; tsc passes. It answers [playground#119](https://github.com/tensorflow/playground/issues/119) (also #20 and #111).

**Create.** Ask Claude to extend this mod and keep these checks. That stays on your machine until you share it.

**Share.** A mod you publish is a community mod under your name. It is not an official ModJolt mod.

## Checks and the tested code

| | Application runtime | Check record |
|---|---|---|
| macOS | Native. Installed, built and the feature tried on a Mac, 2026-12-15, with ModJolt 0.4.0-rc.6. | Its checks need a browser and do not run on a Mac when you add the mod. See Linux. |
| Linux | The app runs on Linux. | Debian 13 virtual machine. Code: TensorFlow Playground 02469bd, mod tree `67bd4eb6b8a4032982c32aa55485b8c3f51789d3`. Evidence: `custom-data/images/trained.png` in that tree. Checks: `data-loaded` and `stock-unchanged`. |

Checked with Node.js 22. Builds the app before its checks.

## Licence

Independent mod, not endorsed by Google or the TensorFlow project; the code change follows TensorFlow Playground's Apache-2.0 licence ([UPSTREAM-LICENSE](custom-data/UPSTREAM-LICENSE)); this repository's own files (checks, docs) are MIT ([LICENSE](LICENSE)).

Made with [ModJolt](https://github.com/modjolt/modjolt). Make the feature. Keep the change. Share the feature, not the fork.
<!-- modjolt:generated end -->

# TensorFlow Playground: load your own data

> **Official ModJolt catalog mod.**

In [TensorFlow Playground](https://github.com/tensorflow/playground) (master at **02469bd**; the repo has no releases), a "Load your data" button trains the network on your own points from a CSV or JSON file.

![TensorFlow Playground trained on 120 points loaded from a CSV file: the data column shows a Load your data button and the file name, and the output shows the learned boundary](images/trained.png)

## Try this mod

**Where it works** (ModJolt 0.4.0-rc.3, adding this mod as someone else's code):

| System | This mod | How we know |
|---|---|---|
| macOS (Apple silicon) | Supported, in ModJolt's Linux VM (opt-in) | Its checks drive a browser, which a Mac never starts for someone else's code. With ModJolt's Linux VM (install Lima with `brew install lima`, then run `modjolt vm setup` once: about 0.4 GB, about 3.5 minutes) the import verifies it there, after your approval on the Mac, and labels it VERIFIED (Linux VM on this Mac); verified this way by the maintainers on 2026-12-13. Without the VM the import stops after your approval. |
| Linux | Verified | In a Debian 13 virtual machine by the maintainers: not on real hardware, not in a desktop session. |

Build notes: Node.js 22. Builds the app before its checks.

Paste this into Claude Code on your Mac (after `brew install lima` and `modjolt vm setup`) or on Linux:

```text
Give me tensorflow/playground with this exact mod: https://github.com/modjolt/playground-custom-data/tree/67bd4eb6b8a4032982c32aa55485b8c3f51789d3/custom-data and nothing else. If ModJolt is not installed, get it only from its official release https://github.com/modjolt/modjolt/releases/tag/v0.4.0-rc.3 and, before installing, verify the release and asset attestations with gh and check that the archive's SHA-256 is 0157dd5af28eb511f6777d3ef3fb35b0e6e86d9928a8ddb3c059999b18410053. Use a fresh copy of the TensorFlow Playground version the mod names. Show me what the mods change and stop for my own approval before any third-party code runs. Then open the working app. Stop if any verification fails.
```

This link is pinned to one exact version (commit `67bd4eb6b8a4032982c32aa55485b8c3f51789d3`); this page can change, the pinned files can't.

**Before you paste it:**
- Check that the ModJolt link in it really is `github.com/modjolt/modjolt`. An attestation shows the file came from that release; it doesn't make the code safe.
- It needs Claude Code on macOS (Apple silicon) or Linux ([see PLATFORMS](https://github.com/modjolt/modjolt/blob/main/docs/PLATFORMS.md)), Node.js 22, git, the GitHub CLI (`gh`) signed in to any GitHub account (to verify the release), on Linux also bubblewrap and Chromium from the distribution (not a snap), on a Mac Lima for its Linux VM, and a few GB free ([full list](https://github.com/modjolt/modjolt/blob/main/docs/QUICKSTART.md)).
- Use a test setup: the customised app runs with your own rights, and undo restores code, not data.

**What it does and doesn't do:** A Load your data button in the Data column reads a CSV or JSON file of x, y, label points (classification or regression), scales it to fit the view with the same scale on both axes, splits it by the training ratio and keeps it across reloads. A broken file is refused with the line number and the loaded data stays. With fewer training points than the batch size, custom data still trains (stock never updates weights then); built-in datasets train exactly as before. Checked offline in headless Chrome: the 20 points in a test file appear exactly where and in the colours expected, training halves the loss, errors show, and regression works; a guard with a fixed seed keeps the built-in datasets, losses, canvases and the rest of the page identical to stock. The app has no test suite; tsc passes. It answers [playground#119](https://github.com/tensorflow/playground/issues/119) (also #20 and #111).

**[What it changes, its checks and evidence →](custom-data/README.md)** · **Did it work for you? [Tell us](https://github.com/modjolt/modjolt/issues/new?template=it-worked.yml&title=Worked%3A%20modjolt/playground-custom-data%20on%20%3Csystem%3E)** (two minutes, optional) · Problems with this mod: open an issue here (no tokens, private URLs or credentials). ModJolt itself: [its repository](https://github.com/modjolt/modjolt).

Made with [ModJolt](https://github.com/modjolt/modjolt): *Don't rebuild it. Make it yours.* Independent mod, not endorsed by Google or the TensorFlow project; the code change follows TensorFlow Playground's Apache-2.0 licence ([UPSTREAM-LICENSE](custom-data/UPSTREAM-LICENSE)); this repository's own files (checks, docs) are MIT ([LICENSE](LICENSE)).

---

**This is a ModJolt mod:** one feature for your own copy of TensorFlow Playground, with the checks that show it works and the exact version it was built on. [ModJolt](https://github.com/modjolt/modjolt) brings game-style modding to the open-source apps you use every day, powered by AI: create features, install and combine other people's mods, share your own, and keep them working as the app evolves.

**[More mods in the catalog →](https://github.com/modjolt/modjolt#the-catalog)** · **[Make your own →](https://github.com/modjolt/modjolt#what-would-you-change)** · *Make the feature. Keep the change.*

// Checks for "load your own data" in TensorFlow Playground, on the built app in headless Chrome, offline.
//
//   node data.mjs custom     a person can load their own points from a file, through a control in the
//                            Data column: exactly those points are drawn in the data view (position and
//                            colour), the network trains on them, a broken file is refused with a
//                            message, and the data is still there after a reload                (proof)
//   node data.mjs unchanged  with a fixed seed, the stock page (all columns but the dataset tiles, the
//                            built-in dataset tiles, the shared-URL state) and default training on every
//                            built-in dataset (loss, iterations, decision boundary pixels, data points
//                            after 0, 1 and 10 steps, after switching dataset and after Regenerate) are
//                            identical to stock (stock-baseline.json)                         (guard)
//   node data.mjs record     writes stock-baseline.json (run on stock only)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { needBuild, serve, startChrome, fail, cleanup, sleep } from "./lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, "fixtures");
const BASELINE = path.join(HERE, "stock-baseline.json");
const mode = process.argv[2];
if (!["custom", "unchanged", "record"].includes(mode)) {
  console.error("usage: node data.mjs custom|unchanged|record");
  process.exit(2);
}
needBuild();
setTimeout(() => fail("timed out"), 500_000);

const origin = await serve();
const b = await startChrome({ origin });
const { evaluate, waitFor, clickEl, navigate, send } = b;

// ---- what a person sees in the data view (the big output heatmap) ---------------------------
// Reads the drawn points back into data coordinates using the view's own axis ticks, and their colour.
const POINTS = `(() => {
  const ticks = (sel, i) => [...document.querySelectorAll(sel + " g.tick")].map((t) => ({
    px: +(/translate\\(([-\\d.e]+),([-\\d.e]+)\\)/.exec(t.getAttribute("transform")) || [])[i],
    v: +t.textContent.replace("\\u2212", "-") }));
  const fit = (ts) => { const a = ts[0], z = ts[ts.length - 1]; const k = (z.v - a.v) / (z.px - a.px); return (px) => a.v + (px - a.px) * k; };
  const fx = fit(ticks("#heatmap g.x.axis", 1)), fy = fit(ticks("#heatmap g.y.axis", 2));
  const read = (sel) => [...document.querySelectorAll(sel)].map((c) => {
    const s = getComputedStyle(c); const m = /rgb\\((\\d+), (\\d+), (\\d+)\\)/.exec(s.fill) || [];
    return { x: fx(+c.getAttribute("cx")), y: fy(+c.getAttribute("cy")), rgb: [+m[1], +m[2], +m[3]],
      shown: s.display !== "none" && s.visibility !== "hidden" && c.getBoundingClientRect().width > 0 };
  });
  return { train: read("#heatmap g.train circle"), test: read("#heatmap g.test circle") };
})()`;
const readPoints = () => evaluate(POINTS);
const text = (sel) => evaluate(`(document.querySelector(${JSON.stringify(sel)}) || {}).textContent`);

// The heatmap's colour scale (heatmap.ts): 31 shades between orange, grey and blue.
const STOPS = [[245, 147, 34], [232, 234, 235], [8, 119, 189]];
const shade = (v) => {
  const i = Math.max(0, Math.min(30, Math.floor(((v + 1) / 2) * 31)));
  const a = i / 30; const [s, e, t] = a <= 0.5 ? [STOPS[0], STOPS[1], a / 0.5] : [STOPS[1], STOPS[2], (a - 0.5) / 0.5];
  return s.map((c, k) => Math.round(c + (e[k] - c) * t));
};
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

function parseCsv(file) {
  return fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"))
    .slice(1).map((l) => l.split(/[;,]/).map(Number));
}

// Every expected point is drawn exactly once, where it belongs and in its colour; nothing else is drawn.
function samePoints(shown, expected, what, tol = 0.06) {
  const all = [...shown.train, ...shown.test];
  if (all.length !== expected.length) fail(`${what}: the data view shows ${all.length} points (${shown.train.length} training, ${shown.test.length} test), expected the ${expected.length} points of the file`);
  const left = [...all];
  for (const e of expected) {
    const i = left.findIndex((p) => Math.abs(p.x - e.x) <= tol && Math.abs(p.y - e.y) <= tol);
    if (i < 0) fail(`${what}: no point drawn at (${e.x}, ${e.y}); drawn: ${all.map((p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`).join(" ")}`);
    const p = left.splice(i, 1)[0];
    if (!p.shown) fail(`${what}: the point at (${e.x}, ${e.y}) is not visible`);
    if (!near(p.rgb, e.rgb, 2)) fail(`${what}: the point at (${e.x}, ${e.y}) is rgb(${p.rgb}), expected rgb(${e.rgb}) for label ${e.label}`);
  }
}

// The control a person uses: something in the Data column that says it loads/uploads your data.
const LOAD_CONTROL = `(() => {
  const col = document.querySelector(".column.data"); if (!col) return null;
  const cands = [...col.querySelectorAll("button, label, a, [role=button], [title]")].filter((el) => {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const words = ((el.textContent || "") + " " + (el.getAttribute("title") || "") + " " + (el.getAttribute("aria-label") || "")).replace(/\\s+/g, " ");
    return /\\b(load|upload|open|import)\\b[^.]*\\bdata\\b|\\byour (own )?data\\b/i.test(words);
  });
  return cands.find((el) => /^(BUTTON|LABEL|A)$/.test(el.tagName) || el.getAttribute("role") === "button") || null;
})()`;

// Clicking the control must open the browser's file chooser; the check then picks the file in it.
let chooser = null;
b.on("Page.fileChooserOpened", (p) => { if (chooser) { const c = chooser; chooser = null; c(p); } });
async function loadFile(file, what) {
  await send("Page.setInterceptFileChooserDialog", { enabled: true });
  const got = new Promise((resolve) => { chooser = resolve; });
  const has = await evaluate(`!!${LOAD_CONTROL}`);
  if (!has) fail(`${what}: the Data column has no control to load your own data (no visible button or link that says it loads/uploads data)`);
  await clickEl(LOAD_CONTROL, "the control that loads your own data");
  const ev = await Promise.race([got, sleep(10_000).then(() => null)]);
  if (!ev) fail(`${what}: clicking the control that loads your own data did not open a file chooser`);
  await send("DOM.setFileInputFiles", { files: [file], backendNodeId: ev.backendNodeId });
  await sleep(500);
}

async function proof() {
  await navigate(`${origin}/index.html#showTestData=true&learningRate=0.3&seed=0.42000`);

  // 1. a classification file: 20 points, labels -1 / 1
  const pts = parseCsv(path.join(FIX, "points.csv")).map(([x, y, l]) => ({ x, y, label: l, rgb: shade(l) }));
  const before = await readPoints();
  await loadFile(path.join(FIX, "points.csv"), "points.csv");
  await waitFor(`(() => { const n = document.querySelectorAll("#heatmap g.train circle, #heatmap g.test circle").length; return n === ${pts.length}; })()`, "the 20 points of points.csv in the data view", 15_000);
  const shown = await readPoints();
  samePoints(shown, pts, "points.csv");
  if (shown.train.length !== 10 || shown.test.length !== 10) fail(`points.csv: expected the 50% training ratio to give 10 training and 10 test points, got ${shown.train.length} and ${shown.test.length}`);
  if (JSON.stringify(before) === JSON.stringify(shown)) fail("points.csv: the data view did not change");
  const iter0 = (await text("#iter-number")).trim();
  if (iter0 !== "000,000") fail(`after loading, the network should start over (iteration 000,000), shows ${iter0}`);

  // 2. train on it: loss goes down and the decision boundary separates the loaded points
  const loss0 = +(await text("#loss-train"));
  await clickEl(`document.querySelector("#play-pause-button")`, "the play button");
  await waitFor(`+document.querySelector("#iter-number").textContent.replace(/,/g, "") >= 300`, "300 training epochs", 120_000);
  await clickEl(`document.querySelector("#play-pause-button")`, "the pause button");
  await sleep(300);
  const loss1 = +(await text("#loss-train"));
  const lossTest1 = +(await text("#loss-test"));
  if (!(loss1 < loss0 * 0.5)) fail(`training on the loaded points did not lower the training loss enough: ${loss0} -> ${loss1}`);
  if (!Number.isFinite(lossTest1)) fail(`test loss is not a number: ${lossTest1}`);
  const wrong = await evaluate(`(() => {
    const cv = document.querySelector("#heatmap canvas"); const ctx = cv.getContext("2d");
    const pts = ${JSON.stringify(pts)}; const bad = [];
    for (const p of pts) {
      const i = Math.round((p.x + 6) * (cv.width - 1) / 12), j = Math.round((6 - p.y) * (cv.height - 1) / 12);
      const [r, g, b] = ctx.getImageData(i, j, 1, 1).data; const sign = b > r ? 1 : -1;
      if (sign !== p.label) bad.push("(" + p.x + ", " + p.y + ")");
    }
    return bad;
  })()`);
  if (wrong.length > 1) fail(`after 300 epochs the decision boundary still puts ${wrong.length} loaded points on the wrong side: ${wrong.join(" ")}`);
  const after = await readPoints();
  samePoints(after, pts, "points.csv after training");

  // 3. a broken file is refused with a message that names the line; the loaded data stays
  await loadFile(path.join(FIX, "broken.csv"), "broken.csv");
  await waitFor(`/line 4/i.test(document.querySelector(".column.data").innerText)`, "a message naming line 4 of broken.csv", 10_000);
  const msgVisible = await evaluate(`(() => { const col = document.querySelector(".column.data");
    const w = document.createTreeWalker(col, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) if (/line 4/i.test(n.textContent)) { const r = n.parentElement.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
    return false; })()`);
  if (!msgVisible) fail("broken.csv: the message about line 4 is not visible");
  samePoints(await readPoints(), pts, "points.csv after trying broken.csv");

  // 4. reload: the loaded data is still there
  await send("Page.reload", { ignoreCache: true });
  await sleep(500);
  await waitFor(`document.readyState === "complete" && document.querySelectorAll("#heatmap g.train circle, #heatmap g.test circle").length === ${pts.length}`, "the loaded points after a reload", 20_000);
  samePoints(await readPoints(), pts, "points.csv after a reload");

  // 5. data outside the view (0/1 labels, semicolons, header with other names) is scaled to fit, same factor on both axes
  await loadFile(path.join(FIX, "wide.csv"), "wide.csv");
  const raw = parseCsv(path.join(FIX, "wide.csv"));
  await waitFor(`document.querySelectorAll("#heatmap g.train circle, #heatmap g.test circle").length === ${raw.length}`, "the 10 points of wide.csv", 15_000);
  const w = await readPoints();
  const wall = [...w.train, ...w.test];
  if (wall.some((p) => !p.shown || Math.abs(p.x) > 6 || Math.abs(p.y) > 6)) fail("wide.csv: not every point is inside the view");
  // fit shown = (raw - c) * k from the extremes, then every point must follow it
  const kx = (Math.max(...wall.map((p) => p.x)) - Math.min(...wall.map((p) => p.x))) / (Math.max(...raw.map((r) => r[0])) - Math.min(...raw.map((r) => r[0])));
  const ky = (Math.max(...wall.map((p) => p.y)) - Math.min(...wall.map((p) => p.y))) / (Math.max(...raw.map((r) => r[1])) - Math.min(...raw.map((r) => r[1])));
  if (Math.abs(kx - ky) > 0.01 * kx) fail(`wide.csv: x and y are scaled differently (${kx} vs ${ky}); the shape of the data would change`);
  const cx = Math.min(...raw.map((r) => r[0])) - Math.min(...wall.map((p) => p.x)) / kx;
  const cy = Math.min(...raw.map((r) => r[1])) - Math.min(...wall.map((p) => p.y)) / kx;
  samePoints(w, raw.map(([x, y, l]) => ({ x: (x - cx) * kx, y: (y - cy) * kx, label: l ? 1 : -1, rgb: shade(l ? 1 : -1) })), "wide.csv (scaled)");

  // 6. regression: a JSON file with values; each point drawn in the colour of its value
  await clickEl(`document.querySelector("#problem")`, "the problem type menu");
  await evaluate(`(() => { const s = document.querySelector("#problem"); s.value = "regression"; s.dispatchEvent(new Event("change")); })()`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor(`location.hash.includes("problem=regression")`, "regression mode");
  const meas = JSON.parse(fs.readFileSync(path.join(FIX, "measurements.json"), "utf8")).map((p) => ({ ...p, rgb: shade(p.label) }));
  await loadFile(path.join(FIX, "measurements.json"), "measurements.json");
  await waitFor(`document.querySelectorAll("#heatmap g.train circle, #heatmap g.test circle").length === ${meas.length}`, "the 12 points of measurements.json", 15_000);
  samePoints(await readPoints(), meas, "measurements.json (regression)");
  const r0 = +(await text("#loss-train"));
  for (let i = 0; i < 20; i++) await clickEl(`document.querySelector("#next-step-button")`, "the step button");
  await sleep(300);
  const r1 = +(await text("#loss-train"));
  if ((await text("#iter-number")).trim() !== "000,020") fail(`20 steps should show iteration 000,020, shows ${await text("#iter-number")}`);
  if (!(r1 < r0)) fail(`regression training on measurements.json did not lower the loss: ${r0} -> ${r1}`);
  if (b.pageErrors.length) fail(`the page threw: ${b.pageErrors.join(" / ")}`);
  console.log(`ok: points.csv shown exactly (10 training + 10 test), loss ${loss0} -> ${loss1} in 300 epochs, boundary separates them; broken.csv refused with a line-4 message; kept after reload; wide.csv scaled uniformly; measurements.json (regression) shown in value colours, loss ${r0} -> ${r1} in 20 steps`);
}

// ---- guard ---------------------------------------------------------------------------------
const STOCK_TILES = ["circle", "xor", "gauss", "spiral"].map((d) => `canvas[data-dataset=${d}]`)
  .concat(["reg-plane", "reg-gauss"].map((d) => `canvas[data-regDataset=${d}]`));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const snapshot = async (withDom) => {
  const s = await evaluate(`(() => {
    const o = location.origin; const n = (h) => h.split(o).join("ORIGIN");
    const r = { hash: location.hash, iter: document.querySelector("#iter-number").textContent,
      lossTrain: document.querySelector("#loss-train").textContent, lossTest: document.querySelector("#loss-test").textContent,
      points: n(document.querySelector("#heatmap svg").outerHTML),
      canvases: [...document.querySelectorAll("#heatmap canvas, #network canvas")].map((c) => c.toDataURL()) };
    if (${withDom}) {
      r.title = document.title;
      r.dom = {};
      for (const sel of ["header", "#top-controls", "#main-part > .column.features", "#main-part > .column.hidden-layers",
                         "#main-part > .column.output", ".more", "#article-text", "footer"]) {
        const el = document.querySelector(sel); r.dom[sel] = el ? n(el.outerHTML) : null;
      }
      const data = document.querySelector(".column.data");
      r.dom.dataHeading = data.querySelector("h4").outerHTML;
      r.dom.datasetQuestion = data.querySelector(".ui-dataset > p").outerHTML;
      for (const sel of [".ui-percTrainData", ".ui-noise", ".ui-batchSize", "#data-regen-button"]) r.dom[sel] = data.querySelector(sel).outerHTML;
      r.tiles = ${JSON.stringify(STOCK_TILES)}.map((sel) => { const c = document.querySelector(sel); return [c.parentElement.outerHTML, c.parentElement.style.display, c.toDataURL()]; });
    }
    return r;
  })()`);
  s.canvases = s.canvases.map(sha);
  if (s.tiles) s.tiles = s.tiles.map(([h, d, img]) => [h, d, sha(img)]);
  s.points = sha(s.points);
  // regions are stored as hashes of their outerHTML (the full text would make the baseline ~850 KB)
  if (s.dom) for (const k of Object.keys(s.dom)) s.dom[k] = s.dom[k] == null ? null : sha(s.dom[k]);
  if (s.tiles) s.tiles = s.tiles.map(([h, d, img]) => [sha(h), d, img]);
  return s;
};
const steps = async (n) => { for (let i = 0; i < n; i++) await clickEl(`document.querySelector("#next-step-button")`, "the step button"); await sleep(200); };

async function stockRun() {
  const out = {};
  const cases = [
    ["default", "seed=0.12345"],
    ["circle", "dataset=circle&seed=0.12345"],
    ["xor", "dataset=xor&seed=0.12345"],
    ["gauss", "dataset=gauss&seed=0.12345&showTestData=true"],
    ["spiral", "dataset=spiral&seed=0.12345&activation=relu&networkShape=6,4,2"],
    ["reg-plane", "problem=regression&regDataset=reg-plane&seed=0.12345"],
    ["reg-gauss", "problem=regression&regDataset=reg-gauss&seed=0.12345&showTestData=true"],
  ];
  for (const [name, hash] of cases) {
    // "default": every setting as stock starts, only the seed fixed (without one the app picks a random seed)
    await navigate(`${origin}/index.html#${hash}`);
    const s0 = await snapshot(true);
    const r = { start: s0 };
    await steps(1); r.step1 = await snapshot(false);
    await steps(9); r.step10 = await snapshot(false);
    out[name] = r;
  }
  // switching to another built-in dataset, then Regenerate, then training
  await navigate(`${origin}/index.html#dataset=circle&seed=0.12345`);
  await clickEl(`document.querySelector("canvas[data-dataset=xor]")`, "the XOR tile");
  await sleep(300);
  const sw = { switched: await snapshot(true) };
  await clickEl(`document.querySelector("#data-regen-button")`, "Regenerate");
  await sleep(300);
  sw.regenerated = await snapshot(false);
  await steps(5); sw.step5 = await snapshot(false);
  out.switch = sw;
  return out;
}

if (mode === "custom") await proof();
else if (mode === "record") {
  const r = await stockRun();
  fs.writeFileSync(BASELINE, JSON.stringify(r, null, 1) + "\n");
  console.log(`recorded ${Object.keys(r).length} cases to stock-baseline.json`);
} else {
  if (!fs.existsSync(BASELINE)) fail("no stock-baseline.json");
  const want = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
  const got = JSON.parse(JSON.stringify(await stockRun()));
  const diffs = [];
  const cmp = (a, b, p) => {
    if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
      if (a !== b) diffs.push(`${p}: stock ${JSON.stringify(a)?.slice(0, 200)} / now ${JSON.stringify(b)?.slice(0, 200)}`);
      return;
    }
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) cmp(a[k], b[k], `${p}.${k}`);
  };
  cmp(want, got, "");
  if (diffs.length) fail(`${diffs.length} differences from stock:\n  ${diffs.slice(0, 12).join("\n  ")}`);
  if (b.pageErrors.length) fail(`the page threw: ${b.pageErrors.join(" / ")}`);
  console.log(`ok: ${Object.keys(want).length} cases identical to stock (page DOM, built-in tiles, URL state, losses, iterations, boundaries and points after 0, 1 and 10 steps, dataset switch and Regenerate)`);
}
cleanup();
process.exit(0);

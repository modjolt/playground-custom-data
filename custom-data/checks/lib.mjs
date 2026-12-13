// Shared harness for the custom-data checks: serves the built playground ($MODJOLT_BUILD/app) from
// 127.0.0.1 and drives it in headless Chrome over the DevTools protocol, fully offline: every request
// that does not go to this local server (web fonts, analytics) is refused by the browser.
//
// Needs the app built into $MODJOLT_BUILD/app (the build command does that) and Chrome or Chromium:
// set CHROME to its path.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const children = [];
const tmpDirs = [];
const servers = [];
let finished = false;
export function cleanup() {
  finished = true;
  for (const c of children) { try { c.kill("SIGKILL"); } catch {} }
  for (const s of servers) { try { s.close(); } catch {} }
  for (const d of tmpDirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
}
export function fail(msg) {
  console.error(`FAIL: ${msg}`);
  cleanup();
  process.exit(1);
}
process.on("exit", cleanup);
process.on("unhandledRejection", (e) => fail(String(e?.stack || e)));
process.on("uncaughtException", (e) => fail(String(e?.stack || e)));

export const ROOT = path.join(process.env.MODJOLT_BUILD || process.env.APEX_BUILD || "", "app");
export function needBuild() {
  if (!fs.existsSync(path.join(ROOT, "bundle.js")) || !fs.existsSync(path.join(ROOT, "index.html"))) {
    console.error(`no built app at ${ROOT} (run the build first)`);
    process.exit(2);
  }
}

// ---- a tiny static server for the built app ------------------------------------------------
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
export async function serve(port = 0) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/") p = "/index.html";
    const file = path.join(ROOT, path.normalize(p));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

// ---- headless Chrome over the DevTools protocol ----------------------------------------------
export async function startChrome({ width = 1400, height = 1000, origin, allowRemote = [] } = {}) {
  const bin = process.env.CHROME;
  if (!bin) fail("CHROME is not set: set it to the path of Google Chrome or Chromium");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "playground-chrome-"));
  tmpDirs.push(profile);
  const chrome = spawn(bin, [
    // --no-sandbox: the check already runs inside the operating-system sandbox
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-crash-reporter", "--disable-breakpad",
    "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
    "--disable-sync", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${width},${height}`,
    "--lang=en-US", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  children.push(chrome);
  let err = "";
  chrome.stderr.on("data", (d) => (err += d));
  chrome.on("exit", (code, sig) => { if (!finished) fail(`Chrome stopped (${code ?? sig}): ${err.slice(-800)}`); });
  let port;
  for (let i = 0; i < 300 && !port; i++) {
    const f = path.join(profile, "DevToolsActivePort");
    if (fs.existsSync(f)) port = fs.readFileSync(f, "utf8").split("\n")[0].trim() || undefined;
    if (!port) await sleep(100);
  }
  if (!port) fail(`Chrome did not start: ${err.slice(-500)}`);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === "page");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let nextId = 1;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`no answer from Chrome to ${method}`)); }, 30_000);
    pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const blocked = [];
  const pageErrors = [];
  const listeners = {};
  const on = (method, fn) => { (listeners[method] ||= []).push(fn); };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else if (msg.method === "Fetch.requestPaused") {
      const { requestId, request } = msg.params;
      const local = origin && request.url.startsWith(origin + "/");
      if (local || allowRemote.some((p) => request.url.startsWith(p))) {
        send("Fetch.continueRequest", { requestId }).catch(() => {});
      } else {
        blocked.push(request.url);
        send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
      }
    } else if (msg.method === "Runtime.exceptionThrown") {
      pageErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
    }
    for (const fn of listeners[msg.method] || []) fn(msg.params);
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("DOM.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });

  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, what, ms = 60_000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      try { if (await evaluate(expr)) return; } catch {}
      await sleep(100);
    }
    let state = "";
    try { state = await evaluate(`location.href.replace(location.origin, "") + " | " + (document.body.innerText || "").replace(/\\s+/g, " ").slice(0, 200)`); } catch (e) { state = String(e); }
    fail(`waited ${ms / 1000}s for ${what} (page: ${state}; page errors: ${pageErrors.join(" / ") || "none"})`);
  };
  const click = async (x, y) => {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  };
  // Clicks the middle of an element like a person would (after checking nothing covers it).
  const clickEl = async (elExpr, what) => {
    const box = await evaluate(`(() => { const el = (${elExpr}); if (!el) return null;
      el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2, y = r.y + r.height / 2; const hit = document.elementFromPoint(x, y);
      return { x, y, w: r.width, h: r.height, onTop: !!hit && (hit === el || el.contains(hit) || hit.contains(el)) }; })()`);
    if (!box) fail(`could not find ${what}`);
    if (!box.w || !box.h) fail(`${what} is not visible`);
    if (!box.onTop) fail(`${what} is covered by another element`);
    await click(box.x, box.y);
  };
  // A fresh page load every time (going to another #hash of the same page would not reload the app).
  const navigate = async (url) => {
    await send("Page.navigate", { url: "about:blank" });
    await sleep(100);
    await send("Page.navigate", { url });
    await waitFor(`document.readyState === "complete" && !!document.querySelector("#heatmap svg circle") && document.querySelector("#iter-number").textContent.length > 0`, "the playground to start");
    await sleep(300);
  };
  // Puts a file into a file input (what choosing it in the file dialog does), then fires its change event.
  const chooseFile = async (inputExpr, file) => {
    const { result } = await send("Runtime.evaluate", { expression: inputExpr });
    if (!result.objectId) fail("no file input to put the file into");
    await send("DOM.setFileInputFiles", { files: [file], objectId: result.objectId });
  };
  const screenshot = async (file, clip) => {
    const r = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  };
  return { send, on, evaluate, waitFor, click, clickEl, navigate, chooseFile, screenshot, blocked, pageErrors };
}

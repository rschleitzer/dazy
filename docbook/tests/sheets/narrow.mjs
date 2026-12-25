// narrow.mjs <chrome> <width> <directory of pages> [...] [--list] [--tables]
//
// The pages the stylesheets for HTML write, on a narrow screen: each page
// of each directory is opened in a browser as wide as a phone and asked
// whether it is wider than its window -- a page that scrolls sideways.
// What may be wider than the page scrolls in a box of its own (a listing,
// a table); a long name in a line of text, in a title, in a cell or in the
// index must not make the page wider.
//
// The browser is started here, without a window, with a directory of its
// own under the system's temporary one, and stopped again; it is spoken
// to over its debugging port. --list says every page that scrolls and
// what in it is widest, and the boxes that scroll in themselves; with
// --tables a table that scrolls in its box is a fault too (of pages whose
// tables are wide only for the names in their cells).

import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const list = args.includes('--list');
const tables = args.includes('--tables');
const [chrome, wide, ...directories] = args.filter(a => !a.startsWith('--'));
const width = Number(wide);
if (!chrome || !width || !directories.length) {
  console.error('narrow.mjs <chrome> <width> <directory of pages> [...] [--list] [--tables]');
  process.exit(2);
}

function pages_of(directory) {
  const out = [];
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) out.push(...pages_of(path));
    else if (/\.html?$/.test(name)) out.push(path);
  }
  return out;
}

const sleep = ms => new Promise(done => setTimeout(done, ms));
const profile = mkdtempSync(join(tmpdir(), 'dazy-narrow-'));
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

async function port() {
  const file = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200; i += 1) {
    if (existsSync(file)) {
      const lines = readFileSync(file, 'utf8').split('\n');
      if (lines[0]) return Number(lines[0]);
    }
    await sleep(50);
  }
  throw new Error('the browser did not say its port');
}

// What a page says of itself: how wide it is and its window, the element
// that reaches furthest right outside every box that scrolls, and the
// boxes that scroll in themselves.
const ASKED = `(() => {
  const window_width = document.documentElement.clientWidth;
  const own = e => { const s = getComputedStyle(e); return s.overflowX === 'auto' || s.overflowX === 'scroll'; };
  const scrolls = e => own(e) || getComputedStyle(e).overflowX === 'hidden';
  let widest = null, right = window_width;
  const boxes = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (own(e) && e.scrollWidth > e.clientWidth + 1) boxes.push(e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : ''));
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.right <= right + 0.5) continue;
    let inside = false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (scrolls(p)) { inside = true; break; }
    if (!inside) { right = r.right; widest = e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : '') + ' ' + JSON.stringify((e.textContent || '').trim().slice(0, 48)); }
  }
  return JSON.stringify({ page: document.documentElement.scrollWidth, window: window_width, widest, boxes, ready: document.readyState });
})()`;

let failed = 0;
try {
  const at = await port();
  const tabs = await (await fetch(`http://127.0.0.1:${at}/json/list`)).json();
  const tab = tabs.find(t => t.type === 'page');
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('no connection to the browser')); });
  let serial = 0;
  const waiting = new Map();
  const loaded = [];
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
    else if (message.method === 'Page.loadEventFired') { const next = loaded.shift(); if (next) next(); }
  };
  const ask = (method, params = {}) => new Promise(done => { serial += 1; waiting.set(serial, done); socket.send(JSON.stringify({ id: serial, method, params })); });
  await ask('Page.enable');
  await ask('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });

  let read = 0, boxes = 0;
  const scrolling = [];
  for (const directory of directories) {
    for (const page of pages_of(resolve(directory))) {
      const there = new Promise(done => loaded.push(done));
      await ask('Page.navigate', { url: pathToFileURL(page).href });
      await Promise.race([there, sleep(10000)]);
      const answer = await ask('Runtime.evaluate', { expression: ASKED, returnByValue: true });
      const said = JSON.parse(answer.result.result.value);
      read += 1;
      boxes += said.boxes.length;
      if (list && said.boxes.length) console.log(`  ${page}: scroll in themselves: ${said.boxes.join(', ')}`);
      if (tables && said.boxes.some(box => box.startsWith('div.table-box'))) scrolling.push(`${page}: a table is wider than its page and scrolls in its box`);
      if (said.page > said.window) scrolling.push(`${page}: ${said.page} px in a window of ${said.window}${said.widest ? ', widest ' + said.widest : ''}`);
    }
  }
  socket.close();
  if (!read) { console.log('no page was read'); failed = 1; }
  else if (scrolling.length) {
    failed = 1;
    for (const line of scrolling.slice(0, list ? scrolling.length : 8)) console.log(line);
    console.log(`${scrolling.length} faults in ${read} pages in a window of ${width} px`);
  } else {
    console.log(`${read} pages in a window of ${width} px, none of them wider than it; ${boxes} listings and tables scroll in boxes of their own`);
  }
} catch (error) {
  console.log(String(error && error.message || error));
  failed = 1;
} finally {
  browser.kill();
  await sleep(200);
  try { rmSync(profile, { recursive: true, force: true }); } catch (_) { /* the browser may still hold a file */ }
}
process.exit(failed);

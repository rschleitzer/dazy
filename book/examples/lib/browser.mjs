// book/examples/lib/browser.mjs -- a page of the examples in a browser
// without a window, driven from node over the browser's debugging port.
//
//   const page = await open('index.html');      // serves the directory this file lies in
//   await page.until('typeof dazy === "object"');
//   await page.click(x, y); await page.type('abc'); await page.key('Enter');
//   const said = await page.evaluate('document.title');
//   await page.close();
//
// And the application itself, started at a directory (run.sh says in
// DAZY_APP where it was built):
//
//   const app = await application(directory);   // { url, stop }
//   const page = await open(app.url);            // an address in place of a file
//   ... await page.close(); app.stop();
//
// The browser is CHROME (run.sh finds one), started with a profile of its
// own in a scratch directory, which goes with it. Needs a node that has
// WebSocket (22).
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css' };
const sleep = ms => new Promise(done => setTimeout(done, ms));
// the keys a driver names: [code, virtual key, text]
const KEYS = { Enter: ['Enter', 13, '\r'], End: ['End', 35], Home: ['Home', 36], ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40], Backspace: ['Backspace', 8], Escape: ['Escape', 27], F2: ['F2', 113] };
// Alt 1, Ctrl 2, Meta 4, Shift 8; the key of the commands is Meta on a Mac
export const COMMAND = process.platform === 'darwin' ? 4 : 2;

// THE APPLICATION at a directory: the program run.sh names (DAZY_APP: the
// directory app/build.sh wrote), started on a port the system gives, with
// a directory of its own for what it keeps for its user and no dialog of
// the system. { url, stop }.
export async function application(directory, ...more) {
  const keeps = mkdtempSync(join(tmpdir(), 'dazy-book-keeps-'));
  const program = spawn(join(process.env.DAZY_APP, 'dazy'), [directory, '--port', '0', ...more], { env: { ...process.env, XDG_CONFIG_HOME: keeps, DAZY_DIALOG: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  program.stdout.on('data', data => { said += data; });
  program.stderr.on('data', data => { said += data; });
  const stop = () => { program.kill(); try { rmSync(keeps, { recursive: true, force: true }); } catch {} };
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    const url = /dazy: (http\S+)/.exec(said)?.[1];
    if (url) return { url, stop };
    if (program.exitCode !== null) break;
  }
  stop();
  throw new Error('the program did not say its address: ' + said.trim());
}

// `path`: a file of this directory, or an address (the application's)
export async function open(path, { width = 1100, height = 900 } = {}) {
  // the files of this directory, over HTTP on this machine alone
  const server = createServer((request, answer) => {
    const file = join(HERE, normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)).replace(/^[/\\]+/, ''));
    if (!file.startsWith(HERE) || !existsSync(file)) { answer.writeHead(404); answer.end(); return; }
    answer.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
    answer.end(readFileSync(file));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const profile = mkdtempSync(join(tmpdir(), 'dazy-book-'));
  const browser = spawn(process.env.CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  const close = async () => {
    browser.kill();
    server.close();
    await sleep(300);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  };
  try {
    // (the browser writes the port it took into its profile)
    let port = 0;
    for (let i = 0; i < 100 && !port; i++) {
      await sleep(100);
      try { port = Number(readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch {}
    }
    if (!port) throw new Error('the browser did not say its debugging port');
    const url = /^http:/.test(path) ? path : `http://127.0.0.1:${server.address().port}/${path}`;
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((done, fail) => { socket.addEventListener('open', done); socket.addEventListener('error', fail); });
    let id = 0;
    const waiting = new Map(), console_lines = [];
    socket.addEventListener('message', message => {
      const said = JSON.parse(message.data);
      if (said.id && waiting.has(said.id)) { waiting.get(said.id)(said); waiting.delete(said.id); }
      else if (said.method === 'Runtime.consoleAPICalled') console_lines.push(`${said.params.type}: ${said.params.args.map(arg => arg.value ?? arg.description).join(' ')}`);
      else if (said.method === 'Runtime.exceptionThrown') console_lines.push('exception: ' + (said.params.exceptionDetails.exception?.description ?? said.params.exceptionDetails.text));
    });
    const send = (method, params = {}) => new Promise(done => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
    const evaluate = async expression => {
      const answer = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (answer.result?.exceptionDetails) throw new Error(answer.result.exceptionDetails.exception?.description ?? answer.result.exceptionDetails.text);
      return answer.result.result.value;
    };
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    return {
      evaluate, console: console_lines, sleep,
      // waits until an expression of the page is true; false after `ms`
      until: async (expression, ms = 30000) => {
        for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { try { if (await evaluate(expression)) return true; } catch {} }
        return false;
      },
      click: async (x, y, { modifiers = 0, count = 1 } = {}) => {
        for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: count, modifiers });
        await sleep(300);
      },
      // a key by its name ('Enter', 'End'), or a letter with modifiers
      key: async (name, modifiers = 0) => {
        const [code, number, text] = KEYS[name] ?? ['Key' + name.toUpperCase(), name.toUpperCase().charCodeAt(0)];
        await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: name, code, windowsVirtualKeyCode: number, modifiers, ...(text ? { text } : {}) });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: number, modifiers });
        await sleep(400);
      },
      type: async text => { for (const character of text) await send('Input.insertText', { text: character }); await sleep(400); },
      close: async () => { socket.close(); await close(); },
    };
  } catch (error) { await close(); throw error; }
}

// What the two pages of the book share (both keep { core, editor, view }
// in `dazy`): where a text of the document is in the window, and the
// document as it stands.
export const helpers = page => ({
  // the middle of the first box of a text found, in the window
  where: text => page.evaluate(`(async () => {
    await dazy.view.run(() => dazy.editor.find(${JSON.stringify(text)}, { exact: true }));
    const box = (await dazy.editor.selection_boxes())[0];
    const frame = document.querySelectorAll('.dazy-page')[box.page].getBoundingClientRect();
    const k = dazy.view.scale * 96 / 72 / 1000;
    return { x: frame.left + (box.x + box.width / 2) * k, y: frame.top + (box.top + box.height / 2) * k };
  })()`),
  // the same with its page brought into sight first (not with `still`),
  // and the point so far across the text (0 its beginning, 1 the end of
  // its last box)
  seen: (text, across = 0.5, still = false) => page.evaluate(`(async () => {
    await dazy.view.run(() => dazy.editor.find(${JSON.stringify(text)}, { exact: true }));
    const boxes = await dazy.editor.selection_boxes(), box = boxes[${across === 1 ? 'boxes.length - 1' : '0'}];
    const sheet = document.querySelectorAll('.dazy-page')[box.page];
    const k = dazy.view.scale * 96 / 72 / 1000;
    const y = () => sheet.getBoundingClientRect().top + (box.top + box.height / 2) * k;
    if (!${still}) {
      sheet.scrollIntoView({ block: 'start' });
      document.scrollingElement.scrollBy(0, y() - innerHeight / 2);
      await new Promise(done => setTimeout(done, 200));
    }
    return { x: sheet.getBoundingClientRect().left + (box.x + box.width * ${across}) * k, y: y() };
  })()`),
  // the part of the document a pattern finds, on one line
  xml: pattern => page.evaluate(`dazy.core.xml().then(xml => (xml.replace(/\\s*\\n\\s*/g, ' ').match(${pattern}) ?? ['(no match)'])[0])`),
  path: () => page.evaluate('dazy.editor.path().then(path => path.map(step => step.name).join(" > "))'),
});

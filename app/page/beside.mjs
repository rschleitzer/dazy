// app/page/beside.mjs -- the engine in a worker, held as the editor holds
// an engine that keeps what it made (dazzle's Session): files written for
// it, a setting of the document, a key set from what it kept, a run of
// the program's kind, and what a run wrote read as text or as its bytes.
//
//   const engine = new EngineBeside(module, { env, cwd: '/work', files });
//   engine.files.write('/work/a.xml', text);
//   const { status, stderr, head, count, changed } = await engine.set(['-t', 'canvas', '--apart', ...]);
//   // changed: [[page, bytes], ...] -- the pages that are other than before
//   await engine.type(element, from, count, text);     // a key; status 'whole': set() it is
//   await engine.run(['-t', 'pdf', ...]);
//   engine.files.read('/work/a.pdf')   // engine.files.text(path): as text
//
// What is written is laid before the worker with the next call; the pages
// of a setting come back with its answer, and so does what a run wrote.
// One call after the other.
export class EngineBeside {
  constructor(module, { env = {}, cwd = '/', files = {} } = {}) {
    this.worker = new Worker(new URL('./engine-worker.mjs', import.meta.url), { type: 'module' });
    this.asked = new Map();
    this.next = 1;
    this.writes = new Map();
    this.wrote = new Map();
    this.ready = new Promise((done, fail) => {
      this.worker.onerror = event => { fail(new Error(event.message || 'the engine\'s worker did not start')); for (const { fail: f } of this.asked.values()) f(new Error(event.message)); };
      this.worker.onmessage = ({ data }) => {
        if (data.ready) { done(); return; }
        const asked = this.asked.get(data.id);
        if (!asked) return;
        this.asked.delete(data.id);
        asked.done(data);
      };
    });
    this.worker.postMessage({ module, env, cwd, files });
    this.busy = Promise.resolve();
    // (what the editor holds of an engine's files)
    this.files = {
      write: (path, content) => { this.writes.set(path, content); },
      read: path => this.wrote.get(path) ?? null,
      text: path => { const bytes = this.wrote.get(path); return bytes ? new TextDecoder().decode(bytes) : null; },
    };
  }

  // one call of the worker, behind those before it
  #ask(what) {
    const ask = async () => {
      await this.ready;
      const writes = Array.from(this.writes);
      this.writes.clear();
      const id = this.next++;
      const answer = await new Promise((done, fail) => { this.asked.set(id, { done, fail }); this.worker.postMessage({ id, writes, ...what }); });
      for (const [path, bytes] of Object.entries(answer.wrote ?? {})) this.wrote.set(path, bytes);
      return answer;
    };
    const result = this.busy.then(ask);
    this.busy = result.catch(() => {});
    return result;
  }

  async run(args = []) {
    const answer = await this.#ask({ run: args });
    return { status: answer.status, stdout: '', stderr: answer.stderr };
  }

  async set(args = []) {
    const { status, stderr, head, count, changed, laid } = await this.#ask({ set: args });
    return { status, stdout: '', stderr, head, count, changed, laid };
  }

  // the stylesheet is another: the next set() reads it
  async renew() {
    await this.#ask({ renew: true });
  }

  // the document changed, in the content of one element: set with what
  // the engine kept of the one before
  async change(args, said) {
    // (`whole`: the engine set the whole document in the place of the
    // change, to give its memory back -- those are the document's pages)
    const { status, stderr, head, count, changed, shift, laid, whole, resumed } = await this.#ask({ change: [args, said] });
    return { status, stdout: '', stderr, head, count, changed, shift, laid, whole, resumed };
  }

  async type(element, from, count, text) {
    const { status, stderr, head, count: pages, changed, laid } = await this.#ask({ type: [element, from, count, text] });
    return { status, stderr, head, count: pages, changed, laid };
  }
}

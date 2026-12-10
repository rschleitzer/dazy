// app/page/beside.mjs -- the engine in a worker, held as the editor holds
// an engine (dazzle's Engine): files written for it, a run, and what the
// run wrote read as text or as its bytes.
//
//   const engine = new EngineBeside(module, { env, cwd: '/work', files });
//   engine.files.write('/work/a.xml', text);
//   const { status, stderr } = await engine.run(['-t', 'canvas', ...]);
//   engine.files.text('/work/a.json')   // engine.files.read(path): its bytes
//
// What is written is laid before the worker with the next run; what a run
// wrote comes back with its answer. One run after the other.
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

  run(args = []) {
    const run = async () => {
      await this.ready;
      const writes = Array.from(this.writes);
      this.writes.clear();
      const id = this.next++;
      const answer = await new Promise((done, fail) => { this.asked.set(id, { done, fail }); this.worker.postMessage({ id, args, writes }); });
      for (const [path, bytes] of Object.entries(answer.wrote)) this.wrote.set(path, bytes);
      return { status: answer.status, stdout: '', stderr: answer.stderr };
    };
    const result = this.busy.then(run);
    this.busy = result.catch(() => {});
    return result;
  }
}

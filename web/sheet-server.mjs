// web/sheet-server.mjs -- the language server for DSSSL in a worker, held
// as dazzle's `Server` (its web/dssslls.mjs) is held in the page itself: a
// message of the protocol told, a request with its answer, the texts that
// are open, what it says of each file without being asked, and files
// written for it.
//
//   const server = new ServerBeside(module, { cwd: '/work', files });   // files: { path: bytes }
//   server.said = message => ...;
//   await server.start('file:///work', { lexical: true });
//   server.files.write('/work/a.dsl', bytes);      // laid before the worker with the next message
//
// One message after the other. A server that stopped (a trap of the
// module) is made anew by the worker's `Server` with the next message, and
// told what the one before it was told -- which is why what is open and how
// it was started is said THERE, by the messages themselves.
export class ServerBeside {
  constructor(module, { cwd = '/', files = {} } = {}) {
    this.worker = new Worker(new URL('./sheet-worker.mjs', import.meta.url), { type: 'module' });
    this.asked = new Map();
    this.next_call = 1;
    this.next = 1;
    this.writes = new Map();
    this.said = null;
    this.problems = new Map();
    this.ready = new Promise((done, fail) => {
      this.worker.onerror = event => { fail(new Error(event.message || 'the language server\'s worker did not start')); for (const { fail: f } of this.asked.values()) f(new Error(event.message)); };
      this.worker.onmessage = ({ data }) => {
        if (data.ready) { done(); return; }
        const asked = this.asked.get(data.id);
        if (!asked) return;
        this.asked.delete(data.id);
        asked.done(data);
      };
    });
    this.worker.postMessage({ module, cwd, files });
    this.busy = Promise.resolve();
    this.files = { write: (path, content) => { this.writes.set(path, content); } };
  }

  // one message of the protocol: what the server said to it
  tell(message) {
    const ask = async () => {
      await this.ready;
      const writes = Array.from(this.writes);
      this.writes.clear();
      const id = this.next_call++;
      const answer = await new Promise((done, fail) => { this.asked.set(id, { done, fail }); this.worker.postMessage({ id, writes, message }); });
      for (const m of answer.said) {
        if (m.method === 'textDocument/publishDiagnostics') this.problems.set(m.params.uri, m.params.diagnostics);
        if (m.id === undefined || m.method !== undefined) this.said?.(m);
      }
      if (answer.failed) throw new Error(answer.failed);
      return answer.said;
    };
    const result = this.busy.then(ask);
    this.busy = result.catch(() => {});
    return result;
  }

  async request(method, params) {
    const id = this.next++;
    const messages = await this.tell({ id, method, params });
    const answer = messages.find(m => m.id === id && m.method === undefined);
    if (!answer) throw new Error(`the server did not answer ${method}`);
    if (answer.error) throw Object.assign(new Error(answer.error.message), { code: answer.error.code });
    return answer.result;
  }

  notify(method, params) { return this.tell({ method, params }); }

  async start(folder = null, options = {}, capabilities = {}) {
    const result = await this.request('initialize', { processId: null, rootUri: folder, capabilities, initializationOptions: options });
    await this.notify('initialized', {});
    return result;
  }

  open(uri, text, version = 1) { return this.notify('textDocument/didOpen', { textDocument: { uri, languageId: 'dsssl', version, text } }); }
  change(uri, text, version, changes = null) { return this.notify('textDocument/didChange', { textDocument: { uri, version }, contentChanges: changes ?? [{ text }] }); }
  close(uri) { this.problems.delete(uri); return this.notify('textDocument/didClose', { textDocument: { uri } }); }
  files_changed(uris) { return this.notify('workspace/didChangeWatchedFiles', { changes: uris.map(uri => ({ uri, type: 2 })) }); }
}

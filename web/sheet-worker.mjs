// web/sheet-worker.mjs -- the language server for DSSSL beside the page:
// dazzle's `dssslls` as a library, in a worker of its own, so that judging
// a specification of a hundred files holds up neither the keys nor the
// window. What it is told and what it answers: sheet-server.mjs.
import { MemoryFiles } from './wasi.mjs';
import { Server } from './dssslls.mjs';

let server = null, files = null;

self.onmessage = async ({ data }) => {
  if (data.module) {
    files = new MemoryFiles(data.files);
    server = new Server(data.module, { files, cwd: data.cwd });
    self.postMessage({ ready: true });
    return;
  }
  try {
    for (const [path, content] of data.writes) files.write(path, content);
    const said = await server.tell(data.message);
    self.postMessage({ id: data.id, said });
  } catch (error) {
    self.postMessage({ id: data.id, said: error.messages ?? [], failed: String(error && error.message || error) });
  }
};

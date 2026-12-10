// app/page/engine-worker.mjs -- the engine beside the page: dazzle's
// library in a worker of its own, so that a setting, which takes a book a
// second, holds up neither the keys nor the window. What it is told and
// what it answers: beside.mjs.
import { MemoryFiles } from './wasi.mjs';
import { Engine } from './engine.mjs';

let engine = null, files = null;

self.onmessage = async ({ data }) => {
  if (data.module) {
    files = new MemoryFiles(data.files);
    engine = new Engine(data.module, { env: data.env, cwd: data.cwd, files });
    self.postMessage({ ready: true });
    return;
  }
  try {
    for (const [path, content] of data.writes) files.write(path, content);
    files.written = [];
    const { status, stderr } = await engine.run(data.args);
    // what the run wrote, as its bytes (a page description is text, a PDF is not)
    const wrote = {};
    // (a copy of its own, handed over without being copied again)
    for (const path of files.written) { const bytes = files.read(path); if (bytes) wrote[path] = bytes.slice(); }
    self.postMessage({ id: data.id, status, stderr, wrote }, Object.values(wrote).map(bytes => bytes.buffer));
  } catch (error) {
    self.postMessage({ id: data.id, status: -1, stderr: String(error && error.message || error), wrote: {} });
  }
};

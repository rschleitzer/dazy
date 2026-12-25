// app/page/engine-worker.mjs -- the engine beside the page: dazzle's
// library in a worker of its own, so that a setting, which takes a book
// most of a second, holds up neither the keys nor the window -- and kept
// there as a session (dazzle's `Session`): the stylesheet read once, the
// pages said one by one, a key set from what the engine kept. What it is
// told and what it answers: beside.mjs.
import { MemoryFiles } from './wasi.mjs';
import { Session } from './engine.mjs';

let session = null, files = null;

self.onmessage = async ({ data }) => {
  if (data.module) {
    files = new MemoryFiles(data.files);
    session = new Session(data.module, { env: data.env, cwd: data.cwd, files });
    self.postMessage({ ready: true });
    return;
  }
  try {
    for (const [path, content] of data.writes) files.write(path, content);
    if (data.renew) {
      session.renew();
      self.postMessage({ id: data.id, status: 0, stderr: '' });
      return;
    }
    if (data.run) {
      files.written = [];
      const { status, stderr } = await session.run(data.run);
      // what the run wrote, as its bytes: a copy of its own, handed over
      // without being copied again
      const wrote = {};
      for (const path of files.written) { const bytes = files.read(path); if (bytes) wrote[path] = bytes.slice(); }
      self.postMessage({ id: data.id, status, stderr, wrote }, Object.values(wrote).map(bytes => bytes.buffer));
      return;
    }
    const answer = data.set ? await session.set(data.set) : data.change ? await session.change(...data.change) : await session.type(...data.type);
    // (the pages that are other: copies, the session holds its own)
    const changed = (answer.changed ?? []).map(([number, bytes]) => [number, bytes.slice()]);
    self.postMessage({ id: data.id, status: answer.status, stderr: answer.stderr ?? '', head: answer.head ?? '', count: answer.count ?? 0, changed, shift: answer.shift ?? null,
      // (what the answer cost and what it was: the pages the layout set; a change answered by a setting of the whole document)
      laid: answer.laid ?? null, whole: answer.whole === true, resumed: answer.resumed ?? null }, changed.map(([, bytes]) => bytes.buffer));;
  } catch (error) {
    self.postMessage({ id: data.id, status: -1, stderr: String(error && error.message || error), wrote: {}, head: '', count: 0, changed: [] });
  }
};

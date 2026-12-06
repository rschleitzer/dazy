// The editor on a screen: its pages on canvases, the caret over them, and
// the keys and clicks of a hand turned into the editor's commands.
//
//   const view = new View(editor, container, { scale: 1.5 });
//   await view.refresh();
//
// The pages are drawn by dazzle's pages.mjs, which puts every character
// where the engine's advances put it. What is typed arrives in a text area
// nobody sees, which stands where the caret is: the browser composes dead
// keys and input methods there, and the composed text is what the editor
// gets. Commands run one after the other (a key pressed while the page is
// being set waits for it).
import { load_fonts, load_images, draw_page } from './pages.mjs';

export class View {
  constructor(editor, container, { scale = 1.5, bytes_of = () => null } = {}) {
    this.editor = editor;
    this.container = container;
    this.scale = scale;
    this.bytes_of = bytes_of;
    this.frames = [];
    this.fonts_key = '';
    this.faces = [];
    this.images = [];
    this.stale = true;
    this.composing = false;
    this.busy = Promise.resolve();
    editor.on_set = () => { this.stale = true; };

    this.caret = document.createElement('div');
    this.caret.className = 'dazy-caret';
    this.input = document.createElement('textarea');
    this.input.className = 'dazy-input';
    this.input.setAttribute('autocapitalize', 'off');
    this.input.setAttribute('autocomplete', 'off');
    this.input.setAttribute('spellcheck', 'false');

    this.input.addEventListener('compositionstart', () => { this.composing = true; });
    this.input.addEventListener('compositionend', event => {
      this.composing = false;
      this.#typed(event.data);
    });
    this.input.addEventListener('input', () => {
      if (!this.composing) this.#typed(this.input.value);
    });
    this.input.addEventListener('keydown', event => this.#key(event));
    this.input.addEventListener('focus', () => this.container.classList.add('dazy-focused'));
    this.input.addEventListener('blur', () => this.container.classList.remove('dazy-focused'));
  }

  // lengths of the page description (thousandths of a point) in CSS pixels
  get #k() { return this.scale * 96 / 72 / 1000; }

  // one command after the other, the screen brought up to date after each
  run(command) {
    this.busy = this.busy.then(command).then(() => this.refresh()).catch(error => { console.error(error); });
    return this.busy;
  }

  #typed(text) {
    this.input.value = '';
    if (text) this.run(() => this.editor.insert(text));
  }

  #key(event) {
    if (this.composing) return;
    const command = event.ctrlKey || event.metaKey;
    let run = null;
    if (event.key === 'Backspace') run = () => this.editor.erase(-1);
    else if (event.key === 'Delete') run = () => this.editor.erase(1);
    else if (command && !event.shiftKey && event.key.toLowerCase() === 'z') run = () => this.editor.undo();
    else if (command && (event.key.toLowerCase() === 'y' || (event.shiftKey && event.key.toLowerCase() === 'z'))) run = () => this.editor.redo();
    if (!run) return;
    event.preventDefault();
    this.run(run);
  }

  #frame(index) {
    while (this.frames.length <= index) {
      const frame = document.createElement('div');
      frame.className = 'dazy-page';
      const canvas = document.createElement('canvas');
      frame.appendChild(canvas);
      const page = this.frames.length;
      frame.addEventListener('pointerdown', event => {
        event.preventDefault();
        const box = canvas.getBoundingClientRect();
        const x = (event.clientX - box.left) / this.#k, y = (event.clientY - box.top) / this.#k;
        this.input.focus({ preventScroll: true });
        this.run(() => this.editor.click(page, x, y, event.shiftKey));
      });
      this.container.appendChild(frame);
      this.frames.push({ frame, canvas });
    }
    return this.frames[index];
  }

  // the pages as the editor has them now, and the caret
  async refresh() {
    const description = this.editor.description;
    if (!description) return;
    if (this.stale) {
      this.stale = false;
      const key = JSON.stringify(description.fonts) + JSON.stringify(description.images ?? []);
      if (key !== this.fonts_key) {
        this.fonts_key = key;
        this.faces = await load_fonts(description, this.bytes_of);
        this.images = await load_images(description, this.bytes_of);
      }
      description.pages.forEach((_, index) => {
        draw_page(this.#frame(index).canvas, description, index, { faces: this.faces, images: this.images, scale: this.scale });
      });
      while (this.frames.length > description.pages.length) this.frames.pop().frame.remove();
    }
    const caret = await this.editor.caret();
    if (!caret || !this.frames[caret.page]) {
      this.caret.remove();
      return;
    }
    const frame = this.frames[caret.page].frame, k = this.#k;
    for (const piece of [this.caret, this.input]) {
      if (piece.parentNode !== frame) frame.appendChild(piece);
      piece.style.left = caret.x * k + 'px';
      piece.style.top = caret.top * k + 'px';
      piece.style.height = caret.height * k + 'px';
    }
    // the blinking begins anew with every move
    this.caret.style.animation = 'none';
    void this.caret.offsetWidth;
    this.caret.style.animation = '';
  }
}

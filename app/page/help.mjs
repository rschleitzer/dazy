// app/page/help.mjs -- the handbooks of dazy, reached from its own page.
//
// A build lays The dazy Book beside the page as pages of HTML
// (app/build.sh, with book/tools/set.sh): its three books -- Installation,
// the User's Guide, the Developer's Guide -- under help/, each page named
// after the ID of its chapter (help/start.html), the first one
// help/index.html. The pages of another language lie in a directory of
// its name under the same names (help/de/start.html). A file
// help/help.json says which languages there are:
//
//   {"languages": ["en", "de"]}
//
// A build without the handbooks says no language there (one made before
// there were any has no such file), and the page then shows no entry for
// them.
//
// WHERE ONE IS -> WHICH PAGE is said in ONE table, PLACES: the page asks
// for help where it is -- with the keys in the stylesheet, the pointer on
// the structure -- and is led to the chapter about that. A value is the ID of an element
// the books have a page for (a chapter, an appendix, a part, a book;
// `index` is the first page), and behind a `#` the ID of a section on
// that page. tests/help.mjs holds every one of them against the books and
// against the pages a build laid: a chapter that is given another ID
// fails there, not at a click.
//
// This module knows no page -- no document, no window: what it is asked
// it is told.

export const PLACES = {
  // nothing is open yet: a directory to choose, a document, a stylesheet
  start: 'start',
  // a document, and the keys in its text
  document: 'index',
  // the tree beside the pages
  structure: 'structure#structure-tree',
  // the index of a book beside the pages
  index: 'indexing',
  // the stylesheet beside the pages
  sheet: 'adapting#adapting-pages',
  // the bar a text is found and replaced with
  find: 'find-spell',
};

// the parts of the page one can be in, and those that are shown only
// because somebody asked for them (the structure is there from the start
// in a wide window: that it is shown says nothing)
const PARTS = ['sheet', 'index', 'structure', 'find'], CHOSEN = ['index', 'sheet'];

// Where one is, of what a page knows of itself: `open` -- whether a
// document is --, `keys` -- the part of the page that has the keys, ''
// for the text of the document --, `over` -- the part the pointer rests
// on --, `shown` -- the panels that are shown. Where the keys are goes
// first. With the keys in the text, it is the part the pointer is on (the
// structure never has the keys: a click on a row leaves them in the
// text), and else a panel that was asked for: that says what is being
// worked on.
export const place_of = ({ open = true, keys = '', over = '', shown = [] } = {}) => (!open ? 'start'
  : PARTS.includes(keys) ? keys
    : PARTS.includes(over) ? over
      : CHOSEN.find(panel => shown.includes(panel)) ?? 'document');

// The language the handbooks are read in: the first of those the browser
// asks for that the build has them in. English is always there, and is
// taken where it is asked for before another, and where none of those
// asked for is there.
export const language_of = (wanted, there) => {
  for (const one of wanted ?? []) {
    const language = String(one).toLowerCase().split('-')[0];
    if (language === 'en') break;
    if (there.includes(language)) return language;
  }
  return 'en';
};

export class Help {
  // `base`: the address of the program, as `Desk` takes it ('' in the
  // page it serves)
  constructor(base = '') {
    this.at = base ? `${base}/help/` : 'help/';
    this.languages = [];
    this.language = 'en';
  }

  // Whether the build has the handbooks; and the language they are read
  // in, of those the browser asks for (`wanted`, as navigator.languages).
  async begin(wanted = globalThis.navigator?.languages ?? []) {
    this.languages = [];
    try {
      const answer = await fetch(this.at + 'help.json', { cache: 'no-store' });
      const said = answer.ok ? await answer.json() : null;
      if (Array.isArray(said?.languages)) this.languages = said.languages.filter(one => typeof one === 'string' && /^[a-z]+$/.test(one));
    } catch { /* no handbooks */ }
    if (!this.languages.includes('en')) this.languages = [];
    this.language = language_of(wanted, this.languages);
    return this.languages.length > 0;
  }

  // the address of the page for a place of PLACES (the first page for
  // one that is none)
  address(place = 'document') {
    const [page, section] = (PLACES[place] ?? PLACES.document).split('#');
    return `${this.at}${this.language === 'en' ? '' : `${this.language}/`}${page}.html${section ? `#${section}` : ''}`;
  }
}

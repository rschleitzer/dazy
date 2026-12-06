# dazy

An editor for documents that [dazzle](https://github.com/rschleitzer/dazzle)
sets: what is edited is the page as it prints. The lines and pages in the
editor are laid out by the engine that writes the PDF, so the two cannot
differ.

It is written in [Scaly](https://scaly.io), built for WebAssembly and drawn
on a canvas.

The name is spoken like "daisy".

## What is here

The document an editor works on, in `packages/dazy/<version>/dazy/`:

- `Tree.scaly` — a tree of elements and text that is changed through steps:
  replace, split, join, wrap, unwrap, attribute. Each step answers the step
  that takes it back; a run of steps and the run of their inverses, last
  first, leave the document as it was, to the character of the XML it
  writes.
- `Load.scaly` — a document read into the tree. The parser is dazzle's (the
  port of OpenSP): it reads the document with its DTD, and what it says
  becomes elements and text.
- `Document.scaly` — the tree held against that DTD. A step is taken only if
  the document is valid after it: the content of every element it touched is
  run through the parser's own automaton of the content model, attributes
  are held against their declarations, IDs are kept apart. A step that is
  not valid changes nothing and says what was wrong and where. A place in
  the document (a holder and an offset) is carried through a step, so a
  caret stays where it was in the text. Parts of a document can be closed to
  the user by rule (an element by name, or by the value of an attribute):
  locked, nothing in it changes; atomic, it goes or stays as a whole. The
  host may still change them. What was done is kept in groups that are taken
  back and taken again as one. For a long session the document is copied
  onto a fresh page with the last groups of its history, and the old page
  goes back; numbers of nodes that died are given out again.

The tests (`Check.scaly`) draw thousands of steps by chance. After every
step that was taken the whole document is valid, and every so often the XML
it writes is handed to the parser, which must find nothing to say. A
session of twelve thousand groups, copied every two hundred, must not grow.

Not here yet: the caret and the selection, the library for WebAssembly, the
page.

```sh
tests/run.sh        # needs an installed Scaly, and dazzle's package opensp
```

## License

MIT, see [LICENSE](LICENSE).

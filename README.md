# dazy

An editor for documents that [dazzle](https://github.com/rschleitzer/dazzle)
sets: what is edited is the page as it prints. The lines and pages in the
editor are laid out by the engine that writes the PDF, so the two cannot
differ.

It is written in [Scaly](https://scaly.io), built for WebAssembly and drawn
on a canvas.

The name is spoken like "daisy".

## What is here

The document an editor works on, `packages/dazy/<version>/dazy/Tree.scaly`: a
tree of elements and text that is changed through steps — replace, split,
join, wrap, unwrap, attribute —, each of which answers the step that takes
it back. A run of steps and the run of their inverses, last first, leave the
document as it was, to the character of the XML it writes; that is what the
tests draw thousands of steps by chance for.

Not here yet: reading a document and its DTD, steps held against the DTD, the
page, the caret.

```sh
tests/run.sh        # needs an installed Scaly
```

## License

MIT, see [LICENSE](LICENSE).

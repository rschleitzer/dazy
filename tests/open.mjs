// tests/open.mjs -- a directory opened as an editor of code opens one: the
// program that serves (app/serve.scaly) started here, with what it keeps
// for the user in a directory of this test, and asked as its page asks it
// (app/page/desk.mjs) and as a program in a terminal does.
//
//   node open.mjs <app-dir> <data-dir> <work-dir>
//     <app-dir>: what app/build.sh wrote (dazy-serve, page/); <data-dir>:
//     tests/data; <work-dir>: an empty directory to work in
//
// Checked: started without a directory -- none is open, and what there is
// to open is said; a directory opened through the system's dialog (its
// answer given: DAZY_DIALOG), not for a request without the page's field;
// nothing chosen; what was chosen is no directory; a directory opened by
// its path for a program that has read the secret of the one that runs --
// the file for the user alone --, and never for the page: not without the
// secret, not with a wrong one, not with an Origin; `dazy <directory>` in
// a terminal handed to the program that runs, which says the address, and
// `dazy` alone the page of what there is to open; two directories open at
// once, each reaching its own files only, by a key that is the same
// whenever it is asked; the directories opened last, the last first, one
// that is gone not among them; the settings of a directory -- written by
// the page for files of the directory that are there, read with every
// opening, kept out of what the directory hands out --, and what is named
// at the start before them; a program with a port of its own neither asks
// the one that runs nor takes its place; the dictionaries of the user's
// settings behind those named at the start; and the old way of starting. Six programs started at the
// same moment, five times: every directory among those opened last, once;
// and the directory a program was started with among those it says
// whatever became of the list.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, statSync, cpSync, realpathSync, readdirSync, utimesSync } from 'node:fs';
import { request } from 'node:http';
import * as paths from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

// (a path is said with `/` between its names on every system, as the
// program says it: on Windows node would say `\`)
const windows = process.platform === 'win32';
const slashed = path => (windows ? path.replace(/\\/g, '/') : path);
const join = (...names) => slashed(paths.join(...names)), resolve = (...names) => slashed(paths.resolve(...names));

const [app_dir, data_dir, work_dir] = process.argv.slice(2, 5).map(p => p && resolve(p));
if (!work_dir) {
  console.log('usage: node open.mjs <app-dir> <data-dir> <work-dir>');
  process.exit(2);
}
const serve = join(app_dir, 'dazy-serve'), page = join(app_dir, 'page');
const { Desk } = await import(pathToFileURL(join(page, 'desk.mjs')).href);

const failures = [];
let failed = 0, checks = 0;
const check = (ok, text) => { checks++; if (!ok) { failed++; if (failures.length < 12) failures.push(text); } };

// ---- two directories with a document each, one that goes, and what is kept for the user ----
mkdirSync(work_dir, { recursive: true });
const work = slashed(realpathSync.native(work_dir));
const one = join(work, 'one'), two = join(work, 'two with a blank'), gone = join(work, 'gone'), kept = join(work, 'config');
for (const dir of [one, two, gone, join(kept, 'dazy'), join(work, 'elsewhere')]) mkdirSync(dir, { recursive: true });
for (const name of ['letter.xml', 'letter.dtd', 'letter.dsl', 'xml.dcl']) cpSync(join(data_dir, name), join(one, name));
for (const name of ['book.xml', 'book.dtd', 'book.dsl', 'xml.dcl']) cpSync(join(data_dir, name), join(two, name));
cpSync(join(data_dir, 'xml.dcl'), join(gone, 'xml.dcl'));
for (const ending of ['aff', 'dic']) cpSync(join(data_dir, 'letter.' + ending), join(work, 'elsewhere', 'words.' + ending));
const env = more => ({ ...process.env, XDG_CONFIG_HOME: kept, ...more });

// the program started: its address when it has said it
const running = [];
const started = (args, more = {}) => new Promise((done, fail) => {
  const given = env(more);
  if (!('DAZY_DIALOG' in more)) delete given.DAZY_DIALOG;
  const child = spawn(serve, ['--page', page, '--no-fonts', ...args], { env: given, stdio: ['ignore', 'pipe', 'pipe'] });
  running.push(child);
  let said = '';
  const late = setTimeout(() => fail(new Error(`the program did not say its address: ${said}`)), 10000);
  child.stdout.on('data', data => {
    said += data;
    const found = /^dazy: (http:\S+)$/m.exec(said);
    if (found) { clearTimeout(late); done({ child, address: found[1].replace(/\/$/, ''), said: () => said }); }
  });
  child.on('exit', () => { clearTimeout(late); fail(new Error(`the program ended: ${said}`)); });
});
// ... and one that says something and ends (a directory handed to the one that runs)
const once = (args, more = {}) => {
  const given = env(more);
  delete given.DAZY_DIALOG;
  const result = spawnSync(serve, ['--page', page, '--no-fonts', ...args], { env: given, encoding: 'utf8', timeout: 10000 });
  return { status: result.status, said: (result.stdout ?? '').trim() };
};
// a request with the fields it is given: { status, text }
const asked = (address, method, path, headers = {}) => new Promise(done => {
  const url = new URL(address);
  const r = request({ host: url.hostname, port: url.port, method, path, headers }, answer => {
    const pieces = [];
    answer.on('data', piece => pieces.push(piece));
    answer.on('end', () => done({ status: answer.statusCode, text: Buffer.concat(pieces).toString('utf8') }));
  });
  r.on('error', () => done({ status: 0, text: '' }));
  r.end();
});
const said = async (address, path) => JSON.parse((await asked(address, 'GET', path)).text);
const PAGE = { 'X-Dazy': '1' };

try {
  // ---- started without a directory ----
  const first = await started([], { DAZY_DIALOG: one });
  const a = first.address;
  let config = await said(a, '/config');
  check(config.directory === null && config.document === '' && config.stylesheet === '', `started without a directory, none is open: ${JSON.stringify(config)}`);
  check((await asked(a, 'GET', '/tree')).status === 404 && (await asked(a, 'GET', '/file/letter.xml')).status === 404, 'and no file is reached');
  let desk = await said(a, '/desk');
  check(desk.started === '' && desk.dialog === true && desk.directories.length === 0, `what there is to open: nothing yet -- ${JSON.stringify(desk)}`);
  check((await asked(a, 'GET', '/')).status === 200 && (await asked(a, 'GET', '/?open')).status === 200, 'the page is handed out');
  // what it wrote for the user alone
  const instance = join(kept, 'dazy', 'instance');
  const [port, secret] = existsSync(instance) ? readFileSync(instance, 'utf8').split('\n') : [];
  check(existsSync(instance) && (windows || (statSync(instance).mode & 0o777) === 0o600) && port === new URL(a).port && /^[0-9a-f]{32}$/.test(secret ?? ''),
    `where it listens and its secret, in a file the user alone reads: mode ${existsSync(instance) ? (statSync(instance).mode & 0o777).toString(8) : 'none'}, port ${port}`);

  // ---- a directory opened through the system's dialog ----
  check((await asked(a, 'PUT', '/open')).status === 403, 'a directory is not opened for a request without the page\'s field');
  check((await asked(a, 'PUT', '/open', { ...PAGE, Origin: 'http://elsewhere.example' })).status === 403, 'nor for a page of another site');
  let opened = await asked(a, 'PUT', '/open', PAGE);
  const key_one = opened.status === 200 ? JSON.parse(opened.text).key : '';
  check(opened.status === 200 && /^[0-9a-f]{16}$/.test(key_one) && JSON.parse(opened.text).path === one, `the directory the user chose is open, under a key: ${opened.status} ${opened.text}`);
  check(JSON.parse((await asked(a, 'PUT', '/open', PAGE)).text).key === key_one, 'the same key whenever it is opened');
  desk = await said(a, '/desk');
  check(desk.directories.length === 1 && desk.directories[0].key === key_one && desk.directories[0].path === one, 'and it is the directory opened last');
  config = await said(a, `/d/${key_one}/config`);
  check(config.directory?.key === key_one && config.directory.path === one && config.document === '', `asked under its key: ${JSON.stringify(config)}`);
  const tree = await said(a, `/d/${key_one}/tree`);
  check(tree.map(f => f[0]).sort().join() === 'letter.dsl,letter.dtd,letter.xml,xml.dcl', `its files: ${tree.map(f => f[0]).join()}`);
  const letter = await asked(a, 'GET', `/d/${key_one}/file/letter.xml`);
  check(letter.status === 200 && letter.text === readFileSync(join(one, 'letter.xml'), 'utf8'), 'one of them, as it lies there');
  check((await asked(a, 'GET', '/d/0123456789abcdef/tree')).status === 404 && (await asked(a, 'GET', '/d/0123456789abcdef/file/letter.xml')).status === 404
    && (await asked(a, 'GET', '/tree')).status === 404, 'a key that is none, and no key, reach nothing');

  // (asked many times at once: one dialog at a time -- each is answered with the directory or told that a dialog is open, and the dialog is free again behind them)
  {
    const at_once = await Promise.all(Array.from({ length: 16 }, () => asked(a, 'PUT', '/open', PAGE)));
    check(at_once.every(answer => answer.status === 200 || answer.status === 409) && at_once.some(answer => answer.status === 200) && (await asked(a, 'PUT', '/open', PAGE)).status === 200,
      `a directory asked for sixteen times at once: ${at_once.map(answer => answer.status).join(' ')}`);
  }

  // ---- by its path: for a program of this user, never for the page ----
  const by_path = `/open?path=${encodeURIComponent(two)}`;
  check((await asked(a, 'PUT', by_path, PAGE)).status === 403, 'a directory is not opened by its path without the secret');
  check((await asked(a, 'PUT', by_path, { ...PAGE, 'X-Dazy-Secret': '0'.repeat(32) })).status === 403, 'nor with another');
  check((await asked(a, 'PUT', by_path, { ...PAGE, 'X-Dazy-Secret': secret, Origin: a })).status === 403, 'nor for a request that comes from a page, though it had the secret');
  check((await asked(a, 'PUT', by_path, { 'X-Dazy-Secret': secret })).status === 403, 'nor without the field of a request that changes something');
  check((await said(a, '/desk')).directories.length === 1, 'and nothing was opened by any of them');
  check((await asked(a, 'PUT', `/open?path=${encodeURIComponent(join(work, 'nowhere'))}`, { ...PAGE, 'X-Dazy-Secret': secret })).status === 404, 'with the secret, what is no directory is none');

  // ---- `dazy <directory>` in a terminal: handed to the program that runs ----
  const handed = once([two, 'book.xml', 'book.dsl']);
  const found = /^dazy: (http:\/\/127\.0\.0\.1:(\d+))\/\?d=([0-9a-f]{16})&document=book\.xml&stylesheet=book\.dsl$/.exec(handed.said);
  const key_two = found ? found[3] : '';
  check(handed.status === 0 && !!found && found[2] === port && key_two !== key_one, `a second program started with a directory hands it to the one that runs and says the address there: ${handed.status} ${handed.said}`);
  desk = await said(a, '/desk');
  check(desk.directories.map(d => d.path).join('|') === [two, one].join('|') && desk.directories[0].key === key_two, `the last opened first: ${desk.directories.map(d => d.path).join(' | ')}`);
  const alone = once([]);
  check(alone.status === 0 && alone.said === `dazy: ${a}/?open`, `started alone, it says the page of what there is to open: ${alone.said}`);
  check(once([join(work, 'nowhere')]).status === 1, 'what is no directory is said to be none');
  // (an option the program does not know, and one that lacks what it names, are no directory's name)
  for (const [args, what] of [[['--frobnicate'], '--frobnicate is no option'], [['--frobnicate', two], '--frobnicate is no option'], [[two, '--port'], '--port names nothing'], [['--dictionary'], '--dictionary names nothing']]) {
    const refused = once(args);
    check(refused.status === 2 && refused.said.startsWith(`dazy: ${what}`) && refused.said.includes('usage: dazy-serve') && !refused.said.includes('http:'),
      `"${args.join(' ').replace(two, '<directory>')}" is refused, with what is wrong and how the program is started: ${refused.status} ${refused.said.split('\n')[0]}`);
  }
  check((await said(a, '/desk')).directories.length === 2, 'and none of them opened anything');

  // ---- two directories at once, each its own ----
  check((await asked(a, 'GET', `/d/${key_two}/file/book.xml`)).status === 200 && (await asked(a, 'GET', `/d/${key_two}/file/letter.xml`)).status === 404
    && (await asked(a, 'GET', `/d/${key_one}/file/letter.xml`)).status === 200 && (await asked(a, 'GET', `/d/${key_one}/file/book.xml`)).status === 404,
    'two directories are open, and each key reaches its own files only');
  check((await asked(a, 'GET', `/d/${key_one}/file/..%2Ftwo%20with%20a%20blank%2Fbook.xml`)).status === 404, 'no path climbs from one into the other');
  const desk_one = new Desk(a, key_one), desk_two = new Desk(a, key_two);
  const book = readFileSync(join(two, 'book.xml')), changed = new TextEncoder().encode(new TextDecoder().decode(book).replace('</book>', '<!-- written -->\n</book>'));
  check(changed.length > book.length && await desk_two.write('book.xml', changed) && readFileSync(join(two, 'book.xml')).equals(Buffer.from(changed)) && !existsSync(join(one, 'book.xml')),
    'a file written under a key is written in that directory');
  check(!await desk_one.write('book.xml', changed) && !existsSync(join(one, 'book.xml')), 'and not in the other, which has no such file');
  check(await desk_one.make('part/new.xml', changed) && existsSync(join(one, 'part', 'new.xml')) && !existsSync(join(two, 'part')), 'a file made under a key is made there');
  rmSync(join(one, 'part'), { recursive: true });
  const read = await desk_two.files();
  check(Object.keys(read.files).sort().join() === '/work/book.dsl,/work/book.dtd,/work/book.xml,/work/xml.dcl', `the page's desk at a key reads that directory: ${Object.keys(read.files).sort().join()}`);
  const last = await desk_one.last();
  check(last.directories.length === 2 && last.dialog === true && (await desk_one.config()).directory.key === key_one, 'and says what there is to open');
  const through = await desk_one.open();
  check(through.key === key_one && through.path === one, `the page's desk asks for a directory: ${JSON.stringify(through)}`);

  // ---- one that is gone ----
  const third = await asked(a, 'PUT', `/open?path=${encodeURIComponent(gone)}`, { ...PAGE, 'X-Dazy-Secret': secret });
  const key_gone = third.status === 200 ? JSON.parse(third.text).key : '';
  check(third.status === 200 && (await said(a, '/desk')).directories.length === 3 && (await asked(a, 'GET', `/d/${key_gone}/file/xml.dcl`)).status === 200, 'a third is opened');
  rmSync(gone, { recursive: true });
  desk = await said(a, '/desk');
  check(desk.directories.length === 2 && !desk.directories.some(d => d.key === key_gone) && (await asked(a, 'GET', `/d/${key_gone}/file/xml.dcl`)).status === 404,
    'a directory that is gone is not among those opened last, and none of its files is there');

  // ---- the settings of a directory ----
  const settings = join(one, '.dazy', 'settings.json');
  check((await asked(a, 'PUT', `/d/${key_one}/settings?stylesheet=letter.dsl`)).status === 403 && !existsSync(settings), 'the settings are not written for a request without the page\'s field');
  check(!await desk_one.settle({ stylesheet: 'nope.dsl' }) && !await desk_one.settle({ stylesheet: '../two with a blank/book.dsl' }) && !await desk_one.settle({ document: '.dazy' }) && !existsSync(settings),
    'nor for what is no file of the directory');
  check(await desk_one.settle({ stylesheet: 'letter.dsl', declaration: 'xml.dcl' }) && existsSync(settings)
    && JSON.stringify(JSON.parse(readFileSync(settings, 'utf8'))) === JSON.stringify({ stylesheet: 'letter.dsl', declaration: 'xml.dcl' }),
    `a stylesheet chosen is the directory's own: ${existsSync(settings) ? readFileSync(settings, 'utf8') : 'not written'}`);
  config = await desk_one.config();
  check(config.stylesheet === 'letter.dsl' && config.declaration === 'xml.dcl' && config.document === '', `and it is opened with it: ${JSON.stringify(config)}`);
  check(await desk_one.settle({ document: 'letter.xml' }) && JSON.stringify(JSON.parse(readFileSync(settings, 'utf8'))) === JSON.stringify({ document: 'letter.xml', stylesheet: 'letter.dsl', declaration: 'xml.dcl' }),
    'what is not named stays');
  check((await asked(a, 'GET', `/d/${key_one}/file/.dazy/settings.json`)).status === 404 && !(await desk_one.tree()).some(f => f[0].includes('.dazy')), 'the settings are not among what the directory hands out');
  check((await desk_two.config()).stylesheet === '' && !existsSync(join(two, '.dazy')), 'and they are that directory\'s alone');
  // (a file that is no JSON says nothing, and is no error)
  mkdirSync(join(two, '.dazy'));
  writeFileSync(join(two, '.dazy', 'settings.json'), '{ "stylesheet": ');
  check((await desk_two.config()).stylesheet === '' && (await desk_two.config()).directory.key === key_two, 'settings that are not read say nothing');
  rmSync(join(two, '.dazy'), { recursive: true });

  // ---- a program with a port of its own: the old way of starting, and what is named there before the settings ----
  const second = await started(['--port', '0', one, 'letter.xml', 'other.dsl'], { DAZY_DIALOG: '' });
  const b = second.address;
  check(b !== a && readFileSync(instance, 'utf8').split('\n')[0] === port, 'a program with a port of its own does not ask the one that runs, and does not take its place');
  config = await said(b, '/config');
  check(config.document === 'letter.xml' && config.stylesheet === 'other.dsl' && config.declaration === 'xml.dcl' && config.directory.key === key_one && config.directory.path === one,
    `what is named at the start before what the settings say, and the settings where nothing is named: ${JSON.stringify(config)}`);
  check((await said(b, '/tree')).length === 4 && (await asked(b, 'GET', '/file/letter.xml')).status === 200 && (await said(b, '/desk')).started === key_one
    && (await asked(b, 'GET', `/d/${key_one}/file/letter.xml`)).status === 200, 'its address is that directory\'s, as it was, and its key\'s too');
  check((await asked(b, 'PUT', '/open', PAGE)).status === 204, 'a dialog in which nothing is chosen opens nothing');
  check((await asked(b, 'PUT', by_path, { ...PAGE, 'X-Dazy-Secret': secret })).status === 403, 'and the secret of another program is not its own');
  const nowhere = await started(['--port', '0'], { DAZY_DIALOG: join(work, 'nowhere') });
  check((await asked(nowhere.address, 'PUT', '/open', PAGE)).status === 404, 'what the dialog says and is no directory opens nothing');

  // ---- the dictionaries of the user's settings, behind those named at the start ----
  writeFileSync(join(kept, 'dazy', 'settings.json'), JSON.stringify({ dictionaries: { xx: join(work, 'elsewhere', 'words'), en: '/nowhere/en' } }));
  const worded = await started(['--port', '0', '--dictionary', `en=${join(work, 'elsewhere', 'words')}`, one]);
  config = await said(worded.address, '/config');
  check(config.dictionaries.join() === 'en,xx', `the dictionaries named at the start, then those of the user's settings: ${config.dictionaries.join()}`);
  const rules = readFileSync(join(work, 'elsewhere', 'words.aff'), 'utf8');
  check((await asked(worded.address, 'GET', '/dictionary/xx.aff')).text === rules && (await asked(worded.address, 'GET', '/dictionary/en.aff')).text === rules,
    'each read where it lies; one named twice is the one named at the start');

  // ---- programs started at the same moment: none of their directories is lost ----
  // (the list of those opened last is read, changed and written by each)
  {
    const stop = child => new Promise(done => { child.removeAllListeners('exit'); child.on('exit', done); child.kill(); });
    let lost = [], left = '', unlisted = 0;
    const rounds = 5, each = 6;
    for (let round = 0; round < rounds; round++) {
      const config_of = join(work, 'together', `config ${round}`), dirs = [];
      for (let i = 0; i < each; i++) {
        dirs.push(join(work, 'together', `${round}-${i}`));
        mkdirSync(dirs[i], { recursive: true });
        cpSync(join(data_dir, 'xml.dcl'), join(dirs[i], 'xml.dcl'));
      }
      const programs = await Promise.all(dirs.map(dir => started(['--port', '0', dir], { XDG_CONFIG_HOME: config_of })));
      const kept_now = readFileSync(join(config_of, 'dazy', 'directories'), 'utf8').split('\n').filter(l => l);
      for (const dir of dirs) if (kept_now.filter(l => l === dir).length !== 1) lost.push(`round ${round}: ${dir.slice(work.length + 1)} ${kept_now.filter(l => l === dir).length} times among ${kept_now.length}`);
      // each says them all, the one that was started first too
      for (const program of programs) if ((await said(program.address, '/desk')).directories.length !== each) unlisted++;
      const beside = readdirSync(join(config_of, 'dazy')).sort().join();
      if (beside !== 'directories') left = beside;
      await Promise.all(programs.map(program => stop(program.child)));
    }
    check(lost.length === 0, `${each} programs started at once, ${rounds} times: every directory among those opened last, once -- ${lost.slice(0, 4).join('; ')}`);
    check(unlisted === 0 && left === '', `each of them says all of them, and nothing is left beside the list: ${unlisted} that did not, "${left}"`);
    // a turn left by a program that ended with it -- one made some seconds ago -- is taken away and taken anew
    const config_of = join(work, 'together', 'config left'), dir = join(work, 'together', '0-0');
    const turn = join(config_of, 'dazy', 'directories.turn');
    mkdirSync(turn, { recursive: true });
    const long_ago = new Date(Date.now() - 60000);
    utimesSync(turn, long_ago, long_ago);
    const began = Date.now(), late = await started(['--port', '0', dir], { XDG_CONFIG_HOME: config_of });
    check(readFileSync(join(config_of, 'dazy', 'directories'), 'utf8') === dir + '\n' && readdirSync(join(config_of, 'dazy')).join() === 'directories' && Date.now() - began < 8000,
      `a turn nobody gave back is passed over: ${readdirSync(join(config_of, 'dazy')).join()} after ${Date.now() - began} ms`);
    // ... by six that find it at the same moment too: every directory in the list, once
    {
      const config_six = join(work, 'together', 'config left by six'), dirs = [];
      for (let i = 0; i < each; i++) dirs.push(join(work, 'together', `0-${i}`));
      mkdirSync(join(config_six, 'dazy', 'directories.turn'), { recursive: true });
      utimesSync(join(config_six, 'dazy', 'directories.turn'), long_ago, long_ago);
      const programs = await Promise.all(dirs.map(d => started(['--port', '0', d], { XDG_CONFIG_HOME: config_six })));
      const kept_now = readFileSync(join(config_six, 'dazy', 'directories'), 'utf8').split('\n').filter(l => l);
      check(dirs.every(d => kept_now.filter(l => l === d).length === 1) && readdirSync(join(config_six, 'dazy')).join() === 'directories',
        `six programs started at once where a turn was left: every directory among those opened last, once -- ${kept_now.length} of ${each}, beside the list "${readdirSync(join(config_six, 'dazy')).join()}"`);
      await Promise.all(programs.map(program => stop(program.child)));
    }
    // A TURN THAT IS ANOTHER'S IS NOT TAKEN AWAY: while one holds it -- this test, which makes it anew again and again as programs that follow each other would --
    // a program waits, and the turn it did not have is still there when it has gone on without it
    {
      const config_held = join(work, 'together', 'config held'), held = join(config_held, 'dazy', 'directories.turn');
      mkdirSync(held, { recursive: true });
      let holding = true, taken_away = 0;
      const holder = (async () => {
        while (holding) {
          await new Promise(done => setTimeout(done, 200));
          if (!holding) break;
          if (!existsSync(held)) { taken_away++; mkdirSync(held, { recursive: true }); } else { const now = new Date(); utimesSync(held, now, now); }
        }
      })();
      const began_held = Date.now(), waiting = await started(['--port', '0', dir], { XDG_CONFIG_HOME: config_held });
      const waited = Date.now() - began_held;
      holding = false;
      await holder;
      check(taken_away === 0 && existsSync(held) && waited > 2500 && waited < 8000, `a turn another holds is waited for, four seconds by the clock, and not taken away: taken away ${taken_away} times, ${existsSync(held) ? 'there' : 'gone'} after ${waited} ms`);
      check((await said(waiting.address, '/desk')).directories.some(d => d.path === dir), 'and the program says its directory all the same');
      await stop(waiting.child);
    }
    // THE DIRECTORY A PROGRAM WAS STARTED WITH IS ALWAYS AMONG THOSE IT SAYS, whatever became of the list
    writeFileSync(join(config_of, 'dazy', 'directories'), join(work, 'together', '0-1') + '\n');
    const now = await said(late.address, '/desk');
    check(now.directories.length === 2 && now.directories[0].path === dir && now.directories[0].key === now.started && (await asked(late.address, 'GET', `/d/${now.started}/tree`)).status === 200,
      `a list that has lost the directory a program was started with: the program says it all the same -- ${JSON.stringify(now.directories.map(d => d.path.slice(work.length + 1)))}`);
    await stop(late.child);
  }

  // ---- what is kept: those opened last, as lines; nothing else of the user is touched ----
  const lines = readFileSync(join(kept, 'dazy', 'directories'), 'utf8').split('\n').filter(l => l);
  check(lines[0] === one && lines.includes(two) && lines.length <= 20 && readdirSync(join(kept, 'dazy')).sort().join() === 'directories,instance,settings.json',
    `kept for the user: ${readdirSync(join(kept, 'dazy')).sort().join()} -- ${lines.length} directories`);
} catch (error) {
  failed++;
  failures.push(String(error && error.stack || error));
} finally {
  for (const child of running) { child.removeAllListeners('exit'); child.kill(); }
}

if (failed > 0) {
  console.log(`dazy-open: FAIL -- ${failed} of ${checks}`);
  for (const text of failures) console.log(text);
  process.exit(1);
}
console.log(`dazy-open: PASS (${checks} checks: started without a directory; a directory opened through the system's dialog, its answer given, and by its path for a program that has read the secret of the one that runs -- never for a page; a directory named in a terminal handed to the program that runs; two directories open at once, each its own; the directories opened last; a directory's own settings, and what is named at the start before them; the dictionaries of the user's settings; the old way of starting; programs started at the same moment, none of their directories lost, also where a turn was left, and a turn that is held waited for and not taken away; a program's own directory always among those it says; the dialog asked for sixteen times at once; an option that is none, and one without what it names, refused with the status 2)`);

// The text field for phones (n81): when a text counts as arrived in the
// terminal, sending, the draft, and putting scrolled windows back.
// tests/browser/test-compose.mjs has the page around it.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '..', 'claude-workbench', 'image-service', 'public');
const field = require(path.join(PUBLIC, 'compose-field.js'));
const { sanitizeForClipboard } = require(path.join(PUBLIC, 'terminal-clipboard.js'));

// Screens as Claude Code 2.1.355 drew them at 45 columns.
const RULE = '─'.repeat(45);
// A screen is a list of [characters, look]; `grey` is a suggestion or a hint.
const claude = (prompt, above = '') => [
    [`${above}\n${RULE}\n❯ `, 'grey'], [prompt, 'typed'], [`\n${RULE}\n  ⏵⏵ auto mode on (shift+tab to cycle)`, 'grey']];

test('a wrapped and indented text has arrived', () => {
    const text = 'Hallo Welt, das ist ein längerer Satz über zwei Zeilen im Feld.';
    const after = claude('Hallo Welt, das ist ein längerer Satz      \n  über zwei Zeilen im Feld. ');
    assert.equal(field.hasArrived(claude(''), after, text), true);
    assert.equal(field.hasArrived(claude(''), claude(''), text), false);
});

test('several lines have arrived', () => {
    assert.equal(field.hasArrived(claude(''), claude('eins\n  zwei\n  drei'), 'eins\nzwei\ndrei'), true);
});

test('a text that already stands above counts only once it is there again', () => {
    const above = '❯ ja\n● Antwort fertig.';
    assert.equal(field.hasArrived(claude('', above), claude('', above), 'ja'), false);
    assert.equal(field.hasArrived(claude('', above), claude('ja', above), 'ja'), true);
});

test('a long text arrives as a placeholder, also next to an earlier one', () => {
    const text = 'Wort '.repeat(400);
    const one = claude('[Pasted text #1]\n  paste again to expand');
    const two = claude('[Pasted text #1 +5 lines] [Pasted text #2 +120 lines]');
    assert.equal(field.hasArrived(claude(''), one, text), true);
    assert.equal(field.hasArrived(one, one, text), false);
    assert.equal(field.hasArrived(one, two, text), true);
});

test('a screen that changes without the text does not count', () => {
    const menu = [['Select model\n❯ 1. Default ✔\n  2. Opus\n  enter to save · esc to cancel', '']];
    assert.equal(field.hasArrived(claude('', '✶ Blanching…'), claude('', '✻ Spelunking…'), 'Wie warm ist es'), false);
    assert.equal(field.hasArrived(claude(''), menu, 'Wie warm ist es'), false);
});

test('emoji, accents and joined characters are found however the terminal keeps them', () => {
    assert.equal(field.hasArrived(claude(''), claude('Größe prüfen 👍'), 'Größe prüfen 👍'), true);
    assert.equal(field.hasArrived(claude(''), claude('Gr\u00f6\u00dfe'), 'Gro\u0308\u00dfe'), true);
    assert.equal(field.hasArrived(claude(''), claude('gut ❤'), 'gut ❤\ufe0f'), true);
    assert.equal(field.hasArrived(claude(''), claude('👨👩'), '👨\u200d👩'), true);
});

const LONG = 'Schau dir bitte die Heizung im Keller genau an und sag mir, warum sie nachts so oft anspringt, '
    + 'obwohl die Temperatur im Speicher noch hoch genug ist. Danach pruefe die Pumpe und das Ventil am Rand.';

// Nine rows, as with a phone's keyboard open: only the middle of it is there.
test('a part of a long text is enough where Claude cuts its input off', () => {
    const cut = claude('oft anspringt, obwohl die Temperatur im\n  Speicher noch hoch genug ist. Danach ');
    assert.equal(field.hasArrived(claude(''), cut, LONG), true);
    assert.equal(field.hasArrived(cut, cut, LONG), false);
    // A few words in common are not a part of it.
    assert.equal(field.hasArrived(claude(''), claude('', 'Die Temperatur im Keller'), LONG), false);
});

test('a text that Claude suggested in grey counts once it is typed', () => {
    const suggested = [[`${RULE}\n❯ `, 'grey'], ['run the tests', 'grey'], [`\n${RULE}`, 'grey']];
    assert.equal(field.hasArrived(suggested, claude('run the tests'), 'run the tests'), true);
    assert.equal(field.hasArrived(suggested, suggested, 'run the tests'), false);
    const hint = [['❯ ', 'typed'], ['\n? for shortcuts', 'grey']];
    assert.equal(field.hasArrived(hint, claude('?'), '?'), true);
});

test('an uploaded image\'s path arrives as a placeholder', () => {
    assert.equal(field.hasArrived(claude(''), claude('[Image #1]'), '/data/images/pasted-1.png'), true);
});

test('emoji a terminal drops do not hide the rest of the text', () => {
    assert.equal(field.hasArrived(claude(''), claude('👍 gut 👨👩'), '👍🏽 gut 👨‍👩‍👧'), true);
    assert.equal(field.hasArrived(claude(''), claude('👍'), '👍'), true);
    assert.equal(field.hasArrived(claude(''), claude(''), '👍'), false);
});

test('the screen is read with the look of every character', () => {
    const cell = (chars, color, dim) => ({ getChars: () => chars, getFgColorMode: () => 1, getFgColor: () => color, isDim: () => dim });
    const line = (...cells) => ({ length: cells.length, getCell: (x) => cells[x], translateToString: () => '' });
    const lines = [line(cell('x', 1, 0)), line(cell('a', 1, 0), cell('', 1, 0), cell('b', 2, 0), cell('c', 2, 1))];
    const term = { rows: 1, buffer: { active: { viewportY: 1, getLine: (y) => lines[y] } } };
    const screen = field.readScreen(term);
    assert.equal(screen.map(([chars]) => chars).join(''), 'abc');
    assert.equal(new Set(screen.filter(([chars]) => chars).map(([, look]) => look)).size, 3);
});

test('nothing to look for has not arrived', () => {
    assert.equal(field.hasArrived([], claude('something'), ' \n '), false);
});

// A terminal whose program shows what is pasted, if it wants to.
function setup({ echo = true, delay = 1 } = {}) {
    const state = { log: [], screen: claude(''), waited: 0, waits: 0, term: null, onWait: () => {} };
    let shows = null;
    state.makeTerm = () => ({
        paste(text) {
            state.log.push(['paste', text]);
            if (echo) shows = { at: state.waits + delay, text };
        },
        input(data, user) { state.log.push(['input', data, user]); },
    });
    state.term = state.makeTerm();
    state.send = field.createSender({
        getTerm: () => state.term,
        readScreen: () => state.screen,
        sanitize: sanitizeForClipboard,
        wait: async (ms) => {
            state.waited += ms;
            state.waits++;
            if (shows && state.waits >= shows.at) state.screen = claude(shows.text);
            state.onWait();
        },
    });
    return state;
}

test('a text goes out as one paste, then Enter by itself', async () => {
    const s = setup({ delay: 3 });
    assert.equal(await s.send('eins\nzwei'), 'sent');
    assert.deepEqual(s.log, [['paste', 'eins\nzwei'], ['input', '\r', true]]);
    assert.equal(s.waited, 3 * 50 + 100);
});

test('control characters are dropped, line breaks stay, the end is trimmed', async () => {
    const s = setup();
    assert.equal(await s.send('a\r\nb\x1b[201~c \n\n'), 'sent');
    assert.equal(s.log[0][1], 'a\nb[201~c');
});

test('nothing but blanks sends nothing', async () => {
    const s = setup();
    assert.equal(await s.send(' \n\r\x1b '), 'empty');
    assert.deepEqual(s.log, []);
});

test('a text that never shows gets no Enter', async () => {
    const s = setup({ echo: false });
    assert.equal(await s.send('Wie warm ist es'), 'not-shown');
    assert.deepEqual(s.log, [['paste', 'Wie warm ist es']]);
    assert.equal(s.waited, 3000);
});

// The connection was slow, or the menu showed the text after all.
test('sending again does not paste a text twice that turned up late', async () => {
    const s = setup({ echo: false });
    assert.equal(await s.send(LONG), 'not-shown');
    s.screen = claude(LONG);
    assert.equal(await s.send(LONG), 'sent');
    assert.deepEqual(s.log, [['paste', LONG], ['input', '\r', true]]);
    // Done with: the same text later is a new one.
    s.screen = claude('');
    assert.equal(await s.send(LONG), 'not-shown');
    assert.equal(s.log.at(-1)[0], 'paste');
});

test('sending again pastes a text that was swallowed, or went to another terminal', async () => {
    const s = setup({ echo: false });
    await s.send(LONG);
    await s.send(LONG);
    assert.deepEqual(s.log.map(([what]) => what), ['paste', 'paste']);
    s.term = s.makeTerm();
    s.screen = claude(LONG);
    await s.send(LONG);
    assert.equal(s.log.at(-1)[0], 'paste');
});

// Closing the menu shows the conversation again, with the same answer in it.
test('a short text is not taken for one that turned up late', async () => {
    const s = setup({ echo: false });
    s.screen = [['Select model', '']];
    await s.send('ja');
    s.screen = claude('', '❯ ja');
    await s.send('ja');
    assert.deepEqual(s.log.map(([what]) => what), ['paste', 'paste']);
});

test('a second send while one is under way does nothing', async () => {
    const s = setup();
    const first = s.send('eins');
    assert.equal(await s.send('eins'), 'busy');
    assert.equal(await first, 'sent');
    assert.equal(s.log.length, 2);
    assert.equal(await s.send('zwei'), 'sent');
});

test('without a terminal nothing is sent', async () => {
    const s = setup();
    s.term = null;
    assert.equal(await s.send('a'), 'no-terminal');
    s.term = { input() {} };                 // ttyd's page is still loading
    assert.equal(await s.send('a'), 'no-terminal');
    s.term = { input() {}, paste() { throw new Error('gone'); } };
    assert.equal(await s.send('a'), 'no-terminal');
    s.term = s.makeTerm();
    assert.equal(await s.send('a'), 'sent');
});

test('a terminal that reloads meanwhile gets no Enter', async () => {
    for (const reloadAt of [1, 2]) {         // while looking; between text and Enter
        const s = setup();
        s.onWait = () => { if (s.waits === reloadAt) s.term = s.makeTerm(); };
        assert.equal(await s.send('eins'), 'not-shown', `reload at wait ${reloadAt}`);
        assert.equal(s.log.length, 1);
    }
});

test('a screen that cannot be read counts as not shown', async () => {
    const s = setup();
    Object.defineProperty(s, 'screen', { get() { if (s.log.length) throw new Error('gone'); return []; }, set() {} });
    assert.equal(await s.send('eins'), 'not-shown');
    assert.equal(s.log.length, 1);
});

test('what was typed while sending stays', () => {
    assert.equal(field.remaining('eins', 'eins'), '');
    assert.equal(field.remaining('eins\nund zwei', 'eins'), 'und zwei');
    assert.equal(field.remaining('Doch eins', 'eins'), 'Doch eins');
});

function fakeStorage() {
    const items = new Map();
    return {
        items,
        getItem: (k) => (items.has(k) ? items.get(k) : null),
        setItem: (k, v) => { items.set(k, String(v)); },
        removeItem: (k) => { items.delete(k); },
    };
}

test('open state and draft are kept apart, and an empty draft leaves nothing', () => {
    const local = fakeStorage();
    const session = fakeStorage();
    const memory = field.createMemory({ local, session });
    assert.deepEqual([memory.isOpen(), memory.draft()], [false, '']);
    memory.setOpen(true);
    memory.setDraft('Entwurf');
    const again = field.createMemory({ local, session });
    assert.deepEqual([again.isOpen(), again.draft()], [true, 'Entwurf']);
    assert.deepEqual([...local.items.keys()], ['claude-workbench.compose-open']);
    assert.deepEqual([...session.items.keys()], ['claude-workbench.compose-draft']);
    again.setOpen(false);
    again.setDraft('');
    assert.equal(local.items.size + session.items.size, 0);
});

test('storage that is missing or refuses does not matter', () => {
    const refuse = () => { throw new Error('denied'); };
    for (const storage of [null, { getItem: refuse, setItem: refuse, removeItem: refuse }]) {
        const memory = field.createMemory({ local: storage, session: storage });
        assert.deepEqual([memory.isOpen(), memory.draft()], [false, '']);
        memory.setOpen(true);
        memory.setOpen(false);
        memory.setDraft('x');
        memory.setDraft('');
    }
});

function fakeWindow(x, y, parent) {
    const win = { scrollX: x, scrollY: y, moves: 0 };
    win.parent = parent || win;
    win.scrollTo = (toX, toY) => { win.moves++; win.scrollX = toX; win.scrollY = toY; };
    return win;
}

test('every window around the field goes back to where it was', () => {
    const top = fakeWindow(0, 10);
    const middle = fakeWindow(0, 0, top);
    const own = fakeWindow(0, 0, middle);
    const before = field.scrollPositions(own);
    top.scrollY = 90;
    middle.scrollY = 40;
    field.restoreScroll(before);
    assert.deepEqual([own.scrollY, middle.scrollY, top.scrollY], [0, 0, 10]);
    assert.equal(own.moves, 0, 'one that did not move is left alone');
});

test('a window of another origin ends the list, one that throws spoils nothing', () => {
    const foreign = {};
    for (const name of ['parent', 'scrollX', 'scrollY', 'scrollTo']) {
        Object.defineProperty(foreign, name, { get() { throw new Error('cross-origin'); } });
    }
    const middle = fakeWindow(0, 0, foreign);
    const own = fakeWindow(0, 0, middle);
    const before = field.scrollPositions(own);
    assert.equal(before.length, 2);
    own.scrollY = 5;
    own.scrollTo = () => { throw new Error('gone'); };
    middle.scrollY = 5;
    field.restoreScroll(before);
    assert.equal(middle.scrollY, 0);
});

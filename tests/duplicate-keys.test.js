const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAllDocuments } = require('yaml');
const { parseYaml } = require('../out/yaml');
const { highlight } = require('../out/highlighting');
const { loadShell } = require('../out/shell');
test('Линейная проверка сохраняет диагностику yaml для разных видов ключей', () => {
  const cases = [
    'a: 1\na: 2\na: 3\n',
    '{a: 1, a: 2, "a": 3}',
    'a: {b: 1, b: 2}\na: [1, 2]',
    ': 1\n: 2',
    '{null: 1, ~: 2, true: 3, True: 4, 1: 5, 0x1: 6}',
    '{.nan: 1, .nan: 2, .inf: 3, .inf: 4, -0: 5, 0: 6}',
    '? [a, b]\n: 1\n? [a, b]\n: 2',
    '? {a: 1}\n: x\n? {a: 1}\n: y',
    '? &x key\n: 1\n? *x\n: 2\n? *x\n: 3',
    '!!str a: 1\n!custom a: 2',
    'a: 1\n---\na: 2\na: 3\n',
    '\uFEFFa: 1\r\na: 2\r\n',
    'long: 0\n' + 'x'.repeat(100) + ': 1\n' + 'x'.repeat(100) + ': 2',
    'a: [1, 2\na: x',
    'root:\n  a: 1\n  a: 2\n',
    '?\n: 1\n?\n: 2\n',
    '[a: 1, a: 2]'
  ];
  const diagnostics = docs => docs.map(d => d.errors.map(e => ({ code: e.code, pos: e.pos, message: e.message, linePos: e.linePos }))
    .sort((a, b) => a.pos[0] - b.pos[0] || a.code.localeCompare(b.code)));
  for (const text of cases) {
    assert.deepEqual(diagnostics(parseYaml(text)), diagnostics(parseAllDocuments(text, {keepSourceTokens: true})), text);
  }
});
test('Дубликат сохраняет диагностику и независимый скрипт', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  const text = 'good: {script: echo $OK}\njob: {script: echo $BAD, script: echo $OTHER}';
  const tokens = highlight(grammar, text, [], {});
  assert(tokens.some(t => text.slice(t.start, t.end) === '$OK'));
  assert.equal(parseYaml(text)[0].errors[0].code, 'DUPLICATE_KEY');
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadShell } = require('../out/shell');
const { highlight } = require('../out/highlighting');
test('Индекс сохраняет фильтры ссылок, шаблоны и позиции после правки', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  let text = 'shared: &s [echo $A, echo $B]\na: {script: *s}\nb: {script: *s}\n';
  const tokens = (value, options) => highlight(grammar, value, [], options)
    .map(t => [t.type, value.slice(t.start, t.end), t.start]);
  assert.equal(tokens(text, {}).length, 4);
  assert.equal(tokens(text, { excluded: ['a.script.0', 'b.script.1'] }).length, 4);
  assert.equal(tokens(text, { excluded: ['a.script', 'b.script.1'] }).length, 2);
  assert.equal(tokens(text, { excluded: ['shared'] }).length, 0);
  text = text.replace('echo $A', 'echo $EDIT');
  assert(tokens(text, {}).some(t => t[1] === '$EDIT' && t[2] === text.indexOf('$EDIT')));
  assert.deepEqual(tokens(text.replace(/script: \*s/g, 'unused: *s'), {}), []);
  const azure = 'shared: &s echo $(Build.Id) $TAG\nsteps: [{bash: *s}, {bash: *s}]\njob: {script: *s}\n';
  const result = tokens(azure, { file: 'azure-pipelines.yml' });
  assert(!result.some(t => t[1].includes('Build.Id')));
  assert.equal(result.filter(t => t[1] === '$TAG').length, 1);
});

function positions(grammar, text, options = {}, rules = []) {
  return highlight(grammar, text, rules, options).map(t => [t.start, t.end]);
}

function expected(text) {
  return ['echo', '$TAG'].map(word => [text.indexOf(word), text.indexOf(word) + word.length]);
}

test('Глубина 3000 и 999 обращений оставляют одну пару токенов в определении', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  const repeated = 'base: &s [echo $TAG]\n' +
    Array.from({ length: 999 }, (_, i) => `job${i}: {script: *s}`).join('\n');
  for (const text of [require('./alias-chain').chain(3000), repeated]) {
    assert.deepEqual(positions(grammar, text), expected(text));
  }
});

test('Исключения проверяются на всём пути к аргументу и только для этой ссылки', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  const text = 'body: &cmd echo $TAG\nshared: &list [-c, *cmd]\njob: {command: [sh], args: *list}\n';
  const other = text + 'other: {script: *cmd}\n';
  for (const path of ['shared', 'shared.1', 'job.args.1', 'body']) {
    const options = { excluded: [path] };
    assert.deepEqual(positions(grammar, text, options), [], path);
    assert.deepEqual(positions(grammar, other, options), path === 'body' ? [] : expected(other));
  }
  assert.deepEqual(positions(grammar, text, { excluded: ['shared.0'] }), expected(text));
  const custom = text.replace('command: [sh], args', 'custom').replace('[-c,', '[null,');
  const rules = [{ files: ['*'], paths: ['job.custom'], language: 'sh' }];
  assert.deepEqual(positions(grammar, custom, {}, rules), expected(custom));
  for (const path of ['shared', 'shared.1', 'job.custom.1', 'body']) {
    assert.deepEqual(positions(grammar, custom, { excluded: [path] }, rules), []);
  }
  for (const source of [text, custom]) {
    assert.deepEqual(positions(grammar, source.replace('&list', '&list !reference'), {}, rules), []);
  }
});

test('Самостоятельный вызов не зависит от порядка и наличия пары с Python', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  const base = 'shared: &list [sh, -c, echo $TAG, "sh -c extra"]\n';
  const a = 'a: {command: *list}\n';
  const b = 'b: {command: [python], args: *list}\n';
  for (const text of [base + a + b, base + b + a, base + a]) {
    assert.deepEqual(positions(grammar, text), expected(text));
    assert.deepEqual(positions(grammar, text, { excluded: ['a.command.2'] }), []);
  }
  assert.deepEqual(positions(grammar, base + b), []);
  const split = 'shared: &list [-c, echo $TAG, "sh -c extra"]\na: {command: [sh], args: *list}';
  assert.deepEqual(positions(grammar, split), expected(split));
});

test('Compose учитывает разрешённые сервисы и второй доллар в общем списке', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  const list = '[sh, -c, echo $$TAG $APP]';
  const base = 'shared: &list ' + list + '\n';
  const one = base + 'services: {web: {command: *list}}';
  const both = base + 'services: {web: {command: *list}, api: {command: *list}}';
  const options = { file: 'compose.yml' };
  for (const text of ['services: {web: {command: ' + list + '}}', one, both,
    base + 'job: {command: *list}\n' + one.slice(base.length), one + '\njob: {command: *list}']) {
    assert.deepEqual(positions(grammar, text, options), expected(text));
  }
  assert.deepEqual(positions(grammar, both, { ...options, excluded: ['services.web.command'] }), expected(both));
  assert.deepEqual(positions(grammar, both, { ...options, excluded: ['services.*.command.2'] }), []);
  const mixed = one + '\njob: {command: *list}';
  const plain = positions(grammar, mixed, { ...options, excluded: ['services'] });
  assert(plain.some(([start, end]) => mixed.slice(start, end) === '$APP'));
});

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

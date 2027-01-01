const test = require('node:test');
const assert = require('node:assert/strict');
const { visit, isAlias } = require('yaml');
const { parseYaml, aliasResolver } = require('../out/yaml');
const { scripts } = require('../out/detection');
const { chain } = require('./alias-chain');

for (const depth of [1500, 3000]) {
  test(`Цепочка из ${depth} ссылок выбирает одну команду в начале`, () => {
    const text = chain(depth);
    assert.deepEqual(scripts(parseYaml(text)[0]).map(s => s.node.range[0]), [text.indexOf('echo')]);
  });
}

test('Разветвления, цикл и границы документов сохраняют независимые команды', () => {
  const text = chain(35, true) + '\n---\nscript: &s [*s, echo $OK, *x0]\njob: {script: echo $NEXT}';
  assert.deepEqual(parseYaml(text).flatMap(doc => scripts(doc)).map(s => s.node.value),
    ['echo $TAG', 'echo $OK', 'echo $NEXT']);
});

test('Индекс разрешает алиасы как yaml, включая ключи, переопределения и циклы', () => {
  for (const text of [
    'base: &x echo $A\na: *x\nnext: &x echo $B\nb: *x\n',
    'base: &x [echo $A, *x]\na: *x\n',
    'a: *missing\nbase: &x echo $A\nb: *x\n',
    '? &key abc\n: echo $A\nvalue: *key\n',
    'base: &x echo $A\na: *x\n---\nb: *x\nbase: &x echo $B\nc: *x\n'
  ]) {
    for (const doc of parseYaml(text)) {
      const resolve = aliasResolver(doc);
      visit(doc, { Alias(_key, node) { assert.equal(resolve(node), node.resolve(doc)); } });
    }
  }
});

test('Повторные определения выбираются в исходных позициях без устаревшего результата', () => {
  const text = 'base: &x echo $A\na: {script: *x}\nnext: &x echo $B\nb: {script: *x}\n';
  const selected = text => parseYaml(text).flatMap(doc => scripts(doc)).map(s => [s.node.value, s.node.range[0]]);
  assert.deepEqual(selected(text), [['echo $A', text.indexOf('echo $A')], ['echo $B', text.indexOf('echo $B')]]);
  assert.deepEqual(selected(text.replace('echo $A', 'echo $EDIT')), [
    ['echo $EDIT', text.indexOf('echo $A')], ['echo $B', text.indexOf('echo $B') + 3]
  ]);
  const noUse = text.replace('a: {script: *x}', 'a: null').replace('b: {script: *x}', 'b: null');
  assert.deepEqual(selected(noUse), []);
});

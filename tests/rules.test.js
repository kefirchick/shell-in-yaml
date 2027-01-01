const test = require('node:test');
const assert = require('node:assert/strict');
const { validRules } = require('../out/rules');
const { scripts } = require('../out/detection');
const { parseYaml } = require('../out/yaml');

test('Неверные настройки не скрывают корректные правила и встроенные скрипты', () => {
  const good = { files: ['**/*.yml'], paths: ['startup'], language: 'bash', extra: true };
  const invalid = [null, 'rule', 42, {}, [], { ...good, files: [] }, { ...good, paths: [] },
    { ...good, files: [''] }, { ...good, paths: ['  '] }, { ...good, files: ['a', null] },
    { ...good, language: 'python' }, { ...good, files: undefined }];
  for (const value of [undefined, null, false, 42, {}, '[]']) assert.deepEqual(validRules(value), []);
  assert.deepEqual(validRules([...invalid, good]), [good]);
  const text = 'startup: echo $A\nshell: bash\nrun: echo $B\n';
  const [doc] = parseYaml(text);
  const selected = rules => scripts(doc, validRules(rules)).sort((a, b) => a.node.range[0] - b.node.range[0])
    .map(s => s.node.value);
  assert.deepEqual(selected([good, ...invalid]), ['echo $A', 'echo $B']);
  assert.deepEqual(selected([{}]), ['echo $B']);
  assert.deepEqual(selected([good]), ['echo $A', 'echo $B']);
});

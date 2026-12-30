const test = require('node:test');
const assert = require('node:assert/strict');
const { excludedPaths } = require('../out/exclusions');

test('Фильтры совпадают совместно, маски и режимы допускают альтернативы', () => {
  const filters = [{ files: ['a', 'b'], languageIds: ['yaml', 'ci'], paths: ['*.script'] }];
  assert.deepEqual(excludedPaths(filters, 'ci', f => f === 'b'), ['*.script']);
  assert.deepEqual(excludedPaths(filters, 'yaml'), []);
  assert.deepEqual(excludedPaths(filters, 'other', () => true), []);
  assert.equal(excludedPaths([...filters, { languageIds: ['yaml'] }], 'yaml'), null);
  assert.equal(excludedPaths([{ files: ['a'] }], 'yaml', () => true), null);
});

test('Ошибочные исключения не отключают подсветку', () => {
  for (const value of [null, {}, [], [null, {}, { paths: [] }, { files: [1] },
    { paths: [''] }, { languageIds: ['yaml'], path: ['a'] }]]) {
    assert.deepEqual(excludedPaths(value, 'yaml', () => true), []);
  }
});

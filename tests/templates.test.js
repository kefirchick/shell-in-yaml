const test = require('node:test');
const assert = require('node:assert/strict');
const { intervals } = require('../out/templates');

for (const [format, parts] of [
  ['github', ['${{ "}}" }}', '${{ a }}', '${{ open']],
  ['gitlab', ["$[[ ']]' ]]"]],
  ['azure', ['$(Build.Id)', '$[ variables["]"] ]', '${{ x }}']],
  ['jinja', ['{% if x %}', '{{ name }}', "{# don't #}", '{% endif %}']],
  ['compose', ['${NAME:-${OTHER}}', '$VAR']]
]) {
  test('Соседние шаблоны ' + format, () => {
    const text = parts.join('');
    assert.deepEqual(intervals(text, new Set([format])).map(s => text.slice(s.start, s.end)), parts);
  });
}
test('Экранирование доллара и подстановка команды', () => {
  assert.deepEqual(intervals('$$HOME', new Set(['compose'])), [{ start: 0, end: 1 }]);
  assert.deepEqual(intervals('$(date -u)', new Set(['azure'])), []);
});

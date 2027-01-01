const test = require('node:test');
const assert = require('node:assert/strict');
const { loadShell } = require('../out/shell');
const { highlight } = require('../out/highlighting');
const { scripts } = require('../out/detection');
const { parseYaml } = require('../out/yaml');

test('GitLab !reference сохраняет YAML во всех ветках и через алиасы', async () => {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  for (const key of ['script', 'before_script', 'after_script', 'hooks.pre_get_sources_script']) {
    const field = key.includes('.') ? 'hooks:\n    pre_get_sources_script' : key;
    const text = 'ref: &r !reference [.base, script]\nbody: &s echo $GOOD\njob:\n  ' + field +
      ': [!reference [.base, script], *r, [echo $TAG], *s]\n';
    const rules = [{ files: ['*'], paths: ['ref', 'job.' + key], language: 'bash' }];
    for (const setting of [[], rules]) {
      const [doc] = parseYaml(text);
      const chosen = scripts(doc, setting).map(s => s.node.value).sort();
      assert.deepEqual(chosen, ['echo $GOOD', 'echo $TAG']);
      const tokens = highlight(grammar, text, setting, {});
      assert.equal(tokens.length, 4);
      assert(tokens.every(t => !text.slice(t.start, t.end).includes('script')));
    }
  }
  for (const body of [
    '!reference [sh, -c, echo $NO]', '!reference "sh -c echo"',
    '!reference {shell: bash, run: echo $NO}', '[!reference &hidden echo $NO, *hidden]'
  ]) {
    const text = 'script: ' + body;
    assert.deepEqual(highlight(grammar, text, [], {}), []);
  }
});

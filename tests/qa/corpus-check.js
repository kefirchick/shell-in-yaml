// Verify source positions against the data directory created by prepare.js.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { loadShell } = require('../../out/shell');
const { highlight } = require('../../out/highlighting');
const { parseYaml } = require('../../out/yaml');
const { scripts } = require('../../out/detection');
async function check(dir) {
  const grammar = await loadShell(path.join(__dirname, '../../tests/fixtures/shell-unix-bash.tmLanguage.json'));
  const report = {};
  for (const [file, previous, removed] of [
    ['gitlabhq/gitlabhq/.gitlab/ci/rails.gitlab-ci.yml', 551, 24],
    ['gitlabhq/gitlabhq/.gitlab/ci/frontend.gitlab-ci.yml', 353, 14]
  ]) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const tokens = highlight(grammar, text, [], { file });
    const onReference = tokens.filter(t => text.split('\n')[text.slice(0, t.start).split('\n').length - 1].includes('!reference'));
    assert.equal(onReference.length, 0);
    assert.equal(tokens.length, previous - removed);
    report[file] = { count: tokens.length, removed };
  }
  const redisFile = 'redis/redis/.github/workflows/daily.yml';
  const redisText = fs.readFileSync(path.join(dir, redisFile), 'utf8');
  const [redis] = parseYaml(redisText);
  const redisTokens = highlight(grammar, redisText, [], { file: redisFile });
  let arm = 0;
  for (const { value: job } of redis.get('jobs', true).items) {
    const runner = job.get('runs-on');
    if (runner === 'ubuntu-24.04-arm' || runner === 'ubuntu-22.04-arm') {
      arm++;
      assert(redisTokens.some(t => t.start >= job.range[0] && t.end <= job.range[1]));
    }
  }
  assert.equal(arm, 3);
  report[redisFile] = { count: redisTokens.length, armJobs: arm };
  const uvFile = 'astral-sh/uv/.github/workflows/ci.yml';
  const uvText = fs.readFileSync(path.join(dir, uvFile), 'utf8');
  const [uv] = parseYaml(uvText);
  const uvScripts = scripts(uv, [], { file: uvFile });
  assert.equal(uvScripts.length, 1);
  assert(uvText.slice(0, uvScripts[0].node.range[0]).split('\n').length >= 338);
  const uvTokens = highlight(grammar, uvText, [], { file: uvFile });
  assert(uvTokens.length > 0);
  assert(uvTokens.every(t => t.start >= uvScripts[0].node.range[0] && t.end <= uvScripts[0].node.range[1]));
  report[uvFile] = { count: uvTokens.length, selectedScripts: uvScripts.length };
  const argoFile = 'argoproj/argo-workflows/examples/scripts-bash.yaml';
  const argoText = fs.readFileSync(path.join(dir, argoFile), 'utf8');
  const [argo] = parseYaml(argoText);
  const argoTokens = highlight(grammar, argoText, [], { file: argoFile });
  const source = argo.getIn(['spec', 'templates', 1, 'script', 'source'], true);
  const args = argo.getIn(['spec', 'templates', 2, 'container', 'args', 0], true);
  assert(argoTokens.some(t => t.start >= source.range[0] && t.end <= source.range[1] &&
    argoText.slice(t.start, t.end) === 'cat'));
  assert.equal(argoTokens.filter(t => t.start >= args.range[0] && t.end <= args.range[1]).length, 4);
  report[argoFile] = { count: argoTokens.length, sourceHighlighted: true };
  const airflowFile = 'apache/airflow/airflow-core/docs/howto/docker-compose/docker-compose.yaml';
  const airflowText = fs.readFileSync(path.join(dir, airflowFile), 'utf8');
  const [airflow] = parseYaml(airflowText);
  const init = airflow.getIn(['services', 'airflow-init', 'command', 1], true);
  const airflowTokens = highlight(grammar, airflowText, [], { file: airflowFile });
  const initTokens = airflowTokens.filter(t => t.start >= init.range[0] && t.end <= init.range[1]);
  assert(initTokens.some(t => airflowText.slice(t.start, t.end) === 'if'));
  assert.equal(new Set(airflowTokens.map(t => t.start + ',' + t.end)).size, airflowTokens.length);
  report[airflowFile] = { count: airflowTokens.length, initCount: initTokens.length };
  return report;
}
if (require.main === module) check(process.argv[2]).then(r => {
  console.log(JSON.stringify(r, null, 2));
}).catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { check };

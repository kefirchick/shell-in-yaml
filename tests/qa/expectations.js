const assert = require('node:assert/strict');
const baseline = require('./baseline.json');
const changed = {
  'gitlabhq/gitlabhq/.gitlab/ci/rails.gitlab-ci.yml': 527,
  'gitlabhq/gitlabhq/.gitlab/ci/frontend.gitlab-ci.yml': 339,
  'redis/redis/.github/workflows/daily.yml': 2039,
  'astral-sh/uv/.github/workflows/ci.yml': 43,
  'argoproj/argo-workflows/examples/scripts-bash.yaml': 18,
  'apache/airflow/airflow-core/docs/howto/docker-compose/docker-compose.yaml': 262
};
function verify(name, result) {
  const original = baseline.corpus[name];
  const checks = baseline.checks[name];
  const expected = changed[name] ?? original?.count ?? (name === 'badRule' ? 4 :
    name === 'ruleRecovered' ? 4 : checks?.count);
  if (expected !== undefined) assert.equal(result.count, expected, name + ' count');
  if (original && changed[name] === undefined) assert.equal(result.hash, original.hash, name + ' positions');
  assert.equal(result.referenceTokens ?? 0, 0, name + ' reference');
  if (checks?.sample && name !== 'badRule') assert.deepEqual(result.sample, checks.sample, name + ' sample');
  if (name === 'first') {
    assert.equal(result.count, process.env.SIY_EXPECT_BAD === '1' ? 6 : 5, 'first expected count');
    assert(result.sample.some(t => t[1] === '$TAG' && t[2] === 'variable'));
  }
  const tokens = result.tokens || [];
  if (name.includes('redis/redis/')) assert(tokens.some(t => t[0] === 90 && t[1] === '$GITHUB_ENV'));
  if (name.includes('astral-sh/uv/')) {
    assert(tokens.some(t => t[0] === 340 && t[2] === 'comment'));
    assert(tokens.every(t => t[0] >= 339 && t[0] <= 364));
  }
  if (name.includes('scripts-bash.yaml')) assert(tokens.some(t => t[0] === 31 && t[1] === 'cat'));
  if (name.includes('apache/airflow/')) assert(tokens.some(t => t[0] === 215 && t[1] === 'if'));
}
module.exports = { verify };

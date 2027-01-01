// node docs/qa/summarize.js <temporary test root> [VSIX filename]
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const root = process.argv[2];
const file = process.argv[3] || 'shell-in-yaml-0.1.1.vsix';
const vsix = fs.readFileSync(path.join(root, 'release-0.1.1.vsix'));
assert.ok(vsix.equals(fs.readFileSync(file)), 'The installed VSIX must match the reported package');
const publisher = process.argv[3] ? require('../../package.json').publisher : 'undefined_publisher';
const extensionId = publisher.toLowerCase() + '.shell-in-yaml';
const profiles = {};
let common;
for (const name of ['old', 'rhold', 'gha', 'next', 'rh', 'stable']) {
  const report = JSON.parse(fs.readFileSync(path.join(root, name + '.json'), 'utf8'));
  assert(!report.failure, name + ' failed');
  assert(report.autoActive);
  const ids = Object.keys(report.extensions).filter(id => id.toLowerCase().endsWith('.shell-in-yaml'));
  assert.deepEqual(ids.map(id => id.toLowerCase()), [extensionId]);
  assert.equal(report.extensions[ids[0]][0], '0.1.1');
  for (const [file, result] of Object.entries(report.cases)) {
    assert(!result.error, file);
    delete result.tokens;
  }
  const shared = Object.fromEntries(Object.entries(report.cases).filter(([file]) => file !== 'formatted'));
  if (!common) common = shared;
  else for (const [file, result] of Object.entries(shared)) assert.equal(result.hash, common[file].hash, name + ' ' + file);
  delete report.ms;
  delete report.firstMs;
  profiles[name] = report;
}
const result = {
  package: { file: path.basename(file), bytes: vsix.length, sha256: createHash('sha256').update(vsix).digest('hex') },
  profiles
};
const output = process.argv[3] ? path.join(root, 'results.json') : 'docs/qa/results-0.1.1.json';
fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log('Six profiles passed. Shared cases ' + Object.keys(common).length + '.');

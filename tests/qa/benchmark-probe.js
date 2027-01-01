const fs = require('node:fs');
const assert = require('node:assert/strict');
const os = require('node:os');
exports.run = async () => {
  await require('../benchmarks/benchmark').run();
  const report = JSON.parse(fs.readFileSync(process.env.SIY_RESULTS, 'utf8'));
  report.cpu = os.cpus()[0].model;
  report.platform = os.platform();
  report.release = os.release();
  fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify(report, null, 2) + '\n');
  for (const s of report.series) for (const mode of ['scroll', 'edit']) {
    assert.equal(s[mode].length, 50);
    const p95 = [...s[mode]].sort((a, b) => a - b)[47];
    assert(p95 <= (s.size === 1000 ? 100 : 500), mode + ' ' + s.size + ' p95 ' + p95);
  }
  report.passed = true;
  fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify(report, null, 2) + '\n');
};

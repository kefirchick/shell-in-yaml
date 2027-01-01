const vs = require('vscode');
const fs = require('node:fs');
const os = require('node:os');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
exports.run = async () => {
  const root = vs.workspace.workspaceFolders[0].uri;
  await vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml').activate();
  const report = { version: vs.version, node: process.version, cpu: os.cpus()[0].model,
    release: os.release(), startupSettleMs: 5000, series: [] };
  const save = () => fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify(report, null, 2));
  for (const count of [250, 500, 1000, 10000]) for (const kind of ['direct', 'alias']) {
    const uri = vs.Uri.joinPath(root, kind + count + '.yml');
    const text = ['base: &s echo $TAG', ...Array.from({length: count - 1}, (_, i) =>
      'job' + i + ': {script: ' + (kind === 'alias' ? '*s' : 'echo $TAG') + '}')].join('\n');
    fs.writeFileSync(uri.fsPath, text);
    const doc = await vs.workspace.openTextDocument(uri);
    const request = async i => {
      const y = (i * 53) % (count - 50);
      const start = performance.now();
      const t = await vs.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', uri,
        new vs.Range(y, 0, y + 50, 0));
      assert(t);
      if (i === 0) assert.equal(t.data.length / 5, kind === 'alias' ? 2 : 98);
      return +(performance.now() - start).toFixed(2);
    };
    const first = await request(0);
    if (!report.series.length) await new Promise(r => setTimeout(r, report.startupSettleMs));
    const samples = [];
    for (let i = 0; i < 55; i++) {
      const time = await request(i);
      if (i >= 5) samples.push(time);
    }
    const p95 = [...samples].sort((a, b) => a - b)[47];
    report.series.push({ count, kind, bytes: Buffer.byteLength(text), first, samples, p95 });
    save();
    assert(p95 <= (count <= 1000 ? 100 : 500), kind + count + ' p95 ' + p95);
  }
  report.passed = true;
  save();
};

// Run in a separate Extension Development Host. See release-checks.md.
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

function sample(size) {
  const lines = ['common: &cmd echo "$TAG"', 'job: {script: *cmd}'];
  for (let i = 0; i < (size - 2) / 5 - 1; i++) {
    lines.push('job' + i + ':', '  script: |', '    echo $[[ inputs.tag ]] $TAG', '  tags: [docker]', '  stage: test');
  }
  while (lines.length < size) lines.push('# end');
  return lines.join('\n');
}

exports.run = async () => {
  const extension = vscode.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml');
  await extension.activate();
  const results = { version: vscode.version, node: process.version, series: [] };
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'siy-bench-'));
  for (const size of [1000, 10000]) {
    const file = path.join(dir, 'ci.yml');
    const text = sample(size);
    // The extension selector requires a URI ending in .yml.
    const uri = vscode.Uri.file(file.replace('ci.yml', size + '.yml'));
    fs.writeFileSync(uri.fsPath, text);
    const target = await vscode.workspace.openTextDocument(uri);
    const series = { size, bytes: Buffer.byteLength(text), scroll: [], edit: [] };
    async function request(i) {
      const line = 2 + (i * 53) % (size - 60);
      const range = new vscode.Range(line, 0, line + 50, 0);
      const start = performance.now();
      const tokens = await vscode.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', target.uri, range);
      if (!tokens?.data.length) throw Error('Нет токенов для диапазона');
      return +(performance.now() - start).toFixed(2);
    }
    series.first = await request(0);
    if (!results.series.length && process.env.SIY_SETTLE === '1') {
      results.startupSettleMs = 5000;
      await new Promise(resolve => setTimeout(resolve, results.startupSettleMs));
    }
    for (const mode of ['scroll', 'edit']) {
      for (let i = 0; i < 55; i++) {
        if (mode === 'edit') {
          const edit = new vscode.WorkspaceEdit();
          edit.replace(target.uri, target.lineAt(4).range, '    echo $[[ inputs.tag ]] $TAG' + i);
          if (!await vscode.workspace.applyEdit(edit)) throw Error('Не удалось изменить документ');
        }
        const ms = await request(i);
        if (i >= 5) series[mode].push(ms);
      }
    }
    results.series.push(series);
    fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify(results, null, 2));
    await target.save();
  }
};

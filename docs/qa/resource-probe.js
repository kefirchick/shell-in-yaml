const vs = require('vscode');
const fs = require('node:fs');
const assert = require('node:assert/strict');
exports.run = async () => {
  const noShell = process.env.SIY_NO_SHELL === '1';
  const extension = vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml');
  const file = vs.Uri.joinPath(vs.workspace.workspaceFolders[0].uri, 'resources.yml');
  fs.writeFileSync(file.fsPath, 'shell: bash\nrun: echo $TAG\n');
  const doc = await vs.workspace.openTextDocument(file);
  await vs.window.showTextDocument(doc);
  await new Promise(r => setTimeout(r, 800));
  await extension.activate();
  const counts = [];
  for (let i = 0; i < 3; i++) {
    const t = await vs.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', doc.uri,
      new vs.Range(0, 0, 2, 0));
    const count = t ? t.data.length / 5 : null;
    counts.push(count);
    assert.equal(count, noShell ? null : 2);
  }
  fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify({
    version: vs.version, noShell, active: extension.isActive, counts, passed: true
  }));
};

const vs = require('vscode');
const fs = require('node:fs');
const assert = require('node:assert/strict');
exports.run = async () => {
  const trusted = process.env.SIY_TRUSTED === '1';
  assert.equal(vs.workspace.isTrusted, trusted, 'Unexpected workspace trust');
  const file = vs.Uri.joinPath(vs.workspace.workspaceFolders[0].uri, 'trust.yml');
  fs.writeFileSync(file.fsPath, 'shell: bash\nrun: echo $TAG\nstartup: echo $START\n');
  let doc = await vs.workspace.openTextDocument(file);
  await vs.window.showTextDocument(doc);
  await new Promise(r => setTimeout(r, 1200));
  const counts = [];
  const check = async (...lines) => {
    const t = await vs.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', doc.uri,
      new vs.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)));
    let line = 0, column = 0;
    const actual = [];
    for (let i = 0; i < t.data.length; i += 5) {
      const [dy, dx, length, type] = t.data.slice(i, i + 4);
      line += dy;
      column = dy ? dx : column + dx;
      actual.push([line, doc.lineAt(line).text.slice(column, column + length), type]);
    }
    assert.deepEqual(actual, lines.flatMap(n => [[n, 'echo', 0], [n, n === 1 ? '$TAG' : '$START', 2]]));
    assert.equal(vs.workspace.isTrusted, trusted);
    counts.push(actual.length);
  };
  const config = vs.workspace.getConfiguration('shellInYaml', doc);
  const set = async (key, val) => {
    await config.update(key, val, vs.ConfigurationTarget.Workspace);
    await new Promise(r => setTimeout(r, 150));
  };
  try {
    assert.equal(doc.languageId, 'yaml');
    await check(1);
    await set('rules', [{ files: ['**/*.yml'], paths: ['run', 'startup'], language: 'sh' }]);
    await check(1, 2);
    doc = await vs.languages.setTextDocumentLanguage(doc, 'plaintext');
    await check(1, 2);
    doc = await vs.languages.setTextDocumentLanguage(doc, 'yaml');
    await set('exclusions', [{ paths: ['run'] }]);
    await check(2);
    doc = await vs.languages.setTextDocumentLanguage(doc, 'plaintext');
    await check(2);
    fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify({ trusted, version: vs.version, counts, passed: true }));
  } finally {
    await set('rules', undefined); await set('exclusions', undefined);
  }
};

const vs = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const wait = () => new Promise(r => setTimeout(r, 150));
exports.run = async () => {
  const root = path.dirname(vs.workspace.workspaceFolders[0].uri.fsPath);
  const open = async file => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'shell: bash\nrun: echo $RUN\nstartup: echo $START\n');
    return vs.workspace.openTextDocument(vs.Uri.file(file));
  };
  const docs = await Promise.all(['A/ci/deploy.yaml', 'B/ci/deploy.yaml', 'outside.yaml'].map(f => open(path.join(root, f))));
  const counts = [];
  const tokens = async doc => {
    const result = await vs.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', doc.uri,
      new vs.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)));
    return (result?.data.length ?? 0) / 5;
  };
  const settings = docs.map(d => vs.workspace.getConfiguration('shellInYaml', d));
  const rule = [{ files: ['**/deploy.yaml'], paths: ['startup'], language: 'bash' }];
  const update = async (i, key, value, target) => { await settings[i].update(key, value, target); await wait(); };
  await vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml').activate();
  try {
    await update(0, 'rules', rule, vs.ConfigurationTarget.Global);
    assert.equal(await tokens(docs[0]), 4); assert.equal(await tokens(docs[1]), 4);
    assert.equal(await tokens(docs[2]), 2);
    await update(0, 'rules', [], vs.ConfigurationTarget.Workspace);
    assert.equal(await tokens(docs[0]), 2);
    await update(0, 'rules', rule, vs.ConfigurationTarget.WorkspaceFolder);
    await update(1, 'exclusions', [{ paths: ['run'] }], vs.ConfigurationTarget.WorkspaceFolder);
    assert.equal(await tokens(docs[0]), 4); assert.equal(await tokens(docs[1]), 0);
    for (const value of [[{}], null, { invalid: true }, rule]) {
      await update(0, 'rules', value, vs.ConfigurationTarget.WorkspaceFolder);
      const count = await tokens(docs[0]); counts.push(count);
      assert.equal(count, value === rule ? 4 : 2);
      assert.equal(await tokens(docs[1]), 0);
    }
    await update(2, 'exclusions', [{ languageIds: ['yaml'] }], vs.ConfigurationTarget.Global);
    assert.equal(await tokens(docs[2]), 0);
    await update(0, 'exclusions', [{ paths: ['startup'] }], vs.ConfigurationTarget.WorkspaceFolder);
    assert.equal(await tokens(docs[0]), 2);
    fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify({ version: vs.version, counts, passed: true }));
  } finally {
    for (let i = 0; i < 2; i++) for (const key of ['rules', 'exclusions'])
      await update(i, key, undefined, vs.ConfigurationTarget.WorkspaceFolder);
    for (const key of ['rules', 'exclusions']) {
      await update(0, key, undefined, vs.ConfigurationTarget.Workspace);
      await update(0, key, undefined, vs.ConfigurationTarget.Global);
    }
  }
};

const vs = require('vscode');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
exports.run = async () => {
  const folder = vs.workspace.workspaceFolders[0].uri;
  const file = vs.Uri.joinPath(folder, 'upgrade.yml');
  fs.writeFileSync(file.fsPath, 'shell: bash\nrun: echo $RUN\nstartup: echo $CUSTOM\n');
  const doc = await vs.workspace.openTextDocument(file);
  await vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml').activate();
  const tokens = await vs.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', doc.uri, new vs.Range(0, 0, 3, 0));
  assert.equal(tokens.data.length / 5, 2);
  assert.equal(tokens.data[0], 2, 'Only startup should be highlighted');
  const config = vs.workspace.getConfiguration('shellInYaml', doc);
  assert.equal(config.get('rules')[0].paths[0], 'startup');
  assert.equal(config.get('exclusions')[0].paths[0], 'run');
  const settings = fs.readFileSync(vs.Uri.joinPath(folder, '.vscode', 'settings.json').fsPath);
  fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify({
    version: vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml').packageJSON.version,
    settingsHash: createHash('sha256').update(settings).digest('hex'), passed: true
  }));
};

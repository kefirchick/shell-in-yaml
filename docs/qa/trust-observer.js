// Temporary test extension for manually switching from Restricted Mode to a trusted workspace.
const vs = require('vscode');
const fs = require('node:fs');
exports.activate = async context => {
  if (!vs.workspace.workspaceFolders?.length) return;
  const uri = vs.Uri.joinPath(vs.workspace.workspaceFolders[0].uri, 'trust.yml');
  const doc = await vs.workspace.openTextDocument(uri);
  await vs.window.showTextDocument(doc);
  const snapshot = async () => {
    await vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml').activate();
    const tokens = await vs.commands.executeCommand('vscode.provideDocumentRangeSemanticTokens', doc.uri,
      new vs.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)));
    const file = process.env.SIY_TRUST_REPORT ||
      vs.Uri.joinPath(vs.workspace.workspaceFolders[0].uri, '.siy-trust-transition.json').fsPath;
    const result = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
    result.push({ trusted: vs.workspace.isTrusted, count: tokens?.data.length / 5, version: vs.version });
    fs.writeFileSync(file, JSON.stringify(result, null, 2));
  };
  context.subscriptions.push(vs.workspace.onDidGrantWorkspaceTrust(snapshot));
  await snapshot();
};

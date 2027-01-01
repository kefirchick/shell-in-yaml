const vs = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

exports.run = async () => {
  const root = vs.workspace.workspaceFolders[0].uri.fsPath;
  const file = vs.Uri.file(path.join(root, 'deploy.yaml'));
  fs.writeFileSync(file.fsPath, 'name: build\nshell: bash\nrun: echo $TAG\nstartup: echo $MORE\n');
  const doc = await vs.workspace.openTextDocument(file);
  const range = new vs.Range(0, 0, 4, 0);
  const modulePath = process.env.SIY_INSTALLED_MODULE;
  assert(modulePath, 'Installed module path required');
  const extension = require(modulePath);
  const result = { version: vs.version, cases: [] };
  for (const order of ['shell-first', 'other-first']) for (const kind of ['full', 'range']) {
    const context = { subscriptions: [] };
    let registration;
    const legend = new vs.SemanticTokensLegend(['class', 'enum']);
    const fake = () => {
      const builder = new vs.SemanticTokensBuilder(legend);
      builder.push(new vs.Range(0, 0, 0, 4), 'class');
      builder.push(new vs.Range(3, 0, 3, 7), 'enum');
      return builder.build();
    };
    const register = () => kind === 'full'
      ? vs.languages.registerDocumentSemanticTokensProvider({ language: 'yaml' }, { provideDocumentSemanticTokens: fake }, legend)
      : vs.languages.registerDocumentRangeSemanticTokensProvider({ pattern: '**/deploy.yaml' }, { provideDocumentRangeSemanticTokens: fake }, legend);
    const request = () => vs.commands.executeCommand(kind === 'full' ? 'vscode.provideDocumentSemanticTokens' :
      'vscode.provideDocumentRangeSemanticTokens', doc.uri, ...(kind === 'range' ? [range] : []));
    if (order === 'other-first') registration = register();
    await extension.activate(context);
    if (order === 'shell-first') registration = register();
    const tokens = await request();
    assert.deepEqual([...tokens.data], [0, 0, 4, 0, 0, 3, 0, 7, 1, 0]);
    const themeConfig = vs.workspace.getConfiguration('workbench');
    const previous = themeConfig.inspect('colorTheme')?.globalValue;
    const themes = [];
    try {
      for (const [name, kind] of [
        ['Default Light+', vs.ColorThemeKind.Light],
        ['Default Dark+', vs.ColorThemeKind.Dark],
        ['Default High Contrast', vs.ColorThemeKind.HighContrast]
      ]) {
        await themeConfig.update('colorTheme', name, vs.ConfigurationTarget.Global);
        await new Promise(resolve => setTimeout(resolve, 500));
        assert.equal(vs.window.activeColorTheme.kind, kind, name);
        assert.deepEqual([...(await request()).data], [...tokens.data], name + ' priority');
        themes.push({ name, kind, passed: true });
      }
    } finally {
      await themeConfig.update('colorTheme', previous, vs.ConfigurationTarget.Global);
    }
    registration.dispose();
    context.subscriptions.forEach(d => d.dispose());
    result.cases.push({ order, kind, themes, passed: true });
  }
  fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify(result, null, 2));
};

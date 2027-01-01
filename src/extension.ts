import * as vscode from 'vscode';
import { excludedPaths } from './exclusions';
import { validRules } from './rules';
import { loadShell, ShellToken } from './shell';
import { rangeTokens } from './highlighting';

function range(document: vscode.TextDocument, token: ShellToken) {
  return new vscode.Range(document.positionAt(token.start), document.positionAt(token.end));
}

export async function activate(context: vscode.ExtensionContext) {
  const shell = vscode.extensions.getExtension('vscode.shellscript');
  let grammar;
  try {
    if (!shell) throw new Error('The built-in vscode.shellscript extension is unavailable.');
    grammar = await loadShell(shell.extensionPath + '/syntaxes/shell-unix-bash.tmLanguage.json');
    if (!grammar) throw new Error('Failed to load the source.shell grammar.');
  } catch (error) {
    const output = vscode.window.createOutputChannel('Shell in YAML');
    context.subscriptions.push(output);
    output.appendLine(error instanceof Error ? error.message : String(error));
    void vscode.window.showWarningMessage(shell
      ? 'Shell in YAML could not load the shell grammar or WASM. Repair the VS Code and extension installations, then reload the window. See the Shell in YAML output channel for details.'
      : 'Shell in YAML requires the built-in Shell Script extension. Enable it and reload the window.');
    return;
  }

  const selector = { pattern: '**/*.{yml,yaml}' };
  const legend = new vscode.SemanticTokensLegend(['function', 'keyword', 'variable', 'string', 'operator', 'comment']);
  const provider: vscode.DocumentRangeSemanticTokensProvider = {
    provideDocumentRangeSemanticTokens(document, requestedRange, cancellation) {
      if (!vscode.languages.match(selector, document)) return;

      const builder = new vscode.SemanticTokensBuilder(legend);
      const config = vscode.workspace.getConfiguration('shellInYaml', document);
      const folder = vscode.workspace.getWorkspaceFolder(document.uri);
      const match = (mask: string) => !!folder &&
        vscode.languages.match({ pattern: new vscode.RelativePattern(folder, mask) }, document) > 0;
      const excluded = excludedPaths(config.get('exclusions'), document.languageId, match);
      if (!excluded) return builder.build();
      const rules = validRules(config.get('rules')).filter(rule => rule.files.some(match));
      const version = document.version;
      const cancelled = () => cancellation.isCancellationRequested || document.version !== version;
      const tokens = rangeTokens(grammar, document.getText(), rules, { excluded, file: document.uri.path },
        document.offsetAt(requestedRange.start), document.offsetAt(requestedRange.end), cancelled);
      for (const token of tokens) builder.push(range(document, token), token.type);
      return builder.build();
    }
  };

  const register = () => vscode.languages.registerDocumentRangeSemanticTokensProvider('*', provider, legend);
  let registration = register();
  context.subscriptions.push(new vscode.Disposable(() => registration.dispose()), vscode.workspace.onDidChangeConfiguration(event => {
    if (!event.affectsConfiguration('shellInYaml')) return;
    registration.dispose();
    registration = register();
  }));
}

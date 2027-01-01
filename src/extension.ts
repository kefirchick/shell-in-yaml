import * as vscode from 'vscode';
import { excludedPaths } from './exclusions';
import { validRules } from './rules';
import { loadShell, ShellToken } from './shell';
import { highlightAsync, selectRange } from './highlighting';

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
  const cache = new Map<vscode.TextDocument, { key: string; tokens?: ShellToken[] }>();
  const provider: vscode.DocumentRangeSemanticTokensProvider = {
    async provideDocumentRangeSemanticTokens(document, requestedRange, cancellation) {
      if (cancellation.isCancellationRequested || document.isClosed || !vscode.languages.match(selector, document)) return;

      const builder = new vscode.SemanticTokensBuilder(legend);
      const config = vscode.workspace.getConfiguration('shellInYaml', document);
      const folder = vscode.workspace.getWorkspaceFolder(document.uri);
      const match = (mask: string) => !!folder &&
        vscode.languages.match({ pattern: new vscode.RelativePattern(folder, mask) }, document) > 0;
      const excluded = excludedPaths(config.get('exclusions'), document.languageId, match);
      if (!excluded) {
        cache.delete(document);
        return builder.build();
      }
      const rules = validRules(config.get('rules')).filter(rule => rule.files.some(match));
      const version = document.version;
      const language = document.languageId;
      const key = JSON.stringify([version, document.uri.toString(), language, folder?.uri.toString(), rules, excluded]);
      let entry = cache.get(document);
      if (entry?.key !== key) {
        entry = { key };
        cache.set(document, entry);
      }
      // Замена записи отменяет старый контекст, сохраняя параллельные запросы одной версии.
      const cancelled = () => cancellation.isCancellationRequested || document.isClosed ||
        document.version !== version || document.languageId !== language || cache.get(document) !== entry;
      const from = document.offsetAt(requestedRange.start), to = document.offsetAt(requestedRange.end);
      if (from >= to) return builder.build();
      if (!entry.tokens) {
        const tokens = await highlightAsync(grammar, document.getText(), rules, { excluded, file: document.uri.path }, cancelled);
        if (!tokens || cancelled()) return;
        entry.tokens = tokens;
      }
      for (const token of selectRange(entry.tokens, from, to)) builder.push(range(document, token), token.type);
      if (!cancelled()) return builder.build();
    }
  };

  const register = () => vscode.languages.registerDocumentRangeSemanticTokensProvider('*', provider, legend);
  let registration = register();
  function refresh() {
    cache.clear();
    registration.dispose();
    registration = register();
  }
  context.subscriptions.push(
    new vscode.Disposable(() => {
      cache.clear();
      registration.dispose();
    }),
    vscode.workspace.onDidCloseTextDocument(document => cache.delete(document)),
    vscode.workspace.onDidChangeTextDocument(event => {
      if (event.contentChanges.length) cache.delete(event.document);
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(refresh),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('shellInYaml')) refresh();
    })
  );
}

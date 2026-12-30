import * as vscode from 'vscode';
import { Rule, scripts } from './detection';
import { loadShell, ShellToken, tokenize } from './shell';
import { parseYaml, projectTokens } from './yaml';

function range(document: vscode.TextDocument, token: ShellToken) {
  return new vscode.Range(document.positionAt(token.start), document.positionAt(token.end));
}

function fileRules(document: vscode.TextDocument) {
  const folder = vscode.workspace.getWorkspaceFolder(document.uri);
  if (!folder) return [];
  const rules = vscode.workspace.getConfiguration('shellInYaml', document).get<Rule[]>('rules', []);
  return rules.filter(rule => rule.files.some(mask =>
    vscode.languages.match({ pattern: new vscode.RelativePattern(folder, mask) }, document) > 0));
}

export async function activate(context: vscode.ExtensionContext) {
  const shell = vscode.extensions.getExtension('vscode.shellscript')!;
  const grammar = await loadShell(shell.extensionPath + '/syntaxes/shell-unix-bash.tmLanguage.json');
  if (!grammar) return;

  const selector = { pattern: '**/*.{yml,yaml}' };
  const legend = new vscode.SemanticTokensLegend(['function', 'keyword', 'variable', 'string', 'operator', 'comment']);
  const provider: vscode.DocumentRangeSemanticTokensProvider = {
    provideDocumentRangeSemanticTokens(document, requestedRange) {
      if (!vscode.languages.match(selector, document)) return;

      const builder = new vscode.SemanticTokensBuilder(legend);
      const rules = fileRules(document);
      for (const yaml of parseYaml(document.getText())) {
        for (const { node, start, end } of scripts(yaml, rules)) {
          if (yaml.errors.some(error => error.pos[0] >= node.range[0] && error.pos[0] <= node.range[1])) continue;
          const tokens = tokenize(grammar, String(node.value).slice(start, end));
          for (const token of projectTokens(node, tokens, start)) {
            const intersection = range(document, token).intersection(requestedRange);
            if (intersection && !intersection.isEmpty) builder.push(intersection, token.type);
          }
        }
      }
      return builder.build();
    }
  };

  const register = () => vscode.languages.registerDocumentRangeSemanticTokensProvider('*', provider, legend);
  let registration = register();
  context.subscriptions.push(new vscode.Disposable(() => registration.dispose()), vscode.workspace.onDidChangeConfiguration(event => {
    if (!event.affectsConfiguration('shellInYaml.rules')) return;
    registration.dispose();
    registration = register();
  }));
}

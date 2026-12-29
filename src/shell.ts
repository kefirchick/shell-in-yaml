import { readFile } from 'node:fs/promises';
import * as oniguruma from 'vscode-oniguruma';
import { IGrammar, INITIAL, parseRawGrammar, Registry } from 'vscode-textmate';

export async function loadShell(grammarPath: string) {
  const wasm = await readFile(require.resolve('vscode-oniguruma/release/onig.wasm'));
  await oniguruma.loadWASM(wasm.buffer);
  const registry = new Registry({
    onigLib: Promise.resolve(oniguruma),
    loadGrammar: async name => name === 'source.shell'
      ? parseRawGrammar(await readFile(grammarPath, 'utf8'), grammarPath)
      : null
  });
  return registry.loadGrammar('source.shell');
}

function category(scopes: string[]) {
  for (let i = scopes.length - 1; i >= 0; i--) {
    const scope = scopes[i];
    if (scope.startsWith('variable.') || scope.startsWith('punctuation.definition.variable')) return 'variable';
    if (scope.startsWith('entity.name.command') || scope.startsWith('support.function')) return 'function';
    if (scope.startsWith('keyword.operator') || scope.startsWith('punctuation.separator.statement')
      || scope.startsWith('punctuation.terminator.statement')) return 'operator';
    if (scope.startsWith('keyword.') || scope.startsWith('storage.')) return 'keyword';
    if (scope.startsWith('comment.')) return 'comment';
    if (scope.startsWith('string.')) return 'string';
  }
}

export interface ShellToken {
  start: number;
  end: number;
  type: NonNullable<ReturnType<typeof category>>;
}

export function tokenize(grammar: IGrammar, script: string) {
  const tokens: ShellToken[] = [];
  let state = INITIAL;
  let offset = 0;
  for (const line of script.split('\n')) {
    const result = grammar.tokenizeLine(line, state);
    state = result.ruleStack;
    for (const token of result.tokens) {
      const type = category(token.scopes);
      const start = offset + token.startIndex;
      const end = offset + Math.min(line.length, token.endIndex);
      if (!type || start >= end) continue;

      const last = tokens.at(-1);
      if (last && last.type === type && last.end === start) last.end = end;
      else tokens.push({ start, end, type });
    }
    offset += line.length + 1;
  }
  return tokens;
}

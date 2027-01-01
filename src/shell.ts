import type { Template } from './detection';
import { intervals } from './templates';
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

function* rawTokens(grammar: IGrammar, script: string) {
  const tokens: ShellToken[] = [];
  let state = INITIAL;
  let offset = 0;
  let lines = 0;
  for (const line of script.split('\n')) {
    if (lines && lines % 64 === 0) yield;
    lines++;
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

export function finish<T>(steps: Generator<void, T>) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

export function tokenize(grammar: IGrammar, script: string, templates?: Set<Template>) {
  return finish(tokenizeSteps(grammar, script, templates));
}

export function* tokenizeSteps(grammar: IGrammar, script: string, templates?: Set<Template>) {
  const spans = templates && intervals(script, templates);
  if (!spans?.length) return yield* rawTokens(grammar, script);
  // Spaces preserve UTF-16 offsets without introducing a command before a Jinja block.
  const chars = script.split('');
  for (const { start, end } of spans) {
    for (let i = start; i < end; i++) if (chars[i] !== '\n') chars[i] = ' ';
  }
  const result: ShellToken[] = [];
  let first = 0;
  const tokens = yield* rawTokens(grammar, chars.join(''));
  for (const token of tokens) {
    let start = token.start;
    while (first < spans.length && spans[first].end <= start) first++;
    for (let i = first; i < spans.length && spans[i].start < token.end; i++) {
      if (start < spans[i].start) result.push({ ...token, start, end: spans[i].start });
      start = spans[i].end;
    }
    if (start < token.end) result.push({ ...token, start });
  }
  return result;
}

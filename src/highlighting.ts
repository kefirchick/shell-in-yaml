import type { IGrammar } from 'vscode-textmate';
import { Options, Rule, scripts } from './detection';
import { finish, ShellToken, tokenizeSteps } from './shell';
import { setImmediate } from 'node:timers/promises';
import { parseYaml, projectTokens } from './yaml';

export function highlight(grammar: IGrammar, text: string, rules: Rule[], options: Options) {
  return finish(highlightSteps(grammar, text, rules, options));
}

export async function highlightAsync(grammar: IGrammar, text: string, rules: Rule[], options: Options,
  cancelled: () => boolean) {
  const steps = highlightSteps(grammar, text, rules, options);
  while (!cancelled()) {
    const step = steps.next();
    if (cancelled()) return;
    if (step.done) return step.value;
    await setImmediate();
  }
}

function* highlightSteps(grammar: IGrammar, text: string, rules: Rule[], options: Options) {
  const result: ShellToken[] = [];
  const documents = parseYaml(text);
  yield;
  for (const yaml of documents) {
    const selected = scripts(yaml, rules, options);
    yield;
    let count = 0;
    for (const { node, start, end, templates } of selected) {
      if (count && count % 64 === 0) yield;
      count++;
      const [from, to] = node.range;
      if (from < 0 || to > text.length || to <= from) continue;
      if (yaml.errors.some(({ pos: [a, b] }) => a <= to && (b > from || a >= from))) continue;
      const tokens = yield* tokenizeSteps(grammar, String(node.value).slice(start, end), templates);
      if (tokens.length > 1024) yield;
      for (const token of projectTokens(node, tokens, start)) {
        if (token.start >= from && token.end <= to && token.start < token.end) result.push(token);
      }
    }
  }
  return result.sort((a, b) => a.start - b.start);
}

export function selectRange(tokens: readonly ShellToken[], from: number, to: number) {
  const result: ShellToken[] = [];
  if (from >= to) return result;
  // Непересекающиеся токены упорядочены и по началу, и по концу.
  let low = 0, high = tokens.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (tokens[mid].end <= from) low = mid + 1;
    else high = mid;
  }
  for (let i = low; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.start >= to) break;
    result.push({
      type: token.type, start: Math.max(from, token.start), end: Math.min(to, token.end)
    });
  }
  return result;
}

import type { IGrammar } from 'vscode-textmate';
import { Options, Rule, scripts } from './detection';
import { ShellToken, tokenize } from './shell';
import { parseYaml, projectTokens } from './yaml';

export function highlight(grammar: IGrammar, text: string, rules: Rule[], options: Options) {
  const result: ShellToken[] = [];
  for (const yaml of parseYaml(text)) {
    for (const { node, start, end, templates } of scripts(yaml, rules, options)) {
      const [from, to] = node.range;
      if (from < 0 || to > text.length || to <= from) continue;
      if (yaml.errors.some(({ pos: [a, b] }) => a <= to && (b > from || a >= from))) continue;
      const tokens = tokenize(grammar, String(node.value).slice(start, end), templates);
      for (const token of projectTokens(node, tokens, start)) {
        if (token.start >= from && token.end <= to && token.start < token.end) result.push(token);
      }
    }
  }
  return result.sort((a, b) => a.start - b.start);
}

export function rangeTokens(grammar: IGrammar, text: string, rules: Rule[], options: Options,
  from: number, to: number, cancelled: () => boolean) {
  if (cancelled() || from >= to) return [];
  const tokens = highlight(grammar, text, rules, options);
  if (cancelled()) return [];
  const result: ShellToken[] = [];
  for (const token of tokens) {
    if (token.start >= to) break;
    if (token.end > from) result.push({
      type: token.type, start: Math.max(from, token.start), end: Math.min(to, token.end)
    });
  }
  return result;
}

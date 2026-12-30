import type { Template } from './detection';

const delimiters: Record<Template, [string, string][]> = {
  github: [['${{', '}}']],
  gitlab: [['$[[', ']]']],
  jinja: [['{{', '}}'], ['{%', '%}'], ['{#', '#}']],
  azure: [['${{', '}}'], ['$[', ']']],
  compose: [['${', '}']]
};

function endOf(text: string, start: number, close: string) {
  const stack: string[] = [];
  let quote = '';
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (!quote && !stack.length && text.startsWith(close, i)) return i + close.length;
    if (close === '#}') continue;
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') stack.push(')');
    else if (c === '[') stack.push(']');
    else if (c === '{') stack.push('}');
    else if (c === stack.at(-1)) stack.pop();
  }
  return text.length;
}

export function intervals(text: string, formats: Set<Template>) {
  const spans: { start: number; end: number }[] = [];
  const pairs = [...formats].flatMap(f => delimiters[f]).sort(([a], [b]) => b.length - a.length);
  if (!pairs.length) return spans;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '$' && text[i] !== '{') continue;
    const pair = pairs.find(([open]) => text.startsWith(open, i));
    if (pair) {
      const end = endOf(text, i + pair[0].length, pair[1]);
      spans.push({ start: i, end });
      i = end - 1;
    } else if (formats.has('compose') && text.startsWith('$$', i)) {
      spans.push({ start: i, end: i + 1 });
      i++;
    } else {
      const macro = formats.has('azure') && /^\$\([\w.]+\)/.exec(text.slice(i));
      const match = macro || (formats.has('compose') && /^\$[A-Za-z_]\w*/.exec(text.slice(i)));
      if (match) {
        spans.push({ start: i, end: i + match[0].length });
        i += match[0].length - 1;
      }
    }
  }
  return spans;
}

import { CST, parseAllDocuments, Scalar } from 'yaml';
import type { ShellToken } from './shell';

const cloudConfigs = new WeakSet<object>();

export function isCloudConfig(document: object) {
  return cloudConfigs.has(document);
}

export function parseYaml(text: string) {
  const documents = parseAllDocuments(text, { keepSourceTokens: true });
  if (documents.length && /^\uFEFF?#cloud-config(?:\r?\n|$)/.test(text)) cloudConfigs.add(documents[0]);
  return documents;
}

export interface Span {
  start: number;
  end: number;
  source: number;
  length: number;
}

export function sourceMap(node: Scalar.Parsed) {
  const token = node.srcToken;
  const value = node.value;
  if (!token || typeof value !== 'string') return [];

  const single = token.type === 'single-quoted-scalar';
  const double = token.type === 'double-quoted-scalar';
  const quoted = single || double;
  const raw = quoted ? token.source.slice(1, -1) : token.source;
  const block = token.type === 'block-scalar';
  const base = block
    ? token.offset + token.props.map(part => CST.stringify(part)).join('').length
    : token.offset + Number(quoted);
  const spans: Span[] = [];
  let pos = 0;
  for (let i = 0; i < raw.length;) {
    if (double && raw[i] === '\\' && /[\r\n]/.test(raw[i + 1])) i++;
    if (raw[i] === '\r' || raw[i] === '\n' || (block && i === 0 && raw[i] === ' ')) {
      // Парсер уже свернул переносы. Вставленные пробелы не имеют позиции в YAML.
      while (/[ \t\r\n]/.test(raw[i])) i++;
      while (/[ \t\n]/.test(value[pos])) pos++;
      continue;
    }

    let length = 1;
    let width = 1;
    if (single && raw[i] === "'" && raw[i + 1] === "'") {
      length = 2;
    } else if (double && raw[i] === '\\') {
      const code = raw[i + 1];
      length = code === 'U' ? 10 : code === 'u' ? 6 : code === 'x' ? 4 : 2;
      if (code === 'U' && value.codePointAt(pos)! > 0xffff) width = 2;
    } else if (raw[i] !== value[pos]) {
      if (raw[i] === ' ' || raw[i] === '\t') {
        i++;
        continue;
      }
      return [];
    }

    const source = base + i;
    const last = spans.at(-1);
    if (length === 1 && last && last.end === pos && last.source + last.length === source
      && last.length === last.end - last.start) {
      last.end++;
      last.length++;
    } else {
      spans.push({ start: pos, end: pos + width, source, length });
    }
    i += length;
    pos += width;
  }
  return spans;
}

export function* projectTokens(node: Scalar.Parsed, tokens: ShellToken[], offset = 0) {
  const spans = sourceMap(node);
  let first = 0;
  for (const token of tokens) {
    const tokenStart = offset + token.start;
    const tokenEnd = offset + token.end;
    while (first < spans.length && spans[first].end <= tokenStart) first++;
    for (let i = first; i < spans.length && spans[i].start < tokenEnd; i++) {
      const span = spans[i];
      const start = span.source + Math.max(0, tokenStart - span.start);
      const end = span.source + (tokenEnd >= span.end ? span.length : tokenEnd - span.start);
      yield { start, end, type: token.type };
    }
  }
}

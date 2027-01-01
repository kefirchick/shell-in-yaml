import { CST, isAlias, isScalar, LineCounter, parseAllDocuments, ParsedNode, Scalar, visit, YAMLParseError } from 'yaml';
import type { ShellToken } from './shell';

const cloudConfigs = new WeakSet<object>();

// Build one index per AST. Reused names resolve to the nearest preceding definition.
export function aliasResolver(document: ReturnType<typeof parseAllDocuments>[number]) {
  const anchors = new Map<string, ParsedNode>();
  const aliases = new Map<ParsedNode, ParsedNode | undefined>();
  visit(document, {
    Node(_key, node) {
      if (isAlias(node)) aliases.set(node as ParsedNode, anchors.get(node.source));
      else if (node.anchor) anchors.set(node.anchor, node as ParsedNode);
    }
  });
  return (node: ParsedNode | null | undefined) => isAlias(node) ? aliases.get(node) : node;
}

export function isCloudConfig(document: object) {
  return cloudConfigs.has(document);
}

export function parseYaml(text: string) {
  const lines = new LineCounter();
  const documents = parseAllDocuments(text, { keepSourceTokens: true, uniqueKeys: false, lineCounter: lines });
  for (const document of documents) {
    visit(document, {
      Map(_key, map) {
        const scalars = new Set<unknown>(), nodes = new Set<unknown>();
        for (const pair of map.items) {
          const key = pair.key as ParsedNode | null;
          const scalar = isScalar(key);
          const value = isScalar(key) ? key.value : key;
          // yaml compares values with ===, so NaN never equals itself.
          if (typeof value === 'number' && Number.isNaN(value)) continue;
          const seen = scalar ? scalars : nodes;
          if (seen.has(value)) {
            const last = !pair.srcToken?.key ? pair.srcToken?.start.at(-1) : undefined;
            const start = last ? last.offset + last.source.length : key?.range?.[0] ?? map.range?.[0] ?? 0;
            document.errors.push(duplicateKeyError(text, lines, start));
          }
          seen.add(value);
        }
      }
    });
  }
  if (documents.length && /^\uFEFF?#cloud-config(?:\r?\n|$)/.test(text)) cloudConfigs.add(documents[0]);
  return documents;
}

function duplicateKeyError(text: string, lines: LineCounter, start: number) {
  const error = new YAMLParseError([start, start + 1], 'DUPLICATE_KEY', 'Map keys must be unique');
  const position = lines.linePos(start);
  error.linePos = [position, lines.linePos(start + 1)];
  const { line, col } = position;
  let column = col - 1;
  let source = text.substring(lines.lineStarts[line - 1], lines.lineStarts[line]).replace(/[\r\n]+$/, '');
  if (column >= 60 && source.length > 80) {
    const removed = Math.min(column - 39, source.length - 79);
    source = '…' + source.substring(removed);
    column -= removed - 1;
  }
  if (source.length > 80) source = source.substring(0, 79) + '…';
  if (line > 1 && /^ *$/.test(source.substring(0, column))) {
    let previous = text.substring(lines.lineStarts[line - 2], lines.lineStarts[line - 1]);
    if (previous.length > 80) previous = previous.substring(0, 79) + '…\n';
    source = previous + source;
  }
  error.message += ` at line ${line}, column ${col}`;
  if (/[^ ]/.test(source)) error.message += `:\n\n${source}\n${' '.repeat(column)}^\n`;
  return error;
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
  const lineBreak = /\r?\n[ \t]*/y;
  let pos = 0;
  for (let i = 0; i < raw.length;) {
    let length = 1;
    let width = 1;
    if (double && raw[i] === '\\') {
      lineBreak.lastIndex = i + 1;
      if (lineBreak.test(raw)) {
        i = lineBreak.lastIndex;
        continue;
      }
    }
    if (double && /[ \t\r\n]/.test(raw[i])) {
      let end = i;
      while (raw[end] === ' ' || raw[end] === '\t') end++;
      lineBreak.lastIndex = end;
      let breaks = 0;
      while (lineBreak.test(raw)) {
        breaks++;
        end = lineBreak.lastIndex;
      }
      // A single break folds to a space. Each blank line contributes one LF.
      if (breaks) {
        const fold = breaks === 1 ? ' ' : '\n'.repeat(breaks - 1);
        if (!value.startsWith(fold, pos)) return [];
        pos += fold.length;
        i = end;
        continue;
      }
      if (end === i || !value.startsWith(raw.slice(i, end), pos)) return [];
      length = width = end - i;
    } else if (raw[i] === '\r' || raw[i] === '\n' || (block && i === 0 && raw[i] === ' ')) {
      // The parser has folded line breaks. Inserted spaces have no source position.
      while (/[ \t\r\n]/.test(raw[i])) i++;
      while (/[ \t\n]/.test(value[pos])) pos++;
      continue;
    } else if (single && raw[i] === "'" && raw[i + 1] === "'") {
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
    if (length === width && last && last.end === pos && last.source + last.length === source
      && last.length === last.end - last.start) {
      last.end += width;
      last.length += length;
    } else {
      spans.push({ start: pos, end: pos + width, source, length });
    }
    i += length;
    pos += width;
  }
  return double && pos !== value.length ? [] : spans;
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

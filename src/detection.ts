import { Document, isAlias, isMap, isScalar, isSeq, ParsedNode, Scalar } from 'yaml';

const sections = new Set(['before_script', 'script', 'after_script']);
const globalFields = new Set(['variables', 'stages', 'workflow', 'include', 'image', 'services', 'cache', 'spec']);

function gitlabSection(path: string[]) {
  return sections.has(path.at(-1)!) &&
    (path.length === 1 || (path.length === 2 && !globalFields.has(path[0])));
}

function shebang(value: string) {
  if (!value.startsWith('#!')) return undefined;
  return /^#![ \t]*(?:\/usr\/bin\/env[ \t]+|(?:\/[^\s/]+)*\/)(?:bash|sh)(?:\s|$)/.test(value);
}

export interface Rule {
  files: string[];
  paths: string[];
  language: 'bash' | 'sh';
}

function matches(pattern: string, path: string[]) {
  const parts = pattern.split('.');
  return parts.length === path.length && parts.every((part, i) => part === '*' || part === path[i]);
}

export function scripts(document: Document.Parsed, rules: Rule[] = []) {
  const result: Scalar.Parsed[] = [];
  const visited = new Set<ParsedNode>();
  const automatic: ParsedNode[] = [];

  function select(node: ParsedNode | null | undefined, language?: Rule['language']) {
    if (!node || visited.has(node)) return;
    visited.add(node);
    if (isAlias(node)) {
      select(node.resolve(document) as ParsedNode | undefined, language);
    } else if (isSeq(node)) {
      for (const item of node.items) select(item, language);
    } else if (isScalar(node) && typeof node.value === 'string' && (language || shebang(node.value) !== false)) {
      result.push(node);
    }
  }

  function walk(node: ParsedNode | null, path: string[]) {
    if (!node) return;
    const rule = rules.find(rule => rule.paths.some(pattern => matches(pattern, path)));
    if (rule) {
      select(node, rule.language);
    } else if (gitlabSection(path) || path.at(-1)?.endsWith('.sh') ||
      (isScalar(node) && typeof node.value === 'string' && shebang(node.value))) {
      automatic.push(node);
    }
    if (isMap(node)) {
      for (const { key, value } of node.items) {
        if (isScalar(key)) walk(value, [...path, String(key.value)]);
      }
    } else if (isSeq(node)) {
      node.items.forEach((item, index) => walk(item, [...path, String(index)]));
    }
  }

  walk(document.contents, []);
  for (const node of automatic) select(node);
  return result;
}

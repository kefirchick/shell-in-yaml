import { Document, isAlias, isMap, isScalar, isSeq, ParsedNode, Scalar, YAMLSeq } from 'yaml';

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

function isShell(command: unknown) {
  return typeof command === 'string' && /^(?:\/(?:[^\s/]+\/)*)?(?:bash|sh)$/.test(command);
}

function isInvocation(command: unknown, option: unknown) {
  return isShell(command) && typeof option === 'string' && /^-[abefhiklmnprtuvxBCEHPT]*c$/.test(option);
}

interface Script {
  node: Scalar.Parsed;
  start: number;
  end: number;
}

function inlineScript(node: Scalar.Parsed): Script | undefined {
  const value = node.value;
  if (typeof value !== 'string') return;
  const prefix = /^[ \t]*(\S+)[ \t]+(\S+)[ \t]+/.exec(value);
  if (!prefix || !isInvocation(prefix[1], prefix[2])) return;

  let start = prefix[0].length;
  const quote = value[start] === '"' || value[start] === "'" ? value[start++] : undefined;
  let end = start;
  while (end < value.length) {
    const char = value[end];
    if (char === '\\' && quote !== "'") {
      end += 2;
      continue;
    }
    if (quote ? char === quote : /\s/.test(char)) break;
    if (!quote && /['"();|&<>]/.test(char)) return;
    end++;
  }
  if (end <= start || end > value.length) return;
  if (quote && (value[end] !== quote || (end + 1 < value.length && !/\s/.test(value[end + 1])))) return;
  if (shebang(value.slice(start, end)) !== false) return { node, start, end };
}

export function scripts(document: Document.Parsed, rules: Rule[] = []) {
  const result: Script[] = [];
  const visited = new Set<ParsedNode>();
  const automatic: ParsedNode[] = [];
  const inline: Script[] = [];
  const lists: YAMLSeq.Parsed[] = [];
  const pairedLists = new Set<ParsedNode>();

  function resolveAlias(node: ParsedNode | null | undefined) {
    return isAlias(node) ? node.resolve(document) as ParsedNode | undefined : node;
  }

  function select(node: ParsedNode | null | undefined, language?: Rule['language']) {
    if (!node || visited.has(node)) return;
    visited.add(node);
    if (isAlias(node)) {
      select(resolveAlias(node), language);
    } else if (isSeq(node)) {
      for (const item of node.items) select(item, language);
    } else if (isScalar(node) && typeof node.value === 'string' && (language || shebang(node.value) !== false)) {
      result.push({ node, start: 0, end: node.value.length });
    }
  }

  function selectArgument([command, option, argument]: ParsedNode[]) {
    if (!isScalar(command) || !isScalar(option) || !isInvocation(command.value, option.value)) return false;
    const script = resolveAlias(argument);
    if (isScalar(script)) automatic.push(script);
    return true;
  }

  function collectInline(node: ParsedNode) {
    if (!isScalar(node)) return;
    const script = inlineScript(node);
    if (script) inline.push(script);
  }

  function walk(node: ParsedNode | null, path: string[], inList = false) {
    if (!node) return;
    const rule = rules.find(rule => rule.paths.some(pattern => matches(pattern, path)));
    if (rule) {
      select(node, rule.language);
    } else if (gitlabSection(path) || path.at(-1)?.endsWith('.sh') ||
      (isScalar(node) && typeof node.value === 'string' && shebang(node.value))) {
      automatic.push(node);
    }
    if (isMap(node)) {
      const command = resolveAlias(node.get('command'));
      const args = resolveAlias(node.get('args'));
      if (isSeq(command) && isSeq(args)) {
        pairedLists.add(command);
        pairedLists.add(args);
        selectArgument([...command.items, ...args.items]);
      }
      let shell, run, filePath, content;
      for (const { key, value } of node.items) {
        if (!isScalar(key)) continue;
        if (key.value === 'shell') shell = resolveAlias(value);
        if (key.value === 'run') run = resolveAlias(value);
        if (key.value === 'path') filePath = resolveAlias(value);
        if (key.value === 'content') content = resolveAlias(value);
        walk(value, [...path, String(key.value)]);
      }
      if (isScalar(shell) && isShell(shell.value) && isScalar(run) && typeof run.value === 'string') {
        automatic.push(run);
      }
      if (isScalar(filePath) && typeof filePath.value === 'string' && filePath.value.endsWith('.sh') &&
        isScalar(content) && typeof content.value === 'string') {
        automatic.push(content);
      }
    } else if (isSeq(node)) {
      lists.push(node);
      node.items.forEach((item, index) => walk(item, [...path, String(index)], true));
    } else if (!inList) {
      collectInline(node);
    }
  }

  walk(document.contents, []);
  // Назначение списка с якорем может определиться по ссылке ниже в документе.
  for (const list of lists) {
    if (pairedLists.has(list) || selectArgument(list.items)) continue;
    for (const item of list.items) collectInline(item);
  }
  for (const node of automatic) select(node);
  for (const script of inline) {
    if (!visited.has(script.node)) result.push(script);
  }
  return result;
}

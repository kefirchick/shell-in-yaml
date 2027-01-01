import { aliasResolver, isCloudConfig } from './yaml';
import { field, formatAt, isShell, matches } from './formats';
import { Document, isAlias, isMap, isScalar, isSeq, ParsedNode, Scalar, YAMLSeq } from 'yaml';

const sections = new Set(['before_script', 'script', 'after_script']);
const globalFields = new Set(['variables', 'stages', 'workflow', 'include', 'image', 'services', 'cache', 'spec']);

function gitlabSection(path: string[]) {
  if (matches('*.hooks.pre_get_sources_script', path)) return !globalFields.has(path[0]);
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

function isInvocation(command: unknown, option: unknown) {
  return isShell(command) && typeof option === 'string' && /^-[abefhiklmnprtuvxBCEHPT]*c$/.test(option);
}

export type Template = 'github' | 'azure' | 'gitlab' | 'compose' | 'jinja';

interface Script {
  templates: Set<Template>;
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
  if (shebang(value.slice(start, end)) !== false) return { node, start, end, templates: new Set<Template>() };
}

export interface Options {
  file?: string;
  excluded?: string[];
}

type Node = ParsedNode | null | undefined;

export function normalizedPath(file = '') {
  return file.replaceAll('\\', '/');
}

export function scripts(document: Document.Parsed, rules: Rule[] = [], options: Options = {}) {
  const fileName = normalizedPath(options.file);
  const compose = /(^|\/)(docker-)?compose(\.[^/]+)?\.ya?ml$/.test(fileName);
  const selected = new Map<ParsedNode, Script>();
  const parents = new Map<ParsedNode, ParsedNode[]>();
  const paths = new Map<ParsedNode, string[]>();
  const pairedLists = new Set<ParsedNode>();
  const references = new Set<ParsedNode>();
  const exclusions = options.excluded?.map(pattern => pattern.split('.'));
  const blocked = (path: string[]) => exclusions?.some(parts => parts.length <= path.length &&
    parts.every((part, i) => part === '*' || part === path[i]));

  const resolve = aliasResolver(document);

  function composePair(node: Node, path: string[]) {
    if (!compose || !matches('services.*', path) || !isMap(node)) return;
    const entrypoint = resolve(field(node, 'entrypoint'));
    const command = resolve(field(node, 'command'));
    if (!isSeq(command) || !(isSeq(entrypoint) || isScalar(entrypoint))) return;
    const prefix = isSeq(entrypoint) ? entrypoint.items : [entrypoint];
    const items = [...prefix, ...command.items].map(resolve);
    if (!prefix.length || !items.every(item => isScalar(item) && typeof item.value === 'string')) return;
    if (!isInvocation((items[0] as Scalar).value, (items[1] as Scalar | undefined)?.value)) return;
    return { entrypoint, command };
  }

  function index(node: Node, path: string[], ancestors: ParsedNode[] = []) {
    if (!node) return;
    paths.set(node, path);
    const nodes = [...ancestors, node];
    parents.set(node, nodes);
    if (nodes.some(item => !isAlias(item) && item.tag === '!reference')) references.add(node);
    if (isMap(node)) {
      const command = resolve(field(node, 'command'));
      const args = resolve(field(node, 'args'));
      if (isSeq(command) && isSeq(args)) {
        pairedLists.add(command);
        pairedLists.add(args);
      }
      const pair = composePair(node, path);
      if (pair) {
        pairedLists.add(pair.command);
        if (isSeq(pair.entrypoint)) pairedLists.add(pair.entrypoint);
      }
      for (const { key, value } of node.items) {
        if (isScalar(key)) index(value, [...path, String(key.value)], nodes);
      }
    } else if (isSeq(node)) {
      node.items.forEach((item, i) => index(item, [...path, String(i)], nodes));
    }
  }

  const active = new Set<ParsedNode>();
  const expanded = new Map<ParsedNode, Set<string>>();
  function select(node: Node, use: string[], explicit = false, template?: Template) {
    if (!node || references.has(node) || active.has(node) || blocked(use) || blocked(paths.get(node) ?? [])) return;
    if (isAlias(node) || isSeq(node)) {
      // Repeated list aliases may have different filters for child paths.
      // Otherwise a single traversal suffices even for nested anchors.
      const filters = exclusions?.filter(parts => parts.length > use.length &&
        use.every((part, i) => parts[i] === '*' || parts[i] === part));
      const key = JSON.stringify([explicit, template, compose && use[0] === 'services',
        filters?.map(parts => parts.slice(use.length))]);
      const seen = expanded.get(node) ?? new Set<string>();
      if (seen.has(key)) return;
      seen.add(key);
      expanded.set(node, seen);
      active.add(node);
      if (isAlias(node)) select(resolve(node), use, explicit, template);
      else node.items.forEach((item, i) => select(item, [...use, String(i)], explicit, template));
      active.delete(node);
    } else if (isScalar(node) && typeof node.value === 'string' && (explicit || shebang(node.value) !== false)) {
      const templates = selected.get(node)?.templates ?? new Set<Template>();
      if (template) templates.add(template);
      if (compose && use[0] === 'services') templates.add('compose');
      selected.set(node, { node, start: 0, end: node.value.length, templates });
    }
  }

  function argument(command: YAMLSeq.Parsed | Scalar.Parsed, path: string[], args?: YAMLSeq.Parsed,
    env = false, fields = ['command', 'args']) {
    const items = isSeq(command) ? command.items : [command];
    const at = (i: number) => resolve(i < items.length ? items[i] : args?.items[i - items.length]);
    let offset = 0;
    if (env) {
      const executable = at(0);
      if (!isScalar(executable) || executable.value !== '/usr/bin/env') return false;
      offset++;
      for (;;) {
        const item = at(offset);
        if (!isScalar(item) || typeof item.value !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*=/.test(item.value)) break;
        offset++;
      }
    }
    const first = at(offset), option = at(offset + 1);
    if (!isScalar(first) || !isScalar(option) || !isInvocation(first.value, option.value)) return false;
    const index = offset + 2;
    const inArgs = index >= items.length;
    const use = args || env ? [...path, fields[inArgs ? 1 : 0]] : path;
    if (isScalar(resolve(at(index)))) select(at(index), [...use, String(inArgs ? index - items.length : index)]);
    return true;
  }

  function inline(node: Node) {
    if (!isScalar(node) || references.has(node) || selected.has(node) || blocked(paths.get(node) ?? [])) return;
    const script = inlineScript(node);
    if (!script) return;
    if (compose && paths.get(node)?.[0] === 'services') script.templates.add('compose');
    selected.set(node, script);
  }

  index(document.contents, []);
  const listItems = new Set<ParsedNode>();
  for (const [node, path] of paths) {
    if (references.has(node)) continue;
    if (isCloudConfig(document) && path.length === 2 && ['bootcmd', 'runcmd'].includes(path[0]) &&
      isSeq(parents.get(node)![1]) && isScalar(resolve(node))) select(node, path);
    const format = formatAt(fileName, path, parents.get(node)!, resolve);
    if (format && format !== 'pod' && isScalar(resolve(node))) select(node, path, false, format === 'command' ? undefined : format);
    if (rules.some(rule => rule.paths.some(pattern => matches(pattern, path)))) select(node, path, true);
    if (gitlabSection(path)) select(node, path, false, 'gitlab');
    if (path.at(-1)?.endsWith('.sh') ||
      (isScalar(node) && typeof node.value === 'string' && shebang(node.value))) select(node, path);
    if (isMap(node)) {
      const pair = composePair(node, path);
      if (pair) argument(pair.entrypoint, path, pair.command, false, ['entrypoint', 'command']);
      const command = resolve(field(node, 'command'));
      const args = resolve(field(node, 'args'));
      if (isSeq(command)) {
        const list = isSeq(args) ? args : undefined;
        if (list) argument(command, path, list);
        if (formatAt(fileName, [...path, 'command'], [...parents.get(node)!, command], resolve) === 'pod' &&
          argument(command, path, list, true)) pairedLists.add(command);
      }
      const shell = resolve(field(node, 'shell'));
      const file = resolve(field(node, 'path'));
      const run = field(node, 'run'), content = field(node, 'content');
      if (isScalar(shell) && isShell(shell.value) && isScalar(resolve(run))) select(run, [...path, 'run']);
      if (isScalar(file) && typeof file.value === 'string' && file.value.endsWith('.sh') &&
        isScalar(resolve(content))) select(content, [...path, 'content']);
    } else if (isSeq(node)) {
      for (const item of node.items) if (item) listItems.add(item);
      if (!pairedLists.has(node) && !argument(node, path)) node.items.forEach(inline);
    } else if (!listItems.has(node)) inline(node);
  }
  return [...selected.values()];
}

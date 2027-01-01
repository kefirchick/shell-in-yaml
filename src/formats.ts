import { isMap, isScalar, isSeq, ParsedNode } from 'yaml';

type Node = ParsedNode | null | undefined;

export function field(node: Node, key: string): Node {
  return isMap(node) ? node.items.find(pair => isScalar(pair.key) && pair.key.value === key)?.value : undefined;
}

export function isShell(command: unknown) {
  return typeof command === 'string' && /^(?:\/(?:[^\s/]+\/)*)?(?:bash|sh)$/.test(command);
}

function isGithubShell(command: unknown) {
  if (isShell(command)) return true;
  const match = typeof command === 'string' && /^(\S+)[ \t]+-eo[ \t]+pipefail[ \t]+\{0\}$/.exec(command);
  return !!match && isShell(match[1]) && /(?:^|\/)bash$/.test(match[1]);
}

export function matches(pattern: string, path: string[]) {
  let start = 0;
  for (let i = 0; i < path.length; i++) {
    const end = pattern.indexOf('.', start);
    const part = pattern.slice(start, end < 0 ? undefined : end);
    if (part !== '*' && part !== path[i]) return false;
    if (end < 0) return i === path.length - 1;
    start = end + 1;
  }
  return false;
}

export function formatAt(file: string, path: string[], nodes: ParsedNode[], resolve: (node: Node) => Node) {
  const parent = nodes.at(-2);
  const root = nodes[0];
  const name = file.split('/').at(-1);
  const at = (...patterns: string[]) => patterns.some(p => matches(p, path));
  function get(node: Node, ...keys: string[]) {
    for (const key of keys) node = resolve(field(node, key));
    return node;
  }
  function value(node: Node, ...keys: string[]) {
    const result = get(node, ...keys);
    return isScalar(result) ? result.value : undefined;
  }

  if (/(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/.test(file) && at('jobs.*.steps.*.run') && isSeq(nodes[3])) {
    const job = nodes[2];
    const shell = get(parent, 'shell') ?? get(job, 'defaults', 'run', 'shell') ?? get(root, 'defaults', 'run', 'shell');
    const runner = value(job, 'runs-on');
    if (shell ? isGithubShell(value(shell)) : typeof runner === 'string' &&
      /^(?:ubuntu-(?:latest|\d\d\.\d\d)|ubuntu-(?:22\.04|24\.04)-arm)$/.test(runner)) {
      return 'github';
    }
  }

  if (/^azure-pipelines.*\.ya?ml$/.test(name ?? '')) {
    for (const prefix of ['steps.*', 'jobs.*.steps.*', 'stages.*.jobs.*.steps.*']) {
      if (at(prefix + '.bash') && isSeq(nodes.at(-3))) return 'azure';
      if (at(prefix + '.inputs.script') && isSeq(nodes.at(-4)) &&
        value(nodes.at(-3), 'task') === 'Bash@3' && value(parent, 'targetType') === 'inline') return 'azure';
    }
  }

  if (/^(?:docker-)?compose(?:\.[^/]+)?\.ya?ml$/.test(name ?? '')) {
    if (at('services.*.healthcheck.test')) return 'compose';
    if (at('services.*.healthcheck.test.1') && isSeq(parent) && parent.items.length === 2 &&
      value(parent.items[0]) === 'CMD-SHELL') return 'compose';
  }

  if (at('spec.containers.*.command', 'spec.initContainers.*.command') && isSeq(nodes.at(-3)) &&
    value(root, 'apiVersion') === 'v1' && value(root, 'kind') === 'Pod') return 'pod';

  if (isSeq(root)) {
    const index = path.length - (path.at(-1) === 'cmd' ? 2 : 1);
    const module = path[index];
    const play = index === 3 && ['tasks', 'pre_tasks', 'post_tasks', 'handlers'].includes(path[1]) && isSeq(nodes[2]);
    if (index === 1 || play) {
      const short = module === 'shell' && (play && field(nodes[1], 'hosts') || /(^|\/)tasks\/[^/]+\.ya?ml$/.test(file));
      if (module === 'ansible.builtin.shell' || short) {
        const task = nodes[index], body = get(task, module);
        const executables = [get(task, 'args', 'executable'), get(body, 'executable')];
        if (executables.every(item => item === undefined || isShell(value(item)))) return 'jinja';
      }
    }
  }

  if (/(^|\/)\.circleci\/config\.ya?ml$/.test(file) && isSeq(nodes[3]) && field(nodes[2], 'docker')) {
    if (at('jobs.*.steps.*.run')) return 'command';
    const shell = get(parent, 'shell');
    if (at('jobs.*.steps.*.run.command') && (!shell || isShell(value(shell)))) return 'command';
  }

  if (/^bitbucket-pipelines\.ya?ml$/.test(name ?? '') && isSeq(parent) &&
    (path[0] === 'pipelines' || (path[0] === 'definitions' && path[1] === 'steps')) &&
    path.at(-3) === 'step' && ['script', 'after-script'].includes(path.at(-2)!)) return 'command';

  if (/^buildspec\.ya?ml$/.test(name ?? '') && isSeq(parent) &&
    at('phases.*.commands.*', 'phases.*.finally.*') &&
    ['install', 'pre_build', 'build', 'post_build'].includes(path[1])) {
    const shell = get(root, 'env', 'shell');
    if (!shell || ['bash', 'sh', '/bin/sh'].some(s => s === value(shell))) return 'command';
  }

  if (/^\.drone\.ya?ml$/.test(name ?? '') && at('steps.*.commands.*') && isSeq(parent) && isSeq(nodes[1]) &&
    value(root, 'kind') === 'pipeline' && value(root, 'type') === 'docker') {
    const os = get(root, 'platform', 'os');
    if (!os || value(os) === 'linux') return 'command';
  }

  if (/(^|\/)\.buildkite\/pipeline\.ya?ml$/.test(file) && isSeq(nodes[1])) {
    const index = path.length - (isSeq(parent) ? 2 : 1);
    const step = nodes[index];
    const os = get(step, 'agents', 'os');
    if ((index === 2 || index === 4 && path[2] === 'steps' && isSeq(nodes[3])) && path[0] === 'steps' &&
      ['command', 'commands'].includes(path[index]) && !field(step, 'plugins') &&
      (!os || value(os) === 'linux' || value(os) === 'darwin')) return 'command';
  }

  if (/^Taskfile(?:\.dist)?\.ya?ml$/.test(name ?? '') &&
    (value(root, 'version') === 3 || value(root, 'version') === '3') && isMap(nodes[1]) &&
    (at('tasks.*') || isSeq(nodes[3]) && at('tasks.*.cmds.*', 'tasks.*.cmds.*.cmd'))) return 'command';

  if (at('spec.templates.*.script.source') && isSeq(nodes[2]) &&
    String(value(root, 'apiVersion')).startsWith('argoproj.io/') &&
    ['Workflow', 'WorkflowTemplate', 'ClusterWorkflowTemplate'].includes(String(value(root, 'kind')))) {
    const command = get(parent, 'command');
    if (isSeq(command) && isShell(value(command.items[0])) &&
      (command.items.length === 1 || command.items.length === 2 &&
        ['-c', '-ec', '-lc'].includes(String(value(command.items[1]))))) return 'command';
  }

  if (isSeq(nodes.at(-3)) && !field(parent, 'command') && String(value(root, 'apiVersion')).startsWith('tekton.dev/')) {
    if (value(root, 'kind') === 'Task' && at('spec.steps.*.script')) return 'command';
    if (value(root, 'kind') === 'Pipeline' && isSeq(nodes[2]) && at('spec.tasks.*.taskSpec.steps.*.script')) return 'command';
  }

  return undefined;
}

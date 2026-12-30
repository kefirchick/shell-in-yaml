const test = require('node:test');
const assert = require('node:assert/strict');
const { parseYaml } = require('../out/yaml');
const { scripts } = require('../out/detection');

function checkScripts(yaml, expected, rules = [], options = {}) {
  const [document] = parseYaml(yaml);
  assert.deepEqual(document.errors, []);
  const actual = scripts(document, rules, options).map(({ node, start, end }) => ({
    position: node.range[0], start, end, text: node.value.slice(start, end)
  }));
  actual.sort((a, b) => a.position - b.position);
  assert.deepEqual(actual, expected.map(([source, text = source, start = 0]) => ({
    position: yaml.indexOf(source), start, end: start + text.length, text
  })));
}

test('В задании только script содержит команды', () => {
  checkScripts(`job:
  tags: [docker]
  variables:
    MESSAGE: echo hello
  description: |
    docker build && echo "$HOME"
  script:
    - echo "$TAG"
`, [['echo "$TAG"']]);
});

test('GitLab CI распознаёт секции верхнего уровня, default и скрытого шаблона', () => {
  checkScripts(`after_script: echo finish
default:
  before_script: [echo setup]
.deploy-dev:base:
  before_script: [echo prepare]
  script: echo deploy
  after_script: [[echo cleanup]]
`, [['echo finish'], ['echo setup'], ['echo prepare'], ['echo deploy'], ['echo cleanup']]);
});

test('Повторные и вложенные алиасы выбирают команды один раз в определениях', () => {
  checkScripts(`.prepare: &prepare [echo prepare]
.build: &build
  - *prepare
  - echo "$IMAGE_NAME"
  - |-
    docker build .
    docker push image
first:
  before_script: [*build]
second:
  before_script: [[*build]]
`, [['echo prepare'], ['echo "$IMAGE_NAME"'], ['|-', 'docker build .\ndocker push image']]);
});

test('Shebang Bash и sh распознаётся вне известных полей', () => {
  for (const interpreter of ['/bin/bash', '/bin/sh', '/usr/bin/env bash', '/usr/bin/env sh']) {
    const script = `#!${interpreter}\necho ok`;
    checkScripts(`startup: |-\n  #!${interpreter}\n  echo ok\n`, [['|-', script]]);
  }
});

test('Ключ .sh выбирает скрипт, если shebang не указывает на Python', () => {
  checkScripts(`data:
  start.sh: echo ready
  config.json: '{}'
  other.sh: |
    #!/usr/bin/env python
    print(1)
`, [['echo ready']]);
});

test('Звёздочка в пути правила охватывает один ключ или индекс', () => {
  const rules = [{ files: ['**/deploy*.yml'], paths: ['services.*.startup', 'steps.*.run'], language: 'bash' }];
  checkScripts(`services:
  api:
    startup: echo api
    description: echo description
  worker:
    startup: echo worker
    nested:
      startup: echo nested
steps:
  - run: echo step
`, [['echo api'], ['echo worker'], ['echo step']], rules);
});

test('В списке запуска скриптом служит только аргумент после опции', () => {
  checkScripts('startup: ["/bin/sh", "-c", "echo $HOME", "worker", "data"]',
    [['"echo $HOME"', 'echo $HOME']]);
  checkScripts(`startup:
  - bash
  - -ec
  - |-
    echo one
    echo two
`, [['|-', 'echo one\necho two']]);
});

test('Списки без подходящего вызова и аргумент с Python shebang пропускаются', () => {
  checkScripts(`a: [python, -c, "print(1)"]
b: [sh, start.sh]
c: [bash, -c]
d: [echo, sh, -c, "echo $HOME"]
e: [fish, -c, "echo ok"]
f:
  - sh
  - -c
  - |
    #!/usr/bin/env python
    print(1)
`, []);
});

test('command и args объединяются в порядке запуска только внутри одного объекта', () => {
  checkScripts(`- command: [/bin/sh]
  args: [-c, exec ./app]
- args: [echo $USER, worker]
  command: [/usr/bin/bash, -lc]
- command: [sh, -c]
- args: [echo $HOME]
`, [['exec ./app'], ['echo $USER']]);
});

test('Алиас на command или args сохраняет место определения скрипта', () => {
  checkScripts(`shell: &shell [sh, -c]
command: *shell
args: [echo $TAG]
`, [['echo $TAG']]);
  checkScripts(`shared: &args [-c, 'echo "$TAG"', "sh -c 'echo EXTRA'"]
command: [sh]
args: *args
`, [[`'echo "$TAG"'`, 'echo "$TAG"']]);
});

test('Два объекта с алиасами на оба списка дают один скрипт', () => {
  checkScripts(`shell: &shell [sh]
shared: &args [-c, echo $TAG]
first: {command: *shell, args: *args}
second: {args: *args, command: *shell}
`, [['echo $TAG']]);
});

test('shell выбирает строку или блок run независимо от порядка ключей', () => {
  checkScripts(`- shell: bash
  run: echo "$TAG"
  description: echo "$HOME"
- run: |-
    echo one
    echo two
  shell: /bin/sh
- shell: sh
  run: echo three
- shell: /usr/bin/bash
  run: echo four
`, [['echo "$TAG"'], ['|-', 'echo one\necho two'], ['echo three'], ['echo four']]);
});

test('Алиасы shell и run выбирают общий скрипт один раз в месте определения', () => {
  checkScripts(`interpreter: &interp /usr/bin/bash
body: &cmd echo "$TAG"
first: {shell: *interp, run: *cmd}
second: {run: *cmd, shell: *interp}
`, [['echo "$TAG"']]);
});

test('Для run нужен точный интерпретатор в том же объекте и строковые значения обоих полей', () => {
  checkScripts(`- shell: sh
- run: echo ok
- {shell: fish, run: echo ok}
- {shell: bash -e, run: echo ok}
- {shell: [sh], run: echo ok}
- {shell: bash, run: [echo one, echo two]}
`, []);
});

test('Shebang Python исключает автоматический выбор run, сохраняя приоритет правила', () => {
  const yaml = `shell: sh
run: |-
  #!/usr/bin/env python
  print(1)
`;
  checkScripts(yaml, []);
  checkScripts(yaml, [['|-', '#!/usr/bin/env python\nprint(1)']],
    [{ files: ['*.yml'], paths: ['run'], language: 'bash' }]);
});

test('После удаления shell в run остаётся только аргумент вложенного вызова', () => {
  const command = "sh -c 'echo ok'";
  checkScripts('shell: bash\nrun: ' + command, [[command]]);
  checkScripts('run: ' + command, [[command, 'echo ok', "sh -c '".length]]);
});

test('Путь с окончанием .sh выбирает строку или блок content независимо от порядка ключей', () => {
  checkScripts(`- path: start.sh
  content: echo "$TAG"
  description: echo "$HOME"
- content: |-
    echo one
    echo two
  path: /opt/bin/start.sh
- path: scripts/start.sh
  content: echo three
`, [['echo "$TAG"'], ['|-', 'echo one\necho two'], ['echo three']]);
});

test('Алиасы path и content выбирают общий скрипт один раз в месте определения', () => {
  checkScripts(`file: &file scripts/start.sh
body: &body echo "$TAG"
first: {path: *file, content: *body}
second: {content: *body, path: *file}
`, [['echo "$TAG"']]);
});

test('Для content нужен путь с точным окончанием .sh в том же объекте и строковые значения обоих полей', () => {
  checkScripts(`- path: scripts/start.sh
- content: echo ok
- {path: start.sh.bak, content: echo ok}
- {path: scripts.sh/config, content: echo ok}
- {path: start.SH, content: echo ok}
- {path: [start.sh], content: echo ok}
- {path: start.sh, content: [echo one, echo two]}
`, []);
});

test('Shebang Python исключает автоматический выбор content, сохраняя приоритет правила', () => {
  const yaml = `path: start.sh
content: |-
  #!/usr/bin/env python
  print(1)
`;
  checkScripts(yaml, []);
  checkScripts(yaml, [['|-', '#!/usr/bin/env python\nprint(1)']],
    [{ files: ['*.yml'], paths: ['content'], language: 'bash' }]);
});

test('После смены расширения с .sh на .txt в content остаётся только аргумент вложенного вызова', () => {
  const command = "sh -c 'echo ok'";
  checkScripts('path: start.sh\ncontent: ' + command, [[command]]);
  checkScripts('path: start.txt\ncontent: ' + command, [[command, 'echo ok', "sh -c '".length]]);
});

test('Строковый вызов выбирает одно слово или содержимое парных кавычек', () => {
  checkScripts(`command: /bin/sh -c 'echo "$HOME" && ./start.sh'
entrypoint: bash -lc "npm run build"
startup: sh -c ./start.sh worker
`, [
    ['/bin/sh', 'echo "$HOME" && ./start.sh', "/bin/sh -c '".length],
    ['bash -lc', 'npm run build', 'bash -lc "'.length],
    ['sh -c ./', './start.sh', 'sh -c '.length]
  ]);
});

test('Упоминание в описании и незакрытая кавычка не задают скрипт', () => {
  checkScripts(`description: "Example: sh -c 'echo ok'"
command: bash -c 'echo ok
`, []);
});

test('Выбор целой строки исключает повторный выбор вложенного вызова', () => {
  const command = "sh -c 'echo ok'";
  checkScripts('job:\n  script: ' + command, [[command]]);
  checkScripts('startup: ' + command, [[command]],
    [{ files: ['*.yml'], paths: ['startup'], language: 'sh' }]);
});

test('Исключения охватывают поддерево, аргумент и явное правило', () => {
  const [doc] = parseYaml(`job:
  script: [echo A, echo B]
command: [sh]
args: [-c, echo C]
other: sh -c 'echo D'
`);
  const result = scripts(doc, [{ paths: ['other'], language: 'bash' }],
    { excluded: ['*.script.0', 'args', 'other'] });
  assert.deepEqual(result.map(s => s.node.value), ['echo B']);
});

test('Исключение ссылки и определения в циклическом списке', () => {
  const [doc] = parseYaml('common: &cmd [echo ok, *cmd]\na: {script: *cmd}\nb: {script: *cmd}');
  assert.equal(scripts(doc, [], { excluded: ['a.script'] }).length, 1);
  for (const excluded of [['a.script', 'b.script'], ['common'], ['common.0']]) {
    assert.equal(scripts(doc, [], { excluded }).length, 0);
  }
});

test('Нормализация сохраняет различие путей при одинаковом YAML', () => {
  const { normalizedPath } = require('../out/detection');
  assert.equal(normalizedPath('C:\\ci\\a.yml'), normalizedPath('C:/ci/a.yml'));
  assert.equal(normalizedPath(), '');
  for (const file of ['a.yml', 'b.yml', undefined]) checkScripts('run: echo ok', [], [], { file });
});

test('GitHub Actions', () => {
  checkScripts("defaults: {run: {shell: pwsh}}\njobs: {a: {steps: [{run: echo $A}, {run: echo $B, shell: python}], defaults: {run: {shell: bash}}}}", [["echo $A"]], [], { file: ".github/workflows/a.yml" });
  checkScripts("jobs: {a: {runs-on: ubuntu-24.04, steps: [{run: echo $A}]}}", [["echo $A"]], [], { file: "C:\\.github\\workflows\\a.yml" });
  checkScripts("jobs: {a: {runs-on: windows-latest, steps: [{run: echo $A}]}}", [], [], { file: "C:\\.github\\workflows\\a.yml" });
  checkScripts("jobs: {a: {runs-on: matrix, steps: [{run: echo $A}]}}", [], [], { file: "C:\\.github\\workflows\\a.yml" });
  checkScripts("jobs: {a: {runs-on: ubuntu-latest, steps: [{run: echo $A}]}}\ndefaults: {run: {shell: matrix}}", [], [], { file: ".github/workflows/a.yml" });
  checkScripts("jobs: {a: {runs-on: ubuntu-24.04, steps: [{run: echo $A}]}}", [], [], { file: "a.yml" });
});

test('GitLab hooks', () => {
  checkScripts("common: &x [[echo $A]]\n.base: {hooks: {pre_get_sources_script: *x}}\ndefault: {hooks: {pre_get_sources_script: *x}}", [["echo $A"]], [], { file: "ci.yml" });
  checkScripts("variables: {hooks: {pre_get_sources_script: echo $A}}", [], [], { file: "ci.yml" });
});

test('Azure Pipelines', () => {
  checkScripts("steps: [{bash: echo $A}, {task: Bash@3, inputs: {targetType: inline, script: echo $B}}]", [["echo $A"],["echo $B"]], [], { file: "azure-pipelines-ci.yaml" });
  checkScripts("steps: [{pwsh: echo $A}, {task: Bash@3, inputs: {targetType: filePath, script: echo $B}}]", [], [], { file: "azure-pipelines-ci.yaml" });
});

test('Приоритет и исключения в azure-pipelines.yml', () => {
  const file = 'azure-pipelines.yml';
  const source = "cmd: &x sh -c 'echo ok'\nsteps: [{bash: *x}, {bash: *x}]";
  const command = "sh -c 'echo ok'";
  checkScripts(source, [ [command] ], [], { file });
  checkScripts(source, [], [], { file, excluded: ['cmd'] });
  checkScripts(source.replace(command, '"#!/bin/python"'), [], [], { file });
});

test('Compose', () => {
  checkScripts("services: {a: {healthcheck: {test: echo $A}}, b: {healthcheck: {test: [CMD-SHELL, echo $B]}}}", [["echo $A"],["echo $B"]], [], { file: "compose.dev.yml" });
  checkScripts("services: {a: {healthcheck: {test: [CMD, echo, $A]}, command: echo $B}, b: {healthcheck: {test: [NONE]}}}", [], [], { file: "docker-compose.yaml" });
});

test('Kubernetes', () => {
  checkScripts("apiVersion: v1\nkind: Pod\nspec:\n  containers:\n    - command: [/usr/bin/env, MODE=test, bash]\n      args: [-ec, echo $MODE, worker]", [["echo $MODE"]], [], { file: "pod.yaml" });
  checkScripts("apiVersion: v1\nkind: Pod\nspec:\n  containers:\n    - command: [/usr/bin/env, -S, bash]\n      args: [-ec, echo $MODE, worker]", [], [], { file: "pod.yml" });
  checkScripts("apiVersion: v1\nkind: Pod\nmetadata:\n  containers:\n    - command: [/usr/bin/env, MODE=test, bash]\n      args: [-ec, echo $MODE, worker]", [], [], { file: "pod.yml" });
});

test('Ansible', () => {
  checkScripts("- hosts: all\n  tasks:\n    - shell: echo $A\n    - ansible.builtin.shell: {cmd: echo $B}", [["echo $A"],["echo $B"]], [], { file: "a.yml" });
  checkScripts("- command: echo $A\n- shell: echo $B\n  args: {executable: /bin/fish}", [], [], { file: "tasks/main.yml" });
  checkScripts("- shell: {cmd: echo $C, executable: /bin/sh}", [["echo $C"]], [], { file: "tasks/main.yml" });
});

test('Приоритет и исключения в compose.yml', () => {
  const file = 'compose.yml';
  const source = "cmd: &x sh -c 'echo ok'\nservices: {api: {healthcheck: {test: *x}}}";
  const command = "sh -c 'echo ok'";
  checkScripts(source, [ [command] ], [], { file });
  checkScripts(source, [], [], { file, excluded: ['cmd'] });
  checkScripts(source.replace(command, '"#!/bin/python"'), [], [], { file });
});

test('Общее определение объединяет форматы разрешённых ссылок', () => {
  const [doc] = parseYaml('common: &x echo ok\njob: {script: *x}\nsteps: [{bash: *x}]');
  const rules = [{ paths: ['common'], language: 'bash' }];
  const options = { file: 'azure-pipelines.yml' };
  const found = scripts(doc, rules, options);
  assert.equal(found.length, 1);
  assert.deepEqual([...found[0].templates].sort(), ['azure', 'gitlab']);
  assert.deepEqual([...scripts(doc, rules, { ...options, excluded: ['job'] })[0].templates], ['azure']);
});

test('CircleCI', () => {
  checkScripts("jobs: {a: {docker: [], steps: [{run: echo $A}, {run: {name: echo $Z, command: echo $B}}]}}", [["echo $A"],["echo $B"]], [], { file: ".circleci/config.yml" });
  checkScripts("jobs: {a: {docker: [], steps: [{run: {command: echo $A, shell: pwsh}}]}}", [], [], { file: ".circleci/config.yaml" });
  checkScripts("jobs: {a: {docker: [], steps: [{run: echo $A}]}}", [], [], { file: "notes.yml" });
});

test('Bitbucket Pipelines', () => {
  checkScripts("pipelines: {default: [{step: {script: [echo $A, {pipe: test}], after-script: [echo $B]}}]}", [["echo $A"],["echo $B"]], [], { file: "bitbucket-pipelines.yml" });
  checkScripts("pipelines: {default: [{step: {name: echo $A, script: [{pipe: test, variables: {A: echo $B}}]}}]}", [], [], { file: "bitbucket-pipelines.yml" });
  checkScripts("definitions: {steps: [{step: {script: [echo $C]}}]}", [["echo $C"]], [], { file: "bitbucket-pipelines.yml" });
});

test('CodeBuild', () => {
  checkScripts("phases: {build: {commands: [echo $A], finally: [echo $B]}}", [["echo $A"],["echo $B"]], [], { file: "buildspec.yml" });
  checkScripts("env: {shell: powershell.exe}\nphases: {build: {commands: [echo $A]}}\nartifacts: {commands: [echo $B]}", [], [], { file: "buildspec.yaml" });
});

test('Drone CI', () => {
  checkScripts("kind: pipeline\ntype: docker\nsteps: [{commands: [echo $A]}, {commands: [echo $B]}]", [["echo $A"],["echo $B"]], [], { file: ".drone.yml" });
  checkScripts("kind: pipeline\ntype: docker\nplatform: {os: windows}\nsteps: [{commands: [echo $B]}]", [], [], { file: ".drone.yaml" });
});

test('Buildkite', () => {
  checkScripts("steps: [{command: echo $A}, {steps: [{commands: [echo $B]}]}]", [["echo $A"],["echo $B"]], [], { file: ".buildkite/pipeline.yaml" });
  checkScripts("steps: [{label: echo $A, plugins: [], command: echo $B}, {agents: {os: windows}, command: echo $C}]", [], [], { file: ".buildkite/pipeline.yaml" });
});

test('Приоритет и исключения в buildspec.yml', () => {
  const file = 'buildspec.yml';
  const source = "cmd: &x sh -c 'echo ok'\nphases: {build: {commands: [*x, *x]}}";
  const command = "sh -c 'echo ok'";
  checkScripts(source, [ [command] ], [], { file });
  checkScripts(source, [], [], { file, excluded: ['cmd'] });
  checkScripts(source.replace(command, '"#!/bin/python"'), [], [], { file });
});

test('Taskfile', () => {
  checkScripts("version: 3\ntasks: {a: {cmds: [echo $A, {cmd: echo $B}, {task: other}]}}", [["echo $A"],["echo $B"]], [], { file: "Taskfile.yml" });
  checkScripts("version: '3'\ntasks: {a: echo $C}", [["echo $C"]], [], { file: "Taskfile.dist.yaml" });
  checkScripts("version: 3\ntasks: {a: echo $A}", [], [], { file: "data.yml" });
  checkScripts("version: 3\ntasks: {a: {desc: echo $Z}}", [], [], { file: "Taskfile.yml" });
});

test('Заголовок cloud-init действует только до следующего документа', () => {
  const { isCloudConfig } = require('../out/yaml');
  const docs = parseYaml('\uFEFF#cloud-config\r\nruncmd: [echo A]\r\n---\r\nruncmd: [echo B]');
  assert.deepEqual(docs.map(isCloudConfig), [true, false]);
});

test('cloud-init', () => {
  checkScripts("#cloud-config\nruncmd: [echo $A, [sh, -c, echo $B], [echo, $Z]]", [["echo $A"],["echo $B"]], [], { file: "a.yaml" });
  checkScripts("bootcmd: [echo $A]", [], [], { file: "a.yml" });
});

test('Argo Workflows', () => {
  checkScripts("apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nspec: {templates: [{script: {command: [/bin/bash], source: echo $A}}]}", [["echo $A"]], [], { file: "a.yml" });
  checkScripts("apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nspec: {templates: [{script: {command: [python], source: echo $A}}]}", [], [], { file: "a.yml" });
});

test('Tekton', () => {
  checkScripts("apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{script: echo $A}]}", [["echo $A"]], [], { file: "a.yml" });
  checkScripts("apiVersion: tekton.dev/v1\nkind: Pipeline\nspec: {tasks: [{taskSpec: {steps: [{script: echo $A}]}}]}", [["echo $A"]], [], { file: "a.yml" });
  checkScripts("apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{command: [pwsh], script: echo $A}]}", [], [], { file: "a.yml" });
  checkScripts("apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{script: \"#!/usr/bin/python\"}]}", [], [], { file: "a.yml" });
});

test('Приоритет и исключения в Taskfile.yml', () => {
  const file = 'Taskfile.yml';
  const source = "version: 3\ncmd: &x sh -c 'echo ok'\ntasks: {a: *x, b: *x}";
  const command = "sh -c 'echo ok'";
  checkScripts(source, [ [command] ], [], { file });
  checkScripts(source, [], [], { file, excluded: ['cmd'] });
  checkScripts(source.replace(command, '"#!/bin/python"'), [], [], { file });
});

test('Повторные ссылки учитывают разные фильтры дочерних путей', () => {
  const [doc] = parseYaml('shared: &s [echo A, echo B]\na: {script: *s}\nb: {script: *s}');
  const result = scripts(doc, [], { excluded: ['a.script.0', 'b.script.1'] });
  assert.deepEqual(result.map(s => s.node.value).sort(), ['echo A', 'echo B']);
});

test('Многократные ссылки на вложенные списки выдают одно определение', () => {
  const lines = ['item0: &x0 [echo A]'];
  for (let i = 1; i <= 25; i++) lines.push(`item${i}: &x${i} [*x${i - 1}, *x${i - 1}]`);
  lines.push('job: {script: *x25}');
  checkScripts(lines.join('\n'), [['echo A']]);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseYaml } = require('../out/yaml');
const { scripts } = require('../out/detection');

function checkScripts(yaml, expected, rules = []) {
  const [document] = parseYaml(yaml);
  assert.deepEqual(document.errors, []);
  const actual = scripts(document, rules).map(({ node, start, end }) => ({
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

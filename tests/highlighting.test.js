const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { scripts } = require('../out/detection');
const { loadShell, tokenize } = require('../out/shell');
const { parseYaml, projectTokens } = require('../out/yaml');

let grammar;
before(async () => {
  grammar = await loadShell(path.join(__dirname, 'fixtures/shell-unix-bash.tmLanguage.json'));
});

function checkTokens(yaml, expected, rules = [], options = {}) {
  const [document] = parseYaml(yaml);
  assert.deepEqual(document.errors, []);
  const actual = [];
  for (const { node, start, end, templates } of scripts(document, rules, options)) {
    const tokens = tokenize(grammar, node.value.slice(start, end), templates);
    actual.push(...projectTokens(node, tokens, start));
  }
  actual.sort((a, b) => a.start - b.start);

  let cursor = 0;
  const ranges = expected.map(([type, text, source = text]) => {
    const start = yaml.indexOf(source, cursor);
    assert.notEqual(start, -1, text);
    cursor = start + text.length;
    return { type, start, end: cursor };
  });
  assert.deepEqual(actual, ranges);
}

test('Условие с переменной и комментарием содержит все шесть типов токенов', () => {
  checkTokens(`script: |
  if test -n "$TAG"; then echo "ok" && exit 0; fi # done
`, [
    ['keyword', 'if'], ['function', 'test'], ['string', '-n'],
    ['string', '"'], ['variable', '$TAG'], ['string', '"'], ['operator', ';'],
    ['keyword', 'then'], ['function', 'echo'], ['string', '"ok"'], ['operator', '&&'],
    ['function', 'exit'], ['string', '0'], ['operator', ';'], ['keyword', 'fi'], ['comment', '# done']
  ]);
});

function quotedEcho(variable, quote = '"') {
  return [['function', 'echo'], ['string', quote], ['variable', variable], ['string', quote]];
}

test('Внешние кавычки YAML и экранирование не смещают переменную', () => {
  checkTokens('script: echo "$TAG" # YAML', quotedEcho('$TAG'));
  checkTokens(`script: 'echo "$TAG"'`, quotedEcho('$TAG'));
  checkTokens(String.raw`script: "echo \"$TAG\""`, quotedEcho('$TAG', '\\"'));
});

for (const [name, eol] of [['LF', '\n'], ['CRLF', '\r\n']]) {
  for (const escape of ['\\t', '\\x20', '\\u0020']) {
    test(name + ' перед ' + escape + ' сохраняет позиции команды и переменной', () => {
      checkTokens('script: "echo one' + eol + '    ' + escape + '$TAG"', [
        ['function', 'echo'], ['string', 'one'], ['variable', '$TAG']
      ]);
    });
  }

  test(name + ' после 👋 и обратной косой черты сохраняет позиции UTF-16', () => {
    checkTokens('script: "echo 👋\\' + eol + '    \\t$TAG"', [
      ['function', 'echo'], ['string', '👋'], ['variable', '$TAG']
    ]);
  });

  test(name + ' с пустой строкой сохраняет оба $TAG и соседнее поле', () => {
    checkTokens([
      'script: "echo 👋 $TAG  ',
      '    ',
      '    \\x20echo $TAG"',
      'after_script: echo $NEXT'
    ].join(eol), [
      ['function', 'echo'], ['string', '👋'], ['variable', '$TAG'],
      ['function', 'echo'], ['variable', '$TAG'],
      ['function', 'echo'], ['variable', '$NEXT']
    ]);
  });
}

test('Многострочный docker run сохраняет обе позиции порта и границу следующей команды', () => {
  checkTokens(`script:
  - docker run -d
    -p $HTTP_PORT1:$HTTP_PORT1
    $IMAGE_NAME
  - echo done
`, [
    ['function', 'docker'], ['string', 'run'], ['string', '-d'], ['string', '-p'],
    ['variable', '$HTTP_PORT1'], ['string', ':'], ['variable', '$HTTP_PORT1'],
    ['variable', '$IMAGE_NAME'], ['function', 'echo'], ['string', 'done']
  ]);
});

for (const [modifier, ending] of [['', '\n'], ['-', ''], ['+', '\n\n']]) {
  test('Блок |' + modifier + ' в списке сохраняет строки до соседнего поля', () => {
    const yaml = `job:
  before_script:
    - |${modifier}
      echo "$A"
      echo "$B"

  tags: [shell]
`;
    const [document] = parseYaml(yaml);
    assert.equal(document.getIn(['job', 'before_script', 0]), 'echo "$A"\necho "$B"' + ending);
    checkTokens(yaml, [...quotedEcho('$A'), ...quotedEcho('$B')]);
  });

  test('Блок >' + modifier + ' сворачивается в одну команду с исходными позициями', () => {
    const yaml = `script: >${modifier}
  docker build
  -t "$IMAGE_NAME"
  .

tags: [docker]
`;
    const [document] = parseYaml(yaml);
    assert.equal(document.get('script'), 'docker build -t "$IMAGE_NAME" .' + ending);
    checkTokens(yaml, [
      ['function', 'docker'], ['string', 'build'], ['string', '-t'],
      ['string', '"'], ['variable', '$IMAGE_NAME'], ['string', '"'], ['string', '.']
    ]);
  });
}

test('В экранированном вызове подсвечивается только содержимое аргумента', () => {
  checkTokens(String.raw`command: "bash -c 'echo \"$TAG\"' worker"`, quotedEcho('$TAG', '\\"'));
});

test('Из одинаковых аргументов подсвечивается только первый', () => {
  checkTokens('command: [sh, -c, "echo $TAG", "echo $TAG"]',
    [['function', 'echo'], ['variable', '$TAG']]);
});

test('Подсветка блока в args заканчивается до следующего аргумента', () => {
  checkTokens(`command: [sh, -c]
args:
  - |
    echo "$A"
    echo "$B"
  - worker
`, [...quotedEcho('$A'), ...quotedEcho('$B')]);
});

test('Подсветка многострочного run не захватывает shell и описание', () => {
  checkTokens(`- run: |-
    echo "$A"
    echo "$B"
  shell: /bin/sh
  description: echo "$HOME"
`, [...quotedEcho('$A'), ...quotedEcho('$B')]);
});

test('Подсветка многострочного content не захватывает путь и описание', () => {
  checkTokens(`- content: |-
    echo "$A"
    echo "$B"
  path: /opt/bin/start.sh
  description: echo "$HOME"
`, [...quotedEcho('$A'), ...quotedEcho('$B')]);
});

const retained = [['function', 'echo', 'echo $KEEP'], ['variable', '$KEEP']];
const both = [['function', 'echo'], ['variable', '$TAG'], ...retained];

test('После удаления -c исчезает только подсветка аргумента', () => {
  const yaml = `command: bash -c "echo $TAG"
script: echo $KEEP`;
  checkTokens(yaml, both);
  checkTokens(yaml.replace(' -c', ''), retained);
});

test('После удаления последней ссылки исчезает подсветка в определении якоря', () => {
  const yaml = `shared: &shared [echo $TAG]
job:
  script: [*shared, echo $KEEP]`;
  checkTokens(yaml, both);
  checkTokens(yaml.replace('*shared, ', ''), retained);
});

test('Отключение правила сохраняет подсветку остальных команд', () => {
  const yaml = `startup: echo $TAG
script: echo $KEEP`;
  checkTokens(yaml, both, [{ files: ['*.yml'], paths: ['startup'], language: 'bash' }]);
  checkTokens(yaml, retained);
});

test('Позиции и границы — GitHub Actions', () => {
  checkTokens("defaults: {run: {shell: pwsh}}\njobs: {a: {steps: [{run: echo $A}, {run: echo $B, shell: python}], defaults: {run: {shell: bash}}}}", [["function","echo"],["variable","$A"]], [], { file: ".github/workflows/a.yml" });
  checkTokens("jobs: {a: {runs-on: ubuntu-24.04, steps: [{run: echo $A}]}}", [["function","echo"],["variable","$A"]], [], { file: "C:\\.github\\workflows\\a.yml" });
  checkTokens("jobs: {a: {runs-on: windows-latest, steps: [{run: echo $A}]}}", [], [], { file: "C:\\.github\\workflows\\a.yml" });
  checkTokens("jobs: {a: {runs-on: matrix, steps: [{run: echo $A}]}}", [], [], { file: "C:\\.github\\workflows\\a.yml" });
  checkTokens("jobs: {a: {runs-on: ubuntu-latest, steps: [{run: echo $A}]}}\ndefaults: {run: {shell: matrix}}", [], [], { file: ".github/workflows/a.yml" });
  checkTokens("jobs: {a: {runs-on: ubuntu-24.04, steps: [{run: echo $A}]}}", [], [], { file: "a.yml" });
});

test('Позиции и границы — GitLab hooks', () => {
  checkTokens("common: &x [[echo $A]]\n.base: {hooks: {pre_get_sources_script: *x}}\ndefault: {hooks: {pre_get_sources_script: *x}}", [["function","echo"],["variable","$A"]], [], { file: "ci.yml" });
  checkTokens("variables: {hooks: {pre_get_sources_script: echo $A}}", [], [], { file: "ci.yml" });
});

test('Позиции и границы — Azure Pipelines', () => {
  checkTokens("steps: [{bash: echo $A}, {task: Bash@3, inputs: {targetType: inline, script: echo $B}}]", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: "azure-pipelines-ci.yaml" });
  checkTokens("steps: [{pwsh: echo $A}, {task: Bash@3, inputs: {targetType: filePath, script: echo $B}}]", [], [], { file: "azure-pipelines-ci.yaml" });
});

test('Позиции и границы — Compose', () => {
  checkTokens("services: {a: {healthcheck: {test: echo $A}}, b: {healthcheck: {test: [CMD-SHELL, echo $B]}}}", [["function","echo"],["function","echo"]], [], { file: "compose.dev.yml" });
  checkTokens("services: {a: {healthcheck: {test: [CMD, echo, $A]}, command: echo $B}, b: {healthcheck: {test: [NONE]}}}", [], [], { file: "docker-compose.yaml" });
});

test('Позиции и границы — Kubernetes', () => {
  checkTokens("apiVersion: v1\nkind: Pod\nspec:\n  containers:\n    - command: [/usr/bin/env, MODE=test, bash]\n      args: [-ec, echo $MODE, worker]", [["function","echo"],["variable","$MODE"]], [], { file: "pod.yaml" });
  checkTokens("apiVersion: v1\nkind: Pod\nspec:\n  containers:\n    - command: [/usr/bin/env, -S, bash]\n      args: [-ec, echo $MODE, worker]", [], [], { file: "pod.yml" });
  checkTokens("apiVersion: v1\nkind: Pod\nmetadata:\n  containers:\n    - command: [/usr/bin/env, MODE=test, bash]\n      args: [-ec, echo $MODE, worker]", [], [], { file: "pod.yml" });
});

test('Позиции и границы — Ansible', () => {
  checkTokens("- hosts: all\n  tasks:\n    - shell: echo $A\n    - ansible.builtin.shell: {cmd: echo $B}", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: "a.yml" });
  checkTokens("- command: echo $A\n- shell: echo $B\n  args: {executable: /bin/fish}", [], [], { file: "tasks/main.yml" });
  checkTokens("- shell: {cmd: echo $C, executable: /bin/sh}", [["function","echo"],["variable","$C"]], [], { file: "tasks/main.yml" });
});

test('Шаблоны не перекрывают shell и не смещают соседние токены', () => {
  const github = { file: '.github/workflows/build.yml' };
  checkTokens('jobs:\r\n  a:\r\n    runs-on: ubuntu-latest\r\n    steps:\r\n      - run: echo "${{ github.ref }} $TAG"',
    [['function', 'echo'], ['string', '"'], ['string', ' ' , ' $TAG'], ['variable', '$TAG'], ['string', '"']], [], github);
  checkTokens('jobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo ${{ github.ref\n      - run: echo $B',
    [['function', 'echo'], ['function', 'echo'], ['variable', '$B']], [], github);
  checkTokens('job: {script: "echo $[[ inputs.name ]] $CI_JOB_ID"}', [['function', 'echo'], ['variable', '$CI_JOB_ID']]);
  checkTokens('- shell: |\n    {% if ok %}echo {{ name }} {# note #} $TAG{% endif %}',
    [['function', 'echo'], ['variable', '$TAG']], [], { file: 'tasks/main.yml' });
  checkTokens('services:\n  api:\n    healthcheck:\n      test: [CMD-SHELL, "echo ${PORT:-80} $HOST $$HOME"]',
    [['function', 'echo'], ['variable', '$HOME']], [], { file: 'compose.yml' });
  checkTokens("services:\n  api:\n    command: sh -c 'echo 😀 $HOST $$HOME'",
    [['function', 'echo'], ['string', '😀'], ['variable', '$HOME']], [], { file: 'compose.yml' });
});

test('Однозначные макросы Azure и обычные подстановки Bash', () => {
  for (const [file, source] of [
    ['azure-pipelines.yml', 'steps:\n  - bash: echo $(Build.Id) ${{ parameters.x }} $[ variables.x ] $(date -u) $TAG'],
    ['other.yml', 'start.sh: echo ${PORT:-80} $(date) $TAG']
  ]) {
    const [doc] = parseYaml(source);
    const [{ node, templates }] = scripts(doc, [], { file });
    const tokens = [...projectTokens(node, tokenize(grammar, node.value, templates))];
    const text = tokens.map(t => source.slice(t.start, t.end)).join('');
    assert.match(text, /date/);
    assert.match(text, /TAG/);
    if (file === 'other.yml') assert.match(text, /PORT/);
    else assert.doesNotMatch(text, /Build|parameters|variables/);
  }
});

test('Позиции и границы — CircleCI', () => {
  checkTokens("jobs: {a: {docker: [], steps: [{run: echo $A}, {run: {name: echo $Z, command: echo $B}}]}}", [["function","echo"],["variable","$A"],["function","echo","echo $B"],["variable","$B"]], [], { file: ".circleci/config.yml" });
  checkTokens("jobs: {a: {docker: [], steps: [{run: {command: echo $A, shell: pwsh}}]}}", [], [], { file: ".circleci/config.yaml" });
  checkTokens("jobs: {a: {docker: [], steps: [{run: echo $A}]}}", [], [], { file: "notes.yml" });
});

test('Позиции и границы — Bitbucket Pipelines', () => {
  checkTokens("pipelines: {default: [{step: {script: [echo $A, {pipe: test}], after-script: [echo $B]}}]}", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: "bitbucket-pipelines.yml" });
  checkTokens("pipelines: {default: [{step: {name: echo $A, script: [{pipe: test, variables: {A: echo $B}}]}}]}", [], [], { file: "bitbucket-pipelines.yml" });
  checkTokens("definitions: {steps: [{step: {script: [echo $C]}}]}", [["function","echo"],["variable","$C"]], [], { file: "bitbucket-pipelines.yml" });
});

test('Позиции и границы — CodeBuild', () => {
  checkTokens('phases: {build: {commands: [echo $A], finally: [echo $B]}}',
    [['function','echo'],['variable','$A'],['function','echo'],['variable','$B']], [], { file: 'buildspec.yml' });
  checkTokens('env: {shell: powershell.exe}\nphases: {build: {commands: [echo $A]}}', [], [], { file: 'buildspec.yaml' });
});

test('Позиции и границы — Drone CI', () => {
  checkTokens("kind: pipeline\ntype: docker\nsteps: [{commands: [echo $A]}, {commands: [echo $B]}]", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: ".drone.yml" });
  checkTokens("kind: pipeline\ntype: docker\nplatform: {os: windows}\nsteps: [{commands: [echo $B]}]", [], [], { file: ".drone.yaml" });
});

test('Позиции и границы — Buildkite', () => {
  checkTokens("steps: [{command: echo $A}, {steps: [{commands: [echo $B]}]}]", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: ".buildkite/pipeline.yaml" });
  checkTokens("steps: [{label: echo $A, plugins: [], command: echo $B}, {agents: {os: windows}, command: echo $C}]", [], [], { file: ".buildkite/pipeline.yaml" });
});

test('Позиции и границы — Taskfile', () => {
  checkTokens("version: 3\ntasks: {a: {cmds: [echo $A, {cmd: echo $B}, {task: other}]}}", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: "Taskfile.yml" });
  checkTokens("version: '3'\ntasks: {a: echo $C}", [["function","echo"],["variable","$C"]], [], { file: "Taskfile.dist.yaml" });
  checkTokens("version: 3\ntasks: {a: echo $A}", [], [], { file: "data.yml" });
  checkTokens("version: 3\ntasks: {a: {desc: echo $Z}}", [], [], { file: "Taskfile.yml" });
});

test('Позиции и границы — cloud-init', () => {
  checkTokens("#cloud-config\nruncmd: [echo $A, [sh, -c, echo $B], [echo, $Z]]", [["function","echo"],["variable","$A"],["function","echo"],["variable","$B"]], [], { file: "a.yaml" });
  checkTokens("bootcmd: [echo $A]", [], [], { file: "a.yml" });
});

test('Позиции и границы — Argo Workflows', () => {
  checkTokens("apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nspec: {templates: [{script: {command: [/bin/bash], source: echo $A}}]}", [["function","echo"],["variable","$A"]], [], { file: "a.yml" });
  checkTokens("apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nspec: {templates: [{script: {command: [python], source: echo $A}}]}", [], [], { file: "a.yml" });
});

test('Позиции и границы — Tekton', () => {
  checkTokens("apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{script: echo $A}]}", [["function","echo"],["variable","$A"]], [], { file: "a.yml" });
  checkTokens("apiVersion: tekton.dev/v1\nkind: Pipeline\nspec: {tasks: [{taskSpec: {steps: [{script: echo $A}]}}]}", [["function","echo"],["variable","$A"]], [], { file: "a.yml" });
  checkTokens("apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{command: [pwsh], script: echo $A}]}", [], [], { file: "a.yml" });
  checkTokens("apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{script: \"#!/usr/bin/python\"}]}", [], [], { file: "a.yml" });
});

const { highlight } = require('../out/highlighting');

test('Отмена между порциями скриптов и строк сохраняет состояние многострочной строки', async () => {
  const { highlightAsync } = require('../out/highlighting');
  const block = "script: |-\n  echo '\n" + '  echo $TAG\n'.repeat(150) + "  end'";
  const many = Array.from({ length: 150 }, (_, i) => 'job' + i + ': {script: echo}').join('\n');
  for (const text of [block, many]) {
    let calls = 0, stopped = false;
    const controlled = { tokenizeLine(line, state) {
      if (++calls === 1) setImmediate(() => { stopped = true; });
      return grammar.tokenizeLine(line, state);
    } };
    assert.equal(await highlightAsync(controlled, text, [], {}, () => stopped), undefined);
    assert(calls > 0 && calls < 150);
    const complete = await highlightAsync(grammar, text, [], {}, () => false);
    assert.deepEqual(complete, highlight(grammar, text, [], {}));
    if (text === block) assert.equal(complete.filter(t => t.type === 'variable').length, 0);
  }
});

test('Пересекающиеся окна сохраняют контекст shell и ссылку за границей окна', () => {
  const { selectRange } = require('../out/highlighting');
  const text = 'base: &cmd echo $BASE\nshell: bash\nrun: |\n  echo $TAG\n  echo $NEXT\njob: {script: *cmd}';
  const full = highlight(grammar, text, [], {}).map(Object.freeze);
  assert.equal(full.length, 6);
  const tag = text.indexOf('$TAG');
  for (const [from, to] of [[0, tag + 1], [tag - 4, tag + 3], [tag + 1, text.length], [tag, tag]]) {
    const expected = highlight(grammar, text, [], {}).map(({ type, start, end }) =>
      ({ type, start: Math.max(start, from), end: Math.min(end, to) })).filter(t => t.start < t.end);
    assert.deepEqual(selectRange(full, from, to), expected);
  }
});

test('Ошибки YAML ограничены повреждённым значением', () => {
  const prefix = 'a: {script: echo $A}\n';
  const broken = 'b: {script: "echo $B';
  function pieces(text) {
    return highlight(grammar, text, [], {}).map(t => text.slice(t.start, t.end));
  }
  assert.deepEqual(pieces(prefix + broken), ['echo', '$A']);
  assert.deepEqual(pieces(prefix + broken + '"}'), ['echo', '$A', 'echo', '$B']);
  assert.deepEqual(pieces(prefix + '---\nb: ['), ['echo', '$A']);
  assert.deepEqual(pieces("script: 'echo $A"), []);
});

test('Диапазон внутри переменной учитывает shell выше окна', () => {
  const { selectRange } = require('../out/highlighting');
  const text = 'shell: bash\nrun: echo $TAG';
  const read = s => selectRange(highlight(grammar, s, [], {}), text.length - 3, text.length);
  assert.deepEqual(read(text), [{ start: text.length - 3, end: text.length, type: 'variable' }]);
  assert.deepEqual(read(text.replace('bash', 'fish')), []);
});

test('Отрицательный корпус форматов не даёт ни скриптов, ни токенов', () => {
  for (const [file, text] of [
    ['.github/workflows/a.yml', 'jobs: {a: {runs-on: windows-latest, steps: [{run: echo $A}]}}'],
    ['.gitlab-ci.yml', 'variables: {script: echo $A}'],
    ['azure-pipelines.yml', 'steps: [{pwsh: echo $A}]'],
    ['compose.yml', 'services: {a: {command: echo $A}}'],
    ['pod.yml', 'kind: Pod\nspec: {containers: [{command: [python, -c, echo]}]}'],
    ['tasks/main.yml', '- command: echo $A'],
    ['.circleci/config.yml', 'jobs: {a: {steps: [{run: echo $A}]}}'],
    ['bitbucket-pipelines.yml', 'pipelines: {default: [{step: {name: echo $A}}]}'],
    ['buildspec.yaml', 'artifacts: {commands: [echo $A]}'],
    ['.drone.yml', 'kind: pipeline\ntype: docker\nsteps: [{settings: {commands: [echo $A]}}]'],
    ['.buildkite/pipeline.yml', 'steps: [{plugins: [], command: echo $A}]'],
    ['Taskfile.yml', 'version: 3\ntasks: {a: {desc: echo $A}}'],
    ['cloud.yml', '#cloud-config\nbootcmd: [[echo, $A]]'],
    ['argo.yml', 'apiVersion: argoproj.io/v1\nkind: Workflow\nspec: {templates: [{script: {command: [python], source: echo}}]}'],
    ['tekton.yml', 'apiVersion: tekton.dev/v1\nkind: Task\nspec: {steps: [{script: "#!/bin/python"}]}']
  ]) {
    const [doc] = parseYaml(text);
    assert.deepEqual(doc.errors, [], file);
    assert.deepEqual(scripts(doc, [], { file }), [], file);
    assert.deepEqual(highlight(grammar, text, [], { file }), [], file);
  }
});

test('The README screenshot example highlights the GitLab CI command and variable', () => {
  const text = readFileSync(path.join(__dirname, '../docs/examples/deploy.yml'), 'utf8');
  const tokens = highlight(grammar, text, [], { file: 'deploy.yml' });
  assert.ok(tokens.some(t => t.type === 'function' && text.slice(t.start, t.end) === 'echo'));
  assert.ok(tokens.some(t => t.type === 'variable' && text.slice(t.start, t.end) === '$CI_COMMIT_TAG'));
});

test('The README lists all formats and links to the screenshot and guide sections', () => {
  const readme = readFileSync(path.join(__dirname, '../README.md'), 'utf8');
  const guide = readFileSync(path.join(__dirname, '../docs/guide.md'), 'utf8');
  const formats = [...guide.matchAll(/^\| ([^|]+) \| `/gm)].map(m => m[1]).slice(5);
  assert.equal(formats.length, 15);
  for (const format of formats) assert.ok(readme.includes(format), format);
  assert.ok(readme.includes('https://raw.githubusercontent.com/kefirchick/shell-in-yaml/main/docs/examples/deploy.png'));
  assert.equal(readFileSync(path.join(__dirname, '../docs/examples/deploy.png')).toString('ascii', 1, 4), 'PNG');
  for (const heading of ['Configuration', 'Troubleshooting']) {
    assert.ok(guide.split(/\r?\n/).includes('## ' + heading));
    assert.ok(readme.includes('https://github.com/kefirchick/shell-in-yaml/blob/main/docs/guide.md#' + heading.toLowerCase()));
  }
});

test('Every example in the guide table highlights echo and $TAG', () => {
  const guide = readFileSync(path.join(__dirname, '../docs/guide.md'), 'utf8');
  const rows = [...guide.matchAll(/^\| [^|]+ \| `([^`]+)` \| `([^`]+)` \|/gm)];
  assert.equal(rows.length, 20);
  for (const [, file, example] of rows) {
    const text = example.replaceAll('\\n', '\n').replaceAll('\\|', '|');
    const tokens = highlight(grammar, text, [], { file });
    for (const [type, word] of [['function', 'echo'], ['variable', '$TAG']]) {
      assert.ok(tokens.some(t => t.type === type && text.slice(t.start, t.end) === word), file + ' ' + word);
    }
  }
});

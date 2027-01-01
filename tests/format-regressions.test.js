const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const { loadShell } = require('../out/shell');
const { highlight } = require('../out/highlighting');
let grammar;
before(async () => { grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json'); });
function pair(text, file) {
  const result = highlight(grammar, text, [], { file });
  assert.deepEqual(result.map(t => [t.type, text.slice(t.start, t.end)]),
    [['function', 'echo'], ['variable', '$TAG']]);
  assert.equal(result[0].start, text.indexOf('echo $TAG'));
  assert.equal(result[1].start, text.indexOf('$TAG'));
}
const workflow = '.github/workflows/check.yml';
test('Compose объединяет entrypoint и command без окраски остальных аргументов', () => {
  for (const prefix of ['sh', '/bin/bash', '[sh]', '[sh, -ec]']) {
    const args = prefix === '[sh, -ec]' ? '' : '-c, ';
    const text = 'services: {a: {command: [' + args + 'echo $$TAG, "sh -c extra"], entrypoint: ' + prefix + '}}';
    const result = highlight(grammar, text, [], { file: 'compose.dev.yaml' });
    assert.deepEqual(result.map(t => [t.type, text.slice(t.start, t.end)]),
      [['function', 'echo'], ['variable', '$TAG']]);
    assert.equal(result[1].start, text.indexOf('$$TAG') + 1);
  }
  const text = 'cmd: &cmd [-c, echo $$TAG, "sh -c extra"]\nentry: &entry [sh]\nservices: {a: {command: *cmd, entrypoint: *entry}, b: {entrypoint: *entry, command: *cmd}}';
  assert.equal(highlight(grammar, text, [], { file: 'compose.yml' }).length, 2);
  assert.equal(highlight(grammar, text, [], { file: 'compose.yml', excluded: ['services.a'] }).length, 2);
  const excluded = highlight(grammar, text, [], { file: 'compose.yml', excluded: ['cmd'] });
  assert.equal(excluded.length, 0, JSON.stringify(excluded.map(t => text.slice(t.start, t.end))));
  assert(highlight(grammar, text, [], { file: 'notes.yml' }).every(t => text.slice(t.start, t.end) === 'extra'));
  for (const value of [
    'services: {a: {entrypoint: bash, command: echo $TAG}}',
    'services: {a: {entrypoint: python, command: [-c, echo $TAG]}}',
    'services: {a: {entrypoint: bash}, b: {command: [-c, echo $TAG]}}',
    'services: {a: {command: [-c, echo $TAG]}}'
  ]) assert.deepEqual(highlight(grammar, value, [], { file: 'compose.yml' }), []);
  assert.equal(highlight(grammar, 'services: {a: {command: [sh, -c, echo $$TAG]}}', [], { file: 'compose.yml' }).length, 2);
});
test('Argo выбирает source при точной форме интерпретатора с опцией', () => {
  for (const kind of ['Workflow', 'WorkflowTemplate', 'ClusterWorkflowTemplate']) {
    for (const command of ['[sh]', '[sh, -c]', '[/bin/bash, -ec]', '[bash, -lc]']) {
      pair('apiVersion: argoproj.io/v1alpha1\nkind: ' + kind +
        '\nspec: {templates: [{script: {command: ' + command + ', source: echo $TAG}}]}', 'argo.yml');
    }
  }
  for (const command of ['[python]', '[python, -c]', '[sh, -c, worker]', '[bash, -e]']) {
    const text = 'apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nspec: {templates: [{script: {command: ' +
      command + ', source: echo $TAG}}]}';
    assert(highlight(grammar, text, [], { file: 'argo.yml' }).every(t => t.end <= text.indexOf('echo $TAG')));
  }
  const python = 'apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nspec:\n  templates:\n  - script:\n      command: [sh, -c]\n      source: |\n        #!/usr/bin/python\n        print("$TAG")';
  assert.deepEqual(highlight(grammar, python, [], { file: 'argo.yml' }), []);
  assert.deepEqual(highlight(grammar, python.replace('script:', 'inputs:').replace('#!/usr/bin/python', 'echo'), [], { file: 'argo.yml' }), []);
});
test('Шаблон Bash действует только в GitHub с точными границами', () => {
  for (const shell of ['bash -eo pipefail {0}', '/bin/bash -eo pipefail {0}', 'bash\t-eo  pipefail\t{0}']) {
    for (const scope of ['step', 'job', 'workflow']) {
      const settings = 'defaults: {run: {shell: ' + JSON.stringify(shell) + '}}';
      const step = scope === 'step' ? 'shell: ' + JSON.stringify(shell) + ', ' : '';
      const text = (scope === 'workflow' ? settings + '\n' : '') +
        'jobs:\n  a:\n    runs-on: matrix\n    ' + (scope === 'job' ? settings + '\n    ' : '') +
        'steps: [{' + step + 'run: echo $TAG}]';
      pair(text, workflow);
    }
  }
  for (const shell of ['bash -eo pipefail {0} && echo extra', 'bash -c {0}',
    'bash -eo pipefail ${{ inputs.file }}', 'pwsh -File {0}', 'sh -eo pipefail {0}']) {
    const text = 'jobs: {a: {runs-on: ubuntu-latest, steps: [{shell: ' + JSON.stringify(shell) + ', run: echo $TAG}]}}';
    assert.deepEqual(highlight(grammar, text, [], { file: workflow }), []);
  }
  assert.deepEqual(highlight(grammar, 'shell: bash -e\nrun: echo $TAG', [], { file: 'a.yml' }), []);
  assert.deepEqual(highlight(grammar, 'defaults: {run: {shell: "bash -eo pipefail {0}"}}\njobs: {a: {steps: [{shell: python, run: echo $TAG}]}}', [], { file: workflow }), []);
});
test('Статические ARM runner с сохранением отказов', () => {
  for (const runner of ['ubuntu-22.04-arm', 'ubuntu-24.04-arm']) {
    const text = 'jobs: {a: {runs-on: ' + runner + ', steps: [{run: echo $TAG}]}}';
    pair(text, workflow);
    assert.deepEqual(highlight(grammar, text, [], { file: 'other.yml' }), []);
    assert.deepEqual(highlight(grammar, text.replace('run: echo $TAG', 'shell: python, run: echo $TAG'), [], { file: workflow }), []);
  }
  for (const runner of ['github-ubuntu-24.04-x86_64-2', 'matrix', '[self-hosted, linux]', 'ubuntu-26.04-arm']) {
    const text = 'jobs: {a: {runs-on: ' + runner + ', steps: [{run: echo $TAG}]}}';
    assert.deepEqual(highlight(grammar, text, [], { file: workflow }), []);
  }
});

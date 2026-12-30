const { before, test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { scripts } = require('../out/detection');
const { loadShell, tokenize } = require('../out/shell');
const { parseYaml, projectTokens } = require('../out/yaml');

let grammar;
before(async () => {
  grammar = await loadShell(path.join(__dirname, 'fixtures/shell-unix-bash.tmLanguage.json'));
});

function checkTokens(yaml, expected, rules = []) {
  const [document] = parseYaml(yaml);
  assert.deepEqual(document.errors, []);
  const actual = [];
  for (const { node, start, end } of scripts(document, rules)) {
    const tokens = tokenize(grammar, node.value.slice(start, end));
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

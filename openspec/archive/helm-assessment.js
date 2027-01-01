const { parseYaml, projectTokens } = require('../../out/yaml');
const { scripts } = require('../../out/detection');
const { loadShell, tokenize } = require('../../out/shell');
const corpus = [
  [
    "values.yaml",
    "start.sh: echo $TAG"
  ],
  [
    "templates/cm.yaml",
    "data:\n  start.sh: echo {{ .Values.name }} $TAG"
  ],
  [
    "templates/if.yaml",
    "{{ if .Values.ok }}\nstart.sh: echo $TAG\n{{ end }}"
  ],
  [
    "templates/range.yaml",
    "{{ range .Values.items }}\nstart.sh: echo $TAG\n{{ end }}"
  ],
  [
    "templates/include.yaml",
    "data:\n  {{ include \"body\" . | nindent 2 }}"
  ],
  [
    "templates/trim.yaml",
    "start.sh: echo {{- .Values.name -}} $TAG"
  ],
  [
    "templates/open.yaml",
    "start.sh: echo {{ .Values.name $TAG"
  ],
  [
    "control.yaml",
    "kind: ConfigMap\r\ndata:\r\n  start.sh: echo $TAG\r\n"
  ],
  [
    "tasks/main.yml",
    "- shell: echo {{ name }} $TAG"
  ]
];

async function compare() {
  const grammar = await loadShell('tests/fixtures/shell-unix-bash.tmLanguage.json');
  for (const [file, text] of corpus) {
    const results = [];
    for (const mask of [false, true]) {
      const output = [];
      for (const doc of parseYaml(text)) {
        output.push(...doc.errors.map(e => e.code + '@' + e.pos[0]));
        for (const { node, start, end, templates } of scripts(doc, [], { file })) {
          let body = node.value.slice(start, end);
          if (mask && file.startsWith('templates/')) {
            body = body.replace(/{{.*?}}/g, s => ' '.repeat(s.length));
          }
          for (const t of projectTokens(node, tokenize(grammar, body, templates), start)) {
            output.push(t.start + '–' + t.end);
          }
        }
      }
      results.push(output.join(', ') || '∅');
    }
    console.log('| ' + [file, ...results].join(' | ') + ' |');
  }
}
compare();

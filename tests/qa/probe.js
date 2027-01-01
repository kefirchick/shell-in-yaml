// Use only with an isolated profile and the directory created by prepare.js.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const vs = require('vscode');
const assert = require('node:assert/strict');
const os = require('node:os');
const { verify } = require('./expectations');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const exec = (cmd, ...args) => vs.commands.executeCommand('vscode.' + cmd, ...args);

async function inspect(doc, range = new vs.Range(doc.positionAt(0), doc.positionAt(doc.getText().length))) {
  const legend = await exec('provideDocumentRangeSemanticTokensLegend', doc.uri, range);
  const tokens = await exec('provideDocumentRangeSemanticTokens', doc.uri, range);
  if (!tokens) return { language: doc.languageId, count: null };
  let line = 0, column = 0, end = 0;
  const sample = [], all = [], data = tokens.data;
  let referenceTokens = 0;
  for (let i = 0; i < data.length; i += 5) {
    const [dy, dx, len, type] = data.subarray(i, i + 4);
    line += dy;
    column = (dy ? 0 : column) + dx;
    const text = doc.lineAt(line).text;
    if (!len || column + len > text.length || (!dy && column < end)) throw Error('Invalid range ' + line);
    end = column + len;
    if (text.includes('!reference')) referenceTokens++;
    if (sample.length < 10) sample.push([line + 1, text.slice(column, end), legend.tokenTypes[type]]);
    all.push([line + 1, text.slice(column, end), legend.tokenTypes[type]]);
  }
  return { language: doc.languageId, count: data.length / 5, referenceTokens,
    hash: createHash('sha256').update(JSON.stringify([legend.tokenTypes, ...data])).digest('hex'), sample, tokens: all };
}

exports.run = async () => {
  const dir = vs.workspace.workspaceFolders[0].uri.fsPath;
  if (!path.basename(path.dirname(dir)).startsWith('shell-qa-') || path.basename(dir) !== 'data')
    throw Error('Use prepare.js');
  const report = { version: vs.version, node: process.version, cpu: os.cpus()[0].model,
    platform: os.platform(), release: os.release(), cases: {}, extensions: {} };
  const save = () => fs.writeFileSync(process.env.SIY_RESULTS, JSON.stringify(report, null, 2));
  const open = file => vs.workspace.openTextDocument(vs.Uri.file(path.join(dir, file)));
  async function record(name, doc, range) {
    try {
      report.cases[name] = await inspect(doc, range);
      verify(name, report.cases[name]);
    } catch (e) {
      report.failure = { name, error: String(e) };
      throw e;
    } finally { save(); }
  }
  const workflow = 'manual/.github/workflows/check.yml';
  const first = await open(workflow);
  await vs.window.showTextDocument(first);
  await sleep(3000);
  const extension = vs.extensions.all.find(e => e.packageJSON.name === 'shell-in-yaml');
  report.autoActive = extension.isActive;
  assert(report.autoActive);
  await record('first', first);
  const documentTokens = await exec('provideDocumentSemanticTokens', first.uri);
  report.firstFullDocumentTokens = documentTokens ? documentTokens.data.length / 5 : null;
  assert.equal(report.firstFullDocumentTokens, 5);
  await extension.activate();
  const files = fs.readFileSync(path.join(__dirname, 'corpus.txt'), 'utf8').trim().split(/\r?\n/)
    .map(row => new URL(row.split(' ')[1]).pathname.slice(1).replace(/\/[a-f0-9]{40}\//, '/'));
  const edit = await open('edit.yml');
  await vs.window.showTextDocument(edit);
  await sleep(2000);
  for (const file of [...files, workflow, 'edit.yml', 'deploy.yaml', 'unicode.yml', 'broken.yml',
    'anchor.yml', 'cycle.yml', 'mixed.yml', 'args.yml', 'compose.yml', 'azure-pipelines.yml', 'wrong.txt']) {
    await record(file, await open(file));
  }
  await record('partial', edit, new vs.Range(1, 12, 1, 15));
  const replace = async value => {
    const changes = new vs.WorkspaceEdit();
    changes.replace(edit.uri, edit.lineAt(0).range, 'shell: ' + value);
    if (!await vs.workspace.applyEdit(changes)) throw Error('Edit failed');
    await record(value, edit);
  };
  await replace('python');
  await replace('bash');
  await edit.save();
  const config = vs.workspace.getConfiguration('shellInYaml');
  const previous = key => config.inspect(key)?.workspaceValue;
  const rules = previous('rules'), exclusions = previous('exclusions');
  const set = async (key, value) => {
    await config.update(key, value, vs.ConfigurationTarget.Workspace);
    await sleep(250);
  };
  try {
    await set('rules', [{ files: ['**/deploy.yaml'], paths: ['services.*.startup'], language: 'bash' }]);
    const deploy = await open('deploy.yaml');
    await record('rule', deploy);
    await set('exclusions', [{ paths: ['services.worker.startup'] }, { languageIds: ['plaintext'] }]);
    await record('exclude', deploy);
    const plain = await vs.languages.setTextDocumentLanguage(deploy, 'plaintext');
    await record('plainExcluded', plain);
    await set('exclusions', [{}]);
    await record('plainRestored', plain);
    await set('rules', [{}]);
    await record('badRule', edit);
    await set('rules', [{ files: ['**/deploy.yaml'], paths: ['services.*.startup'], language: 'bash' }]);
    await record('ruleRecovered', plain);
  } finally {
    await set('rules', rules);
    await set('exclusions', exclusions);
  }
  await record('restored', edit);
  if (vs.extensions.getExtension('esbenp.prettier-vscode')) {
    const target = await open('format.yaml');
    await vs.window.showTextDocument(target);
    await sleep(1000);
    const before = target.getText();
    await vs.commands.executeCommand('editor.action.formatDocument');
    report.formatChanged = before !== target.getText();
    assert(report.formatChanged, 'Prettier did not change fixture');
    if (report.formatChanged) {
      report.formatResult = target.getText();
      await record('formatted', target);
      await vs.commands.executeCommand('workbench.action.files.revert');
    }
  }
  for (const e of vs.extensions.all.filter(e => !e.id.startsWith('vscode.')))
    report.extensions[e.id] = [e.packageJSON.version, e.isActive];
  save();
  if (process.env.SIY_PERF === '1') {
    report.ms = {};
    report.firstMs = {};
    for (const count of [250, 500, 1000, 10000]) {
      for (const kind of ['direct', 'alias']) {
        const file = kind + count + '.yml';
        const lines = ['base: &s echo $TAG'];
        while (lines.length < count)
          lines.push('job' + lines.length + ': {script: ' + (kind === 'alias' ? '*s' : 'echo $TAG') + '}');
        fs.writeFileSync(path.join(dir, file), lines.join('\n'));
        const doc = await open(file);
        const firstStart = performance.now();
        await exec('provideDocumentRangeSemanticTokens', doc.uri, new vs.Range(0, 0, 50, 0));
        report.firstMs[file] = +(performance.now() - firstStart).toFixed(2);
        const samples = report.ms[file] = [];
        for (let i = 0; i < 55; i++) {
          const y = (i * 53) % (count - 50);
          const range = new vs.Range(y, 0, y + 50, 0);
          const start = performance.now();
          const result = await exec('provideDocumentRangeSemanticTokens', doc.uri, range);
          if (!result) throw Error(file);
          if (i >= 5) samples.push(+(performance.now() - start).toFixed(2));
        }
        save();
        const sorted = [...samples].sort((a, b) => a - b);
        assert(sorted[47] <= (count <= 1000 ? 100 : 500), file + ' p95 ' + sorted[47]);
      }
    }
  }
};

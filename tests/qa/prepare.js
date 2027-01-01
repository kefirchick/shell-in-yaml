// Node.js 20+. Treat downloaded files as data only.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const os = require('node:os');

const cases = {
  'edit.yml': 'shell: bash\nrun: echo "$TAG"\n',
  'deploy.yaml': 'services:\n  api:\n    startup: echo $API\n  worker:\n    startup: echo $WORKER\n',
  'unicode.yml': '\uFEFFjob:\r\n  script: |2-\r\n    echo "Привет 👋 $TAG"\r\n    # конец\r\n',
  'broken.yml': 'job: {script: echo $OK}\n---\njob:\n  script: "echo $BAD',
  'anchor.yml': 'shared: &s [echo $TAG]\none: {script: *s}\ntwo: {script: *s}\n',
  'cycle.yml': 'shared: &s [echo $TAG, *s]\njob: {script: *s}\n',
  'mixed.yml': 'script: |\n  #!/usr/bin/python\n  print("$TAG")\nmetadata: echo $NO\n',
  'args.yml': 'command: [bash, -ec]\nargs: [echo $TAG, worker, echo $NO]\n',
  'compose.yml': 'services:\n  a:\n    healthcheck:\n      test: [CMD-SHELL, echo $$TAG $APP]\n',
  'azure-pipelines.yml': 'steps:\n- bash: echo $(Build.Id) $(date -u) $TAG\n',
  'manual/.github/workflows/check.yml': [
    'jobs:', '  check:', '    runs-on: ubuntu-latest', '    steps:',
    '      - run: echo "${{ github.ref }} 👋 $TAG"',
    '      - shell: python', '        run: print("$TAG")', ''
  ].join('\n'),
  'wrong.txt': 'script: echo $NO\n',
  'format.yaml': 'job:   {script:   [echo $TAG, echo $NEXT]}\n',
};

async function prepare() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-qa-'));
  const write = (name, data) => {
    const dest = path.join(dir, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
  };
  write('driver/package.json', JSON.stringify({
    name: 'shell-qa-driver', publisher: 'local', version: '0.0.1', engines: { vscode: '^1.90.0' }
  }));
  for (const [name, value] of Object.entries(cases)) write('data/' + name, value);
  for (const line of fs.readFileSync(path.join(__dirname, 'corpus.txt'), 'utf8').trim().split(/\r?\n/)) {
    const [sha, url] = line.split(' ');
    const name = new URL(url).pathname.slice(1).replace(/\/[a-f0-9]{40}\//, '/');
    let data;
    if (process.env.SIY_CORPUS_SOURCE) {
      data = fs.readFileSync(path.join(process.env.SIY_CORPUS_SOURCE, name));
    } else {
      const response = await fetch(url);
      if (!response.ok) throw Error(url + ' HTTP ' + response.status);
      data = Buffer.from(await response.arrayBuffer());
    }
    if (createHash('sha256').update(data).digest('hex') !== sha) throw Error(url);
    write('data/' + name, data);
  }
  console.log(dir);
}
prepare().catch(err => { console.error(err); process.exitCode = 1; });

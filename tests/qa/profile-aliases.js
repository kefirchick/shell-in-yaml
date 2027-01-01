// node tests/qa/profile-aliases.js output.json
const inspector = require('node:inspector');
const { promisify } = require('node:util');
const fs = require('node:fs');
const { parseYaml } = require('../../out/yaml');
const { scripts } = require('../../out/detection');
(async () => {
  const session = new inspector.Session();
  session.connect();
  const post = promisify(session.post.bind(session));
  await post('Profiler.enable');
  await post('Profiler.start');
  const samples = {};
  for (const kind of ['scalar', 'list']) {
    const text = 'base: &s ' + (kind === 'scalar' ? 'echo $TAG' : '[echo $TAG]') + '\n' +
      Array.from({ length: 999 }, (_, i) => 'job' + i + ': {script: *s}').join('\n');
    samples[kind] = [];
    for (let i = 0; i < 4; i++) {
      const start = performance.now();
      const [doc] = parseYaml(text);
      if (scripts(doc).length !== 1) throw Error(kind);
      samples[kind].push(+(performance.now() - start).toFixed(2));
    }
  }
  const { profile } = await post('Profiler.stop');
  session.disconnect();
  const hot = profile.nodes.filter(n => n.hitCount).sort((a, b) => b.hitCount - a.hitCount)
    .slice(0, 20).map(n => ({ name: n.callFrame.functionName, hits: n.hitCount,
      file: n.callFrame.url.split('/').slice(-3).join('/') }));
  fs.writeFileSync(process.argv[2], JSON.stringify({ samples, hot }, null, 2) + '\n');
})();

exports.chain = function chain(depth, branch = false) {
  const lines = ['a0: &x0 [echo $TAG]'];
  for (let i = 1; i <= depth; i++) {
    const previous = '*x' + (i - 1);
    lines.push(`a${i}: &x${i} [${branch ? previous + ', ' : ''}${previous}]`);
  }
  return [...lines, `job: {script: *x${depth}}`].join('\n');
};

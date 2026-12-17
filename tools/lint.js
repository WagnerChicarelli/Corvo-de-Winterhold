const { execFileSync } = require('node:child_process');
const files = execFileSync('git', ['ls-files', '-z', '--', '*.js'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
execFileSync(
  process.execPath,
  [
    require.resolve('eslint/package.json').replace(/package\.json$/, 'bin/eslint.js'),
    ...process.argv.slice(2),
    ...files,
  ],
  { stdio: 'inherit' },
);

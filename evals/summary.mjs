import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [dir, only] = process.argv.slice(2);
const results = readdirSync(dir)
  .filter((file) => file.endsWith('.json') && (!only || file === `${only}.json`))
  .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')));

results.forEach((result) => {
  const mark = result.passed === result.total ? '✓' : '✗';

  console.log(
    `${mark} ${result.id.padEnd(24)} ${result.passed}/${result.total}  $${result.costUsd?.toFixed(2) ?? '?'}  ${result.durationS ?? '?'}s  ${result.turns ?? '?'} turns`,
  );
  result.checks
    .filter((item) => !item.pass)
    .forEach((item) => console.log(`    ✗ ${item.name}${item.detail ? `: ${String(item.detail).slice(0, 300)}` : ''}`));
});

if (!only && results.length > 1) {
  const passedCases = results.filter((result) => result.passed === result.total).length;
  const cost = results.reduce((sum, result) => sum + (result.costUsd ?? 0), 0);

  console.log(`\n${passedCases}/${results.length} cases fully passed, total $${cost.toFixed(2)}`);
}

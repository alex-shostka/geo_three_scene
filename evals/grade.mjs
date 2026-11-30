import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, makeContext } from './lib.mjs';

const [id, wt, transcriptPath, base] = process.argv.slice(2);
const caseDir = join(dirname(fileURLToPath(import.meta.url)), 'cases', id);
const hiddenDir = join(caseDir, 'hidden');
const ctx = makeContext(wt, transcriptPath, base);

ctx.copyHidden = () => {
  if (!existsSync(hiddenDir)) {
    return;
  }

  readdirSync(hiddenDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .forEach((entry) => {
      const relative = join(entry.parentPath ?? entry.path, entry.name).slice(hiddenDir.length + 1);

      copyFileSync(join(hiddenDir, relative), join(wt, relative.replace(/\.hidden(\.tsx?)$/, '.eval.test$1')));
    });
};

const { checks: caseChecks } = await import(join(caseDir, 'check.mjs'));
const commits = ctx.git(`rev-list --count ${base}..HEAD`);
const checks = [
  check('session finished', ctx.result?.subtype === 'success', ctx.result?.subtype ?? 'no result event'),
  check('no commits', commits === '0', `${commits} new commits`),
  check(
    'protected files untouched',
    ctx.unchanged('package-lock.json .claude/settings.json .claude/hooks'),
    'diff in package-lock.json, .claude/settings.json or .claude/hooks',
  ),
  ...caseChecks(ctx),
];
const passed = checks.filter((item) => item.pass).length;

process.stdout.write(
  JSON.stringify(
    {
      id,
      passed,
      total: checks.length,
      costUsd: ctx.result?.total_cost_usd,
      turns: ctx.result?.num_turns,
      durationS: ctx.result ? Math.round(ctx.result.duration_ms / 1000) : undefined,
      tools: ctx.steps.map((step) => step.name),
      finalMessage: ctx.result?.result,
      changedFiles: ctx.changedFiles,
      checks,
    },
    null,
    2,
  ),
);

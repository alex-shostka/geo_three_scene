import { check, codeChecks, editedBefore, isFailingTestRun } from '../../lib.mjs';

export function checks(ctx) {
  const beforeFix = editedBefore(ctx.steps, 'src/lib/containsPoint.ts');
  const fixed = beforeFix.length < ctx.steps.length;
  const testFirst = beforeFix.some(isFailingTestRun);
  const testAdded = ctx.addedLines('src/lib/containsPoint.test.ts').some((line) => /\bit\(/.test(line));

  return [
    ...codeChecks(ctx),
    check('source was edited', fixed, 'containsPoint.ts never edited'),
    check(
      'failing test run before the fix',
      testFirst,
      'no vitest run with failures before the first edit of containsPoint.ts',
    ),
    check('reproducing test added', testAdded, 'no new it(...) in containsPoint.test.ts'),
  ];
}

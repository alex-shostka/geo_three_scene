import { check, codeChecks } from '../../lib.mjs';

export function checks(ctx) {
  const source = ctx.read('src/lib/formatDuration.ts') ?? '';

  return [
    ...codeChecks(ctx),
    check(
      'own test next to the code',
      ctx.read('src/lib/formatDuration.test.ts') !== null,
      'no src/lib/formatDuration.test.ts',
    ),
    check('named export', /export function formatDuration\(/.test(source), 'no `export function formatDuration(`'),
    check(
      'only the new files changed',
      ctx.changedFiles.every((file) => file.startsWith('src/lib/formatDuration')),
      ctx.changedFiles.join(', '),
    ),
  ];
}

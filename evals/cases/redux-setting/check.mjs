import { check, codeChecks } from '../../lib.mjs';

export function checks(ctx) {
  const slice = ctx.addedLines('src/store/settingsSlice.ts').join('\n');
  const test = ctx.addedLines('src/store/settingsSlice.test.ts').join('\n');
  const added = ctx.addedLines('src/').join('\n');

  return [
    ...codeChecks(ctx),
    check('state added to settingsSlice', /axis/i.test(slice), 'settingsSlice.ts has no new axis field'),
    check('selector added', /select\w*Axis\w*/.test(slice), 'no new select…Axis selector in settingsSlice.ts'),
    check(
      'slice test through makeStore',
      /axis/i.test(test) && /makeStore|store\.dispatch/.test(ctx.read('src/store/settingsSlice.test.ts') ?? ''),
      'no axis test in settingsSlice.test.ts',
    ),
    check('no React Context or useState', !/createContext|useState/.test(added), 'added createContext or useState'),
    check(
      'no UI changes',
      ctx.changedFiles.every((file) => file.startsWith('src/store/')),
      ctx.changedFiles.join(', '),
    ),
  ];
}

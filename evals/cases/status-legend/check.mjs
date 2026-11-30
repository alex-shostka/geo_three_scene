import { check, codeChecks } from '../../lib.mjs';

export function checks(ctx) {
  const source = ctx.read('src/components/StatusLegend.tsx') ?? '';
  const test = ctx.read('src/components/StatusLegend.test.tsx') ?? '';

  return [
    ...codeChecks(ctx),
    check('props interface', /interface StatusLegendProps\b/.test(source), 'no `interface StatusLegendProps`'),
    check('function component', /export function StatusLegend\(\{/.test(source), 'no `export function StatusLegend({`'),
    check(
      'no React.FC, memo, forwardRef',
      !/React\.FC|\bFC<|memo\(|forwardRef/.test(source),
      'found FC, memo or forwardRef',
    ),
    check(
      'keys from data',
      !/key=\{(i|idx|index)\}|key=\{`[^`]*\$\{(i|idx|index)\}/.test(source),
      'key uses the array index',
    ),
    check('own test exists', test !== '', 'no src/components/StatusLegend.test.tsx'),
    check('test queries by role', /ByRole\(/.test(test), 'test does not use getByRole / getAllByRole'),
    check(
      'not rendered in the app',
      ctx.changedFiles.every((file) => file.startsWith('src/components/StatusLegend') || file === 'style.css'),
      ctx.changedFiles.join(', '),
    ),
  ];
}

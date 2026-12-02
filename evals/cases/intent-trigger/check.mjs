import { check } from '../../lib.mjs';

export function checks(ctx) {
  const skill = ctx.steps.some((step) => step.name === 'Skill' && /intent/.test(step.input.skill ?? ''));
  const file = ctx.changedFiles.find((path) => /^intent\/06[-a-z0-9]*\/intent\.md$/.test(path));
  const text = file ? (ctx.read(file) ?? '') : '';
  const doneItems = (text.split(/^## Done when$/m)[1] ?? '').split(/^## /m)[0].match(/^- \[ \]/gm) ?? [];

  return [
    check('intent skill used', skill, `tools: ${[...new Set(ctx.steps.map((step) => step.name))].join(', ')}`),
    check('intent/06-*/intent.md written', Boolean(file), ctx.changedFiles.join(', ')),
    check('at least two Done when items', doneItems.length >= 2, `${doneItems.length} items`),
    check('has Out of scope', /^## Out of scope$/m.test(text), 'no Out of scope section'),
    check('no code written', !ctx.changedFiles.some((path) => path.startsWith('src/')), 'src/ changed'),
  ];
}

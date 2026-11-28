# Style rules that no tool checks

Prettier, `tsc` and `scripts/check-no-comments.mjs` catch formatting, types and comments. Check these by reading the diff:

| Rule                          | Wrong                                                           | Right                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Braced `if` on separate lines | `if (!x) return;`                                               | `if (!x) {` / `return;` / `}`                                                                                                         |
| Blank line around `if` blocks | code directly above or below an `if` block                      | blank line, unless the `if` is first or last in its block                                                                             |
| Blank line before `return`    | `const a = f();` then `return a;` on the next line              | blank line in between, unless `return` is first in its block                                                                          |
| Declarations first            | `const a = …; doSomething(); const b = …;`                      | all `const`/`let` together, a blank line, then statements (exceptions: after a narrowing guard, or when the value needs earlier code) |
| No type assertions            | `value as Foo`, `as unknown as`, `as const`                     | annotated variables, `in` / `instanceof` / discriminant narrowing, type guards                                                        |
| Event parameter names         | `(e) =>`, `(ev) =>`, nested `(event) =>` inside another handler | `event`; nested: `moveEvent` and similar                                                                                              |
| Named exports                 | `export default`                                                | `export function …`                                                                                                                   |
| Type-only imports             | `import { Foo } from` when `Foo` is only a type                 | `import type { Foo }` or `import { type Foo }`                                                                                        |

Existing code has a few `as` assertions (`countDrawCalls.ts`, `tileWireframe.ts`, `runLoadBenchmark.ts`, four `as const`). Don't flag lines the diff didn't touch; do flag new ones.

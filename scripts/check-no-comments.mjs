import { readFileSync } from 'node:fs';

const commentPatterns = [/^\s*\/\/(?!\/\s*<reference)/, /^\s*\/\*/, /[;,(){}[\]]\s*\/\/(?!\/)/, /[;,(){}[\]]\s*\/\*/];

const violations = process.argv.slice(2).flatMap((file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line, index) =>
      commentPatterns.some((pattern) => pattern.test(line)) ? [`${file}:${index + 1}: ${line.trim()}`] : [],
    ),
);

if (violations.length) {
  console.error('Comments are not allowed in src/ (see CLAUDE.md, Code style):');
  violations.forEach((violation) => console.error(`  ${violation}`));
  process.exit(1);
}

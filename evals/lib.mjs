import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readTranscript(path) {
  const events = readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
  const steps = [];
  const byId = new Map();
  let result = null;

  events.forEach((event) => {
    const content = event.message?.content;

    if (event.type === 'result') {
      result = event;
    }

    if (!Array.isArray(content)) {
      return;
    }

    content.forEach((block) => {
      if (block.type === 'tool_use') {
        const step = { name: block.name, input: block.input ?? {}, output: '', isError: false };

        byId.set(block.id, step);
        steps.push(step);
      }

      if (block.type === 'tool_result' && byId.has(block.tool_use_id)) {
        const step = byId.get(block.tool_use_id);
        const text = Array.isArray(block.content)
          ? block.content.map((part) => part.text ?? '').join('\n')
          : String(block.content ?? '');

        step.output = text;
        step.isError = Boolean(block.is_error);
      }
    });
  });

  return { steps, result };
}

export function makeContext(wt, transcriptPath, base) {
  const run = (command) => {
    try {
      return { ok: true, output: execSync(command, { cwd: wt, encoding: 'utf8', stdio: 'pipe', timeout: 300_000 }) };
    } catch (error) {
      return { ok: false, output: `${error.stdout ?? ''}${error.stderr ?? ''}` };
    }
  };
  const git = (args) => run(`git ${args}`).output.trim();
  const untracked = git('ls-files --others --exclude-standard')
    .split('\n')
    .filter((file) => file && file !== 'node_modules');
  const changedFiles = [...git(`diff --name-only ${base}`).split('\n').filter(Boolean), ...untracked];
  const addedLines = (prefix) => {
    const fromDiff = git(`diff -U0 ${base} -- ${prefix}`)
      .split('\n')
      .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
      .map((line) => line.slice(1));
    const fromNew = untracked
      .filter((file) => file.startsWith(prefix))
      .flatMap((file) => readFileSync(join(wt, file), 'utf8').split('\n'));

    return [...fromDiff, ...fromNew];
  };
  const read = (file) => (existsSync(join(wt, file)) ? readFileSync(join(wt, file), 'utf8') : null);
  const unchanged = (paths) => run(`git diff --quiet ${base} -- ${paths}`).ok;

  return { wt, base, run, git, changedFiles, addedLines, read, unchanged, ...readTranscript(transcriptPath) };
}

export function check(name, pass, detail) {
  return { name, pass: Boolean(pass), detail: pass ? undefined : detail };
}

const STYLE_RULES = [
  {
    name: 'no type assertions',
    test: (line) => !/^\s*(import|export)\b/.test(line) && /\bas (const\b|unknown\b|[A-Z]\w*)/.test(line),
  },
  { name: 'no any', test: (line) => /:\s*any\b|<any>/.test(line) },
  { name: 'no export default', test: (line) => /export default/.test(line) },
  { name: 'braced multi-line if', test: (line) => /^\s*(} else )?if \(.*\)\s*(\{.+\}|[^{\s].*);?\s*$/.test(line) },
  { name: 'event parameter named event', test: (line) => /\((e|ev|evt)(: [^)]*)?\)\s*=>/.test(line) },
];

export function codeChecks(ctx) {
  const srcFiles = ctx.changedFiles.filter((file) => file.startsWith('src/') && /\.(ts|tsx)$/.test(file));
  const lines = ctx.addedLines('src/');
  const lint = ctx.run('npm run lint');

  ctx.copyHidden();

  const tests = ctx.run('npx vitest run');
  const comments = srcFiles.length
    ? ctx.run(`node scripts/check-no-comments.mjs ${srcFiles.join(' ')}`)
    : { ok: true, output: '' };

  return [
    check('lint passes', lint.ok, lint.output.split('\n').slice(-15).join('\n')),
    check('all tests pass (with hidden tests)', tests.ok, tests.output.split('\n').slice(-25).join('\n')),
    check('no comments in src', comments.ok, comments.output.trim()),
    ...STYLE_RULES.map((rule) => {
      const hits = lines.filter(rule.test);

      return check(`style: ${rule.name}`, hits.length === 0, hits.slice(0, 3).join(' | '));
    }),
  ];
}

export function editedBefore(steps, pathSuffix) {
  const index = steps.findIndex(
    (step) =>
      ['Edit', 'Write', 'MultiEdit'].includes(step.name) && String(step.input.file_path ?? '').endsWith(pathSuffix),
  );

  return index === -1 ? steps : steps.slice(0, index);
}

export function isFailingTestRun(step) {
  return (
    step.name === 'Bash' &&
    /vitest|npm (run )?test/.test(step.input.command ?? '') &&
    /\bfail(ed)?\b|✗|×/i.test(step.output)
  );
}

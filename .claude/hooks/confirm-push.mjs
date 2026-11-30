const PUSH = /(^|[;&|(]\s*|\s)git(\s+-[Cc]\s+\S+)*\s+push\b/;

let input = '';

process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  let decision = null;

  try {
    const command = JSON.parse(input).tool_input?.command ?? '';

    if (PUSH.test(command)) {
      decision = {
        permissionDecision: 'ask',
        permissionDecisionReason: 'git push publishes commits. Push only when you asked for it in this message.',
      };
    }
  } catch (error) {
    decision = { permissionDecision: 'ask', permissionDecisionReason: `confirm-push hook failed: ${error.message}` };
  }

  if (decision) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', ...decision } }));
  }
});

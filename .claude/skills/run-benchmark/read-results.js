(() => {
  const intro = document.querySelector('.benchmark-text');
  const root = intro?.closest('*:has(table)');
  const textOf = (selector) => root?.querySelector(selector)?.textContent?.trim() ?? null;
  const tables = [...(root?.querySelectorAll('table') ?? [])].map((table) => ({
    columns: [...table.querySelectorAll('thead th')].map((cell) => cell.textContent.trim()),
    rows: [...table.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()),
    ),
  }));
  const rawStepMs = {};
  const visibility = performance
    .getEntriesByType('visibility-state')
    .map((entry) => [entry.name, Math.round(entry.startTime)]);

  performance.getEntriesByType('measure').forEach((entry) => {
    const match = entry.name.match(/^Run (\d+) · step (\d+)/);

    if (match) {
      (rawStepMs[match[1]] ??= [])[Number(match[2]) - 1] = Math.round(entry.duration);
    }
  });

  return {
    finished: Boolean(root?.querySelector('.benchmark-export')),
    running: textOf('.benchmark-start') === 'Cancel',
    error: textOf('.benchmark-error'),
    warning: [...(root?.querySelectorAll('.benchmark-warning') ?? [])].map((note) => note.textContent.trim()),
    conditions: textOf('.benchmark-conditions'),
    route: textOf('.benchmark-summary .benchmark-note'),
    tables,
    rawStepMs,
    visibility,
    userAgent: navigator.userAgent,
  };
})();

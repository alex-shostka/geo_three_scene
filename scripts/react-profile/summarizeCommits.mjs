const DOM_RENDERER = 'react-dom';
const BENCHMARK_PANEL = 'BenchmarkPanel';
const TOP_COMPONENTS = 10;

function parseFlight({ name, startMs, durationMs, tooltip }) {
  const run = name.match(/^Run (\d+) · step \d+/);
  const afterArrival = tooltip?.match(/\((\d+) ms after the camera stopped\)/);

  if (!run || !afterArrival) {
    throw new Error(`Can't read the arrival time of "${name}". Did the tooltip in runLoadBenchmark.ts change?`);
  }

  return { run: Number(run[1]), startMs, endMs: startMs + durationMs - Number(afterArrival[1]) };
}

function measuredFlights(measures) {
  const flights = measures.map(parseFlight);
  const hasWarmup = flights.some(({ run }) => run > 1);

  return hasWarmup ? flights.filter(({ run }) => run > 1) : flights;
}

function reactTime({ renderMs, layoutEffectsMs, passiveEffectsMs }) {
  return (renderMs ?? 0) + (layoutEffectsMs ?? 0) + (passiveEffectsMs ?? 0);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (!sorted.length) {
    return null;
  }

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function sumComponents(commits) {
  const byName = new Map();

  commits
    .flatMap(({ components }) => components)
    .forEach(({ name, selfMs }) => {
      const total = byName.get(name) ?? { name, renders: 0, selfMs: 0 };

      total.renders += 1;
      total.selfMs += selfMs;
      byName.set(name, total);
    });

  return [...byName.values()];
}

export function summarizeCommits({ commits, measures }, { all = false } = {}) {
  const flights = all ? [] : measuredFlights(measures);

  if (!all && !flights.length) {
    throw new Error('The recording has no finished benchmark steps. Use --all for a recording without a route.');
  }

  const inFlight = ({ atMs }) => all || flights.some(({ startMs, endMs }) => atMs >= startMs && atMs <= endMs);
  const rendersBenchmark = ({ components }) => components.some(({ name }) => name === BENCHMARK_PANEL);
  const counted = commits.filter(inFlight);
  const domCommits = counted.filter(({ renderer }) => renderer === DOM_RENDERER);
  const appCommits = domCommits.filter((commit) => !rendersBenchmark(commit));
  const flightMs = flights.reduce((total, { startMs, endMs }) => total + endMs - startMs, 0);
  const reactMs = appCommits.reduce((total, commit) => total + reactTime(commit), 0);
  const components = sumComponents(appCommits);

  return {
    flights: flights.length,
    flightMs,
    commits: appCommits.length,
    commitsPerSecond: flightMs ? (appCommits.length / flightMs) * 1000 : null,
    reactMs,
    sharePercent: flightMs ? (reactMs / flightMs) * 100 : null,
    medianCommitMs: median(appCommits.map(reactTime)),
    benchmarkPanelCommits: domCommits.length - appCommits.length,
    overlayCommits: counted.length - domCommits.length,
    topBySelfMs: [...components].sort((a, b) => b.selfMs - a.selfMs).slice(0, TOP_COMPONENTS),
    topByRenders: [...components].sort((a, b) => b.renders - a.renders).slice(0, TOP_COMPONENTS),
    components,
  };
}

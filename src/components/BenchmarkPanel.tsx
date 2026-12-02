import { useEffect, useRef, useState } from 'react';
import StopwatchIcon from '../assets/icons/stopwatch.svg?react';
import { showTileTriangleGrid } from '../cesium/tileWireframe';
import { useInitialMapLoad } from '../cesium/useInitialMapLoad';
import { useViewer } from '../cesium/viewerStore';
import { BENCHMARK_PANEL, BENCHMARK_STATUS, EMPTY_VALUE } from '../constants';
import { useWebVitals } from '../hooks/useWebVitals';
import {
  BENCHMARK_RUN_OPTIONS,
  BENCHMARK_SCHEMA_VERSION,
  readFlightSeconds,
  readGpuTimerEnabled,
  readMaximumScreenSpaceError,
  readOverlayEnabled,
  readRenderMode,
  readRenderScale,
  SLOW_FRAME_MS,
} from '../lib/benchmark/benchmarkConfig';
import type { ScriptAttribution } from '../lib/benchmark/frameTimes';
import { warmupRunsFor, type StepSummary } from '../lib/benchmark/summarizeRuns';
import { formatTileLevels } from '../lib/benchmark/tileStats';
import { describeElement } from '../lib/describeElement';
import { getLcpElement } from '../lib/getLcpElement';
import { highlightElement } from '../lib/highlightElement';
import {
  runBenchmark,
  selectBenchmarkConditions,
  selectBenchmarkError,
  selectBenchmarkRuns,
  selectBenchmarkStatus,
  selectFinishedStepsCount,
  selectGpuCalibration,
  selectIdleRuns,
  selectIdleSummary,
  selectInitialLoad,
  selectLastOverlay,
  selectLoafSupported,
  selectRefreshRate,
  selectRouteSummary,
  selectStepSummaries,
  selectWorstFrames,
  type RunConditions,
} from '../store/benchmarkSlice';
import { useAppDispatch, useAppSelector, useAppStore } from '../store/hooks';
import { selectGlbTiles } from '../store/settingsSlice';
import { BenchmarkIdleSection } from './BenchmarkIdleSection';
import { BenchmarkRenderSection } from './BenchmarkRenderSection';
import { Panel } from './ui/Panel';
import { StatsTable } from './ui/StatsTable';
import { usePanel } from './usePanel';

interface PageOpenRow {
  label: string;
  ms: number;
  element: Element | null;
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(2)} s`;
}

function formatSpread({ samples, p25Ms, p75Ms }: Pick<StepSummary, 'samples' | 'p25Ms' | 'p75Ms'>): string {
  if (samples < 3) {
    return EMPTY_VALUE;
  }

  return `${(p25Ms / 1000).toFixed(2)}–${formatSeconds(p75Ms)}`;
}

const compactNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

function formatCount(value: number): string {
  return compactNumber.format(Math.round(value));
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
  }

  return `${Math.round(bytes / 1000)} KB`;
}

function formatFrameMs(ms: number): string {
  return `${ms.toFixed(1)} ms`;
}

function formatScript(scripts: ScriptAttribution[] | null): string {
  const [longest] = scripts ?? [];

  if (!longest) {
    return EMPTY_VALUE;
  }

  return `${longest.functionName || longest.invoker || 'anonymous'} · ${longest.source} · ${Math.round(longest.durationMs)} ms`;
}

function currentConditions(runs: number, glbTiles: boolean, canvas: HTMLCanvasElement | null): RunConditions {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    devicePixelRatio: Number(window.devicePixelRatio.toFixed(2)),
    flightSeconds: readFlightSeconds(window.location.search),
    maximumScreenSpaceError: readMaximumScreenSpaceError(window.location.search),
    overlay: readOverlayEnabled(window.location.search),
    glbTiles,
    renderMode: readRenderMode(window.location.search),
    renderScale: readRenderScale(window.location.search),
    globeBuffer: { width: canvas?.width ?? 0, height: canvas?.height ?? 0 },
    gpuTimerEnabled: readGpuTimerEnabled(window.location.search),
    runs,
  };
}

function downloadJson(fileName: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');

  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export function BenchmarkPanel() {
  const panel = usePanel(BENCHMARK_PANEL);
  const status = useAppSelector(selectBenchmarkStatus);
  const runs = useAppSelector(selectBenchmarkRuns);
  const error = useAppSelector(selectBenchmarkError);
  const runConditions = useAppSelector(selectBenchmarkConditions);
  const initialLoad = useAppSelector(selectInitialLoad);
  const glbTiles = useAppSelector(selectGlbTiles);
  const refreshRateHz = useAppSelector(selectRefreshRate);
  const gpuCalibration = useAppSelector(selectGpuCalibration);
  const worstFrames = useAppSelector(selectWorstFrames);
  const loafSupported = useAppSelector(selectLoafSupported);
  const store = useAppStore();
  const lcp = useWebVitals().LCP;
  const viewer = useViewer();
  const dispatch = useAppDispatch();
  const abortRef = useRef<(() => void) | null>(null);
  const [runCount, setRunCount] = useState<number>(BENCHMARK_RUN_OPTIONS[0]);
  const [showTileTriangles, setShowTileTriangles] = useState(false);

  useInitialMapLoad();

  const running = status === BENCHMARK_STATUS.RUNNING;
  const tileWireframe = showTileTriangles && !running;

  useEffect(() => {
    if (!viewer || !tileWireframe) {
      return;
    }

    return showTileTriangleGrid(viewer);
  }, [viewer, tileWireframe]);

  const conditions = runConditions ?? currentConditions(runCount, glbTiles, viewer?.canvas ?? null);
  const warmupRuns = warmupRunsFor(conditions.runs);

  const summaries = useAppSelector(selectStepSummaries);
  const route = useAppSelector(selectRouteSummary);
  const finishedSteps = useAppSelector(selectFinishedStepsCount);
  const lastOverlay = useAppSelector(selectLastOverlay);

  const inWarmup = running && runs.length <= warmupRuns;
  const lcpElement = lcp ? getLcpElement(lcp) : null;
  const pageOpenRows: PageOpenRow[] = [];

  if (lcp) {
    pageOpenRows.push({
      label: lcpElement ? `LCP · ${describeElement(lcpElement)}` : 'LCP',
      ms: lcp.value,
      element: lcpElement,
    });
  }

  if (initialLoad) {
    pageOpenRows.push({ label: 'Map fully loaded', ms: initialLoad.ms, element: null });
  }

  const start = () => {
    setShowTileTriangles(false);

    const task = dispatch(runBenchmark(currentConditions(runCount, glbTiles, viewer?.canvas ?? null)));

    abortRef.current = () => task.abort();
  };

  const exportResults = () => {
    downloadJson(`benchmark-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`, {
      schemaVersion: BENCHMARK_SCHEMA_VERSION,
      date: new Date().toISOString(),
      userAgent: navigator.userAgent,
      conditions: { ...conditions, gpuTimer: gpuCalibration?.state ?? null, calibration: gpuCalibration },
      refreshRateHz,
      warmupRuns,
      route,
      steps: summaries,
      worstFrames,
      idleSummary: selectIdleSummary(store.getState()),
      idle: selectIdleRuns(store.getState()),
      runs,
    });
  };

  const cancel = () => {
    abortRef.current?.();
  };

  return (
    <Panel {...panel}>
      <Panel.Trigger id="benchmark-btn" label="Benchmark">
        <StopwatchIcon aria-hidden="true" />
      </Panel.Trigger>
      <Panel.Content title="Benchmark">
        <p className="benchmark-text">
          Measures how long the map takes to fully load: once when the page opens, and then at every step of a fixed
          camera route over Amsterdam after you press Start. Each step also shows up on a Benchmark track in DevTools →
          Performance.
        </p>
        <div className="benchmark-actions">
          {running ? (
            <button className="benchmark-start" onClick={cancel}>
              Cancel
            </button>
          ) : (
            <button className="benchmark-start" onClick={start} disabled={!viewer}>
              Start
            </button>
          )}
          <label className="benchmark-runs">
            Runs
            <select value={runCount} disabled={running} onChange={(event) => setRunCount(Number(event.target.value))}>
              {BENCHMARK_RUN_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <span className="benchmark-conditions">
            {conditions.width}×{conditions.height} · DPR {conditions.devicePixelRatio} · flight{' '}
            {conditions.flightSeconds} s · SSE {conditions.maximumScreenSpaceError}
            {!conditions.overlay && ' · overlay off'}
            {conditions.glbTiles && ' · GLB on'}
            {conditions.renderMode === 'always' && ' · render always'}
            {conditions.renderScale !== 1 && ` · scale ${conditions.renderScale}`}
            {gpuCalibration && gpuCalibration.state !== 'reliable' && ` · GPU timer ${gpuCalibration.state}`}
            {refreshRateHz !== null && ` · ${refreshRateHz} Hz`}
          </span>
        </div>
        {error && <p className="benchmark-error">{error}</p>}

        <Panel.Section title="Page open">
          <StatsTable
            columns={['What', 'Time']}
            rows={pageOpenRows}
            getRowKey={(row) => row.label}
            emptyText="Waiting for the map to load…"
            renderRow={({ label, ms, element }) => (
              <StatsTable.Row onClick={element ? () => highlightElement(element) : undefined}>
                <td>{label}</td>
                <td>{formatSeconds(ms)}</td>
              </StatsTable.Row>
            )}
          />
          {initialLoad?.tabWasHidden && (
            <p className="benchmark-note benchmark-warning">
              The tab was in the background while the page loaded, so this time is not representative and the browser
              doesn't report LCP. Reload the page with the tab open.
            </p>
          )}
          {lcp && initialLoad && !initialLoad.tabWasHidden && (
            <p className="benchmark-note">
              The map was fully loaded {(initialLoad.ms / lcp.value).toFixed(1)}× later than LCP reported.
            </p>
          )}
        </Panel.Section>

        <Panel.Section title="Camera route">
          {conditions.runs > 1 && (
            <p className="benchmark-note benchmark-route-note">
              The first run warms up the cache and is not counted. Median and middle half (25th–75th percentile) of the
              other {conditions.runs - warmupRuns} runs.
            </p>
          )}
          <StatsTable
            columns={
              conditions.runs > 1
                ? ['#', 'Height', 'Median', 'Middle half', 'After stop']
                : ['#', 'Height', 'Time', 'After stop']
            }
            rows={summaries}
            getRowKey={(summary) => summary.step}
            emptyText={
              inWarmup ? `Warm-up run… ${finishedSteps} steps` : running ? 'Measuring…' : 'Press Start to measure'
            }
            renderRow={(summary) => (
              <StatsTable.Row>
                <td>{summary.step}</td>
                <td>{summary.label}</td>
                <td>{formatSeconds(summary.medianMs)}</td>
                {conditions.runs > 1 && <td>{formatSpread(summary)}</td>}
                <td>{formatSeconds(summary.medianAfterArrivalMs)}</td>
              </StatsTable.Row>
            )}
          />
          {running && conditions.runs > 1 && (
            <p className="benchmark-note">
              Run {runs.length} of {conditions.runs}
            </p>
          )}
          {status === BENCHMARK_STATUS.DONE && route && (
            <div className="benchmark-summary">
              <p className="benchmark-note">
                Full route: {formatSeconds(route.medianMs)}
                {route.samples >= 3 && `, middle half ${formatSpread(route)}`}
              </p>
              <button className="benchmark-export" onClick={exportResults}>
                Download JSON
              </button>
            </div>
          )}
          {status === BENCHMARK_STATUS.CANCELLED && (
            <p className="benchmark-note benchmark-warning">
              Cancelled in run {runs.length} of {conditions.runs}, after {finishedSteps} steps in total.
            </p>
          )}
        </Panel.Section>

        <Panel.Section title="Camera flight">
          <p className="benchmark-note benchmark-route-note">
            How long each frame took while the camera flew to the step. Average FPS hides single slow frames; the 95th
            percentile shows them. FPS here is 1000 divided by the median frame, and it can't go above the screen
            refresh rate
            {refreshRateHz !== null && ` (${refreshRateHz} Hz here)`}.
          </p>
          <StatsTable
            columns={['#', 'Height', 'Median frame', 'p95 frame', 'FPS']}
            rows={summaries}
            getRowKey={(summary) => summary.step}
            emptyText={running ? 'Measuring…' : 'Press Start to measure'}
            renderRow={({ step, label, medianFrameP50Ms, medianFrameP95Ms, medianFps }) => (
              <StatsTable.Row>
                <td>{step}</td>
                <td>{label}</td>
                <td>{formatFrameMs(medianFrameP50Ms)}</td>
                <td>{formatFrameMs(medianFrameP95Ms)}</td>
                <td>{Math.round(medianFps)}</td>
              </StatsTable.Row>
            )}
          />
          <p className="benchmark-note benchmark-route-note">
            The slowest frames of the measured runs. Script is the longest script in that frame, reported by the Long
            Animation Frames API for frames over {SLOW_FRAME_MS} ms.
          </p>
          <StatsTable
            columns={['Frame', 'Step', 'Script']}
            rows={worstFrames}
            getRowKey={(frame) => `${frame.run}-${frame.step}-${frame.endMs}`}
            emptyText={running ? 'Measuring…' : 'Press Start to measure'}
            renderRow={({ durationMs, run, step, label, scripts }) => (
              <StatsTable.Row>
                <td>{formatFrameMs(durationMs)}</td>
                <td>
                  {conditions.runs > 1 && `run ${run} · `}
                  {step} · {label}
                </td>
                <td>{formatScript(scripts)}</td>
              </StatsTable.Row>
            )}
          />
          {!loafSupported && (
            <p className="benchmark-note benchmark-warning">
              This browser doesn't report Long Animation Frames, so frames have no script attribution.
            </p>
          )}
        </Panel.Section>

        <BenchmarkRenderSection running={running} />

        <BenchmarkIdleSection running={running} warmupRuns={warmupRuns} />

        <Panel.Section title="Map frame">
          <p className="benchmark-note benchmark-route-note">
            What the GPU is asked to draw in one map frame after each step has fully loaded. Largest call is the biggest
            single draw call in that frame.
          </p>
          <label className="benchmark-wireframe">
            <input
              type="checkbox"
              checked={showTileTriangles}
              disabled={running || !viewer}
              onChange={(event) => setShowTileTriangles(event.target.checked)}
            />
            Show tile triangles
          </label>
          <StatsTable
            columns={['#', 'Height', 'Triangles', 'Draw calls', 'Largest call']}
            rows={summaries}
            getRowKey={(summary) => summary.step}
            emptyText={running ? 'Measuring…' : 'Press Start to measure'}
            renderRow={({ step, label, medianTriangles, medianDrawCalls, medianLargestCall }) => (
              <StatsTable.Row>
                <td>{step}</td>
                <td>{label}</td>
                <td>{formatCount(medianTriangles)}</td>
                <td>{formatCount(medianDrawCalls)}</td>
                <td>{formatCount(medianLargestCall)}</td>
              </StatsTable.Row>
            )}
          />
          {lastOverlay && (
            <p className="benchmark-note">
              The Three.js overlay is a separate canvas and adds {formatCount(lastOverlay.triangles)} triangles in{' '}
              {lastOverlay.drawCalls} draw calls.
            </p>
          )}
        </Panel.Section>

        <Panel.Section title="Map tiles">
          <p className="benchmark-note benchmark-route-note">
            The map tiles in that frame by level, and the tile images downloaded during the step. Cached images are not
            counted as traffic. A higher SSE limit (?msse=8) loads less detailed tiles.
          </p>
          <StatsTable
            columns={['#', 'Height', 'Tiles', 'Levels', 'Requests', 'Traffic']}
            rows={summaries}
            getRowKey={(summary) => summary.step}
            emptyText={running ? 'Measuring…' : 'Press Start to measure'}
            renderRow={({ step, label, medianTiles, levels, medianTileRequests, medianTileBytes }) => (
              <StatsTable.Row>
                <td>{step}</td>
                <td>{label}</td>
                <td>{formatCount(medianTiles)}</td>
                <td>{formatTileLevels(levels)}</td>
                <td>{formatCount(medianTileRequests)}</td>
                <td>{formatBytes(medianTileBytes)}</td>
              </StatsTable.Row>
            )}
          />
        </Panel.Section>
      </Panel.Content>
    </Panel>
  );
}

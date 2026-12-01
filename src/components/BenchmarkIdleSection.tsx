import { EMPTY_VALUE } from '../constants';
import { IDLE_SECONDS } from '../lib/benchmark/benchmarkConfig';
import { selectIdleRuns, selectIdleSummary } from '../store/benchmarkSlice';
import { useAppSelector } from '../store/hooks';
import { Panel } from './ui/Panel';
import { StatsTable } from './ui/StatsTable';

interface BenchmarkIdleSectionProps {
  running: boolean;
  warmupRuns: number;
}

interface IdleRow {
  key: string;
  label: string;
  mapFps: number;
  overlayFps: number | null;
}

function formatFps(fps: number | null): string {
  return fps === null ? EMPTY_VALUE : fps.toFixed(1);
}

export function BenchmarkIdleSection({ running, warmupRuns }: BenchmarkIdleSectionProps) {
  const idleRuns = useAppSelector(selectIdleRuns);
  const summary = useAppSelector(selectIdleSummary);
  const rows: IdleRow[] = idleRuns.map(({ mapFps, overlayFps }, index) => ({
    key: `run-${index + 1}`,
    label: index < warmupRuns ? `${index + 1} · warm-up` : String(index + 1),
    mapFps,
    overlayFps,
  }));

  if (summary && idleRuns.length > 1) {
    rows.push({
      key: 'median',
      label: 'Median',
      mapFps: summary.medianMapFps,
      overlayFps: summary.medianOverlayFps,
    });
  }

  return (
    <Panel.Section title="Camera still">
      <p className="benchmark-note benchmark-route-note">
        Frames drawn per second during {IDLE_SECONDS} s with the camera still, after the tiles have loaded. Near 0 means
        the map draws only when something changes; near the screen&apos;s refresh rate means it draws all the time.
      </p>
      <StatsTable
        columns={['Run', 'Globe, fps', 'Overlay, fps']}
        rows={rows}
        getRowKey={(row) => row.key}
        emptyText={running ? 'Measuring…' : 'Press Start to measure'}
        renderRow={({ label, mapFps, overlayFps }) => (
          <StatsTable.Row>
            <td>{label}</td>
            <td>{formatFps(mapFps)}</td>
            <td>{formatFps(overlayFps)}</td>
          </StatsTable.Row>
        )}
      />
    </Panel.Section>
  );
}

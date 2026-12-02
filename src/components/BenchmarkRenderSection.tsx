import type { Percentiles } from '../lib/benchmark/renderTimes';
import type { StepSummary } from '../lib/benchmark/summarizeRuns';
import { selectStepSummaries } from '../store/benchmarkSlice';
import { useAppSelector } from '../store/hooks';
import { MeasuredValueText } from './MeasuredValueText';
import { Panel } from './ui/Panel';
import { StatsTable } from './ui/StatsTable';

interface BenchmarkRenderSectionProps {
  running: boolean;
}

interface PercentilesCellProps {
  value: Percentiles;
  upperBound?: boolean;
}

function PercentilesCell({ value, upperBound = false }: PercentilesCellProps) {
  return (
    <td>
      <MeasuredValueText value={value.p50} percentile="p50" upperBound={upperBound} /> /{' '}
      <MeasuredValueText value={value.p95} percentile="p95" upperBound={upperBound} />
    </td>
  );
}

function hasRender(summary: StepSummary): summary is StepSummary & { render: NonNullable<StepSummary['render']> } {
  return summary.render !== null;
}

export function BenchmarkRenderSection({ running }: BenchmarkRenderSectionProps) {
  const summaries = useAppSelector(selectStepSummaries).filter(hasRender);
  const emptyText = running ? 'Measuring…' : 'Press Start to measure';

  return (
    <Panel.Section title="CPU or GPU">
      <p className="benchmark-note benchmark-route-note">
        Time each canvas spent rendering a frame during the flight, in ms (p50 / p95). CPU is the JavaScript that builds
        the frame; GPU is the time the video card took to draw it. If GPU time is close to the frame time, or the frame
        time grows with ?scale=2 while CPU time stays flat, the globe is GPU-bound. Outside render is the rest of the
        frame.
      </p>
      <StatsTable
        columns={['#', 'Height', 'Globe CPU', 'Globe GPU', 'Outside render']}
        rows={summaries}
        getRowKey={(summary) => summary.step}
        emptyText={emptyText}
        renderRow={({ step, label, render }) => (
          <StatsTable.Row>
            <td>{step}</td>
            <td>{label}</td>
            <PercentilesCell value={render.globe.cpu} />
            <PercentilesCell value={render.globe.gpu} />
            <PercentilesCell value={render.globe.outside} upperBound={render.globe.outside.basis === 'cpu-only'} />
          </StatsTable.Row>
        )}
      />
      <StatsTable
        columns={['#', 'Height', 'Overlay frames', 'Overlay CPU', 'Overlay GPU']}
        rows={summaries}
        getRowKey={(summary) => summary.step}
        emptyText={emptyText}
        renderRow={({ step, label, render }) => (
          <StatsTable.Row>
            <td>{step}</td>
            <td>{label}</td>
            <td>{Math.round(render.overlay.frames)}</td>
            <PercentilesCell value={render.overlay.cpu} />
            <PercentilesCell value={render.overlay.gpu} />
          </StatsTable.Row>
        )}
      />
    </Panel.Section>
  );
}

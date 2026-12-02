import type { ReactNode } from 'react';
import type { Percentiles, RenderSummary } from '../lib/benchmark/renderTimes';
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

type StepWithRender = StepSummary & { render: RenderSummary };

interface StepRenderTableProps {
  columns: string[];
  rows: StepWithRender[];
  emptyText: string;
  renderCells: (render: RenderSummary) => ReactNode;
}

function StepRenderTable({ columns, rows, emptyText, renderCells }: StepRenderTableProps) {
  return (
    <StatsTable
      columns={['#', 'Height', ...columns]}
      rows={rows}
      getRowKey={(summary) => summary.step}
      emptyText={emptyText}
      renderRow={({ step, label, render }) => (
        <StatsTable.Row>
          <td>{step}</td>
          <td>{label}</td>
          {renderCells(render)}
        </StatsTable.Row>
      )}
    />
  );
}

function hasRender(summary: StepSummary): summary is StepWithRender {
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
      <StepRenderTable
        columns={['Globe CPU', 'Globe GPU', 'Outside render']}
        rows={summaries}
        emptyText={emptyText}
        renderCells={({ globe }) => (
          <>
            <PercentilesCell value={globe.cpu} />
            <PercentilesCell value={globe.gpu} />
            <PercentilesCell value={globe.outside} upperBound={globe.outside.basis === 'cpu-only'} />
          </>
        )}
      />
      <StepRenderTable
        columns={['Overlay frames', 'Overlay CPU', 'Overlay GPU']}
        rows={summaries}
        emptyText={emptyText}
        renderCells={({ overlay }) => (
          <>
            <td>{Math.round(overlay.frames)}</td>
            <PercentilesCell value={overlay.cpu} />
            <PercentilesCell value={overlay.gpu} />
          </>
        )}
      />
    </Panel.Section>
  );
}

import { EMPTY_VALUE } from '../constants';
import { P50_MIN_FRAMES, P95_MIN_FRAMES } from '../lib/benchmark/benchmarkConfig';
import type { MeasuredValue, MissingReason } from '../lib/benchmark/renderTimes';

export type Percentile = 'p50' | 'p95';

interface MeasuredValueTextProps {
  value: MeasuredValue;
  percentile: Percentile;
  upperBound?: boolean;
}

const MIN_FRAMES: Record<Percentile, number> = { p50: P50_MIN_FRAMES, p95: P95_MIN_FRAMES };

const REASON_TEXT: Record<Exclude<MissingReason, 'too-few-frames'>, string> = {
  'overlay-off': 'Overlay is off (?overlay=off)',
  'no-frames': 'No frames drawn during this step',
  'gpu-unavailable': 'GPU timer is not available in this browser',
  'gpu-unreliable': 'GPU timer is unreliable here: the calibration showed it does not grow with the work',
};

export const UPPER_BOUND_HINT = 'Upper bound: frame time minus CPU time, because GPU time is unknown';

export function describeMissing(reason: MissingReason, samples: number, percentile: Percentile): string {
  if (reason === 'too-few-frames') {
    return `Too few frames for ${percentile}: ${samples} of ${MIN_FRAMES[percentile]}`;
  }

  return REASON_TEXT[reason];
}

export function MeasuredValueText({ value, percentile, upperBound = false }: MeasuredValueTextProps) {
  if (value.ms === null) {
    const hint = describeMissing(value.reason ?? 'no-frames', value.samples, percentile);

    return (
      <span className="benchmark-missing" role="img" aria-label={hint} title={hint}>
        {EMPTY_VALUE}
      </span>
    );
  }

  const text = value.ms.toFixed(1);

  if (upperBound) {
    return <span title={UPPER_BOUND_HINT}>≤ {text}</span>;
  }

  return <>{text}</>;
}

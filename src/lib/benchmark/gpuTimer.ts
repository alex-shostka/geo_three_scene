const TIMER_EXTENSION = 'EXT_disjoint_timer_query_webgl2';
const NANOSECONDS_PER_MS = 1_000_000;

export interface TimerQueryExtension {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export interface TimerQueryContext {
  getExtension(name: string): unknown;
  createQuery(): WebGLQuery | null;
  deleteQuery(query: WebGLQuery | null): void;
  beginQuery(target: number, query: WebGLQuery): void;
  endQuery(target: number): void;
  getQueryParameter(query: WebGLQuery, pname: number): unknown;
  getParameter(pname: number): unknown;
  readonly QUERY_RESULT: number;
  readonly QUERY_RESULT_AVAILABLE: number;
}

export interface GpuResult {
  frameId: number;
  gpuMs: number | null;
}

export interface GpuTimer {
  begin: (frameId: number) => void;
  end: () => void;
  poll: () => GpuResult[];
  dispose: () => void;
}

interface TimedQuery {
  frameId: number;
  query: WebGLQuery;
}

function isTimerExtension(value: unknown): value is TimerQueryExtension {
  return typeof value === 'object' && value !== null && 'TIME_ELAPSED_EXT' in value && 'GPU_DISJOINT_EXT' in value;
}

export function createGpuTimer(gl: TimerQueryContext): GpuTimer | null {
  const extension = gl.getExtension(TIMER_EXTENSION);

  if (!isTimerExtension(extension)) {
    return null;
  }

  const pending: TimedQuery[] = [];
  let active: TimedQuery | null = null;

  const drop = (queries: TimedQuery[]): GpuResult[] =>
    queries.map(({ frameId, query }) => {
      gl.deleteQuery(query);

      return { frameId, gpuMs: null };
    });

  return {
    begin: (frameId) => {
      const query = active ? null : gl.createQuery();

      if (!query) {
        return;
      }

      gl.beginQuery(extension.TIME_ELAPSED_EXT, query);
      active = { frameId, query };
    },
    end: () => {
      if (!active) {
        return;
      }

      gl.endQuery(extension.TIME_ELAPSED_EXT);
      pending.push(active);
      active = null;
    },
    poll: () => {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT) === true) {
        return drop(pending.splice(0));
      }

      const results: GpuResult[] = [];

      while (pending[0] && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE) === true) {
        const { frameId, query } = pending[0];
        const nanoseconds = gl.getQueryParameter(query, gl.QUERY_RESULT);

        pending.shift();
        gl.deleteQuery(query);
        results.push({ frameId, gpuMs: typeof nanoseconds === 'number' ? nanoseconds / NANOSECONDS_PER_MS : null });
      }

      return results;
    },
    dispose: () => {
      if (active) {
        gl.endQuery(extension.TIME_ELAPSED_EXT);
        pending.push(active);
        active = null;
      }

      drop(pending.splice(0));
    },
  };
}

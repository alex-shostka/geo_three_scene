import { describe, expect, it } from 'vitest';
import { createGpuTimer, type TimerQueryContext } from './gpuTimer';

const TIME_ELAPSED_EXT = 0x88bf;
const GPU_DISJOINT_EXT = 0x8fbb;
const QUERY_RESULT = 0x8866;
const QUERY_RESULT_AVAILABLE = 0x8867;

interface FakeQuery {
  id: number;
  readyAfterPolls: number;
  nanoseconds: number;
}

function fakeContext({ extension = true, nanoseconds = 2_500_000, readyAfterPolls = 2 } = {}) {
  const queries = new Map<WebGLQuery, FakeQuery>();
  const deleted: number[] = [];
  let nextId = 1;
  let disjoint = false;
  let activeTarget: number | null = null;

  const context: TimerQueryContext = {
    QUERY_RESULT,
    QUERY_RESULT_AVAILABLE,
    getExtension: (name) =>
      extension && name === 'EXT_disjoint_timer_query_webgl2' ? { TIME_ELAPSED_EXT, GPU_DISJOINT_EXT } : null,
    createQuery: () => {
      const query: WebGLQuery = {};

      queries.set(query, { id: nextId++, readyAfterPolls, nanoseconds });

      return query;
    },
    deleteQuery: (query) => {
      const fake = query ? queries.get(query) : undefined;

      if (fake) {
        deleted.push(fake.id);
      }
    },
    beginQuery: (target) => {
      activeTarget = target;
    },
    endQuery: () => {
      activeTarget = null;
    },
    getQueryParameter: (query, pname) => {
      const fake = queries.get(query);

      if (!fake) {
        return null;
      }

      return pname === QUERY_RESULT_AVAILABLE ? fake.readyAfterPolls <= 0 : fake.nanoseconds;
    },
    getParameter: (pname) => {
      if (pname !== GPU_DISJOINT_EXT) {
        return null;
      }

      const value = disjoint;

      disjoint = false;

      return value;
    },
  };

  return {
    context,
    deleted,
    activeTarget: () => activeTarget,
    tick: () => queries.forEach((query) => (query.readyAfterPolls -= 1)),
    setDisjoint: () => {
      disjoint = true;
    },
  };
}

describe('createGpuTimer', () => {
  it('returns null when the browser lacks the timer extension', () => {
    expect(createGpuTimer(fakeContext({ extension: false }).context)).toBeNull();
  });

  it('reports a frame result once the GPU has it, a few polls later', () => {
    const fake = fakeContext();
    const timer = createGpuTimer(fake.context);

    timer?.begin(7);
    expect(fake.activeTarget()).toBe(TIME_ELAPSED_EXT);
    timer?.end();

    expect(timer?.poll()).toEqual([]);
    fake.tick();
    expect(timer?.poll()).toEqual([]);
    fake.tick();
    expect(timer?.poll()).toEqual([{ frameId: 7, gpuMs: 2.5 }]);
    expect(fake.deleted).toEqual([1]);
  });

  it('drops every pending result when the GPU reports a disjoint period', () => {
    const fake = fakeContext();
    const timer = createGpuTimer(fake.context);

    timer?.begin(1);
    timer?.end();
    timer?.begin(2);
    timer?.end();
    fake.setDisjoint();

    expect(timer?.poll()).toEqual([
      { frameId: 1, gpuMs: null },
      { frameId: 2, gpuMs: null },
    ]);
    expect(fake.deleted).toEqual([1, 2]);
  });

  it('ignores a second begin while a query is active', () => {
    const fake = fakeContext({ readyAfterPolls: 0 });
    const timer = createGpuTimer(fake.context);

    timer?.begin(1);
    timer?.begin(2);
    timer?.end();

    expect(timer?.poll()).toEqual([{ frameId: 1, gpuMs: 2.5 }]);
  });

  it('ends the active query and deletes everything on dispose', () => {
    const fake = fakeContext();
    const timer = createGpuTimer(fake.context);

    timer?.begin(1);
    timer?.end();
    timer?.begin(2);
    timer?.dispose();

    expect(fake.activeTarget()).toBeNull();
    expect(fake.deleted).toEqual([1, 2]);
  });
});

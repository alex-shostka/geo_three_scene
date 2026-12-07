import { act, renderHook } from '@testing-library/react';
import type { Viewer } from 'cesium';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeStore } from '../store';
import { setPlayDoom } from '../store/settingsSlice';
import type { TileBounds } from '../types';
import { pickCenterTile } from './pickRenderedTile';
import { useDoomTarget } from './useDoomTarget';

vi.mock('cesium', () => ({ Rectangle: { fromDegrees: vi.fn(() => ({})) } }));
vi.mock('./pickRenderedTile', () => ({ pickCenterTile: vi.fn() }));

const FIRST_TILE: TileBounds = { west: 4.8, east: 4.9, south: 52.3, north: 52.4 };
const SECOND_TILE: TileBounds = { west: 5.0, east: 5.1, south: 52.5, north: 52.6 };

function renderDoomTarget() {
  const store = makeStore();
  const flyTo = vi.fn();
  const viewer: Viewer = Object.assign(Object.create(null), { camera: { flyTo } });
  const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
  const hook = renderHook(() => useDoomTarget(viewer), { wrapper });

  return { store, flyTo, hook };
}

describe('useDoomTarget', () => {
  beforeEach(() => {
    vi.mocked(pickCenterTile).mockReset();
  });

  it('has no target while Doom is off', () => {
    const { flyTo, hook } = renderDoomTarget();

    expect(hook.result.current).toBeNull();
    expect(pickCenterTile).not.toHaveBeenCalled();
    expect(flyTo).not.toHaveBeenCalled();
  });

  it('picks the tile in the centre and flies to it when Doom turns on', () => {
    const { store, flyTo, hook } = renderDoomTarget();

    vi.mocked(pickCenterTile).mockReturnValue(FIRST_TILE);
    act(() => {
      store.dispatch(setPlayDoom(true));
    });

    expect(hook.result.current).toEqual(FIRST_TILE);
    expect(flyTo).toHaveBeenCalledTimes(1);
  });

  it('drops the target when Doom turns off and picks a new one when it turns on again', () => {
    const { store, flyTo, hook } = renderDoomTarget();

    vi.mocked(pickCenterTile).mockReturnValueOnce(FIRST_TILE).mockReturnValueOnce(SECOND_TILE);
    act(() => {
      store.dispatch(setPlayDoom(true));
    });
    act(() => {
      store.dispatch(setPlayDoom(false));
    });

    expect(hook.result.current).toBeNull();

    act(() => {
      store.dispatch(setPlayDoom(true));
    });

    expect(hook.result.current).toEqual(SECOND_TILE);
    expect(flyTo).toHaveBeenCalledTimes(2);
  });
});

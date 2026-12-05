import { describe, expect, it, vi } from 'vitest';
import { hideHoverOutline } from './hideHoverOutline';

describe('hideHoverOutline', () => {
  it('hides a shown outline and requests one frame', () => {
    const outline = { show: true };
    const requestRender = vi.fn();

    hideHoverOutline(outline, requestRender);

    expect(outline.show).toBe(false);
    expect(requestRender).toHaveBeenCalledTimes(1);
  });

  it('requests no frame when the outline is already hidden', () => {
    const outline = { show: false };
    const requestRender = vi.fn();

    hideHoverOutline(outline, requestRender);

    expect(outline.show).toBe(false);
    expect(requestRender).not.toHaveBeenCalled();
  });
});

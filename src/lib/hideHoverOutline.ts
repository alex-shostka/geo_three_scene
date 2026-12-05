type Showable = { show: boolean };

export function hideHoverOutline(outline: Showable, requestRender: () => void): void {
  if (!outline.show) {
    return;
  }

  outline.show = false;
  requestRender();
}

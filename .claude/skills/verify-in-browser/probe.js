(() => {
  const overlay = document.getElementById('three-canvas');
  const overlayCanvas = overlay?.querySelector('canvas');
  const globeCanvas = document.querySelector('.cesium-widget canvas');
  const switches = [...document.querySelectorAll('[role=switch],input[type=checkbox]')].map((input) => [
    input.getAttribute('aria-label') || input.closest('label')?.textContent?.trim(),
    input.checked ?? input.getAttribute('aria-checked'),
  ]);

  return {
    appCrashed: document.querySelector('.af-title')?.textContent ?? null,
    panelErrors: [...document.querySelectorAll('.panel-error-retry')].map(
      (button) => button.closest('section,div')?.textContent?.trim().slice(0, 200) ?? '',
    ),
    globe: globeCanvas ? `${globeCanvas.width}×${globeCanvas.height}` : null,
    overlay: overlay
      ? {
          box: overlay.getBoundingClientRect().toJSON(),
          canvas: overlayCanvas ? `${overlayCanvas.width}×${overlayCanvas.height}` : null,
        }
      : null,
    openPanel: document.querySelector('[aria-expanded=true]')?.id ?? null,
    switches,
  };
})();

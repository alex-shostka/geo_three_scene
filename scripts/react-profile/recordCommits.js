(() => {
  const FUNCTION_DID_RENDER = 1;
  const HOOK_NAME = '__REACT_DEVTOOLS_GLOBAL_HOOK__';
  const commits = [];
  const lastCommitByRoot = new WeakMap();

  function createHook() {
    const renderers = new Map();

    return {
      renderers,
      supportsFiber: true,
      isDisabled: false,
      checkDCE() {},
      inject(renderer) {
        const id = renderers.size + 1;

        renderers.set(id, renderer);

        return id;
      },
      onScheduleFiberRoot() {},
      onCommitFiberUnmount() {},
      onCommitFiberRoot() {},
      onPostCommitFiberRoot() {},
      setStrictMode() {},
    };
  }

  function componentName({ type }) {
    if (typeof type === 'function') {
      return type.displayName || type.name || 'Anonymous';
    }

    if (type && typeof type === 'object') {
      const inner = type.type || type.render;

      return inner ? inner.displayName || inner.name || 'Anonymous' : null;
    }

    return null;
  }

  function childrenOf(fiber) {
    const children = [];

    for (let child = fiber.child; child; child = child.sibling) {
      children.push(child);
    }

    return children;
  }

  function collectRendered(fiber, rendered) {
    const previous = fiber.alternate;
    const childrenVisited = !previous || previous.child !== fiber.child;
    const children = childrenVisited ? childrenOf(fiber) : [];
    const name = componentName(fiber);

    if (name && (!previous || fiber.flags & FUNCTION_DID_RENDER)) {
      const childrenMs = children.reduce((total, child) => total + (child.actualDuration || 0), 0);

      rendered.push({ name, selfMs: (fiber.actualDuration || 0) - childrenMs });
    }

    children.forEach((child) => collectRendered(child, rendered));

    return rendered;
  }

  function recordCommit(hook, rendererId, root) {
    const commit = {
      atMs: performance.now(),
      renderer: hook.renderers.get(rendererId)?.rendererPackageName ?? null,
      renderMs: root.current.actualDuration ?? null,
      layoutEffectsMs: root.effectDuration ?? null,
      passiveEffectsMs: null,
      components: collectRendered(root.current, []),
    };

    lastCommitByRoot.set(root, commit);
    commits.push(commit);
  }

  function recordPassiveEffects(root) {
    const commit = lastCommitByRoot.get(root);

    if (commit) {
      commit.passiveEffectsMs = root.passiveEffectDuration ?? null;
    }
  }

  function download() {
    const measures = performance
      .getEntriesByType('measure')
      .filter((entry) => /^Run \d+ · step \d+/.test(entry.name))
      .map((entry) => ({
        name: entry.name,
        startMs: entry.startTime,
        durationMs: entry.duration,
        tooltip: entry.detail?.devtools?.tooltipText ?? null,
      }));
    const date = new Date().toISOString();
    const recording = {
      date,
      url: window.location.href,
      userAgent: navigator.userAgent,
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
      measures,
      commits,
    };
    const link = document.createElement('a');

    link.href = URL.createObjectURL(new Blob([JSON.stringify(recording)], { type: 'application/json' }));
    link.download = `react-commits-${date.slice(0, 19).replace(/:/g, '-')}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  window[HOOK_NAME] ??= createHook();

  const hook = window[HOOK_NAME];
  const { onCommitFiberRoot, onPostCommitFiberRoot } = hook;

  hook.onCommitFiberRoot = function (rendererId, root, ...rest) {
    recordCommit(hook, rendererId, root);

    return onCommitFiberRoot?.call(this, rendererId, root, ...rest);
  };

  hook.onPostCommitFiberRoot = function (rendererId, root, ...rest) {
    recordPassiveEffects(root);

    return onPostCommitFiberRoot?.call(this, rendererId, root, ...rest);
  };

  window.reactCommits = {
    commits,
    clear() {
      commits.length = 0;
    },
    download,
  };
})();

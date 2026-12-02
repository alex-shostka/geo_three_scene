import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  Math as CesiumMath,
  Color,
  ConstantProperty,
  ImageryLayer,
  PolylineGraphics,
  Rectangle,
  TileCoordinatesImageryProvider,
  Viewer,
  type TileProviderError,
} from 'cesium';
import { useEffect, useRef } from 'react';
import { ACTIVE_TILE, ACTIVE_TILES_SETTLE_MS, ERROR_TILE } from '../constants';
import { readMaximumScreenSpaceError, readRenderMode, readRenderScale } from '../lib/benchmark/benchmarkConfig';
import { containsPoint } from '../lib/containsPoint';
import { formatMetadataValue } from '../lib/formatMetadataValue';
import { formatTileError } from '../lib/formatTileError';
import { onQueueSettled } from '../lib/onQueueSettled';
import { computeFocusBounds, levelColor, rectRadiansToDegrees } from '../lib/tileGeometry';
import { errorTileKey, tileKey } from '../lib/tileKey';
import { buildTileUrl } from '../lib/tileUrl';
import { useAppDispatch, useAppSelector, useAppStore } from '../store/hooks';
import { selectGlbMetadata, selectGlbTiles, selectTileGridOnGlobe } from '../store/settingsSlice';
import { addErrorTile, replaceActiveTiles, selectHoveredRecord, setFocusBounds } from '../store/tilesSlice';
import { openTileCard } from '../store/uiSlice';
import type { ActiveTileRecord, TileCardSection } from '../types';
import { AMSTERDAM, createLocalTilesProvider, HOME_HEIGHT } from './cesiumConfig';
import { getRenderedTiles, pickRenderedTile } from './pickRenderedTile';
import { useDoomTile } from './useDoomTile';
import { useGlbTiles, type GlbEntry } from './useGlbTiles';
import { setViewer } from './viewerStore';

const NO_GLB_MESSAGE = 'No GLB loaded for this point';
const RENDER_ON_DEMAND = readRenderMode(window.location.search) === 'demand';

export function CesiumGlobe() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const tileGridLayerRef = useRef<ImageryLayer | null>(null);

  const store = useAppStore();
  const tileGridOnGlobe = useAppSelector(selectTileGridOnGlobe);
  const glbTiles = useAppSelector(selectGlbTiles);

  const hoveredRecord = useAppSelector(selectHoveredRecord);

  const dispatch = useAppDispatch();

  const localTilesRef = useRef(createLocalTilesProvider());
  const localTiles = localTilesRef.current;
  const { loadedGlbsRef, loadGlbForViewport } = useGlbTiles(localTiles);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const viewer = new Viewer(containerRef.current, {
      timeline: false,
      animation: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      creditContainer: document.createElement('div'),
      baseLayer: new ImageryLayer(localTiles),
      requestRenderMode: RENDER_ON_DEMAND,
      maximumRenderTimeChange: Infinity,
    });

    viewer.scene.globe.maximumScreenSpaceError = readMaximumScreenSpaceError(window.location.search);
    viewer.resolutionScale = readRenderScale(window.location.search);

    const glbHoverPolyline = new PolylineGraphics({
      positions: [],
      width: 4,
      material: Color.CYAN.withAlpha(0.9),
      clampToGround: true,
    });
    const glbHoverOutline = viewer.entities.add({ show: false });
    let lastHoveredCesiumTileKey: string | null = null;
    const handleGlbHoverMove = (event: MouseEvent) => {
      if (!selectGlbMetadata(store.getState())) {
        if (glbHoverOutline.show) {
          glbHoverOutline.show = false;
          lastHoveredCesiumTileKey = null;
          viewer.scene.requestRender();
        }

        return;
      }

      const hit = pickRenderedTile(viewer, event.offsetX, event.offsetY);

      if (!hit) {
        if (glbHoverOutline.show) {
          glbHoverOutline.show = false;
          lastHoveredCesiumTileKey = null;
          viewer.scene.requestRender();
        }

        return;
      }

      const key = tileKey(hit.level, hit.x, hit.y);

      if (key === lastHoveredCesiumTileKey) {
        return;
      }

      lastHoveredCesiumTileKey = key;

      const r = hit.rectangle;

      glbHoverPolyline.positions = new ConstantProperty(
        Cartesian3.fromRadiansArray([
          r.west,
          r.south,
          r.east,
          r.south,
          r.east,
          r.north,
          r.west,
          r.north,
          r.west,
          r.south,
        ]),
      );
      glbHoverOutline.show = true;
      viewer.scene.requestRender();
    };
    const handleGlbHoverLeave = () => {
      glbHoverOutline.show = false;
      lastHoveredCesiumTileKey = null;
      viewer.scene.requestRender();
    };
    const handleClick = (event: MouseEvent) => {
      if (!selectGlbMetadata(store.getState())) {
        return;
      }

      const carto = viewer.camera.pickEllipsoid(
        new Cartesian2(event.offsetX, event.offsetY),
        viewer.scene.globe.ellipsoid,
      );

      if (!carto) {
        return;
      }

      const cartographic = Cartographic.fromCartesian(carto);
      const lon = CesiumMath.toDegrees(cartographic.longitude);
      const lat = CesiumMath.toDegrees(cartographic.latitude);

      const hit = pickRenderedTile(viewer, event.offsetX, event.offsetY);

      if (!hit) {
        return;
      }

      const title = `${hit.level} / ${hit.x} / ${hit.y}`;

      const matchingGlbs: GlbEntry[] = [];

      loadedGlbsRef.current.forEach((entry) => {
        if (!entry) {
          return;
        }

        if (containsPoint(entry.info, lon, lat)) {
          matchingGlbs.push(entry);
        }
      });

      if (!matchingGlbs.length) {
        dispatch(openTileCard({ title, sections: [], message: NO_GLB_MESSAGE }));

        return;
      }

      const best = matchingGlbs.reduce((a, b) =>
        Math.abs(a.info.z - hit.level) <= Math.abs(b.info.z - hit.level) ? a : b,
      );

      const sections: TileCardSection[] = [
        {
          key: 'info',
          rows: [
            ['url', best.info.url],
            ['west', String(best.info.west)],
            ['east', String(best.info.east)],
            ['south', String(best.info.south)],
            ['north', String(best.info.north)],
          ],
        },
      ];

      if (best.metadata) {
        sections.push({
          key: 'metadata',
          rows: Object.entries(best.metadata).map(([k, v]) => [k, formatMetadataValue(k, v)]),
        });
      } else {
        best.userData.forEach(({ name, userData }) => {
          sections.push({
            key: `mesh:${name}`,
            rows: Object.entries(userData).map(([k, v]) => [k, formatMetadataValue(k, v)]),
          });
        });
      }

      dispatch(openTileCard({ title, sections }));
    };

    const refreshActiveTiles = () => {
      const renderedTiles = getRenderedTiles(viewer);

      if (!renderedTiles.length) {
        return;
      }

      const records: ActiveTileRecord[] = renderedTiles.map((tile) => {
        const { west, east, south, north } = rectRadiansToDegrees(tile.rectangle);

        return {
          type: ACTIVE_TILE,
          key: tileKey(tile.level, tile.x, tile.y),
          level: tile.level,
          x: tile.x,
          y: tile.y,
          west,
          east,
          south,
          north,
          baseColor: levelColor(tile.level),
        };
      });

      dispatch(replaceActiveTiles(records));
      dispatch(setFocusBounds(computeFocusBounds(renderedTiles)));

      if (selectGlbTiles(store.getState())) {
        loadGlbForViewport(viewer);
      }
    };

    glbHoverOutline.polyline = glbHoverPolyline;
    viewerRef.current = viewer;
    window.geoThreeScene = { cesiumViewer: viewer };

    viewer.camera.setView({
      destination: Cartesian3.fromDegrees(AMSTERDAM.lon, AMSTERDAM.lat, HOME_HEIGHT),
    });

    setViewer(viewer);

    localTiles.errorEvent.addEventListener((err: TileProviderError) => {
      if (err.x == null || err.y == null || err.level == null) {
        return;
      }

      err.retry = false;

      const key = errorTileKey(err.level, err.x, err.y);
      const rect = localTiles.tilingScheme.tileXYToRectangle(err.x, err.y, err.level);
      const { west, east, south, north } = rectRadiansToDegrees(rect);
      const tileUrl = buildTileUrl(localTiles.url, err.level, err.x, err.y);
      const errorMsg = formatTileError(err.error);

      dispatch(
        addErrorTile({
          type: ERROR_TILE,
          key,
          level: err.level,
          x: err.x,
          y: err.y,
          west,
          east,
          south,
          north,
          tileUrl,
          errorMsg,
        }),
      );
    });

    const activeTilesRefresh = onQueueSettled(refreshActiveTiles, ACTIVE_TILES_SETTLE_MS);
    const removeTileLoadProgressListener = viewer.scene.globe.tileLoadProgressEvent.addEventListener(
      activeTilesRefresh.listener,
    );

    viewer.canvas.addEventListener('mousemove', handleGlbHoverMove);
    viewer.canvas.addEventListener('mouseleave', handleGlbHoverLeave);
    viewer.canvas.addEventListener('click', handleClick);

    return () => {
      activeTilesRefresh.cancel();
      removeTileLoadProgressListener();

      viewer.canvas.removeEventListener('mousemove', handleGlbHoverMove);
      viewer.canvas.removeEventListener('mouseleave', handleGlbHoverLeave);
      viewer.canvas.removeEventListener('click', handleClick);
      setViewer(null);
      viewer.destroy();
      viewerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;

    if (!viewer) {
      return;
    }

    if (tileGridOnGlobe) {
      if (!tileGridLayerRef.current) {
        tileGridLayerRef.current = viewer.imageryLayers.addImageryProvider(
          new TileCoordinatesImageryProvider({ color: Color.WHITE }),
        );
      }

      tileGridLayerRef.current.show = true;
    } else if (tileGridLayerRef.current) {
      tileGridLayerRef.current.show = false;
    }

    viewer.scene.requestRender();
  }, [tileGridOnGlobe]);

  useEffect(() => {
    const viewer = viewerRef.current;

    if (glbTiles && viewer) {
      loadGlbForViewport(viewer);
    }
  }, [glbTiles, loadGlbForViewport]);

  useEffect(() => {
    const viewer = viewerRef.current;

    if (!viewer || !hoveredRecord) {
      return;
    }

    const hoverEntity = viewer.entities.add({
      rectangle: {
        coordinates: Rectangle.fromDegrees(
          hoveredRecord.west,
          hoveredRecord.south,
          hoveredRecord.east,
          hoveredRecord.north,
        ),
        material: Color.YELLOW.withAlpha(0.3),
        outline: true,
        outlineColor: Color.YELLOW,
        outlineWidth: 2,
        height: 0,
      },
    });

    viewer.scene.requestRender();

    return () => {
      if (!viewer.isDestroyed()) {
        viewer.entities.remove(hoverEntity);
        viewer.scene.requestRender();
      }
    };
  }, [hoveredRecord]);

  useDoomTile();

  return <div id="cesium-container" ref={containerRef} />;
}

// SwiftOS Ambient Corner Map — Ultra-Lightweight, 100% Offline-Capable Tesla v12 Corner Map
// Zero WebGL, zero external libraries, zero backdrop-filter -> 60 FPS untouched on Celero 5G Tab!
import { state } from './state.js';

export const MAP_CACHE_NAME = 'swiftos-map-tiles-v2';
const TILE_HOST = 'https://services.arcgisonline.com/arcgis/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile';
const TILE_SIZE = 256;

// Default center: Guatemala Metro (Villa Nueva / San Cristóbal / Mixco / Ciudad de Guatemala)
const DEFAULT_LAT = 14.580;
const DEFAULT_LON = -90.575;

function latLonToTileFloat(lat, lon, zoom) {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function tileUrl(z, x, y) {
  const n = Math.pow(2, z);
  const wx = ((x % n) + n) % n;
  if (y < 0 || y >= n) return null;
  // Esri ArcGIS tile schema uses {z}/{y}/{x}
  return `${TILE_HOST}/${z}/${y}/${wx}`;
}

function lerpAngleDeg(current, target, alpha) {
  let diff = ((target - current + 540) % 360) - 180;
  return (current + diff * alpha + 360) % 360;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

function headingToCardinal(deg) {
  const norm = ((deg % 360) + 360) % 360;
  return CARDINALS[Math.round(norm / 45) % 8];
}

export class AmbientMapController {
  constructor(wrapEl, canvasEl, controlsEl, compassNeedleEl, compassDirEl) {
    this.wrapEl = wrapEl;
    this.canvas = canvasEl;
    this.controlsEl = controlsEl;
    this.compassNeedleEl = compassNeedleEl;
    this.compassDirEl = compassDirEl;
    this.ctx = canvasEl ? canvasEl.getContext('2d', { alpha: false }) : null;

    this.tileMem = new Map(); // url -> { status: 'loading'|'ok'|'err', img }
    this.maxMemTiles = 160;

    // Smoothly interpolated map camera state
    this.dispLat = state.settings.lastLat ?? DEFAULT_LAT;
    this.dispLon = state.settings.lastLon ?? DEFAULT_LON;
    this.dispHeading = 0;

    // Clean fading blue breadcrumb trail behind the arrow (zero FPS impact!)
    this.trail = [];
    this.lastTrailLat = null;
    this.lastTrailLon = null;

    this.needsRedraw = true;
    this.lastDrawTime = 0;
    this.downloading = false;
    this.lastCardinal = '';

    // Arrow focal pivot inside the corner/split canvas
    this.pivotXFrac = 0.72;
    this.pivotYFrac = 0.44;

    if (this.canvas && this.ctx) {
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }
  }

  resize() {
    if (!this.canvas || !this.wrapEl) return;
    const rect = this.wrapEl.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 420));
    const h = Math.max(220, Math.round(rect.height || 360));
    // Full native sharpness up to 2x DPR on the lightweight 2D map canvas (zero impact on 3D WebGL FPS!)
    const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.cssW = w;
    this.cssH = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.needsRedraw = true;
  }

  isVisible() {
    return !!(
      this.wrapEl &&
      state.settings.showAmbientMap &&
      state.ui.panelCollapsed
    );
  }

  syncVisibility() {
    if (!this.wrapEl) return;
    const show = this.isVisible();
    this.wrapEl.classList.toggle('visible', show);
    if (this.controlsEl) {
      this.controlsEl.classList.toggle('visible', show);
    }
    // In driving 1/3 right split, place blue arrow slightly lower-center so lots of road ahead is visible!
    this.pivotXFrac = state.live.driving ? 0.60 : 0.72;
    this.pivotYFrac = state.live.driving ? 0.56 : 0.44;
    if (show) {
      requestAnimationFrame(() => this.resize());
      this.needsRedraw = true;
      this.updateCompassUI();
    }
  }

  setZoomLevel(nextLevel) {
    const clamped = Math.max(0, Math.min(2, nextLevel));
    state.settings.mapZoomLevel = clamped;
    this.needsRedraw = true;
    return clamped;
  }

  updateCompassUI() {
    if (this.compassNeedleEl) {
      // Needle points toward true North as the heading-up map rotates!
      this.compassNeedleEl.style.transform = `rotate(${(-this.dispHeading).toFixed(1)}deg)`;
    }
    if (this.compassDirEl) {
      const card = headingToCardinal(this.dispHeading);
      if (card !== this.lastCardinal) {
        this.compassDirEl.textContent = card;
        this.lastCardinal = card;
      }
    }
  }

  onLocationUpdate() {
    const lat = state.live.lat;
    const lon = state.live.lon;
    if (lat !== null && lon !== null && !Number.isNaN(lat) && !Number.isNaN(lon)) {
      // Snap cleanly & reset trail on large jumps (> ~220m, e.g. switching DEMO on/off)
      if (Math.abs(lat - this.dispLat) > 0.002 || Math.abs(lon - this.dispLon) > 0.002) {
        this.dispLat = lat;
        this.dispLon = lon;
        this.trail = [];
        this.lastTrailLat = lat;
        this.lastTrailLon = lon;
      }

      // Append smoothly to blue breadcrumb trail behind the arrow while actually moving
      if (state.live.driving || state.live.simulating) {
        const stepDeg = this.lastTrailLat === null ? 0 : Math.hypot(lat - this.lastTrailLat, lon - this.lastTrailLon);
        if (this.lastTrailLat === null) {
          this.lastTrailLat = lat;
          this.lastTrailLon = lon;
        } else if (stepDeg > 0.00012 && stepDeg < 0.002) {
          this.trail.push({ lat, lon });
          if (this.trail.length > 26) this.trail.shift();
          this.lastTrailLat = lat;
          this.lastTrailLon = lon;
        }
      }
      this.needsRedraw = true;
    }
  }

  getTile(z, tx, ty) {
    const url = tileUrl(z, tx, ty);
    if (!url) return null;

    const existing = this.tileMem.get(url);
    if (existing) return existing;

    // Evict oldest tiles if memory cache grows
    if (this.tileMem.size >= this.maxMemTiles) {
      const firstKey = this.tileMem.keys().next().value;
      this.tileMem.delete(firstKey);
    }

    const entry = { status: 'loading', img: new Image() };
    entry.img.crossOrigin = 'anonymous';
    this.tileMem.set(url, entry);

    // Load from Cache API first (instant 100% offline!) -> network fallback if online
    this.loadTileImage(url, entry);
    return entry;
  }

  async loadTileImage(url, entry) {
    try {
      let blob = null;
      if ('caches' in window) {
        const cache = await caches.open(MAP_CACHE_NAME);
        const cachedResp = await cache.match(url);
        if (cachedResp && cachedResp.ok) {
          blob = await cachedResp.blob();
        }
      }

      if (blob) {
        const objUrl = URL.createObjectURL(blob);
        entry.img.onload = () => {
          URL.revokeObjectURL(objUrl);
          entry.status = 'ok';
          this.needsRedraw = true;
        };
        entry.img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          entry.status = 'err';
        };
        entry.img.src = objUrl;
        return;
      }

      // Not cached yet: only attempt fetch when online (never hangs offline!)
      if (!navigator.onLine) {
        entry.status = 'err';
        return;
      }

      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) {
        entry.status = 'err';
        return;
      }
      const cloneForCache = resp.clone();
      const fetchedBlob = await resp.blob();

      if ('caches' in window) {
        caches.open(MAP_CACHE_NAME).then((c) => c.put(url, cloneForCache)).catch(() => {});
      }

      const objUrl = URL.createObjectURL(fetchedBlob);
      entry.img.onload = () => {
        URL.revokeObjectURL(objUrl);
        entry.status = 'ok';
        this.needsRedraw = true;
      };
      entry.img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        entry.status = 'err';
      };
      entry.img.src = objUrl;
    } catch {
      entry.status = 'err';
    }
  }

  loop(now) {
    requestAnimationFrame(this.loop);

    // Zero CPU/GPU cost when hidden or side panel is open!
    if (!this.isVisible()) return;

    // Throttle to ~20 FPS max — buttery smooth for a subtle corner map, zero impact on 3D Swift!
    if (now - this.lastDrawTime < 48) return;

    const targetLat = state.live.lat ?? state.settings.lastLat ?? DEFAULT_LAT;
    const targetLon = state.live.lon ?? state.settings.lastLon ?? DEFAULT_LON;
    const targetHeading = state.live.headingDeg ?? this.dispHeading;

    const dLat = targetLat - this.dispLat;
    const dLon = targetLon - this.dispLon;
    const movingVisually = Math.abs(dLat) > 1e-6 || Math.abs(dLon) > 1e-6;
    const angleDiff = Math.abs(((targetHeading - this.dispHeading + 540) % 360) - 180);
    const rotatingVisually = angleDiff > 0.25;

    if (!this.needsRedraw && !movingVisually && !rotatingVisually) return;

    this.dispLat += dLat * 0.22;
    this.dispLon += dLon * 0.22;
    this.dispHeading = lerpAngleDeg(this.dispHeading, targetHeading, 0.14);

    this.draw();
    this.updateCompassUI();
    this.lastDrawTime = now;
    this.needsRedraw = movingVisually || rotatingVisually;
  }

  draw() {
    const ctx = this.ctx;
    const W = this.cssW || 420;
    const H = this.cssH || 360;
    const pivotX = W * this.pivotXFrac;
    const pivotY = H * this.pivotYFrac;

    // True HiDPI / Retina Tile Supersampling (like Google/Apple Maps!):
    // Each 256px Esri tile is packed into 140 CSS px (~1:1 physical pixels on 2x FHD+ tablets!)
    // - Level 0 (Lejos):  Zoom 15 tiles at 140px -> Zoom 14 visual scale at 2x Retina sharpness!
    // - Level 1 (Normal): Zoom 16 tiles at 140px -> Zoom 15 visual scale at 2x Retina sharpness!
    // - Level 2 (Cerca):  Zoom 16 tiles at 220px -> Close city view, still sharper than 256px!
    const zoomLevel = state.settings.mapZoomLevel ?? 1;
    const zoom = zoomLevel === 0 ? 15 : 16;
    const drawTilePx = zoomLevel === 2 ? 220 : 140;

    // Clean dark cockpit background matching #15171d
    ctx.fillStyle = '#12141a';
    ctx.fillRect(0, 0, W, H);

    const centerTile = latLonToTileFloat(this.dispLat, this.dispLon, zoom);
    const cxTile = Math.floor(centerTile.x);
    const cyTile = Math.floor(centerTile.y);
    const fracX = (centerTile.x - cxTile) * drawTilePx;
    const fracY = (centerTile.y - cyTile) * drawTilePx;

    ctx.save();
    ctx.translate(pivotX, pivotY);
    // Rotate map heading-up (so the road ahead flows downward toward the blue arrow!)
    ctx.rotate((-this.dispHeading * Math.PI) / 180);

    // Draw subtle dark radar grid as fallback under tiles (looks sleek even outside downloaded zones!)
    this.drawSubtleFallbackGrid(ctx, fracX, fracY);

    // Draw high-density Retina dark street tiles around current position
    const maxReach = Math.hypot(Math.max(pivotX, W - pivotX), Math.max(pivotY, H - pivotY));
    const radius = Math.min(6, Math.ceil(maxReach / drawTilePx) + 1);
    const cullRadius = maxReach + drawTilePx * 0.9;

    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const tx = cxTile + dx;
        const ty = cyTile + dy;
        const drawX = dx * drawTilePx - fracX;
        const drawY = dy * drawTilePx - fracY;

        if (Math.hypot(drawX + drawTilePx * 0.5, drawY + drawTilePx * 0.5) > cullRadius) {
          continue;
        }

        const primaryTile = this.getTile(zoom, tx, ty);
        if (primaryTile && primaryTile.status === 'ok') {
          ctx.drawImage(primaryTile.img, drawX, drawY, drawTilePx + 0.5, drawTilePx + 0.5);
        } else if (zoom > 14) {
          // Seamless offline parent-tile fallback (z16 -> z15 -> z14)
          const parentZ = zoom - 1;
          const ptx = Math.floor(tx / 2);
          const pty = Math.floor(ty / 2);
          const parentTile = this.getTile(parentZ, ptx, pty);
          if (parentTile && parentTile.status === 'ok') {
            const subX = (tx - ptx * 2) * (TILE_SIZE / 2);
            const subY = (ty - pty * 2) * (TILE_SIZE / 2);
            ctx.drawImage(
              parentTile.img,
              subX,
              subY,
              TILE_SIZE / 2,
              TILE_SIZE / 2,
              drawX,
              drawY,
              drawTilePx + 0.5,
              drawTilePx + 0.5
            );
          } else if (zoom === 16) {
            const gpTx = Math.floor(tx / 4);
            const gpTy = Math.floor(ty / 4);
            const gpTile = this.getTile(14, gpTx, gpTy);
            if (gpTile && gpTile.status === 'ok') {
              const subX = (tx - gpTx * 4) * (TILE_SIZE / 4);
              const subY = (ty - gpTy * 4) * (TILE_SIZE / 4);
              ctx.drawImage(
                gpTile.img,
                subX,
                subY,
                TILE_SIZE / 4,
                TILE_SIZE / 4,
                drawX,
                drawY,
                drawTilePx + 0.5,
                drawTilePx + 0.5
              );
            }
          }
        }
      }
    }

    // Draw soft fading blue trail behind the arrow (aligned to exact Retina tile scale!)
    if (this.trail.length >= 2) {
      const pts = [];
      for (let i = 0; i < this.trail.length; i++) {
        const pt = latLonToTileFloat(this.trail[i].lat, this.trail[i].lon, zoom);
        pts.push({
          x: (pt.x - centerTile.x) * drawTilePx,
          y: (pt.y - centerTile.y) * drawTilePx
        });
      }
      pts.push({ x: 0, y: 0 });

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const t = i / (pts.length - 1); // 0 at tail -> 1 at arrow
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.strokeStyle = `rgba(59, 130, 246, ${(0.08 + t * 0.62).toFixed(2)})`;
        ctx.lineWidth = 2.0 + t * 2.2;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawSubtleFallbackGrid(ctx, fracX, fracY) {
    const step = 64;
    const ox = -(fracX % step);
    const oy = -(fracY % step);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.065)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ox - 448; x <= 448; x += step) {
      ctx.moveTo(x, -448);
      ctx.lineTo(x, 448);
    }
    for (let y = oy - 448; y <= 448; y += step) {
      ctx.moveTo(-448, y);
      ctx.lineTo(448, y);
    }
    ctx.stroke();
  }

  // Count tiles currently stored offline in Cache API
  async getCachedTileCount() {
    if (!('caches' in window)) return 0;
    try {
      const cache = await caches.open(MAP_CACHE_NAME);
      const keys = await cache.keys();
      return keys.length;
    } catch {
      return 0;
    }
  }

  // Download Guatemala Metro / current area (~26x26 km at z14 + ~18x18 km at z15 = ~2 MB total!) for 100% offline use
  async downloadOfflineZone(onProgress) {
    if (this.downloading) return { ok: false, reason: 'busy' };
    if (!navigator.onLine) return { ok: false, reason: 'offline' };
    if (!('caches' in window)) return { ok: false, reason: 'unsupported' };

    this.downloading = true;
    const lat = state.live.lat ?? state.settings.lastLat ?? DEFAULT_LAT;
    const lon = state.live.lon ?? state.settings.lastLon ?? DEFAULT_LON;

    const urls = [];
    // Zoom 14 blanket (11x11 = 121 tiles, ~26 km x 26 km)
    const c14 = latLonToTileFloat(lat, lon, 14);
    const x14 = Math.floor(c14.x);
    const y14 = Math.floor(c14.y);
    for (let dx = -5; dx <= 5; dx++) {
      for (let dy = -5; dy <= 5; dy++) {
        const u = tileUrl(14, x14 + dx, y14 + dy);
        if (u) urls.push(u);
      }
    }

    // Zoom 15 detailed street grid (15x15 = 225 tiles, ~18 km x 18 km)
    const c15 = latLonToTileFloat(lat, lon, 15);
    const x15 = Math.floor(c15.x);
    const y15 = Math.floor(c15.y);
    for (let dx = -7; dx <= 7; dx++) {
      for (let dy = -7; dy <= 7; dy++) {
        const u = tileUrl(15, x15 + dx, y15 + dy);
        if (u) urls.push(u);
      }
    }

    // Zoom 16 ultra-crisp Retina core (19x19 = 361 tiles, ~11 km x 11 km -> Villa Nueva / San Cristóbal / Periférico!)
    const c16 = latLonToTileFloat(lat, lon, 16);
    const x16 = Math.floor(c16.x);
    const y16 = Math.floor(c16.y);
    for (let dx = -9; dx <= 9; dx++) {
      for (let dy = -9; dy <= 9; dy++) {
        const u = tileUrl(16, x16 + dx, y16 + dy);
        if (u) urls.push(u);
      }
    }

    let done = 0;
    let saved = 0;
    const total = urls.length;

    try {
      const cache = await caches.open(MAP_CACHE_NAME);
      const BATCH = 8;

      for (let i = 0; i < urls.length; i += BATCH) {
        const slice = urls.slice(i, i + BATCH);
        await Promise.all(
          slice.map(async (u) => {
            try {
              const hit = await cache.match(u);
              if (hit && hit.ok) {
                saved++;
              } else {
                const resp = await fetch(u, { mode: 'cors' });
                if (resp && resp.ok) {
                  await cache.put(u, resp);
                  saved++;
                }
              }
            } catch {
              // ignore individual transient errors
            } finally {
              done++;
            }
          })
        );
        if (onProgress) onProgress(done, total);
      }

      // Clear failed memory entries so newly cached tiles draw immediately
      for (const [k, v] of this.tileMem.entries()) {
        if (v.status === 'err') this.tileMem.delete(k);
      }
      this.needsRedraw = true;
      return { ok: true, saved, total };
    } finally {
      this.downloading = false;
    }
  }
}

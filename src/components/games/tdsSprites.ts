import type { TdsTowerId } from '../../types/game';
import { TDS_TOWER_DEFS } from './tdsConfig';

export interface TdsProcessedSprite {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  width: number;
  height: number;
  anchorX: number; // Normalized [0..1] horizontal standing center (feet midpoint)
  relScale: number; // Relative height vs Col 0 idle frame to keep character scale steady
}

export interface TdsTowerSpritePair {
  base: TdsProcessedSprite;
  hero: TdsProcessedSprite;
  baseFrames: [TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite];
  heroFrames: [TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite];
}

export type TdsSpriteRegistry = Record<TdsTowerId, TdsTowerSpritePair>;

export type TdsMonsterVisualKey =
  | 'normal'
  | 'fast'
  | 'hidden'
  | 'armored'
  | 'midboss'
  | 'finalboss';

export interface TdsMonsterAnimSet {
  walk: [
    TdsProcessedSprite,
    TdsProcessedSprite,
    TdsProcessedSprite,
    TdsProcessedSprite,
    TdsProcessedSprite,
  ];
  death: [TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite];
  walkRefH: number; // Standing Col 0 pixel height so death collapse frames stay at exact pixel scale
}

export type TdsMonsterRegistry = Record<TdsMonsterVisualKey, TdsMonsterAnimSet>;

export interface TdsPortalSprites {
  portal: TdsProcessedSprite;
  castle: TdsProcessedSprite;
}

let cachedRegistry: TdsSpriteRegistry | null = null;
let loadingPromise: Promise<TdsSpriteRegistry> | null = null;

let cachedMonsters: TdsMonsterRegistry | null = null;
let loadingMonstersPromise: Promise<TdsMonsterRegistry> | null = null;

let cachedPortals: TdsPortalSprites | null = null;
let loadingPortalsPromise: Promise<TdsPortalSprites> | null = null;

function createFallbackSprite(color: string, isHero = false): TdsProcessedSprite {
  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(10, 8, 28, 34);
    ctx.fillStyle = color;
    ctx.fillRect(13, 11, 22, 28);
    if (isHero) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(16, 6, 16, 5);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(17, 18, 4, 4);
    ctx.fillRect(27, 18, 4, 4);
  }
  let dataUrl = '';
  try {
    dataUrl = c.toDataURL('image/png');
  } catch {
    dataUrl = '';
  }
  return { canvas: c, dataUrl, width: 48, height: 48, anchorX: 0.5, relScale: 1 };
}

function createMonsterFallbackSet(color: string): TdsMonsterAnimSet {
  const fb = createFallbackSprite(color, false);
  return {
    walk: [fb, fb, fb, fb, fb],
    death: [fb, fb, fb, fb],
    walkRefH: fb.height,
  };
}

function getAlternateExtSrc(src: string): string | null {
  if (/\.webp$/i.test(src)) return src.replace(/\.webp$/i, '.png');
  if (/\.png$/i.test(src)) return src.replace(/\.png$/i, '.webp');
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let triedFallback = false;
    const img = new Image();
    img.onload = () => {
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      if (!triedFallback) {
        const alt = getAlternateExtSrc(src);
        if (alt) {
          triedFallback = true;
          img.src = alt;
          return;
        }
      }
      resolve(null);
    };
    img.src = src;
  });
}

function isNearWhiteBg(
  r: number,
  g: number,
  b: number,
  a: number,
  threshold: number
): boolean {
  if (a < 20) return true;
  return r > threshold && g > threshold && b > threshold;
}

/**
 * Find clean horizontal or vertical whitespace split coordinates around expected uniform grid lines.
 * Prevents row/column clipping when characters extend slightly past uniform grid boundaries
 * (e.g. Ostrich / Hawkeye Ostrich crest & Thor Gibeom hammer).
 */
function findGridGapSplits(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  axis: 'y' | 'x',
  rangeStart: number,
  rangeEnd: number,
  numParts: number,
  bgThreshold: number,
  perpStart = 0,
  perpEnd?: number
): number[] {
  const totalSpan = rangeEnd - rangeStart;
  const partSpan = totalSpan / numParts;
  const maxPerp = axis === 'y' ? perpEnd ?? imgW : perpEnd ?? imgH;
  const minPerp = Math.max(0, perpStart);
  const searchHalf = Math.max(8, Math.round(partSpan * 0.28));

  const splits: number[] = [rangeStart];

  for (let i = 1; i < numParts; i++) {
    const expected = Math.round(rangeStart + partSpan * i);
    const lo = Math.max(splits[splits.length - 1] + 12, expected - searchHalf);
    const hi = Math.min(rangeEnd - 12, expected + searchHalf);

    let minInk = Number.POSITIVE_INFINITY;
    const inkCounts: number[] = [];

    for (let pos = lo; pos <= hi; pos++) {
      let ink = 0;
      if (axis === 'y') {
        const rowOff = pos * imgW;
        for (let x = minPerp; x < maxPerp; x++) {
          const p = (rowOff + x) * 4;
          if (!isNearWhiteBg(data[p], data[p + 1], data[p + 2], data[p + 3], bgThreshold)) {
            ink++;
          }
        }
      } else {
        for (let y = minPerp; y < maxPerp; y++) {
          const p = (y * imgW + pos) * 4;
          if (!isNearWhiteBg(data[p], data[p + 1], data[p + 2], data[p + 3], bgThreshold)) {
            ink++;
          }
        }
      }
      inkCounts.push(ink);
      if (ink < minInk) minInk = ink;
    }

    // Collect positions at minimum ink (or <= 1 pixel if zero) and pick the run closest to expected
    const tolerance = minInk <= 1 ? 1 : minInk;
    let bestPos = expected;
    let bestScore = Number.POSITIVE_INFINITY;
    let runStart = -1;

    for (let idx = 0; idx <= inkCounts.length; idx++) {
      const isGap = idx < inkCounts.length && inkCounts[idx] <= tolerance;
      if (isGap && runStart < 0) {
        runStart = lo + idx;
      } else if (!isGap && runStart >= 0) {
        const runEnd = lo + idx - 1;
        const mid = Math.round((runStart + runEnd) / 2);
        const dist = Math.abs(mid - expected) - (runEnd - runStart) * 0.15;
        if (dist < bestScore) {
          bestScore = dist;
          bestPos = mid;
        }
        runStart = -1;
      }
    }

    splits.push(bestPos);
  }

  splits.push(rangeEnd);
  return splits;
}

/**
 * Border-seeded 4-directional BFS Flood-Fill + connected-component stray-blob cleanup:
 * - Seeds ONLY from outer perimeter pixels (x=0, x=w-1, y=0, y=h-1) where R,G,B > bgThreshold
 * - Preserves all enclosed white pixels (eyes, teeth, star shields, smoke, highlights)
 * - Discards tiny disconnected pixel blobs (< 25px) near top/bottom cell borders
 * - Trims tightly (width >= 1 && height >= 1) and computes feet-center anchorX
 */
function processCellCanvas(
  srcCanvas: HTMLCanvasElement,
  x0: number,
  y0: number,
  w: number,
  h: number,
  maxOut: number,
  includeDataUrl: boolean,
  fallbackColor: string,
  options?: {
    bgThreshold?: number;
    refTrimH?: number;
    clampRelScale?: boolean;
    flipHorizontal?: boolean;
  }
): { sprite: TdsProcessedSprite; trimH: number } {
  const bgThreshold = options?.bgThreshold ?? 235;
  const refTrimH = options?.refTrimH;
  const clampRelScale = options?.clampRelScale ?? true;
  const flipHorizontal = options?.flipHorizontal ?? false;

  try {
    const safeX = Math.max(0, Math.floor(x0));
    const safeY = Math.max(0, Math.floor(y0));
    const safeW = Math.max(1, Math.min(srcCanvas.width - safeX, Math.floor(w)));
    const safeH = Math.max(1, Math.min(srcCanvas.height - safeY, Math.floor(h)));
    if (safeW < 1 || safeH < 1) {
      return { sprite: createFallbackSprite(fallbackColor), trimH: 1 };
    }

    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = safeW;
    cellCanvas.height = safeH;
    const ctx = cellCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { sprite: createFallbackSprite(fallbackColor), trimH: 1 };
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcCanvas, safeX, safeY, safeW, safeH, 0, 0, safeW, safeH);

    const imgData = ctx.getImageData(0, 0, safeW, safeH);
    const d = imgData.data;
    const totalPx = safeW * safeH;

    // 1. Border-seeded 4-way BFS flood fill (never enters enclosed white eyes/teeth/shields)
    const visited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (idx: number) => {
      if (visited[idx]) return;
      const p = idx * 4;
      if (isNearWhiteBg(d[p], d[p + 1], d[p + 2], d[p + 3], bgThreshold)) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };

    for (let x = 0; x < safeW; x++) {
      tryEnqueue(x);
      tryEnqueue((safeH - 1) * safeW + x);
    }
    for (let y = 0; y < safeH; y++) {
      tryEnqueue(y * safeW);
      tryEnqueue(y * safeW + (safeW - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      d[idx * 4 + 3] = 0;

      const x = idx % safeW;
      const y = (idx - x) / safeW;
      if (x > 0) tryEnqueue(idx - 1);
      if (x + 1 < safeW) tryEnqueue(idx + 1);
      if (y > 0) tryEnqueue(idx - safeW);
      if (y + 1 < safeH) tryEnqueue(idx + safeW);
    }

    // 2. Snapshot flooded background & feather 1px low-saturation anti-aliased outer edge halo
    const bgSnapshot = new Uint8Array(totalPx);
    for (let i = 0; i < totalPx; i++) {
      bgSnapshot[i] = d[i * 4 + 3] === 0 ? 1 : 0;
    }

    const featherMin = Math.max(205, bgThreshold - 15);
    for (let y = 0; y < safeH; y++) {
      for (let x = 0; x < safeW; x++) {
        const idx = y * safeW + x;
        const p = idx * 4;
        if (d[p + 3] === 0) continue;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (r > featherMin && g > featherMin && b > featherMin && chroma < 24) {
          const adjBg =
            (x > 0 && bgSnapshot[idx - 1] === 1) ||
            (x + 1 < safeW && bgSnapshot[idx + 1] === 1) ||
            (y > 0 && bgSnapshot[idx - safeW] === 1) ||
            (y + 1 < safeH && bgSnapshot[idx + safeW] === 1);
          if (adjBg) {
            d[p + 3] = 0;
          }
        }
      }
    }

    // 3. Connected-component filter: remove tiny disconnected stray blobs (< 25px) near top/bottom borders
    const compVisited = new Uint8Array(totalPx);
    const compQueue = new Int32Array(totalPx);
    const compList = new Int32Array(totalPx);
    const borderMargin = Math.min(20, Math.max(10, Math.floor(safeH * 0.14)));

    for (let startIdx = 0; startIdx < totalPx; startIdx++) {
      if (compVisited[startIdx] || d[startIdx * 4 + 3] <= 15) continue;

      let cHead = 0;
      let cTail = 0;
      let cMinY = safeH;
      let cMaxY = -1;
      compVisited[startIdx] = 1;
      compQueue[cTail++] = startIdx;

      while (cHead < cTail) {
        const idx = compQueue[cHead];
        compList[cHead] = idx;
        cHead++;

        const cx = idx % safeW;
        const cy = (idx - cx) / safeW;
        if (cy < cMinY) cMinY = cy;
        if (cy > cMaxY) cMaxY = cy;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= safeH) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= safeW) continue;
            const nIdx = ny * safeW + nx;
            if (!compVisited[nIdx] && d[nIdx * 4 + 3] > 15) {
              compVisited[nIdx] = 1;
              compQueue[cTail++] = nIdx;
            }
          }
        }
      }

      if (cTail < 25 && (cMinY <= borderMargin || cMaxY >= safeH - 1 - borderMargin)) {
        for (let k = 0; k < cTail; k++) {
          d[compList[k] * 4 + 3] = 0;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // 4. Tight bounding box trim enforcing width >= 1 && height >= 1
    let minX = safeW;
    let minY = safeH;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < safeH; y++) {
      for (let x = 0; x < safeW; x++) {
        const alpha = d[(y * safeW + x) * 4 + 3];
        if (alpha > 15) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return { sprite: createFallbackSprite(fallbackColor), trimH: 1 };
    }

    const trimW = Math.max(1, maxX - minX + 1);
    const trimH = Math.max(1, maxY - minY + 1);

    // 5. Compute standing feet-center anchorX from bottom 22% of opaque pixels
    const footStartY = Math.max(minY, Math.floor(minY + trimH * 0.78));
    let footMinX = maxX + 1;
    let footMaxX = minX - 1;
    for (let y = footStartY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (d[(y * safeW + x) * 4 + 3] > 30) {
          if (x < footMinX) footMinX = x;
          if (x > footMaxX) footMaxX = x;
        }
      }
    }
    const rawAnchorX =
      footMaxX >= footMinX
        ? Math.max(0.15, Math.min(0.85, ((footMinX + footMaxX) / 2 - minX + 0.5) / trimW))
        : 0.5;
    const anchorX = flipHorizontal ? 1 - rawAnchorX : rawAnchorX;
    const rawRelScale = refTrimH && refTrimH > 0 ? trimH / refTrimH : 1;
    const relScale = clampRelScale
      ? Math.max(0.75, Math.min(1.2, rawRelScale))
      : Math.max(0.15, rawRelScale);

    const scale = Math.min(1, maxOut / Math.max(trimW, trimH));
    const outW = Math.max(1, Math.round(trimW * scale));
    const outH = Math.max(1, Math.round(trimH * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) {
      outCtx.imageSmoothingEnabled = false;
      if (flipHorizontal) {
        outCtx.save();
        outCtx.translate(outW, 0);
        outCtx.scale(-1, 1);
        outCtx.drawImage(cellCanvas, minX, minY, trimW, trimH, 0, 0, outW, outH);
        outCtx.restore();
      } else {
        outCtx.drawImage(cellCanvas, minX, minY, trimW, trimH, 0, 0, outW, outH);
      }
    }

    let dataUrl = '';
    if (includeDataUrl) {
      try {
        dataUrl = outCanvas.toDataURL('image/png');
      } catch {
        dataUrl = '';
      }
    }

    return {
      sprite: {
        canvas: outCanvas,
        dataUrl,
        width: outW,
        height: outH,
        anchorX,
        relScale,
      },
      trimH,
    };
  } catch {
    return { sprite: createFallbackSprite(fallbackColor), trimH: 1 };
  }
}

function sliceSheetGrid4Col(
  img: HTMLImageElement | null,
  numRows: number,
  fallbackColor: string,
  isHero: boolean,
  tallRowIdx = -1
): Array<[TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite]> {
  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return Array.from({ length: numRows }, () => {
      const fb = createFallbackSprite(fallbackColor, isHero);
      return [fb, fb, fb, fb];
    });
  }

  try {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const wCtx = work.getContext('2d', { willReadFrequently: true });
    if (!wCtx) {
      throw new Error('2D context unavailable');
    }
    wCtx.imageSmoothingEnabled = false;
    wCtx.drawImage(img, 0, 0);

    const sheetData = wCtx.getImageData(0, 0, w, h).data;
    const rowSplits = findGridGapSplits(sheetData, w, h, 'y', 0, h, numRows, 235);
    const rows: Array<[TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite, TdsProcessedSprite]> =
      [];

    for (let r = 0; r < numRows; r++) {
      const guard = r === tallRowIdx ? 6 : 2;
      const y0 = Math.max(0, rowSplits[r] - guard);
      const y1 = Math.min(h, rowSplits[r + 1] + guard);
      const colSplits = findGridGapSplits(sheetData, w, h, 'x', 0, w, 4, 235, rowSplits[r], rowSplits[r + 1]);

      const rowFrames: TdsProcessedSprite[] = [];
      let col0TrimH = 0;

      for (let c = 0; c < 4; c++) {
        const x0 = colSplits[c];
        const x1 = colSplits[c + 1];
        const res = processCellCanvas(
          work,
          x0,
          y0,
          Math.max(1, x1 - x0),
          Math.max(1, y1 - y0),
          96,
          c === 0,
          fallbackColor,
          {
            bgThreshold: 235,
            refTrimH: c === 0 ? undefined : col0TrimH,
            clampRelScale: true,
          }
        );
        if (c === 0) col0TrimH = res.trimH;
        rowFrames.push(res.sprite);
      }
      rows.push([rowFrames[0], rowFrames[1], rowFrames[2], rowFrames[3]]);
    }

    return rows;
  } catch {
    return Array.from({ length: numRows }, () => {
      const fb = createFallbackSprite(fallbackColor, isHero);
      return [fb, fb, fb, fb];
    });
  }
}

function sliceMonstersSheet(img: HTMLImageElement | null): TdsMonsterRegistry {
  const keys: TdsMonsterVisualKey[] = [
    'normal',
    'fast',
    'hidden',
    'armored',
    'midboss',
    'finalboss',
  ];
  const fallbackColors = ['#22c55e', '#ea580c', '#818cf8', '#64748b', '#a855f7', '#dc2626'];

  const buildFallback = (): TdsMonsterRegistry => ({
    normal: createMonsterFallbackSet(fallbackColors[0]),
    fast: createMonsterFallbackSet(fallbackColors[1]),
    hidden: createMonsterFallbackSet(fallbackColors[2]),
    armored: createMonsterFallbackSet(fallbackColors[3]),
    midboss: createMonsterFallbackSet(fallbackColors[4]),
    finalboss: createMonsterFallbackSet(fallbackColors[5]),
  });

  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return buildFallback();
  }

  try {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const wCtx = work.getContext('2d', { willReadFrequently: true });
    if (!wCtx) return buildFallback();
    wCtx.imageSmoothingEnabled = false;
    wCtx.drawImage(img, 0, 0);

    // Erase the thin vertical gray divider line between Col 4 and Col 5 (~55.5% of sheet width)
    const divCenter = Math.round(w * (5 / 9));
    const divX0 = Math.max(0, divCenter - 5);
    const divX1 = Math.min(w, divCenter + 9);
    wCtx.fillStyle = '#ffffff';
    wCtx.fillRect(divX0, 0, divX1 - divX0, h);

    const sheetData = wCtx.getImageData(0, 0, w, h).data;
    const rowSplits = findGridGapSplits(sheetData, w, h, 'y', 0, h, 6, 232);

    const sets: TdsMonsterAnimSet[] = [];
    for (let r = 0; r < 6; r++) {
      const y0 = rowSplits[r];
      const y1 = rowSplits[r + 1];
      const fbColor = fallbackColors[r] ?? '#ef4444';

      // Left 5 columns: Walk (Cols 0..4), Right 4 columns: Death (Cols 5..8)
      const walkSplits = findGridGapSplits(sheetData, w, h, 'x', 0, divX0, 5, 232, y0, y1);
      const deathSplits = findGridGapSplits(sheetData, w, h, 'x', divX1, w, 4, 232, y0, y1);

      const walkFrames: TdsProcessedSprite[] = [];
      let col0OutH = 38;
      let col0TrimH = 1;

      for (let c = 0; c < 5; c++) {
        const x0 = walkSplits[c];
        const x1 = walkSplits[c + 1];
        const res = processCellCanvas(
          work,
          x0,
          y0,
          Math.max(1, x1 - x0),
          Math.max(1, y1 - y0),
          128,
          false,
          fbColor,
          {
            bgThreshold: 232,
            refTrimH: c === 0 ? undefined : col0TrimH,
            clampRelScale: false,
            flipHorizontal: true, // Normalize monster facing RIGHT so scale(-1,1) faces LEFT cleanly
          }
        );
        if (c === 0) {
          col0TrimH = res.trimH;
          col0OutH = Math.max(1, res.sprite.height);
        }
        walkFrames.push(res.sprite);
      }

      const deathFrames: TdsProcessedSprite[] = [];
      for (let c = 0; c < 4; c++) {
        const x0 = deathSplits[c];
        const x1 = deathSplits[c + 1];
        const res = processCellCanvas(
          work,
          x0,
          y0,
          Math.max(1, x1 - x0),
          Math.max(1, y1 - y0),
          128,
          false,
          fbColor,
          {
            bgThreshold: 232,
            refTrimH: col0TrimH,
            clampRelScale: false,
            flipHorizontal: true,
          }
        );
        deathFrames.push(res.sprite);
      }

      sets.push({
        walk: [walkFrames[0], walkFrames[1], walkFrames[2], walkFrames[3], walkFrames[4]],
        death: [deathFrames[0], deathFrames[1], deathFrames[2], deathFrames[3]],
        walkRefH: col0OutH,
      });
    }

    const reg: Partial<TdsMonsterRegistry> = {};
    keys.forEach((k, idx) => {
      reg[k] = sets[idx] ?? createMonsterFallbackSet(fallbackColors[idx]);
    });
    return reg as TdsMonsterRegistry;
  } catch {
    return buildFallback();
  }
}

function createPortalFallbackSet(): TdsPortalSprites {
  return {
    portal: createFallbackSprite('#9333ea', false),
    castle: createFallbackSprite('#dc2626', true),
  };
}

function slicePortalsSheet(img: HTMLImageElement | null): TdsPortalSprites {
  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    return createPortalFallbackSet();
  }

  try {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const work = document.createElement('canvas');
    work.width = w;
    work.height = h;
    const wCtx = work.getContext('2d', { willReadFrequently: true });
    if (!wCtx) return createPortalFallbackSet();
    wCtx.imageSmoothingEnabled = false;
    wCtx.drawImage(img, 0, 0);

    const sheetData = wCtx.getImageData(0, 0, w, h).data;
    const colSplits = findGridGapSplits(sheetData, w, h, 'x', 0, w, 2, 232, 0, h);

    const portalRes = processCellCanvas(
      work,
      colSplits[0],
      0,
      Math.max(1, colSplits[1] - colSplits[0]),
      h,
      64,
      false,
      '#9333ea',
      { bgThreshold: 232, clampRelScale: false }
    );

    const castleRes = processCellCanvas(
      work,
      colSplits[1],
      0,
      Math.max(1, colSplits[2] - colSplits[1]),
      h,
      76,
      false,
      '#dc2626',
      { bgThreshold: 232, clampRelScale: false }
    );

    return {
      portal: portalRes.sprite,
      castle: castleRes.sprite,
    };
  } catch {
    return createPortalFallbackSet();
  }
}

export function getCachedTdsSprites(): TdsSpriteRegistry | null {
  return cachedRegistry;
}

export function getCachedTdsMonsterSprites(): TdsMonsterRegistry | null {
  return cachedMonsters;
}

export function getCachedTdsPortalSprites(): TdsPortalSprites | null {
  return cachedPortals;
}

export function loadTdsSprites(): Promise<TdsSpriteRegistry> {
  if (cachedRegistry) return Promise.resolve(cachedRegistry);
  if (loadingPromise) return loadingPromise;

  loadingPromise = Promise.all([
    loadImage('/sprites/animals_base.webp'),
    loadImage('/sprites/animals_hero.webp'),
    loadImage('/sprites/humans_base.webp'),
    loadImage('/sprites/humans_hero.webp'),
  ])
    .then(([animalsBaseImg, animalsHeroImg, humansBaseImg, humansHeroImg]) => {
      const aBase = sliceSheetGrid4Col(animalsBaseImg, 3, '#f59e0b', false, 2);
      const aHero = sliceSheetGrid4Col(animalsHeroImg, 3, '#3b82f6', true, 2);
      const hBase = sliceSheetGrid4Col(humansBaseImg, 4, '#64748b', false, -1);
      const hHero = sliceSheetGrid4Col(humansHeroImg, 4, '#ef4444', true, -1);

      const makeTowerPair = (id: TdsTowerId): TdsTowerSpritePair => {
        const def = TDS_TOWER_DEFS[id];
        const baseSheet = def.sheet === 'animals' ? aBase : hBase;
        const heroSheet = def.sheet === 'animals' ? aHero : hHero;
        const fbBase = createFallbackSprite(def.accentColor, false);
        const fbHero = createFallbackSprite(def.heroColor, true);

        const baseFrames = baseSheet[def.row] ?? [fbBase, fbBase, fbBase, fbBase];
        const heroFrames = heroSheet[def.row] ?? [fbHero, fbHero, fbHero, fbHero];

        return {
          base: baseFrames[0],
          hero: heroFrames[0],
          baseFrames,
          heroFrames,
        };
      };

      const registry: TdsSpriteRegistry = {
        guinea: makeTowerPair('guinea'),
        spaniel: makeTowerPair('spaniel'),
        ostrich: makeTowerPair('ostrich'),
        dohyun: makeTowerPair('dohyun'),
        woobin: makeTowerPair('woobin'),
        gibeom: makeTowerPair('gibeom'),
        siyoon: makeTowerPair('siyoon'),
      };

      cachedRegistry = registry;
      return registry;
    })
    .catch((err) => {
      loadingPromise = null;
      throw err;
    });

  return loadingPromise;
}

export function loadTdsMonsterSprites(): Promise<TdsMonsterRegistry> {
  if (cachedMonsters) return Promise.resolve(cachedMonsters);
  if (loadingMonstersPromise) return loadingMonstersPromise;

  loadingMonstersPromise = loadImage('/sprites/monsters_anim.webp')
    .then((monsterImg) => {
      const reg = sliceMonstersSheet(monsterImg);
      cachedMonsters = reg;
      return reg;
    })
    .catch((err) => {
      loadingMonstersPromise = null;
      throw err;
    });

  return loadingMonstersPromise;
}

export function loadTdsPortalSprites(): Promise<TdsPortalSprites> {
  if (cachedPortals) return Promise.resolve(cachedPortals);
  if (loadingPortalsPromise) return loadingPortalsPromise;

  loadingPortalsPromise = loadImage('/sprites/portals.webp')
    .then((portalImg) => {
      const reg = slicePortalsSheet(portalImg);
      cachedPortals = reg;
      return reg;
    })
    .catch(() => {
      loadingPortalsPromise = null;
      const fb = createPortalFallbackSet();
      cachedPortals = fb;
      return fb;
    });

  return loadingPortalsPromise;
}

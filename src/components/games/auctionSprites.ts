import type { AuctionArenaId, AuctionMonsterId } from '../../types/game';
import {
  AUCTION_ARENA_ORDER,
  AUCTION_ARENAS,
  AUCTION_MONSTER_ORDER,
  AUCTION_MONSTERS,
  AUCTION_WORLD_H,
  AUCTION_WORLD_W,
} from './auctionConfig';

export interface AuctionProcessedSprite {
  canvas: HTMLCanvasElement;
  dataUrl: string;
  width: number;
  height: number;
  anchorX: number;
  relScale: number;
}

export interface AuctionMonsterSpriteSet {
  idle: AuctionProcessedSprite; // Col 0
  attack: AuctionProcessedSprite; // Col 1
  ko: AuctionProcessedSprite; // Col 2
}

export type AuctionSpriteRegistry = Record<AuctionMonsterId, AuctionMonsterSpriteSet>;
export type AuctionArenaRegistry = Record<AuctionArenaId, HTMLCanvasElement>;

let cachedRegistry: AuctionSpriteRegistry | null = null;
let loadingPromise: Promise<AuctionSpriteRegistry> | null = null;

let cachedArenas: AuctionArenaRegistry | null = null;
let loadingArenasPromise: Promise<AuctionArenaRegistry> | null = null;

function createFallbackSprite(color: string, label: string): AuctionProcessedSprite {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  try {
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#09090b';
      ctx.fillRect(10, 10, 44, 46);
      ctx.fillStyle = color;
      ctx.fillRect(14, 14, 36, 38);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(21, 24, 6, 6);
      ctx.fillRect(37, 24, 6, 6);
      ctx.fillStyle = '#09090b';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 32, 46);
    }
  } catch {
    // ignore fallback draw errors
  }
  let dataUrl = '';
  try {
    dataUrl = c.toDataURL('image/png');
  } catch {
    dataUrl = '';
  }
  return { canvas: c, dataUrl, width: 64, height: 64, anchorX: 0.5, relScale: 1 };
}

function createFallbackRegistry(): AuctionSpriteRegistry {
  const out = {} as AuctionSpriteRegistry;
  for (const id of AUCTION_MONSTER_ORDER) {
    const meta = AUCTION_MONSTERS[id];
    const base = createFallbackSprite(meta.accent, meta.emoji);
    out[id] = { idle: base, attack: base, ko: base };
  }
  return out;
}

function createFallbackArena(accent: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = AUCTION_WORLD_W;
  c.height = AUCTION_WORLD_H;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14151f';
    ctx.fillRect(0, 0, AUCTION_WORLD_W, AUCTION_WORLD_H);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(480, 294, 286, 132, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  return c;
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

function isNearWhiteBg(r: number, g: number, b: number, a: number): boolean {
  if (a < 20) return true;
  return r > 232 && g > 232 && b > 232;
}

function findGridGapSplits(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  axis: 'y' | 'x',
  rangeStart: number,
  rangeEnd: number,
  numParts: number,
  perpStart = 0,
  perpEnd?: number
): number[] {
  const totalSpan = rangeEnd - rangeStart;
  const partSpan = totalSpan / numParts;
  const maxPerp = axis === 'y' ? (perpEnd ?? imgW) : (perpEnd ?? imgH);
  const minPerp = Math.max(0, perpStart);
  const searchHalf = Math.max(8, Math.round(partSpan * 0.25));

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
          if (!isNearWhiteBg(data[p], data[p + 1], data[p + 2], data[p + 3])) {
            ink++;
          }
        }
      } else {
        for (let y = minPerp; y < maxPerp; y++) {
          const p = (y * imgW + pos) * 4;
          if (!isNearWhiteBg(data[p], data[p + 1], data[p + 2], data[p + 3])) {
            ink++;
          }
        }
      }
      inkCounts.push(ink);
      if (ink < minInk) minInk = ink;
    }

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

function processMonsterCell(
  srcCanvas: HTMLCanvasElement,
  x0: number,
  y0: number,
  w: number,
  h: number,
  maxOut: number,
  fallbackColor: string,
  fallbackLabel: string,
  refTrimH?: number
): { sprite: AuctionProcessedSprite; trimH: number } {
  try {
    const safeX = Math.max(0, Math.floor(x0));
    const safeY = Math.max(0, Math.floor(y0));
    const safeW = Math.max(1, Math.min(srcCanvas.width - safeX, Math.floor(w)));
    const safeH = Math.max(1, Math.min(srcCanvas.height - safeY, Math.floor(h)));
    if (safeW < 1 || safeH < 1) {
      return { sprite: createFallbackSprite(fallbackColor, fallbackLabel), trimH: 64 };
    }

    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = safeW;
    cellCanvas.height = safeH;
    const ctx = cellCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { sprite: createFallbackSprite(fallbackColor, fallbackLabel), trimH: 64 };
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcCanvas, safeX, safeY, safeW, safeH, 0, 0, safeW, safeH);

    const imgData = ctx.getImageData(0, 0, safeW, safeH);
    const d = imgData.data;
    const totalPx = safeW * safeH;

    // Border-seeded 4-way BFS flood fill (R>232 && G>232 && B>232 from outer cell edges only)
    const visited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (idx: number) => {
      if (visited[idx]) return;
      const p = idx * 4;
      if (isNearWhiteBg(d[p], d[p + 1], d[p + 2], d[p + 3])) {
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

    // Remove 1px anti-aliased near-white outer fringe adjacent to transparent background
    const bgSnapshot = new Uint8Array(totalPx);
    for (let i = 0; i < totalPx; i++) {
      bgSnapshot[i] = d[i * 4 + 3] === 0 ? 1 : 0;
    }
    for (let y = 0; y < safeH; y++) {
      for (let x = 0; x < safeW; x++) {
        const idx = y * safeW + x;
        const p = idx * 4;
        if (d[p + 3] === 0) continue;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (r > 215 && g > 215 && b > 215 && chroma < 22) {
          const adjBg =
            (x > 0 && bgSnapshot[idx - 1] === 1) ||
            (x + 1 < safeW && bgSnapshot[idx + 1] === 1) ||
            (y > 0 && bgSnapshot[idx - safeW] === 1) ||
            (y + 1 < safeH && bgSnapshot[idx + safeW] === 1);
          if (adjBg) d[p + 3] = 0;
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    let minX = safeW;
    let minY = safeH;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < safeH; y++) {
      for (let x = 0; x < safeW; x++) {
        if (d[(y * safeW + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return { sprite: createFallbackSprite(fallbackColor, fallbackLabel), trimH: 64 };
    }

    const trimW = Math.max(1, maxX - minX + 1);
    const trimH = Math.max(1, maxY - minY + 1);

    const footTop = minY + Math.floor(trimH * 0.78);
    let footSumX = 0;
    let footCount = 0;
    for (let y = footTop; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (d[(y * safeW + x) * 4 + 3] > 25) {
          footSumX += x - minX;
          footCount++;
        }
      }
    }
    const anchorX =
      footCount > 0 ? Math.max(0.25, Math.min(0.75, footSumX / footCount / trimW)) : 0.5;

    const scale = Math.min(1, maxOut / Math.max(trimW, trimH));
    const outW = Math.max(1, Math.round(trimW * scale));
    const outH = Math.max(1, Math.round(trimH * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const octx = outCanvas.getContext('2d');
    if (octx) {
      octx.imageSmoothingEnabled = false;
      octx.drawImage(cellCanvas, minX, minY, trimW, trimH, 0, 0, outW, outH);
    }

    let dataUrl = '';
    try {
      dataUrl = outCanvas.toDataURL('image/png');
    } catch {
      dataUrl = '';
    }

    const rawRelScale = refTrimH && refTrimH > 0 ? trimH / refTrimH : 1;
    const relScale = Math.max(0.72, Math.min(1.18, rawRelScale));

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
    return { sprite: createFallbackSprite(fallbackColor, fallbackLabel), trimH: 64 };
  }
}

async function sliceSheetIntoRegistry(
  srcPath: string,
  monsterIds: AuctionMonsterId[],
  out: AuctionSpriteRegistry
) {
  try {
    const img = await loadImage(srcPath);
    if (!img) {
      for (const mId of monsterIds) {
        const meta = AUCTION_MONSTERS[mId];
        const fb = createFallbackSprite(meta.accent, meta.emoji);
        out[mId] = { idle: fb, attack: fb, ko: fb };
      }
      return;
    }

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!sctx) return;
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(img, 0, 0);

    const fullData = sctx.getImageData(0, 0, w, h).data;
    const rowSplits = findGridGapSplits(fullData, w, h, 'y', 0, h, 4);

    for (let r = 0; r < 4; r++) {
      const mId = monsterIds[r];
      if (!mId) continue;
      const meta = AUCTION_MONSTERS[mId];
      const ry0 = rowSplits[r];
      const ry1 = rowSplits[r + 1];
      const rh = Math.max(1, ry1 - ry0);
      const colSplits = findGridGapSplits(fullData, w, h, 'x', 0, w, 3, ry0, ry1);

      const idleRes = processMonsterCell(
        srcCanvas,
        colSplits[0],
        ry0,
        Math.max(1, colSplits[1] - colSplits[0]),
        rh,
        96,
        meta.accent,
        meta.emoji
      );
      const atkRes = processMonsterCell(
        srcCanvas,
        colSplits[1],
        ry0,
        Math.max(1, colSplits[2] - colSplits[1]),
        rh,
        96,
        meta.accent,
        meta.emoji,
        idleRes.trimH
      );
      const koRes = processMonsterCell(
        srcCanvas,
        colSplits[2],
        ry0,
        Math.max(1, colSplits[3] - colSplits[2]),
        rh,
        96,
        meta.accent,
        meta.emoji,
        idleRes.trimH
      );

      out[mId] = {
        idle: idleRes.sprite,
        attack: atkRes.sprite,
        ko: koRes.sprite,
      };
    }
  } catch {
    for (const mId of monsterIds) {
      const meta = AUCTION_MONSTERS[mId];
      const fb = createFallbackSprite(meta.accent, meta.emoji);
      out[mId] = { idle: fb, attack: fb, ko: fb };
    }
  }
}

export function getCachedAuctionSprites(): AuctionSpriteRegistry | null {
  return cachedRegistry;
}

export function getCachedAuctionArenas(): AuctionArenaRegistry | null {
  return cachedArenas;
}

export async function loadAuctionSprites(): Promise<AuctionSpriteRegistry> {
  if (cachedRegistry) return cachedRegistry;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const out = createFallbackRegistry();
    await Promise.all([
      sliceSheetIntoRegistry(
        '/sprites/auction_monsters.webp',
        ['goblin', 'bombknight', 'slime', 'golem'],
        out
      ),
      sliceSheetIntoRegistry(
        '/sprites/auction_monsters_2.webp',
        ['gamblercat', 'vampire', 'mushroom', 'hourglass'],
        out
      ),
    ]);
    cachedRegistry = out;
    return out;
  })();

  return loadingPromise;
}

export async function loadAuctionArenas(): Promise<AuctionArenaRegistry> {
  if (cachedArenas) return cachedArenas;
  if (loadingArenasPromise) return loadingArenasPromise;

  loadingArenasPromise = (async () => {
    const out = {} as AuctionArenaRegistry;
    await Promise.all(
      AUCTION_ARENA_ORDER.map(async (id) => {
        const meta = AUCTION_ARENAS[id];
        try {
          const img = await loadImage(meta.src);
          if (!img) {
            out[id] = createFallbackArena(meta.accent);
            return;
          }
          const c = document.createElement('canvas');
          c.width = AUCTION_WORLD_W;
          c.height = AUCTION_WORLD_H;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, 0, 0, AUCTION_WORLD_W, AUCTION_WORLD_H);
          }
          out[id] = c;
        } catch {
          out[id] = createFallbackArena(meta.accent);
        }
      })
    );
    cachedArenas = out;
    return out;
  })();

  return loadingArenasPromise;
}

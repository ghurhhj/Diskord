import React, { useEffect, useRef, useState } from 'react';
import { FastForward, Play, RotateCcw, ShoppingBag, Sparkles, Target, Trash2, Users } from 'lucide-react';
import type {
  Player,
  RoomClientState,
  TdsDifficulty,
  TdsEnemyKind,
  TdsEnemyState,
  TdsMapId,
  TdsPlacedTower,
  TdsPlayerProgress,
  TdsState,
  TdsTargetMode,
  TdsTowerId,
} from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';
import {
  buildTdsWavePlan,
  getEnemyBaseStats,
  getTdsPlayerDifficultyScale,
  isValidTdsBuildSpot,
  rebuildTdsRoadMask,
  TDS_DIFFICULTY_META,
  TDS_DIFFICULTY_ORDER,
  TDS_MAP_DEFS,
  TDS_STARTER_TOWERS,
  TDS_TOWER_DEFS,
  TDS_TOWER_ORDER,
  TDS_WORLD_H,
  TDS_WORLD_W,
  type TdsWaveSpawnItem,
} from './tdsConfig';
import {
  getCachedTdsMonsterSprites,
  getCachedTdsPortalSprites,
  getCachedTdsSprites,
  loadTdsMonsterSprites,
  loadTdsPortalSprites,
  loadTdsSprites,
  type TdsMonsterRegistry,
  type TdsMonsterVisualKey,
  type TdsPortalSprites,
  type TdsSpriteRegistry,
} from './tdsSprites';

interface TdsGameProps {
  latestRoomRef: React.MutableRefObject<RoomClientState | null>;
  myId: string;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<RoomClientState | void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
  onTheaterModeChange?: (active: boolean) => void;
}

const STEP = 1 / 60;
const MAX_PARTICLES = 100;

interface LocalProjectile {
  id: string;
  towerId: TdsTowerId;
  level: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  spin: number;
  color: string;
  targetX: number;
  targetY: number;
  kind:
    | 'seed'
    | 'shield'
    | 'bark'
    | 'feather'
    | 'arrow'
    | 'lint'
    | 'web'
    | 'waffle'
    | 'laser'
    | 'unibeam'
    | 'slam'
    | 'lightning'
    | 'smoke'
    | 'mandala';
  chainPts?: Array<{ x: number; y: number }>;
}

interface LocalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity?: number;
}

interface LocalRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface LocalWebZone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  electrified: boolean;
}

interface TowerAnimState {
  recoil: number; // 0..1
  lungeX: number;
  lungeY: number;
  hopY: number;
  awakenTimer: number;
  attackAnimTimer: number; // 0.32s -> 0s across 4-frame attack sheet
  lastLevel: number;
  shotCounter: number;
  facing: 1 | -1;
}

interface LocalEnemyInterp {
  id: string;
  kind: TdsEnemyKind;
  x: number;
  y: number;
  wpIdx: number;
  lane?: number;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number;
  hidden: boolean;
  revealedUntil: number;
  slowUntil: number;
  slowFactor: number;
  stunUntil: number;
  stunImmuneUntil: number;
  burnUntil: number;
  burnDps: number;
  reward: number;
  distanceTraveled: number;
  facing?: 1 | -1;
  waveOrigin?: number;
}

interface LocalDeathAnim {
  x: number;
  y: number;
  kind: TdsEnemyKind;
  facing: 1 | -1;
  wave: number;
  maxWaves: number;
  life: number;
  maxLife: number;
}

interface HudSnapshot {
  phase: TdsState['phase'];
  phaseEndsAt: number;
  selectedMap: TdsMapId;
  mapChoices: TdsMapId[];
  mapVotes: Record<string, TdsMapId>;
  diffVotes: Record<string, TdsDifficulty>;
  difficulty: TdsDifficulty;
  wave: number;
  maxWaves: number;
  waveStatus: 'PREP' | 'ACTIVE';
  wavePrepEndsAt: number;
  baseHp: number;
  maxBaseHp: number;
  speedMultiplier: 1 | 2;
  autoSkip: boolean;
  waveCanSkip: boolean;
  myCash: number;
  towers: TdsPlacedTower[];
  damageByPlayer: Record<string, number>;
  killsByPlayer: Record<string, number>;
  lastBanner: string | null;
  lastRewardCoins: number;
  isHost: boolean;
  players: Player[];
  progressByPlayer: Record<string, TdsPlayerProgress>;
  serverNowOffset: number;
}

function getDefaultProgress(): TdsPlayerProgress {
  return {
    coins: 0,
    unlockedTowers: [...TDS_STARTER_TOWERS],
    equippedDeck: [...TDS_STARTER_TOWERS],
    version: 1,
    updatedAt: 0,
  };
}

const mapImageCache: Partial<Record<TdsMapId, HTMLImageElement>> = {};
const mapImageErrorCache: Partial<Record<TdsMapId, boolean>> = {};

function prebakeMapCanvas(mapId: TdsMapId, onImageReady?: () => void): HTMLCanvasElement {
  const map = TDS_MAP_DEFS[mapId] ?? TDS_MAP_DEFS.desert;
  const c = document.createElement('canvas');
  c.width = TDS_WORLD_W;
  c.height = TDS_WORLD_H;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.imageSmoothingEnabled = false;

  if (map.mapImage) {
    let img = mapImageCache[mapId];
    if (!img) {
      img = new Image();
      const initialSrc = map.mapImage;
      img.onerror = () => {
        if (!img!.dataset.triedAlt) {
          const alt = /\.webp$/i.test(initialSrc)
            ? initialSrc.replace(/\.webp$/i, '.png')
            : /\.png$/i.test(initialSrc)
            ? initialSrc.replace(/\.png$/i, '.webp')
            : null;
          if (alt) {
            img!.dataset.triedAlt = '1';
            img!.src = alt;
            return;
          }
        }
        mapImageErrorCache[mapId] = true;
        onImageReady?.();
      };
      img.src = initialSrc;
      mapImageCache[mapId] = img;
    }
    if (img.complete && img.naturalWidth > 0 && !mapImageErrorCache[mapId]) {
      ctx.drawImage(img, 0, 0, TDS_WORLD_W, TDS_WORLD_H);
      return c;
    }
    if (onImageReady && !mapImageErrorCache[mapId]) {
      img.addEventListener('load', onImageReady, { once: true });
    }
    // Clean solid + 30x30 grid fallback while map image is loading or unavailable
    ctx.fillStyle = map.bgColor;
    ctx.fillRect(0, 0, TDS_WORLD_W, TDS_WORLD_H);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = 30; gx < TDS_WORLD_W; gx += 30) {
      ctx.moveTo(gx + 0.5, 0);
      ctx.lineTo(gx + 0.5, TDS_WORLD_H);
    }
    for (let gy = 30; gy < TDS_WORLD_H; gy += 30) {
      ctx.moveTo(0, gy + 0.5);
      ctx.lineTo(TDS_WORLD_W, gy + 0.5);
    }
    ctx.stroke();
    return c;
  }

  // Checkerboard pixel terrain (30x30px tiles)
  const tileSize = 30;
  for (let ty = 0; ty < TDS_WORLD_H; ty += tileSize) {
    for (let tx = 0; tx < TDS_WORLD_W; tx += tileSize) {
      const even = ((tx / tileSize + ty / tileSize) & 1) === 0;
      ctx.fillStyle = even ? map.tileA : map.tileB;
      ctx.fillRect(tx, ty, tileSize, tileSize);
      // Subtle pixel grass/texture dot
      if (((tx * 7 + ty * 13) % 11) === 0) {
        ctx.fillStyle = map.bgColor;
        ctx.fillRect(tx + 8, ty + 10, 4, 4);
        ctx.fillRect(tx + 18, ty + 20, 4, 4);
      }
    }
  }

  // Buildable platforms (e.g. pirate wooden docks & sandy islands over unbuildable ocean)
  if (map.buildableZones && map.buildableZones.length > 0) {
    // Ocean wave highlights across water background
    ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
    for (let wy = 24; wy < TDS_WORLD_H; wy += 48) {
      for (let wx = (wy % 96 === 24 ? 18 : 42); wx < TDS_WORLD_W; wx += 72) {
        ctx.fillRect(wx, wy, 20, 4);
      }
    }
    for (const bz of map.buildableZones) {
      if (bz.visual === 'dock') {
        ctx.fillStyle = '#451a03';
        ctx.fillRect(bz.x - 3, bz.y - 3, bz.w + 6, bz.h + 6);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(bz.x, bz.y, bz.w, bz.h);
        ctx.fillStyle = '#78350f';
        for (let py = bz.y + 12; py < bz.y + bz.h - 4; py += 16) {
          ctx.fillRect(bz.x + 2, py, bz.w - 4, 3);
        }
      } else {
        ctx.fillStyle = '#854d0e';
        ctx.fillRect(bz.x - 4, bz.y - 4, bz.w + 8, bz.h + 8);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(bz.x, bz.y, bz.w, bz.h);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(bz.x + 6, bz.y + 6, bz.w - 12, bz.h - 12);
        ctx.fillStyle = '#84cc16';
        ctx.fillRect(bz.x + 14, bz.y + 14, bz.w - 28, bz.h - 28);
      }
    }
  }

  // Unbuildable terrain obstacle zones (ponds, groves, mesas, glaciers, lava pools, neon pillars, ruins, reactors)
  for (const obs of map.unbuildableZones) {
    const ox = obs.x;
    const oy = obs.y;
    const r = obs.r ?? 32;
    if (obs.visual === 'pond') {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(ox - r, oy - r * 0.78, r * 2, r * 1.56);
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(ox - r * 0.82, oy - r * 0.62, r * 1.64, r * 1.24);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(ox - r * 0.45, oy - r * 0.3, r * 0.9, r * 0.45);
    } else if (obs.visual === 'grove') {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(ox - r, oy - r * 0.85, r * 2, r * 1.7);
      ctx.fillStyle = '#166534';
      ctx.fillRect(ox - r * 0.75, oy - r * 0.65, r * 1.5, r * 1.3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(ox - r * 0.45, oy - r * 0.45, r * 0.9, r * 0.7);
    } else if (obs.visual === 'mesa') {
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(ox - r, oy - r * 0.82, r * 2, r * 1.64);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(ox - r * 0.78, oy - r * 0.62, r * 1.56, r * 1.24);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(ox - r * 0.45, oy - r * 0.4, r * 0.9, r * 0.65);
    } else if (obs.visual === 'glacier') {
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(ox - r, oy - r * 0.85, r * 2, r * 1.7);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ox - r * 0.75, oy - r * 0.65, r * 1.5, r * 1.3);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(ox - r * 0.4, oy - r * 0.45, r * 0.8, r * 0.7);
    } else if (obs.visual === 'lava') {
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(ox - r, oy - r * 0.82, r * 2, r * 1.64);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(ox - r * 0.82, oy - r * 0.65, r * 1.64, r * 1.3);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(ox - r * 0.55, oy - r * 0.4, r * 1.1, r * 0.8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(ox - r * 0.25, oy - r * 0.18, r * 0.5, r * 0.36);
    } else if (obs.visual === 'neonPillar') {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(ox - r * 0.85, oy - r * 0.85, r * 1.7, r * 1.7);
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 3;
      ctx.strokeRect(ox - r * 0.72, oy - r * 0.72, r * 1.44, r * 1.44);
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(ox - 8, oy - 8, 16, 16);
    } else if (obs.visual === 'ruin') {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(ox - r, oy - r * 0.85, r * 2, r * 1.7);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(ox - r * 0.78, oy - r * 0.65, r * 1.56, r * 1.3);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(ox - 10, oy - 10, 20, 20);
    } else {
      // reactor
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(ox - r, oy - r, r * 2, r * 2);
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 3;
      ctx.strokeRect(ox - r * 0.75, oy - r * 0.75, r * 1.5, r * 1.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ox - 8, oy - 8, 16, 16);
    }
  }

  // Draw pixel-styled props
  for (const prop of map.props) {
    const s = prop.size;
    if (prop.kind === 'tree') {
      ctx.fillStyle = '#4a2e16';
      ctx.fillRect(prop.x - 4, prop.y + 4, 8, s * 0.65);
      ctx.fillStyle = map.id === 'snow' ? '#dbeafe' : '#14532d';
      ctx.fillRect(prop.x - s, prop.y - s * 0.9, s * 2, s * 1.2);
      ctx.fillStyle = map.id === 'snow' ? '#f8fafc' : '#22c55e';
      ctx.fillRect(prop.x - s * 0.72, prop.y - s * 1.2, s * 1.44, s * 0.8);
    } else if (prop.kind === 'rock') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(prop.x - s, prop.y - s * 0.6, s * 2, s * 1.3);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(prop.x - s * 0.75, prop.y - s * 0.8, s * 1.35, s * 0.8);
    } else if (prop.kind === 'cactus') {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(prop.x - 5, prop.y - s, 10, s * 1.9);
      ctx.fillRect(prop.x - 14, prop.y - s * 0.4, 9, 6);
      ctx.fillRect(prop.x - 14, prop.y - s * 0.7, 6, 9);
      ctx.fillRect(prop.x + 5, prop.y - s * 0.2, 9, 6);
      ctx.fillRect(prop.x + 8, prop.y - s * 0.6, 6, 10);
    } else if (prop.kind === 'crystal') {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(prop.x - 6, prop.y - s, 12, s * 1.8);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(prop.x - 3, prop.y - s * 1.15, 6, s * 1.3);
      ctx.fillRect(prop.x - 12, prop.y - s * 0.2, 6, s * 0.9);
    } else if (prop.kind === 'lava') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(prop.x - s, prop.y - s * 0.65, s * 2, s * 1.3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(prop.x - s * 0.55, prop.y - s * 0.3, s * 1.1, s * 0.6);
    } else if (prop.kind === 'neon') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(prop.x - s * 0.8, prop.y - s * 0.8, s * 1.6, s * 1.6);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.strokeRect(prop.x - s * 0.65, prop.y - s * 0.65, s * 1.3, s * 1.3);
      ctx.fillStyle = '#ec4899';
      ctx.fillRect(prop.x - 6, prop.y - 6, 12, 12);
    } else if (prop.kind === 'crate') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(prop.x - s * 0.8, prop.y - s * 0.8, s * 1.6, s * 1.6);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(prop.x - s * 0.6, prop.y - s * 0.6, s * 1.2, s * 1.2);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(prop.x - s * 0.6, prop.y - 2, s * 1.2, 4);
    } else if (prop.kind === 'star') {
      ctx.fillStyle = '#312e81';
      ctx.fillRect(prop.x - s * 0.7, prop.y - s * 0.7, s * 1.4, s * 1.4);
      ctx.fillStyle = '#a5b4fc';
      ctx.fillRect(prop.x - 4, prop.y - 10, 8, 20);
      ctx.fillRect(prop.x - 10, prop.y - 4, 20, 8);
    }
  }

  // Draw crisp multi-layered road across ALL lanes (supports single & dual-lane maps)
  const strokeLane = (pts: Array<{ x: number; y: number }>, width: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };

  for (const lane of map.lanes) strokeLane(lane, 50, map.roadEdge);
  for (const lane of map.lanes) strokeLane(lane, 44, map.roadOuter);
  for (const lane of map.lanes) strokeLane(lane, 34, map.roadInner);

  for (const lane of map.lanes) {
    ctx.strokeStyle = map.roadOuter;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 12]);
    ctx.beginPath();
    ctx.moveTo(lane[0].x, lane[0].y);
    for (let i = 1; i < lane.length; i++) ctx.lineTo(lane[i].x, lane[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Spawn markers for all lanes & Base defense gate marker
  for (const lane of map.lanes) {
    const startPt = lane[0];
    const sx = Math.max(18, Math.min(TDS_WORLD_W - 18, startPt.x));
    const sy = Math.max(18, Math.min(TDS_WORLD_H - 18, startPt.y));
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(sx - 12, sy - 12, 24, 24);
    ctx.fillStyle = '#fca5a5';
    ctx.fillRect(sx - 6, sy - 6, 12, 12);
  }

  const endPt = map.lanes[0][map.lanes[0].length - 1];
  const ex = Math.max(22, Math.min(TDS_WORLD_W - 22, endPt.x));
  const ey = Math.max(22, Math.min(TDS_WORLD_H - 22, endPt.y));

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(ex - 16, ey - 16, 32, 32);
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(ex - 10, ey - 10, 20, 20);
  ctx.fillStyle = '#eff6ff';
  ctx.fillRect(ex - 4, ey - 4, 8, 8);

  return c;
}

function getMonsterVisualMeta(
  kind: TdsEnemyKind,
  wave: number,
  maxWaves: number
): { key: TdsMonsterVisualKey; targetH: number } {
  switch (kind) {
    case 'fast':
      return { key: 'fast', targetH: 38 };
    case 'hidden':
      return { key: 'hidden', targetH: 38 };
    case 'armored':
      return { key: 'armored', targetH: 46 };
    case 'tank':
      return { key: 'midboss', targetH: 54 };
    case 'boss':
      return wave >= maxWaves
        ? { key: 'finalboss', targetH: 76 }
        : { key: 'midboss', targetH: 60 };
    case 'normal':
    default:
      return { key: 'normal', targetH: 38 };
  }
}

function drawEnemyPixel(
  ctx: CanvasRenderingContext2D,
  e: LocalEnemyInterp,
  nowSec: number,
  monsterReg: TdsMonsterRegistry | null,
  wave: number,
  maxWaves: number
) {
  const nowMs = Date.now();
  const isHidden = e.hidden && nowMs > e.revealedUntil;
  const isStunned = nowMs < e.stunUntil;
  ctx.save();
  if (e.hidden) {
    ctx.globalAlpha = isHidden ? 0.45 : 0.85;
  }

  const meta = getMonsterVisualMeta(e.kind, wave, maxWaves);
  const animSet = monsterReg?.[meta.key];
  const x = Math.round(e.x);
  const footY = Math.round(e.y + 12);
  let barY = Math.round(e.y - (e.kind === 'boss' ? 30 : 17));
  const barW = e.kind === 'boss' ? 48 : e.kind === 'tank' ? 34 : 26;

  if (animSet && animSet.walk[0]?.canvas && animSet.walk[0].canvas.width >= 1) {
    const walkIdx = isStunned ? 0 : Math.floor((e.distanceTraveled * 0.1 + nowSec * 6.5) % 5);
    const spr = animSet.walk[walkIdx] ?? animSet.walk[0];
    const rowScale = meta.targetH / Math.max(1, animSet.walkRefH);
    const dw = Math.max(1, Math.round(spr.width * rowScale));
    const dh = Math.max(1, Math.round(spr.height * rowScale));
    const shadowW = Math.max(16, Math.round(dw * 0.68));
    const bob = isStunned ? 0 : Math.round(Math.sin(nowSec * 12 + e.distanceTraveled * 0.08) * 1);

    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(x - Math.round(shadowW / 2), footY - 3, shadowW, 6);

    ctx.save();
    ctx.translate(x, footY + bob);
    if ((e.facing ?? 1) < 0) {
      ctx.scale(-1, 1);
    }
    try {
      ctx.drawImage(spr.canvas, -Math.round((spr.anchorX ?? 0.5) * dw), -dh, dw, dh);
    } catch {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-10, -24, 20, 24);
    }
    ctx.restore();

    barY = footY + bob - dh - 8;
  } else {
    const bob = Math.round(Math.sin(nowSec * (e.kind === 'fast' ? 14 : 8) + e.distanceTraveled * 0.05) * 2);
    const y = Math.round(e.y + bob);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(x - 10, y - 10, 20, 20);
    ctx.fillStyle = e.kind === 'boss' ? '#991b1b' : '#dc2626';
    ctx.fillRect(x - 8, y - 8, 16, 16);
    barY = y - 17;
  }

  // Status badges (pixel)
  if (isStunned) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x - 6, barY - 6, 4, 4);
    ctx.fillRect(x + 2, barY - 6, 4, 4);
  } else if (nowMs < e.stunImmuneUntil && e.kind !== 'boss') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x - 3, barY - 5, 6, 3);
  }
  if (nowMs < e.slowUntil) {
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(x - 8, footY - 2, 16, 3);
  }
  if (nowMs < e.burnUntil) {
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(x - 3, barY - 6, 6, 4);
  }

  // HP bar
  const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
  ctx.fillStyle = '#09090b';
  ctx.fillRect(x - Math.round(barW / 2) - 1, barY - 1, barW + 2, 6);
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(x - Math.round(barW / 2), barY, barW, 4);
  ctx.fillStyle = e.kind === 'boss' ? '#f59e0b' : ratio > 0.45 ? '#22c55e' : '#ef4444';
  ctx.fillRect(x - Math.round(barW / 2), barY, Math.round(barW * ratio), 4);

  ctx.restore();
}

export const TdsGame: React.FC<TdsGameProps> = React.memo(
  ({ latestRoomRef, myId, onAction, onRematch, onEndGame, onTheaterModeChange }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [sprites, setSprites] = useState<TdsSpriteRegistry | null>(() => getCachedTdsSprites());
    const spritesRef = useRef<TdsSpriteRegistry | null>(sprites);
    spritesRef.current = sprites;
    const monstersRef = useRef<TdsMonsterRegistry | null>(getCachedTdsMonsterSprites());
    const portalsRef = useRef<TdsPortalSprites | null>(getCachedTdsPortalSprites());

    const [shopOpen, setShopOpen] = useState(false);
    const [selectedDeckTower, setSelectedDeckTower] = useState<TdsTowerId | null>(null);
    const [selectedPlacedId, setSelectedPlacedId] = useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [devUnlocked, setDevUnlocked] = useState<boolean>(() => {
      try {
        return sessionStorage.getItem('tds_dev') === '1';
      } catch {
        return false;
      }
    });
    const [devPromptOpen, setDevPromptOpen] = useState(false);
    const [devPassword, setDevPassword] = useState('');
    const [devError, setDevError] = useState('');

    const selectedDeckTowerRef = useRef<TdsTowerId | null>(null);
    selectedDeckTowerRef.current = selectedDeckTower;
    const selectedPlacedIdRef = useRef<string | null>(null);
    selectedPlacedIdRef.current = selectedPlacedId;
    const isFullscreenRef = useRef(false);
    isFullscreenRef.current = isFullscreen;
    const wasNativeFullscreenRef = useRef(false);
    const titleClicksRef = useRef<number[]>([]);

    const myIdRef = useRef(myId);
    myIdRef.current = myId;

    const onActionRef = useRef(onAction);
    onActionRef.current = onAction;

    const onTheaterModeChangeRef = useRef(onTheaterModeChange);
    onTheaterModeChangeRef.current = onTheaterModeChange;

    // Live simulation refs (never triggering unnecessary React re-renders)
    const simRef = useRef({
      activeMapId: '' as TdsMapId | '',
      mapCanvas: null as HTMLCanvasElement | null,
      enemies: [] as LocalEnemyInterp[],
      deathAnims: [] as LocalDeathAnim[],
      projectiles: [] as LocalProjectile[],
      particles: [] as LocalParticle[],
      rings: [] as LocalRing[],
      webZones: [] as LocalWebZone[],
      towerAnims: new Map<string, TowerAnimState>(),
      towerCooldowns: new Map<string, number>(),
      wavePlan: [] as TdsWaveSpawnItem[],
      spawnedWaveNumber: 0,
      spawnTimer: 0,
      enemyCounter: 0,
      pendingKillCash: {} as Record<string, number>,
      pendingDamage: {} as Record<string, number>,
      pendingKills: {} as Record<string, number>,
      lastSyncAt: 0,
      lastBotBuildAt: 0,
      lastSimSeqFromServer: -1,
      hoverX: -999,
      hoverY: -999,
      hoverInside: false,
      baseHpLocal: 100,
      waveClearedSentFor: 0,
      wave1StartedAt: 0,
      waveTotalCount: 0,
      waveClearedCount: 0,
      waveCanSkipLocal: false,
    });

    const getRoomHud = (): HudSnapshot => {
      const room = latestRoomRef.current;
      const g = room?.activeGame?.type === 'tds' ? room.activeGame : null;
      const serverNowOffset = room?.serverNow ? room.serverNow - Date.now() : 0;
      const fallbackStartCash = (room?.players?.length ?? 1) <= 1 ? 525 : 420;
      const isHostLocal = room?.hostId === myId;
      const waveCanSkipNow =
        g?.phase === 'PLAYING'
          ? g.waveStatus === 'PREP' ||
            (g.wave < (g.maxWaves ?? 20) &&
              (isHostLocal ? simRef.current.waveCanSkipLocal : Boolean(g.waveCanSkip)))
          : false;
      return {
        phase: g?.phase ?? 'LOBBY',
        phaseEndsAt: g?.phaseEndsAt ?? 0,
        selectedMap: g?.selectedMap ?? 'desert',
        mapChoices: g?.mapChoices ?? ['desert', 'snow', 'forest'],
        mapVotes: g?.mapVotes ?? {},
        diffVotes: g?.diffVotes ?? {},
        difficulty: g?.difficulty ?? 'easy',
        wave: g?.wave ?? 1,
        maxWaves: g?.maxWaves ?? 20,
        waveStatus: g?.waveStatus ?? 'PREP',
        wavePrepEndsAt: g?.wavePrepEndsAt ?? 0,
        baseHp: g?.baseHp ?? 100,
        maxBaseHp: g?.maxBaseHp ?? 100,
        speedMultiplier: g?.speedMultiplier ?? 1,
        autoSkip: Boolean(g?.autoSkip),
        waveCanSkip: waveCanSkipNow,
        myCash: g?.cashByPlayer?.[myId] ?? fallbackStartCash,
        towers: g?.towers ?? [],
        damageByPlayer: g?.damageByPlayer ?? {},
        killsByPlayer: g?.killsByPlayer ?? {},
        lastBanner: g?.lastBanner ?? null,
        lastRewardCoins: g?.lastRewardCoins ?? 0,
        isHost: isHostLocal,
        players: room?.players ?? [],
        progressByPlayer: room?.tdsProgress ?? {},
        serverNowOffset,
      };
    };

    const [hud, setHud] = useState<HudSnapshot>(() => getRoomHud());

    const setTheaterActive = (active: boolean) => {
      setIsFullscreen(active);
      onTheaterModeChangeRef.current?.(active);
    };

    const toggleFullscreen = () => {
      if (!isFullscreenRef.current) {
        setTheaterActive(true);
        try {
          const fn = document.documentElement.requestFullscreen;
          if (typeof fn === 'function') {
            Promise.resolve(fn.call(document.documentElement))
              .then(() => {
                wasNativeFullscreenRef.current = true;
              })
              .catch(() => {});
          }
        } catch {
          // Theater overlay still active even if browser fullscreen is blocked
        }
      } else {
        setTheaterActive(false);
        wasNativeFullscreenRef.current = false;
        try {
          if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
            void document.exitFullscreen().catch(() => {});
          }
        } catch {}
      }
    };

    useEffect(() => {
      const onFsChange = () => {
        if (!document.fullscreenElement && wasNativeFullscreenRef.current) {
          wasNativeFullscreenRef.current = false;
          setIsFullscreen(false);
          onTheaterModeChangeRef.current?.(false);
        }
      };
      document.addEventListener('fullscreenchange', onFsChange);
      return () => {
        document.removeEventListener('fullscreenchange', onFsChange);
        onTheaterModeChangeRef.current?.(false);
        if (document.fullscreenElement && wasNativeFullscreenRef.current) {
          try {
            void document.exitFullscreen().catch(() => {});
          } catch {}
        }
      };
    }, []);

    useEffect(() => {
      if (hud.phase !== 'PLAYING' && isFullscreenRef.current) {
        setTheaterActive(false);
        wasNativeFullscreenRef.current = false;
        try {
          if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
            void document.exitFullscreen().catch(() => {});
          }
        } catch {}
      }
    }, [hud.phase]);

    const runImmediateAction = (subAction: string, extra?: Record<string, any>) => {
      onAction(subAction, extra)
        .then((updatedRoom) => {
          if (updatedRoom && typeof updatedRoom === 'object') {
            latestRoomRef.current = updatedRoom;
          }
          setHud(getRoomHud());
        })
        .catch(() => {});
    };

    const handleSecretTitleClick = () => {
      if (devUnlocked) return;
      const now = Date.now();
      const recent = titleClicksRef.current.filter((t) => now - t <= 2500);
      recent.push(now);
      titleClicksRef.current = recent;
      if (recent.length >= 5) {
        titleClicksRef.current = [];
        setDevPassword('');
        setDevError('');
        setDevPromptOpen(true);
      }
    };

    const handleDevPasswordSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (devPassword.trim() === 'qlqjs') {
        try {
          sessionStorage.setItem('tds_dev', '1');
        } catch {}
        setDevUnlocked(true);
        setDevPromptOpen(false);
        setDevPassword('');
        setDevError('');
      } else {
        setDevError('비밀번호가 일치하지 않습니다.');
      }
    };

    const handleDevLock = () => {
      try {
        sessionStorage.removeItem('tds_dev');
      } catch {}
      setDevUnlocked(false);
    };

    // Load & auto-slice sprite sheets once on mount
    useEffect(() => {
      let mounted = true;
      loadTdsSprites()
        .then((reg) => {
          if (mounted) {
            spritesRef.current = reg;
            setSprites(reg);
          }
        })
        .catch(() => {});
      loadTdsMonsterSprites()
        .then((mReg) => {
          if (mounted) {
            monstersRef.current = mReg;
          }
        })
        .catch(() => {});
      loadTdsPortalSprites()
        .then((pReg) => {
          if (mounted) {
            portalsRef.current = pReg;
          }
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, []);

    // Keyboard shortcuts (1-5 select deck tower, ESC cancel / exit fullscreen)
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const room = latestRoomRef.current;
        const g = room?.activeGame?.type === 'tds' ? room.activeGame : null;
        if (!g || g.phase !== 'PLAYING') return;

        if (e.key === 'Escape') {
          if (selectedDeckTowerRef.current || selectedPlacedIdRef.current) {
            setSelectedDeckTower(null);
            setSelectedPlacedId(null);
          } else if (isFullscreenRef.current) {
            setIsFullscreen(false);
            onTheaterModeChangeRef.current?.(false);
            wasNativeFullscreenRef.current = false;
            try {
              if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
                void document.exitFullscreen().catch(() => {});
              }
            } catch {}
          }
          return;
        }
        const num = Number(e.key);
        if (num >= 1 && num <= 5) {
          const prog = room?.tdsProgress?.[myIdRef.current] ?? getDefaultProgress();
          const tId = prog.equippedDeck[num - 1];
          if (tId) {
            setSelectedPlacedId(null);
            setSelectedDeckTower((prev) => (prev === tId ? null : tId));
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [latestRoomRef]);

    // Single-mount 60fps Canvas Loop + 4Hz HUD Sync
    useEffect(() => {
      let rafId = 0;
      let lastTime = performance.now();
      let accumulator = 0;
      let lastHudSync = 0;

      const pushParticle = (p: LocalParticle) => {
        const arr = simRef.current.particles;
        if (arr.length >= MAX_PARTICLES) arr.shift();
        arr.push(p);
      };

      const pushRing = (r: LocalRing) => {
        const arr = simRef.current.rings;
        if (arr.length >= 24) arr.shift();
        arr.push(r);
      };

      const spawnBurstParticles = (
        x: number,
        y: number,
        color: string,
        count: number,
        speed: number,
        size = 4
      ) => {
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
          const spd = speed * (0.5 + Math.random() * 0.7);
          pushParticle({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size,
            color,
            life: 0.28 + Math.random() * 0.2,
            maxLife: 0.48,
          });
        }
      };

      const pushDeathAnim = (enemy: LocalEnemyInterp, wave: number, maxWaves: number) => {
        const arr = simRef.current.deathAnims;
        if (arr.length >= 35) arr.shift();
        arr.push({
          x: enemy.x,
          y: enemy.y,
          kind: enemy.kind,
          facing: enemy.facing ?? 1,
          wave,
          maxWaves,
          life: 0.65,
          maxLife: 0.65,
        });
      };

      const damageEnemy = (
        enemy: LocalEnemyInterp,
        rawDamage: number,
        ownerId: string,
        ignoreArmor: boolean,
        bossMult = 1
      ) => {
        const wasAlive = enemy.hp > 0;
        const dmgBase = enemy.kind === 'boss' ? rawDamage * bossMult : rawDamage;
        const effective = ignoreArmor ? dmgBase : Math.max(1, dmgBase - enemy.armor);
        const applied = Math.min(enemy.hp, effective);
        if (applied <= 0) return;
        enemy.hp -= applied;
        simRef.current.pendingDamage[ownerId] =
          (simRef.current.pendingDamage[ownerId] ?? 0) + Math.round(applied);

        if (wasAlive && enemy.hp <= 0) {
          simRef.current.pendingKillCash[ownerId] =
            (simRef.current.pendingKillCash[ownerId] ?? 0) + enemy.reward;
          simRef.current.pendingKills[ownerId] = (simRef.current.pendingKills[ownerId] ?? 0) + 1;
          spawnBurstParticles(enemy.x, enemy.y, '#facc15', 6, 85, 4);
          const curG =
            latestRoomRef.current?.activeGame?.type === 'tds'
              ? latestRoomRef.current.activeGame
              : null;
          if (curG && enemy.waveOrigin === curG.wave) {
            simRef.current.waveClearedCount += 1;
          }
          pushDeathAnim(enemy, curG?.wave ?? 1, curG?.maxWaves ?? 20);
        }
      };

      // Stun helper enforcing Boss immunity + 4.0s per-enemy post-recovery stun immunity
      const applyEnemyStun = (enemy: LocalEnemyInterp, durationMs: number, nowMs: number) => {
        if (enemy.kind === 'boss') return;
        if (nowMs < enemy.stunUntil || nowMs < enemy.stunImmuneUntil) return;
        enemy.stunUntil = nowMs + durationMs;
        enemy.stunImmuneUntil = nowMs + durationMs + 4000;
      };

      const getActiveLanes = (g: TdsState, map = TDS_MAP_DEFS[g.selectedMap] ?? TDS_MAP_DEFS.desert) => {
        const ov = g.waypointOverrides?.[g.selectedMap];
        return ov && ov.length > 0 ? ov : map.lanes;
      };

      const stepPhysics = (dt: number) => {
        const room = latestRoomRef.current;
        const g = room?.activeGame?.type === 'tds' ? room.activeGame : null;
        if (!room || !g) return;

        // Pre-bake offscreen map canvas & 44px road exclusion mask if needed (rebakes automatically once map image finishes loading)
        if (simRef.current.activeMapId !== g.selectedMap || !simRef.current.mapCanvas) {
          const mapIdToBake = g.selectedMap;
          simRef.current.activeMapId = mapIdToBake;
          rebuildTdsRoadMask(mapIdToBake, getActiveLanes(g));
          simRef.current.mapCanvas = prebakeMapCanvas(mapIdToBake, () => {
            if (simRef.current.activeMapId === mapIdToBake) {
              simRef.current.mapCanvas = prebakeMapCanvas(mapIdToBake);
            }
          });
        }

        if (g.phase !== 'PLAYING') {
          simRef.current.enemies = [];
          simRef.current.deathAnims = [];
          simRef.current.projectiles = [];
          simRef.current.particles = [];
          simRef.current.rings = [];
          simRef.current.webZones = [];
          simRef.current.wavePlan = [];
          simRef.current.spawnedWaveNumber = 0;
          simRef.current.waveClearedSentFor = 0;
          simRef.current.wave1StartedAt = 0;
          simRef.current.waveTotalCount = 0;
          simRef.current.waveClearedCount = 0;
          simRef.current.waveCanSkipLocal = false;
          return;
        }

        if (g.waveStatus === 'PREP') {
          simRef.current.enemies = [];
          simRef.current.deathAnims = [];
          simRef.current.wavePlan = [];
          simRef.current.spawnedWaveNumber = 0;
          simRef.current.waveClearedSentFor = 0;
          simRef.current.waveTotalCount = 0;
          simRef.current.waveClearedCount = 0;
          simRef.current.waveCanSkipLocal = false;
          if (g.wave === 1) {
            simRef.current.wave1StartedAt = 0;
          }
        } else if (g.wave === 1 && simRef.current.wave1StartedAt === 0) {
          simRef.current.wave1StartedAt = performance.now();
        } else if (g.wave !== 1) {
          simRef.current.wave1StartedAt = 0;
        }

        const isHost = room.hostId === myIdRef.current;
        const speedMult = g.speedMultiplier === 2 ? 2 : 1;
        const effDt = dt * speedMult;
        const nowMs = Date.now();
        const map = TDS_MAP_DEFS[g.selectedMap] ?? TDS_MAP_DEFS.desert;
        const activeLanes = getActiveLanes(g, map);
        const wps = activeLanes[0] ?? map.waypoints;

        // Update tower animations + detect Lv.3 Hero Awakening burst
        for (const t of g.towers) {
          let anim = simRef.current.towerAnims.get(t.id);
          if (!anim) {
            anim = {
              recoil: 0,
              lungeX: 0,
              lungeY: 0,
              hopY: 0,
              awakenTimer: 0,
              attackAnimTimer: 0,
              lastLevel: t.level,
              shotCounter: 0,
              facing: 1,
            };
            simRef.current.towerAnims.set(t.id, anim);
          }
          if (anim.lastLevel < 3 && t.level >= 3) {
            anim.awakenTimer = 1.0;
            soundFX.playTdsAwaken();
            pushRing({
              x: t.x,
              y: t.y,
              r: 10,
              maxR: 72,
              color: TDS_TOWER_DEFS[t.towerId].heroColor,
              life: 0.55,
              maxLife: 0.55,
              lineWidth: 4,
            });
            spawnBurstParticles(t.x, t.y, '#facc15', 14, 130, 5);
          }
          anim.lastLevel = t.level;
          anim.recoil = Math.max(0, anim.recoil - dt * 5.2);
          anim.lungeX *= Math.pow(0.001, dt);
          anim.lungeY *= Math.pow(0.001, dt);
          anim.hopY = Math.max(0, anim.hopY - dt * 42);
          anim.awakenTimer = Math.max(0, anim.awakenTimer - dt);
          anim.attackAnimTimer = Math.max(0, anim.attackAnimTimer - dt);
        }

        // Sync enemy list on non-host from server
        if (!isHost) {
          if (g.simSeq !== simRef.current.lastSimSeqFromServer) {
            simRef.current.lastSimSeqFromServer = g.simSeq;
            const byId = new Map(simRef.current.enemies.map((e) => [e.id, e]));
            const incomingIds = new Set(g.enemies.map((se) => se.id));
            // Trigger local death collapse animation for enemies killed since last server tick
            for (const prev of simRef.current.enemies) {
              if (!incomingIds.has(prev.id)) {
                const lanePts = activeLanes[prev.lane ?? 0] ?? wps;
                const endWp = lanePts[lanePts.length - 1];
                const nearExit =
                  endWp && prev.wpIdx >= lanePts.length - 1 && Math.hypot(endWp.x - prev.x, endWp.y - prev.y) < 30;
                if (!nearExit) {
                  pushDeathAnim(prev, g.wave, g.maxWaves);
                }
              }
            }
            const nextList: LocalEnemyInterp[] = [];
            for (const se of g.enemies) {
              const prev = byId.get(se.id);
              if (prev) {
                const moveDx = se.x - prev.x;
                if (Math.abs(moveDx) > 0.35) {
                  prev.facing = moveDx >= 0 ? 1 : -1;
                }
                prev.hp = se.hp;
                prev.maxHp = se.maxHp;
                prev.wpIdx = se.wpIdx;
                prev.lane = se.lane;
                prev.slowUntil = se.slowUntil;
                prev.slowFactor = se.slowFactor;
                prev.stunUntil = se.stunUntil;
                prev.stunImmuneUntil = se.stunImmuneUntil ?? 0;
                prev.burnUntil = se.burnUntil;
                prev.revealedUntil = se.revealedUntil;
                prev.distanceTraveled = se.distanceTraveled;
                // Smoothly pull toward server position
                prev.x = prev.x + (se.x - prev.x) * 0.45;
                prev.y = prev.y + (se.y - prev.y) * 0.45;
                nextList.push(prev);
              } else {
                const lanePts = activeLanes[se.lane ?? 0] ?? wps;
                const nextWp = lanePts[se.wpIdx] ?? lanePts[1] ?? lanePts[0];
                const fDx = nextWp ? nextWp.x - se.x : 1;
                nextList.push({
                  ...se,
                  stunImmuneUntil: se.stunImmuneUntil ?? 0,
                  facing: fDx >= 0 ? 1 : -1,
                });
              }
            }
            simRef.current.enemies = nextList;
          } else {
            // Extrapolate smoothly between 250ms polls
            for (const e of simRef.current.enemies) {
              if (nowMs < e.stunUntil) continue;
              const lanePts = activeLanes[e.lane ?? 0] ?? wps;
              const slow = nowMs < e.slowUntil ? e.slowFactor : 1;
              const spd = e.speed * slow;
              const targetWp = lanePts[e.wpIdx];
              if (targetWp) {
                const dx = targetWp.x - e.x;
                const dy = targetWp.y - e.y;
                const dist = Math.hypot(dx, dy);
                if (Math.abs(dx) > 0.3) {
                  e.facing = dx >= 0 ? 1 : -1;
                }
                if (dist > 1) {
                  const stepDist = Math.min(dist, spd * effDt);
                  e.x += (dx / dist) * stepDist;
                  e.y += (dy / dist) * stepDist;
                } else if (e.wpIdx + 1 < lanePts.length) {
                  e.wpIdx += 1;
                }
              }
            }
          }
        } else {
          // HOST AUTHORITATIVE SIMULATION
          if (simRef.current.lastSimSeqFromServer < 0) {
            simRef.current.baseHpLocal = g.baseHp;
            simRef.current.enemies = g.enemies.map((e) => ({
              ...e,
              stunImmuneUntil: e.stunImmuneUntil ?? 0,
            }));
            simRef.current.lastSimSeqFromServer = g.simSeq;
          } else {
            simRef.current.baseHpLocal = Math.min(simRef.current.baseHpLocal, g.baseHp);
          }

          // Start wave plan when ACTIVE
          if (g.waveStatus === 'ACTIVE' && simRef.current.spawnedWaveNumber !== g.wave) {
            simRef.current.spawnedWaveNumber = g.wave;
            const nextPlan = buildTdsWavePlan(g.wave, g.difficulty);
            simRef.current.wavePlan = nextPlan;
            simRef.current.waveTotalCount = nextPlan.length;
            simRef.current.waveClearedCount = 0;
            simRef.current.waveCanSkipLocal = false;
            simRef.current.waveClearedSentFor = 0;
            simRef.current.spawnTimer = 0.25;
            soundFX.playTdsWave();
          }

          // Spawn enemies from wave plan (dual-lane alternation on maps with 2 lanes)
          if (g.waveStatus === 'ACTIVE' && simRef.current.wavePlan.length > 0) {
            simRef.current.spawnTimer -= effDt;
            const activePlayerCount = Math.max(1, room.players.length);
            const playerScale = getTdsPlayerDifficultyScale(activePlayerCount);
            while (simRef.current.spawnTimer <= 0 && simRef.current.wavePlan.length > 0) {
              const item = simRef.current.wavePlan.shift()!;
              const stats = getEnemyBaseStats(item.kind, g.wave, g.difficulty);
              simRef.current.enemyCounter += 1;
              const laneIdx = simRef.current.enemyCounter % activeLanes.length;
              const lanePts = activeLanes[laneIdx] ?? wps;
              const startWp = lanePts[0];
              const secondWp = lanePts[1] ?? startWp;
              const baseHp = item.hpOverride ?? Math.round(stats.hp * item.hpScale);
              const finalHp = Math.round(baseHp * playerScale);
              simRef.current.enemies.push({
                id: `e_${g.wave}_${simRef.current.enemyCounter}`,
                kind: item.kind,
                x: startWp.x,
                y: startWp.y,
                wpIdx: 1,
                lane: laneIdx,
                hp: finalHp,
                maxHp: finalHp,
                speed: stats.speed,
                armor: stats.armor,
                hidden: stats.hidden,
                revealedUntil: 0,
                slowUntil: 0,
                slowFactor: 1,
                stunUntil: 0,
                stunImmuneUntil: 0,
                burnUntil: 0,
                burnDps: 0,
                reward: stats.reward,
                distanceTraveled: 0,
                facing: secondWp.x - startWp.x >= 0 ? 1 : -1,
                waveOrigin: g.wave,
              });
              const nextItem = simRef.current.wavePlan[0];
              simRef.current.spawnTimer += nextItem ? nextItem.delay : 0.6;
            }
          }

          // Move enemies & apply burn/web slows
          const survived: LocalEnemyInterp[] = [];
          for (const e of simRef.current.enemies) {
            if (e.hp <= 0) continue;
            const lanePts = activeLanes[e.lane ?? 0] ?? wps;

            if (nowMs < e.burnUntil && e.burnDps > 0) {
              damageEnemy(e, e.burnDps * effDt, room.hostId, true, 1);
              if (e.hp <= 0) continue;
            }

            // Web zone slow
            for (const wz of simRef.current.webZones) {
              if (Math.hypot(e.x - wz.x, e.y - wz.y) <= wz.radius) {
                e.slowUntil = Math.max(e.slowUntil, nowMs + 400);
                const wzFactor = e.kind === 'boss' ? 0.75 : wz.electrified ? 0.45 : 0.45;
                e.slowFactor = Math.min(e.slowFactor, wzFactor);
              }
            }

            if (nowMs >= e.stunUntil) {
              const slow = nowMs < e.slowUntil ? e.slowFactor : 1;
              let rem = e.speed * slow * effDt;
              while (rem > 0 && e.wpIdx < lanePts.length) {
                const targetWp = lanePts[e.wpIdx];
                const dx = targetWp.x - e.x;
                const dy = targetWp.y - e.y;
                const dist = Math.hypot(dx, dy);
                if (Math.abs(dx) > 0.3) {
                  e.facing = dx >= 0 ? 1 : -1;
                }
                if (dist <= rem) {
                  e.x = targetWp.x;
                  e.y = targetWp.y;
                  e.distanceTraveled += dist;
                  rem -= dist;
                  e.wpIdx += 1;
                } else {
                  e.x += (dx / dist) * rem;
                  e.y += (dy / dist) * rem;
                  e.distanceTraveled += rem;
                  rem = 0;
                }
              }
            }

            if (e.wpIdx >= lanePts.length) {
              const leakDmg = e.kind === 'boss' ? 30 : e.kind === 'tank' ? 12 : 6;
              simRef.current.baseHpLocal = Math.max(0, simRef.current.baseHpLocal - leakDmg);
              for (const p of room.players) {
                simRef.current.pendingKillCash[p.id] =
                  (simRef.current.pendingKillCash[p.id] ?? 0) + e.reward;
              }
              if (e.waveOrigin === g.wave) {
                simRef.current.waveClearedCount += 1;
              }
              spawnBurstParticles(e.x, e.y, '#ef4444', 8, 110, 5);
              spawnBurstParticles(e.x, e.y, '#facc15', 4, 70, 3);
              continue;
            }

            survived.push(e);
          }
          simRef.current.enemies = survived;
        }

        // Precompute Siyoon Mystic Mandala aura buff & hidden reveal
        const siyoonAuras = g.towers
          .filter((t) => t.towerId === 'siyoon' && t.level >= 3)
          .map((t) => ({
            x: t.x,
            y: t.y,
            range: TDS_TOWER_DEFS.siyoon.levels[t.level].range,
            speedBoost: t.level >= 5 ? 1.4 : 1.25,
          }));

        if (isHost && siyoonAuras.length > 0) {
          for (const e of simRef.current.enemies) {
            if (e.hidden) {
              for (const a of siyoonAuras) {
                if (Math.hypot(e.x - a.x, e.y - a.y) <= a.range) {
                  e.revealedUntil = nowMs + 800;
                  break;
                }
              }
            }
          }
        }

        // Towers attack (Host authoritative damage + visual projectiles on BOTH Host & Non-Host!)
        for (const t of g.towers) {
          const def = TDS_TOWER_DEFS[t.towerId];
          const spec = def.levels[t.level] ?? def.levels[0];
          let speedBonus = 1;
          for (const a of siyoonAuras) {
            if (Math.hypot(t.x - a.x, t.y - a.y) <= a.range) {
              speedBonus = Math.max(speedBonus, a.speedBoost);
            }
          }

          const cdPrev = simRef.current.towerCooldowns.get(t.id) ?? 0;
          const nextCd = cdPrev - effDt * speedBonus;
          if (nextCd > 0) {
            simRef.current.towerCooldowns.set(t.id, nextCd);
            continue;
          }

          // Find target
          const candidates = simRef.current.enemies.filter((e) => {
            if (e.hp <= 0) return false;
            if (e.hidden && nowMs > e.revealedUntil && !spec.hidden) return false;
            return Math.hypot(e.x - t.x, e.y - t.y) <= spec.range;
          });

          if (candidates.length === 0) {
            simRef.current.towerCooldowns.set(t.id, 0);
            continue;
          }

          candidates.sort((a, b) => {
            if (t.targetMode === 'strong') return b.hp - a.hp;
            if (t.targetMode === 'last') return a.distanceTraveled - b.distanceTraveled;
            return b.distanceTraveled - a.distanceTraveled;
          });

          const target = candidates[0];
          simRef.current.towerCooldowns.set(t.id, spec.cooldown);

          const anim = simRef.current.towerAnims.get(t.id);
          const dx = target.x - t.x;
          const dy = target.y - t.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          if (anim) {
            anim.recoil = 1;
            anim.attackAnimTimer = 0.32;
            anim.shotCounter += 1;
            anim.facing = dx >= 0 ? 1 : -1;
            if (t.towerId === 'spaniel' || t.towerId === 'gibeom') {
              anim.hopY = 9;
              anim.lungeX = (dx / dist) * 5;
              anim.lungeY = (dy / dist) * 5;
            } else {
              anim.lungeX = (dx / dist) * 6;
              anim.lungeY = (dy / dist) * 6;
            }
          }

          const shotCount = anim?.shotCounter ?? 1;
          const isAwakened = t.level >= 3;

          if (t.ownerId === myIdRef.current || isHost) {
            const shotKind =
              t.towerId === 'guinea'
                ? 'seed'
                : t.towerId === 'spaniel'
                ? 'bark'
                : t.towerId === 'ostrich'
                ? 'sniper'
                : t.towerId === 'dohyun'
                ? 'web'
                : t.towerId === 'woobin'
                ? isAwakened
                  ? 'laser'
                  : 'seed'
                : t.towerId === 'gibeom'
                ? isAwakened
                  ? 'thunder'
                  : 'bark'
                : 'magic';
            soundFX.playTdsShot(shotKind);
          }

          // Execute concept-matched attacks & visuals!
          if (t.towerId === 'guinea') {
            if (!isAwakened) {
              // Lv.0~2: Machine-gun sunflower seeds & carrot chunks
              if (isHost) damageEnemy(target, spec.damage, t.ownerId, false);
              const seedFlight = Math.max(0.08, Math.min(0.45, dist / 520));
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 6,
                x: t.x,
                y: t.y - 6,
                vx: (dx / dist) * 520,
                vy: (dy / dist) * 520,
                life: seedFlight,
                maxLife: seedFlight,
                spin: 0,
                color: shotCount % 2 === 0 ? '#f97316' : '#fef08a',
                targetX: target.x,
                targetY: target.y,
                kind: 'seed',
              });
              spawnBurstParticles(target.x, target.y, '#fed7aa', 3, 65, 3);
            } else {
              // Lv.3~5: Captain Guinea Pig spinning star shield ricocheting up to 3 enemies
              const chainPts: Array<{ x: number; y: number }> = [{ x: t.x, y: t.y - 8 }];
              let curTarget: LocalEnemyInterp | null = target;
              const hitSet = new Set<string>();
              for (let bounce = 0; bounce < 3 && curTarget; bounce++) {
                hitSet.add(curTarget.id);
                chainPts.push({ x: curTarget.x, y: curTarget.y });
                if (isHost) {
                  damageEnemy(
                    curTarget,
                    spec.damage * (bounce === 0 ? 1 : 0.8),
                    t.ownerId,
                    false
                  );
                }
                pushRing({
                  x: curTarget.x,
                  y: curTarget.y,
                  r: 4,
                  maxR: 22,
                  color: '#60a5fa',
                  life: 0.22,
                  maxLife: 0.22,
                  lineWidth: 2,
                });
                const prevPt: LocalEnemyInterp = curTarget;
                curTarget =
                  simRef.current.enemies.find(
                    (e) =>
                      e.hp > 0 &&
                      !hitSet.has(e.id) &&
                      Math.hypot(e.x - prevPt.x, e.y - prevPt.y) <= 135
                  ) ?? null;
              }
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 8,
                x: t.x,
                y: t.y - 8,
                vx: (dx / dist) * 440,
                vy: (dy / dist) * 440,
                life: 0.36,
                maxLife: 0.36,
                spin: 0,
                color: '#ef4444',
                targetX: target.x,
                targetY: target.y,
                kind: 'shield',
                chainPts,
              });
              // Lv.5 every 4th hit blue shockwave (140 AoE damage)
              if (t.level >= 5 && shotCount % 4 === 0) {
                pushRing({
                  x: target.x,
                  y: target.y,
                  r: 8,
                  maxR: 70,
                  color: '#38bdf8',
                  life: 0.34,
                  maxLife: 0.34,
                  lineWidth: 4,
                });
                if (isHost) {
                  for (const e of simRef.current.enemies) {
                    if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 72) {
                      damageEnemy(e, 140, t.ownerId, false);
                    }
                  }
                }
              }
            }
          } else if (t.towerId === 'spaniel') {
            if (!isAwakened) {
              // Lv.0~2: Hop + sonic bark + 50px dirt/bone AoE
              const splashR = 50;
              if (isHost) {
                for (const e of simRef.current.enemies) {
                  if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= splashR) {
                    damageEnemy(e, spec.damage, t.ownerId, false);
                  }
                }
              }
              pushRing({
                x: target.x,
                y: target.y,
                r: 10,
                maxR: splashR,
                color: '#d97706',
                life: 0.28,
                maxLife: 0.28,
                lineWidth: 3,
              });
              spawnBurstParticles(target.x, target.y, '#b45309', 6, 95, 4);
              spawnBurstParticles(target.x, target.y, '#fef3c7', 2, 70, 4);
            } else {
              // Lv.3~5: Hulk Spaniel green gamma jump-smash (0.6s stun + 4.0s per-enemy stun immunity, Lv.5 85px triple crater)
              const craterR = t.level >= 5 ? 85 : 65;
              if (isHost) {
                for (const e of simRef.current.enemies) {
                  if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= craterR) {
                    damageEnemy(e, spec.damage, t.ownerId, false);
                    applyEnemyStun(e, 600, nowMs);
                  }
                }
              }
              const ringCnt = t.level >= 5 ? 3 : 2;
              for (let rIdx = 0; rIdx < ringCnt; rIdx++) {
                pushRing({
                  x: target.x,
                  y: target.y,
                  r: 12 + rIdx * 10,
                  maxR: craterR + rIdx * 8,
                  color: rIdx % 2 === 0 ? '#22c55e' : '#86efac',
                  life: 0.38 + rIdx * 0.08,
                  maxLife: 0.46,
                  lineWidth: 4,
                });
              }
              spawnBurstParticles(target.x, target.y, '#4ade80', 8, 120, 5);
            }
          } else if (t.towerId === 'ostrich') {
            if (!isAwakened) {
              // Lv.0~2: Neck sniper beak peck & tail feathers ignoring armor
              if (isHost) damageEnemy(target, spec.damage, t.ownerId, true);
              const featherFlight = Math.max(0.08, Math.min(0.32, dist / 760));
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 10,
                x: t.x,
                y: t.y - 10,
                vx: (dx / dist) * 760,
                vy: (dy / dist) * 760,
                life: featherFlight,
                maxLife: featherFlight,
                spin: 0,
                color: '#fb923c',
                targetX: target.x,
                targetY: target.y,
                kind: 'feather',
              });
              spawnBurstParticles(target.x, target.y, '#fdba74', 4, 85, 3);
            } else {
              // Lv.3~5: Hawkeye Ostrich purple-neon piercing energy arrow (up to 2 enemies, Lv.5 160 AoE explosion at tip)
              const endX = t.x + (dx / dist) * spec.range;
              const endY = t.y + (dy / dist) * spec.range;
              if (isHost) {
                let pierced = 0;
                for (const e of simRef.current.enemies) {
                  if (e.hp <= 0) continue;
                  const ldx = endX - t.x;
                  const ldy = endY - t.y;
                  const lSq = ldx * ldx + ldy * ldy || 1;
                  const proj = Math.max(0, Math.min(1, ((e.x - t.x) * ldx + (e.y - t.y) * ldy) / lSq));
                  const cx = t.x + proj * ldx;
                  const cy = t.y + proj * ldy;
                  if (Math.hypot(e.x - cx, e.y - cy) <= 24) {
                    damageEnemy(e, spec.damage, t.ownerId, true);
                    pierced++;
                    if (pierced >= 2) break;
                  }
                }
                if (t.level >= 5) {
                  for (const e of simRef.current.enemies) {
                    if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 68) {
                      damageEnemy(e, 160, t.ownerId, true);
                    }
                  }
                }
              }
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 8,
                x: t.x,
                y: t.y - 8,
                vx: 0,
                vy: 0,
                life: 0.24,
                maxLife: 0.24,
                spin: 0,
                color: '#c084fc',
                targetX: endX,
                targetY: endY,
                kind: 'arrow',
              });
              if (t.level >= 5) {
                pushRing({
                  x: target.x,
                  y: target.y,
                  r: 8,
                  maxR: 68,
                  color: '#a855f7',
                  life: 0.32,
                  maxLife: 0.32,
                  lineWidth: 4,
                });
              }
              spawnBurstParticles(target.x, target.y, '#d8b4fe', 5, 100, 4);
            }
          } else if (t.towerId === 'dohyun') {
            if (!isAwakened) {
              // Lv.0~2: 45% slow for 2.5s (25% on bosses)
              if (isHost) {
                for (const e of simRef.current.enemies) {
                  if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 52) {
                    damageEnemy(e, spec.damage, t.ownerId, false);
                    e.slowUntil = Math.max(e.slowUntil, nowMs + 2500);
                    e.slowFactor = Math.min(e.slowFactor, e.kind === 'boss' ? 0.75 : 0.55);
                  }
                }
              }
              pushRing({
                x: t.x,
                y: t.y,
                r: 10,
                maxR: 72,
                color: '#94a3b8',
                life: 0.35,
                maxLife: 0.35,
                lineWidth: 2,
              });
              const lintFlight = Math.max(0.1, Math.min(0.42, dist / 360));
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 4,
                x: t.x,
                y: t.y - 4,
                vx: (dx / dist) * 360,
                vy: (dy / dist) * 360,
                life: lintFlight,
                maxLife: lintFlight,
                spin: 0,
                color: '#334155',
                targetX: target.x,
                targetY: target.y,
                kind: 'lint',
              });
            } else {
              // Lv.3~5: Spider Dohyun 60px web bomb (55% slow, Lv.5 0.8s taser stun + 4.0s stun immunity)
              const webRadius = 60;
              if (isHost) {
                for (const e of simRef.current.enemies) {
                  if (e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= webRadius) {
                    damageEnemy(e, spec.damage, t.ownerId, false);
                    e.slowUntil = Math.max(e.slowUntil, nowMs + 2800);
                    e.slowFactor = Math.min(e.slowFactor, e.kind === 'boss' ? 0.72 : 0.45);
                    if (t.level >= 5) {
                      applyEnemyStun(e, 800, nowMs);
                    }
                  }
                }
              }
              if (simRef.current.webZones.length >= 10) simRef.current.webZones.shift();
              simRef.current.webZones.push({
                x: target.x,
                y: target.y,
                radius: webRadius,
                life: 2.2,
                maxLife: 2.2,
                electrified: t.level >= 5,
              });
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 6,
                x: t.x,
                y: t.y - 6,
                vx: 0,
                vy: 0,
                life: 0.22,
                maxLife: 0.22,
                spin: 0,
                color: t.level >= 5 ? '#38bdf8' : '#e2e8f0',
                targetX: target.x,
                targetY: target.y,
                kind: 'web',
              });
            }
          } else if (t.towerId === 'woobin') {
            if (!isAwakened) {
              // Lv.0~2: Glasses-glint sparkle + spinning gridded golden-brown Butter Waffle biscuit
              if (isHost) {
                damageEnemy(target, spec.damage, t.ownerId, false);
                for (const e of simRef.current.enemies) {
                  if (e.id !== target.id && e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 44) {
                    damageEnemy(e, spec.damage * 0.45, t.ownerId, false);
                  }
                }
              }
              spawnBurstParticles(t.x + (anim?.facing ?? 1) * 4, t.y - 14, '#ffffff', 4, 45, 3);
              const waffleFlight = Math.max(0.1, Math.min(0.42, dist / 430));
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 6,
                x: t.x,
                y: t.y - 6,
                vx: (dx / dist) * 430,
                vy: (dy / dist) * 430,
                life: waffleFlight,
                maxLife: waffleFlight,
                spin: 0,
                color: '#d97706',
                targetX: target.x,
                targetY: target.y,
                kind: 'waffle',
              });
              spawnBurstParticles(target.x, target.y, '#fcd34d', 6, 95, 3);
            } else {
              // Lv.3~5: Iron Woobin cyan-blue Repulsor Laser Beams (+ Lv.5 every 5th shot 520 DMG Chest Unibeam)
              const isUnibeam = t.level >= 5 && shotCount % 5 === 0;
              if (isUnibeam) {
                const endX = t.x + (dx / dist) * (spec.range + 60);
                const endY = t.y + (dy / dist) * (spec.range + 60);
                if (isHost) {
                  const ldx = endX - t.x;
                  const ldy = endY - t.y;
                  const lSq = ldx * ldx + ldy * ldy || 1;
                  for (const e of simRef.current.enemies) {
                    if (e.hp <= 0) continue;
                    const proj = Math.max(0, Math.min(1, ((e.x - t.x) * ldx + (e.y - t.y) * ldy) / lSq));
                    const cx = t.x + proj * ldx;
                    const cy = t.y + proj * ldy;
                    if (Math.hypot(e.x - cx, e.y - cy) <= 32) {
                      damageEnemy(e, 520, t.ownerId, true);
                    }
                  }
                }
                simRef.current.projectiles.push({
                  id: `p_${Math.random()}`,
                  towerId: t.towerId,
                  level: t.level,
                  startX: t.x,
                  startY: t.y - 6,
                  x: t.x,
                  y: t.y - 6,
                  vx: 0,
                  vy: 0,
                  life: 0.28,
                  maxLife: 0.28,
                  spin: 0,
                  color: '#38bdf8',
                  targetX: endX,
                  targetY: endY,
                  kind: 'unibeam',
                });
                spawnBurstParticles(target.x, target.y, '#facc15', 8, 120, 4);
              } else {
                if (isHost) damageEnemy(target, spec.damage, t.ownerId, false);
                simRef.current.projectiles.push({
                  id: `p_${Math.random()}`,
                  towerId: t.towerId,
                  level: t.level,
                  startX: t.x,
                  startY: t.y - 6,
                  x: t.x,
                  y: t.y - 6,
                  vx: 0,
                  vy: 0,
                  life: 0.18,
                  maxLife: 0.18,
                  spin: 0,
                  color: '#22d3ee',
                  targetX: target.x,
                  targetY: target.y,
                  kind: 'laser',
                });
                spawnBurstParticles(target.x, target.y, '#67e8f9', 5, 90, 4);
              }
            }
          } else if (t.towerId === 'gibeom') {
            if (!isAwakened) {
              // Lv.0~2: Belly-bump body slam creating orange wave + gentle knockback (bosses immune)
              if (isHost) {
                for (const e of simRef.current.enemies) {
                  if (e.hp > 0 && Math.hypot(e.x - t.x, e.y - t.y) <= spec.range) {
                    damageEnemy(e, spec.damage, t.ownerId, false);
                    if (e.kind !== 'boss') {
                      const lanePts = activeLanes[e.lane ?? 0] ?? wps;
                      const prevWp = lanePts[Math.max(0, e.wpIdx - 1)];
                      const bdx = prevWp.x - e.x;
                      const bdy = prevWp.y - e.y;
                      const bDist = Math.hypot(bdx, bdy);
                      if (bDist > 2) {
                        const push = Math.min(14, bDist * 0.4);
                        e.x += (bdx / bDist) * push;
                        e.y += (bdy / bDist) * push;
                        e.distanceTraveled = Math.max(0, e.distanceTraveled - push);
                      }
                    }
                  }
                }
              }
              pushRing({
                x: t.x,
                y: t.y + 4,
                r: 14,
                maxR: spec.range,
                color: '#fb923c',
                life: 0.34,
                maxLife: 0.34,
                lineWidth: 4,
              });
              spawnBurstParticles(t.x, t.y + 6, '#fdba74', 6, 95, 4);
            } else {
              // Lv.3~5: Thor Gibeom Mjolnir chain-lightning jumping up to 4 enemies (+ Lv.5 Bifrost Thunder Storm +60% Boss dmg)
              const chainPts: Array<{ x: number; y: number }> = [{ x: t.x, y: t.y - 12 }];
              let curTarget: LocalEnemyInterp | null = target;
              const hitSet = new Set<string>();
              const bossMult = t.level >= 5 ? 1.6 : 1.15;
              for (let jump = 0; jump < 4 && curTarget; jump++) {
                hitSet.add(curTarget.id);
                chainPts.push({ x: curTarget.x, y: curTarget.y });
                if (isHost) {
                  damageEnemy(
                    curTarget,
                    spec.damage * (jump === 0 ? 1 : 0.78),
                    t.ownerId,
                    true,
                    bossMult
                  );
                  if (t.level >= 4) {
                    curTarget.slowUntil = Math.max(curTarget.slowUntil, nowMs + 900);
                    curTarget.slowFactor = Math.min(curTarget.slowFactor, 0.7);
                  }
                }
                if (t.level >= 5) {
                  // Bifrost Thunder Pillar visual
                  simRef.current.projectiles.push({
                    id: `p_${Math.random()}`,
                    towerId: t.towerId,
                    level: t.level,
                    startX: curTarget.x,
                    startY: Math.max(0, curTarget.y - 130),
                    x: curTarget.x,
                    y: Math.max(0, curTarget.y - 130),
                    vx: 0,
                    vy: 0,
                    life: 0.24,
                    maxLife: 0.24,
                    spin: 0,
                    color: '#bae6fd',
                    targetX: curTarget.x,
                    targetY: curTarget.y,
                    kind: 'lightning',
                    chainPts: [
                      { x: curTarget.x, y: Math.max(0, curTarget.y - 130) },
                      { x: curTarget.x + 8, y: curTarget.y - 65 },
                      { x: curTarget.x, y: curTarget.y },
                    ],
                  });
                }
                const prevPt: LocalEnemyInterp = curTarget;
                curTarget =
                  simRef.current.enemies.find(
                    (e) =>
                      e.hp > 0 &&
                      !hitSet.has(e.id) &&
                      Math.hypot(e.x - prevPt.x, e.y - prevPt.y) <= 155
                  ) ?? null;
              }
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 10,
                x: t.x,
                y: t.y - 10,
                vx: 0,
                vy: 0,
                life: 0.22,
                maxLife: 0.22,
                spin: 0,
                color: '#38bdf8',
                targetX: target.x,
                targetY: target.y,
                kind: 'lightning',
                chainPts,
              });
              spawnBurstParticles(target.x, target.y, '#7dd3fc', 6, 110, 4);
            }
          } else if (t.towerId === 'siyoon') {
            if (!isAwakened) {
              // Lv.0~2: Floating pixel smoke rings & glowing embers (light burn/slow)
              if (isHost) {
                damageEnemy(target, spec.damage, t.ownerId, false);
                target.burnUntil = Math.max(target.burnUntil, nowMs + 2500);
                target.burnDps = Math.max(target.burnDps, 6 + t.level * 4);
                target.slowUntil = Math.max(target.slowUntil, nowMs + 1400);
                target.slowFactor = Math.min(target.slowFactor, 0.78);
              }
              const smokeFlight = Math.max(0.12, Math.min(0.42, dist / 340));
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 8,
                x: t.x,
                y: t.y - 8,
                vx: (dx / dist) * 340,
                vy: (dy / dist) * 340,
                life: smokeFlight,
                maxLife: smokeFlight,
                spin: 0,
                color: '#cbd5e1',
                targetX: target.x,
                targetY: target.y,
                kind: 'smoke',
              });
              spawnBurstParticles(target.x, target.y, '#fb923c', 4, 60, 3);
            } else {
              // Lv.3~5: Dr. Siyoon Mystic Mandala runes & Lv.5 Eldritch mystic whips
              if (isHost) {
                damageEnemy(target, spec.damage, t.ownerId, true);
                target.revealedUntil = Math.max(target.revealedUntil, nowMs + 2000);
                if (t.level >= 5) {
                  for (const e of simRef.current.enemies) {
                    if (e.id !== target.id && e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) <= 68) {
                      damageEnemy(e, spec.damage * 0.6, t.ownerId, true);
                    }
                  }
                }
              }
              const mandalaFlight = Math.max(0.1, Math.min(0.38, dist / 440));
              simRef.current.projectiles.push({
                id: `p_${Math.random()}`,
                towerId: t.towerId,
                level: t.level,
                startX: t.x,
                startY: t.y - 6,
                x: t.x,
                y: t.y - 6,
                vx: (dx / dist) * 440,
                vy: (dy / dist) * 440,
                life: mandalaFlight,
                maxLife: mandalaFlight,
                spin: 0,
                color: '#f59e0b',
                targetX: target.x,
                targetY: target.y,
                kind: 'mandala',
              });
              pushRing({
                x: target.x,
                y: target.y,
                r: 6,
                maxR: 36,
                color: '#fbbf24',
                life: 0.28,
                maxLife: 0.28,
                lineWidth: 2,
              });
            }
          }
        }

        // Update projectiles, particles, rings, web zones
        const nextProj: LocalProjectile[] = [];
        for (const p of simRef.current.projectiles) {
          p.life -= dt;
          if (p.life <= 0) {
            if (p.kind === 'lint') {
              spawnBurstParticles(p.targetX, p.targetY, '#334155', 5, 55, 5);
              pushRing({
                x: p.targetX,
                y: p.targetY,
                r: 6,
                maxR: 48,
                color: '#64748b',
                life: 0.4,
                maxLife: 0.4,
                lineWidth: 2,
              });
            } else if (p.kind === 'waffle') {
              spawnBurstParticles(p.targetX, p.targetY, '#fde047', 4, 80, 3);
            }
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.spin += dt * 16;
          nextProj.push(p);
        }
        simRef.current.projectiles = nextProj;

        const nextPart: LocalParticle[] = [];
        for (const pt of simRef.current.particles) {
          pt.life -= dt;
          if (pt.life <= 0) continue;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          if (pt.gravity) pt.vy += pt.gravity * dt;
          nextPart.push(pt);
        }
        simRef.current.particles = nextPart;

        const nextRings: LocalRing[] = [];
        for (const rg of simRef.current.rings) {
          rg.life -= dt;
          if (rg.life <= 0) continue;
          const t = 1 - rg.life / rg.maxLife;
          rg.r = rg.r + (rg.maxR - rg.r) * Math.min(1, t * 0.45);
          nextRings.push(rg);
        }
        simRef.current.rings = nextRings;

        const nextWebs: LocalWebZone[] = [];
        for (const wz of simRef.current.webZones) {
          wz.life -= dt;
          if (wz.life > 0) nextWebs.push(wz);
        }
        simRef.current.webZones = nextWebs;

        const nextDeaths: LocalDeathAnim[] = [];
        for (const da of simRef.current.deathAnims) {
          da.life -= dt;
          if (da.life > 0) nextDeaths.push(da);
        }
        simRef.current.deathAnims = nextDeaths;

        // Host: Test Bot ally auto-placement & upgrades + Periodic state sync
        if (isHost) {
          const bots = room.players.filter((p) => p.isBot);
          if (bots.length > 0 && nowMs - simRef.current.lastBotBuildAt >= 2600) {
            simRef.current.lastBotBuildAt = nowMs;
            const bot = bots[0];
            const botCash = g.cashByPlayer[bot.id] ?? 0;
            const botTowers = g.towers.filter((t) => t.ownerId === bot.id);
            const countOf = (id: TdsTowerId) => botTowers.filter((t) => t.towerId === id).length;
            if (botTowers.length < 5 && botCash >= 100) {
              const tPick: TdsTowerId =
                botCash >= 240 && countOf('ostrich') < 2
                  ? 'ostrich'
                  : botCash >= 200 && countOf('spaniel') < 2
                  ? 'spaniel'
                  : 'guinea';
              const defPick = TDS_TOWER_DEFS[tPick];
              if (botCash >= defPick.placeCost && countOf(tPick) < defPick.maxPerPlayer) {
                for (let tries = 0; tries < 25; tries++) {
                  const rx = Math.round(70 + Math.random() * (TDS_WORLD_W - 140));
                  const ry = Math.round(60 + Math.random() * (TDS_WORLD_H - 120));
                  if (isValidTdsBuildSpot(g.selectedMap, rx, ry, g.towers, activeLanes)) {
                    onActionRef.current('bot_place', {
                      botId: bot.id,
                      towerId: tPick,
                      x: rx,
                      y: ry,
                    }).catch(() => {});
                    break;
                  }
                }
              }
            } else if (botTowers.length > 0) {
              const upgradeCandidate = botTowers.find(
                (t) =>
                  t.level < 5 && botCash >= TDS_TOWER_DEFS[t.towerId].levels[t.level + 1].upgradeCost
              );
              if (upgradeCandidate) {
                onActionRef.current('bot_upgrade', {
                  botId: bot.id,
                  placedId: upgradeCandidate.id,
                }).catch(() => {});
              }
            }
          }

          const waveDone =
            g.waveStatus === 'ACTIVE' &&
            simRef.current.spawnedWaveNumber === g.wave &&
            simRef.current.wavePlan.length === 0 &&
            simRef.current.enemies.length === 0;
          const waveCanSkipNow =
            g.waveStatus === 'ACTIVE' &&
            g.wave < g.maxWaves &&
            simRef.current.spawnedWaveNumber === g.wave &&
            (simRef.current.wavePlan.length === 0 ||
              (simRef.current.waveTotalCount > 0 &&
                simRef.current.waveClearedCount / simRef.current.waveTotalCount >= 0.7));
          const waveCanSkipFlipped = waveCanSkipNow && !simRef.current.waveCanSkipLocal;
          simRef.current.waveCanSkipLocal = waveCanSkipNow;
          const baseDead = simRef.current.baseHpLocal <= 0;
          const shouldSyncNow =
            baseDead ||
            waveCanSkipFlipped ||
            (waveDone && simRef.current.waveClearedSentFor !== g.wave) ||
            nowMs - simRef.current.lastSyncAt >= 280;

          if (shouldSyncNow) {
            simRef.current.lastSyncAt = nowMs;
            const killCashDelta = { ...simRef.current.pendingKillCash };
            const damageDelta = { ...simRef.current.pendingDamage };
            const killsDelta = { ...simRef.current.pendingKills };
            simRef.current.pendingKillCash = {};
            simRef.current.pendingDamage = {};
            simRef.current.pendingKills = {};

            const waveCleared = waveDone && simRef.current.waveClearedSentFor !== g.wave;
            if (waveCleared) {
              simRef.current.waveClearedSentFor = g.wave;
            }

            const compactEnemies: TdsEnemyState[] = simRef.current.enemies.slice(0, 45).map((e) => {
              const { facing: _facing, waveOrigin: _waveOrigin, ...rest } = e;
              return {
                ...rest,
                x: Math.round(e.x),
                y: Math.round(e.y),
                hp: Math.round(e.hp),
                distanceTraveled: Math.round(e.distanceTraveled),
              };
            });

            onActionRef
              .current('sync_sim', {
                baseHp: simRef.current.baseHpLocal,
                enemies: compactEnemies,
                killCashDelta,
                damageDelta,
                killsDelta,
                waveCleared,
                clearedWave: waveCleared ? g.wave : undefined,
                waveCanSkip: waveCanSkipNow,
              })
              .catch(() => {});
          }
        }
      };

      const renderFrame = (nowMs: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;

        const room = latestRoomRef.current;
        const g = room?.activeGame?.type === 'tds' ? room.activeGame : null;
        if (!g || g.phase !== 'PLAYING') return;

        // 1. Pre-baked offscreen pixel map background
        if (simRef.current.mapCanvas) {
          ctx.drawImage(simRef.current.mapCanvas, 0, 0);
        } else {
          ctx.fillStyle = '#18181b';
          ctx.fillRect(0, 0, TDS_WORLD_W, TDS_WORLD_H);
        }

        const nowSec = nowMs / 1000;
        const spriteReg = spritesRef.current;

        const drawSpriteSafe = (
          spr: { canvas: HTMLCanvasElement; width: number; height: number } | null | undefined,
          dx: number,
          dy: number,
          dw: number,
          dh: number
        ): boolean => {
          if (!spr || !spr.canvas || spr.canvas.width < 1 || spr.canvas.height < 1 || dw < 1 || dh < 1) {
            return false;
          }
          try {
            ctx.drawImage(spr.canvas, dx, dy, dw, dh);
            return true;
          } catch {
            return false;
          }
        };

        // 1.5 Animated Dotted Enemy Path Guide (during PREP and first 8s of Wave 1)
        const showPathGuide =
          g.waveStatus === 'PREP' ||
          (g.wave === 1 &&
            simRef.current.wave1StartedAt > 0 &&
            nowMs - simRef.current.wave1StartedAt <= 8000);
        if (showPathGuide) {
          const guideLanes = getActiveLanes(g);
          ctx.save();
          const dashOffset = -((nowSec * 36) % 20);
          for (const lane of guideLanes) {
            if (lane.length < 2) continue;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.setLineDash([10, 10]);
            ctx.lineDashOffset = dashOffset;
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(lane[0].x, lane[0].y);
            for (let i = 1; i < lane.length; i++) ctx.lineTo(lane[i].x, lane[i].y);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.setLineDash([]);

            // Geometric pixel directional arrows along segments (every ~95px)
            for (let i = 0; i < lane.length - 1; i++) {
              const p0 = lane[i];
              const p1 = lane[i + 1];
              const sdx = p1.x - p0.x;
              const sdy = p1.y - p0.y;
              const sLen = Math.hypot(sdx, sdy);
              if (sLen < 35) continue;
              const ang = Math.atan2(sdy, sdx);
              const steps = Math.max(1, Math.floor(sLen / 95));
              for (let k = 1; k <= steps; k++) {
                const frac = k / (steps + 1);
                const ax = p0.x + sdx * frac;
                const ay = p0.y + sdy * frac;
                ctx.save();
                ctx.translate(ax, ay);
                ctx.rotate(ang);
                ctx.fillStyle = '#09090b';
                ctx.beginPath();
                ctx.moveTo(7, 0);
                ctx.lineTo(-5, -6);
                ctx.lineTo(-5, 6);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = '#fde047';
                ctx.beginPath();
                ctx.moveTo(5, 0);
                ctx.lineTo(-4, -4);
                ctx.lineTo(-4, 4);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
              }
            }
          }
          ctx.restore();
        }

        // 2. Persistent Spiderweb slow zones
        for (const wz of simRef.current.webZones) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.85, wz.life / wz.maxLife);
          ctx.strokeStyle = wz.electrified ? '#67e8f9' : '#e2e8f0';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(wz.x, wz.y, wz.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(wz.x, wz.y, wz.radius * 0.55, 0, Math.PI * 2);
          ctx.stroke();
          for (let a = 0; a < 6; a++) {
            const ang = (Math.PI * 2 * a) / 6;
            ctx.beginPath();
            ctx.moveTo(wz.x, wz.y);
            ctx.lineTo(wz.x + Math.cos(ang) * wz.radius, wz.y + Math.sin(ang) * wz.radius);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3. Dr. Siyoon Mystic Mandala aura rings + Selected tower range indicator
        for (const t of g.towers) {
          const def = TDS_TOWER_DEFS[t.towerId];
          const spec = def.levels[t.level] ?? def.levels[0];
          if (t.towerId === 'siyoon' && t.level >= 3) {
            ctx.save();
            ctx.strokeStyle = t.level >= 5 ? '#f59e0b' : '#fbbf24';
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.28 + Math.sin(nowSec * 4) * 0.08;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.arc(t.x, t.y, spec.range, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
          if (selectedPlacedIdRef.current === t.id) {
            ctx.save();
            ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(t.x, t.y, spec.range, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }

        // 4. Placement Ghost preview
        const deckTower = selectedDeckTowerRef.current;
        if (deckTower && simRef.current.hoverInside) {
          const hx = Math.round(simRef.current.hoverX);
          const hy = Math.round(simRef.current.hoverY);
          const myOwnedCount = g.towers.filter(
            (t) => t.ownerId === myIdRef.current && t.towerId === deckTower
          ).length;
          const capReached = myOwnedCount >= TDS_TOWER_DEFS[deckTower].maxPerPlayer;
          const activeLanes = getActiveLanes(g);
          const valid = !capReached && isValidTdsBuildSpot(g.selectedMap, hx, hy, g.towers, activeLanes);
          const spec = TDS_TOWER_DEFS[deckTower].levels[0];

          ctx.save();
          ctx.fillStyle = valid ? 'rgba(34, 197, 94, 0.18)' : 'rgba(239, 68, 68, 0.22)';
          ctx.strokeStyle = valid ? '#4ade80' : '#f87171';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(hx, hy, spec.range, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          const spr = spriteReg?.[deckTower]?.base;
          if (spr) {
            ctx.globalAlpha = valid ? 0.85 : 0.45;
            const drawH = (deckTower === 'ostrich' ? 56 : 46) * (spr.relScale || 1);
            const drawW = Math.round((spr.width / Math.max(1, spr.height)) * drawH);
            const ghostX = hx - Math.round((spr.anchorX ?? 0.5) * drawW);
            const ghostY = hy + 15 - Math.round(drawH);
            drawSpriteSafe(spr, ghostX, ghostY, drawW, drawH);
          }
          ctx.restore();
        }

        // 4.5 Spawn Portals (Col 0, 64x64px) centered at exact start coordinates of every lane
        const activeLanes = getActiveLanes(g);
        const portalSprites = portalsRef.current;
        if (portalSprites?.portal) {
          const pSpr = portalSprites.portal;
          const pScale = 64 / Math.max(1, Math.max(pSpr.width, pSpr.height));
          const pw = Math.max(1, Math.round(pSpr.width * pScale));
          const ph = Math.max(1, Math.round(pSpr.height * pScale));
          const seenStarts = new Set<string>();
          for (const lane of activeLanes) {
            const startPt = lane[0];
            if (!startPt) continue;
            const key = `${Math.round(startPt.x)},${Math.round(startPt.y)}`;
            if (seenStarts.has(key)) continue;
            seenStarts.add(key);
            const px = Math.round(startPt.x - pw / 2);
            const py = Math.round(startPt.y - ph / 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
            ctx.fillRect(px + 6, Math.round(startPt.y + ph / 2 - 7), Math.max(8, pw - 12), 7);
            drawSpriteSafe(pSpr, px, py, pw, ph);
          }
        }

        // 5. Monster Death Collapse Animations (Cols 5..8, 0.65s) + Live Enemies (Cols 0..4)
        const monsterReg = monstersRef.current;
        for (const da of simRef.current.deathAnims) {
          const meta = getMonsterVisualMeta(da.kind, da.wave, da.maxWaves);
          const animSet = monsterReg?.[meta.key];
          if (!animSet || !animSet.death[0]?.canvas) continue;
          const frameIdx = Math.min(3, Math.floor(((da.maxLife - da.life) / da.maxLife) * 4));
          const spr = animSet.death[frameIdx] ?? animSet.death[3];
          const rowScale = meta.targetH / Math.max(1, animSet.walkRefH);
          const dw = Math.max(1, Math.round(spr.width * rowScale));
          const dh = Math.max(1, Math.round(spr.height * rowScale));

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, da.life / 0.18));
          ctx.translate(Math.round(da.x), Math.round(da.y + 12));
          if (da.facing < 0) {
            ctx.scale(-1, 1);
          }
          drawSpriteSafe(spr, -Math.round((spr.anchorX ?? 0.5) * dw), -dh, dw, dh);
          ctx.restore();
        }

        for (const e of simRef.current.enemies) {
          if (e.hp > 0) drawEnemyPixel(ctx, e, nowSec, monsterReg, g.wave, g.maxWaves);
        }

        // 5.5 Red-Banner Base Castle (Col 1, 76x76px) at exact final endpoint + crisp pixel BASE HP bar
        const seenEnds = new Set<string>();
        const endPts: Array<{ x: number; y: number }> = [];
        for (const lane of activeLanes) {
          const endPt = lane[lane.length - 1];
          if (!endPt) continue;
          const key = `${Math.round(endPt.x)},${Math.round(endPt.y)}`;
          if (!seenEnds.has(key)) {
            seenEnds.add(key);
            endPts.push(endPt);
          }
        }
        const curBaseHp =
          room?.hostId === myIdRef.current
            ? Math.max(0, Math.round(simRef.current.baseHpLocal))
            : Math.max(0, Math.round(g.baseHp));
        const maxBaseHp = Math.max(1, Math.round(g.maxBaseHp));
        const baseHpRatio = Math.max(0, Math.min(1, curBaseHp / maxBaseHp));

        for (const endPt of endPts) {
          const cSpr = portalSprites?.castle;
          let castleW = 76;
          let castleH = 76;
          if (cSpr) {
            const cScale = 76 / Math.max(1, Math.max(cSpr.width, cSpr.height));
            castleW = Math.max(1, Math.round(cSpr.width * cScale));
            castleH = Math.max(1, Math.round(cSpr.height * cScale));
            const cx = Math.round(endPt.x - castleW / 2);
            const cy = Math.round(endPt.y - castleH / 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
            ctx.fillRect(cx + 6, Math.round(endPt.y + castleH / 2 - 8), Math.max(10, castleW - 12), 8);
            drawSpriteSafe(cSpr, cx, cy, castleW, castleH);
          } else {
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(Math.round(endPt.x - 24), Math.round(endPt.y - 24), 48, 48);
          }

          // Crisp pixel BASE HP bar right above the castle roof
          const roofY = Math.round(endPt.y - castleH / 2);
          const barW = 68;
          const barH = 6;
          const barX = Math.max(4, Math.min(TDS_WORLD_W - barW - 4, Math.round(endPt.x - barW / 2)));
          const barY = Math.max(14, roofY - 10);
          const centerX = barX + Math.round(barW / 2);

          ctx.save();
          ctx.font = 'bold 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
          ctx.fillRect(centerX - 34, barY - 11, 68, 10);
          ctx.fillStyle =
            baseHpRatio > 0.5 ? '#fde047' : baseHpRatio > 0.25 ? '#fb923c' : '#fca5a5';
          ctx.fillText(`BASE HP ${curBaseHp}`, centerX, barY - 1);

          ctx.fillStyle = '#09090b';
          ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
          ctx.fillStyle = '#27272a';
          ctx.fillRect(barX, barY, barW, barH);
          ctx.fillStyle =
            baseHpRatio > 0.5 ? '#22c55e' : baseHpRatio > 0.25 ? '#f59e0b' : '#ef4444';
          ctx.fillRect(barX, barY, Math.round(barW * baseHpRatio), barH);
          ctx.restore();
        }

        // 6. Towers (Ostrich: 44x56 / 48x60 proportional; Others: 46 / 52; feet-anchored + stars BELOW base ring)
        for (const t of g.towers) {
          const def = TDS_TOWER_DEFS[t.towerId];
          const anim = simRef.current.towerAnims.get(t.id);
          const isHero = t.level >= 3;
          const attackFrameIdx =
            (anim?.attackAnimTimer ?? 0) > 0
              ? Math.min(3, Math.floor(((0.32 - (anim?.attackAnimTimer ?? 0)) / 0.32) * 4))
              : 0;
          const spr = spriteReg
            ? isHero
              ? spriteReg[t.towerId].heroFrames[attackFrameIdx]
              : spriteReg[t.towerId].baseFrames[attackFrameIdx]
            : null;

          const tx = Math.round(t.x + (anim?.lungeX ?? 0));
          const ty = Math.round(t.y - (anim?.hopY ?? 0) + (anim?.lungeY ?? 0));

          // Ground pedestal shadow + Hero aura
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.fillRect(tx - 15, t.y + 12, 30, 7);

          if (isHero) {
            ctx.strokeStyle = def.heroColor;
            ctx.lineWidth = 2;
            ctx.strokeRect(tx - 18, t.y + 8, 36, 10);
          }

          if (spr) {
            const targetBaseH =
              t.towerId === 'ostrich' ? (isHero ? 60 : 56) : isHero ? 52 : 46;
            const baseH = targetBaseH * (spr.relScale || 1);
            const aspect = spr.width / Math.max(1, spr.height);
            const recoilScaleX = 1 + (anim?.recoil ?? 0) * 0.1;
            const recoilScaleY = 1 - (anim?.recoil ?? 0) * 0.08;
            const dw = Math.round(baseH * aspect * recoilScaleX);
            const dh = Math.round(baseH * recoilScaleY);
            const drawX = -Math.round((spr.anchorX ?? 0.5) * dw);
            const drawY = -dh;

            ctx.save();
            ctx.translate(tx, ty + 15);
            if ((anim?.facing ?? 1) < 0) {
              ctx.scale(-1, 1);
            }
            if (!drawSpriteSafe(spr, drawX, drawY, dw, dh)) {
              ctx.fillStyle = isHero ? def.heroColor : def.accentColor;
              ctx.fillRect(-13, -32, 26, 30);
            }
            ctx.restore();
          } else {
            ctx.fillStyle = isHero ? def.heroColor : def.accentColor;
            ctx.fillRect(tx - 13, ty - 17, 26, 30);
          }

          // Yellow/Cyan pixel level stars rendered BELOW the tower's base ring (never overlapping faces)
          const starCount = t.level > 0 ? t.level : 1;
          const starStep = 7;
          const totalStarW = (starCount - 1) * starStep + 5;
          const starStartX = Math.round(t.x - totalStarW / 2);
          const starY = Math.min(TDS_WORLD_H - 8, t.y + 21);
          ctx.fillStyle = 'rgba(9, 9, 11, 0.72)';
          ctx.fillRect(starStartX - 2, starY - 1, totalStarW + 4, 7);
          for (let sIdx = 0; sIdx < starCount; sIdx++) {
            const sx = starStartX + sIdx * starStep;
            const fill = t.level === 0 ? '#94a3b8' : isHero ? '#facc15' : '#38bdf8';
            ctx.fillStyle = fill;
            // Crisp 5x5 pixel star cross
            ctx.fillRect(sx + 2, starY, 1, 5);
            ctx.fillRect(sx, starY + 2, 5, 1);
            ctx.fillStyle = t.level === 0 ? '#cbd5e1' : isHero ? '#fef9c3' : '#bae6fd';
            ctx.fillRect(sx + 1, starY + 1, 3, 3);
          }

          if (anim && anim.awakenTimer > 0) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, anim.awakenTimer);
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3;
            ctx.strokeRect(tx - 26, ty - 32, 52, 52);
            ctx.restore();
          }
        }

        // 7. Clean, Crisp Pixel Projectiles & Skill Effects
        for (const p of simRef.current.projectiles) {
          const progress = Math.max(0, Math.min(1, 1 - p.life / Math.max(0.01, p.maxLife)));

          if (p.kind === 'seed') {
            // Golden-brown pixel sunflower seed angled along flight vector
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.atan2(p.vy, p.vx));
            ctx.fillStyle = '#09090b';
            ctx.fillRect(-6, -4, 12, 8);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(-5, -3, 10, 6);
            ctx.fillStyle = p.color;
            ctx.fillRect(-3, -2, 6, 4);
            ctx.fillStyle = '#fef9c3';
            ctx.fillRect(-2, -1, 4, 2);
            ctx.restore();
          } else if (p.kind === 'shield') {
            let sx = p.x;
            let sy = p.y;
            if (p.chainPts && p.chainPts.length >= 2) {
              ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(p.chainPts[0].x, p.chainPts[0].y);
              for (let i = 1; i < p.chainPts.length; i++) {
                ctx.lineTo(p.chainPts[i].x, p.chainPts[i].y);
              }
              ctx.stroke();

              // Interpolate spinning shield smoothly along ricochet chain
              const segCount = p.chainPts.length - 1;
              const scaled = progress * segCount;
              const segIdx = Math.min(segCount - 1, Math.floor(scaled));
              const segFrac = scaled - segIdx;
              const a = p.chainPts[segIdx];
              const b = p.chainPts[segIdx + 1];
              sx = a.x + (b.x - a.x) * segFrac;
              sy = a.y + (b.y - a.y) * segFrac;
            }
            // Crisp spinning red-white-blue pixel Captain star shield
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(p.spin * 1.4);
            ctx.fillStyle = '#09090b';
            ctx.fillRect(-11, -11, 22, 22);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(-10, -10, 20, 20);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-7, -7, 14, 14);
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(-5, -5, 10, 10);
            ctx.fillStyle = '#2563eb';
            ctx.fillRect(-3, -3, 6, 6);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-1, -3, 2, 6);
            ctx.fillRect(-3, -1, 6, 2);
            ctx.restore();
          } else if (p.kind === 'feather') {
            // Fast white supersonic beak-thrust streak
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.atan2(p.vy, p.vx));
            ctx.fillStyle = 'rgba(224, 242, 254, 0.7)';
            ctx.fillRect(-10, -3, 18, 6);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-7, -2, 15, 4);
            ctx.fillStyle = '#fdba74';
            ctx.fillRect(4, -2, 6, 4);
            ctx.restore();
          } else if (p.kind === 'arrow') {
            // Piercing purple neon energy arrow + glowing beam trail
            ctx.strokeStyle = 'rgba(168, 85, 247, 0.55)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(p.startX, p.startY);
            ctx.lineTo(p.targetX, p.targetY);
            ctx.stroke();

            const ax = p.startX + (p.targetX - p.startX) * progress;
            const ay = p.startY + (p.targetY - p.startY) * progress;
            const ang = Math.atan2(p.targetY - p.startY, p.targetX - p.startX);
            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(ang);
            ctx.fillStyle = '#7e22ce';
            ctx.fillRect(-14, -3, 24, 6);
            ctx.fillStyle = '#f3e8ff';
            ctx.fillRect(-12, -1.5, 22, 3);
            ctx.fillStyle = '#e879f9';
            ctx.beginPath();
            ctx.moveTo(14, 0);
            ctx.lineTo(4, -5);
            ctx.lineTo(4, 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          } else if (p.kind === 'lint') {
            // Dark charcoal fleece lint clump
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.spin * 0.5);
            ctx.fillStyle = '#09090b';
            ctx.fillRect(-7, -7, 14, 14);
            ctx.fillStyle = '#334155';
            ctx.fillRect(-6, -5, 12, 10);
            ctx.fillRect(-5, -6, 10, 12);
            ctx.fillStyle = '#64748b';
            ctx.fillRect(-2, -3, 4, 4);
            ctx.restore();
          } else if (p.kind === 'web') {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(p.startX, p.startY);
            ctx.lineTo(p.targetX, p.targetY);
            ctx.stroke();
            const wx = p.startX + (p.targetX - p.startX) * progress;
            const wy = p.startY + (p.targetY - p.startY) * progress;
            ctx.save();
            ctx.translate(wx, wy);
            ctx.rotate(p.spin);
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2;
            ctx.strokeRect(-6, -6, 12, 12);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-2, -2, 4, 4);
            ctx.restore();
          } else if (p.kind === 'waffle') {
            // Crisp spinning golden gridded Butter Waffle biscuit!
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.spin);
            ctx.fillStyle = '#451a03';
            ctx.fillRect(-10, -10, 20, 20);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(-9, -9, 18, 18);
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(-7, -7, 14, 14);
            // Waffle grid lines
            ctx.fillStyle = '#92400e';
            ctx.fillRect(-7, -3, 14, 2);
            ctx.fillRect(-7, 1, 14, 2);
            ctx.fillRect(-3, -7, 2, 14);
            ctx.fillRect(1, -7, 2, 14);
            ctx.restore();
          } else if (p.kind === 'laser') {
            ctx.strokeStyle = 'rgba(6, 182, 212, 0.75)';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(p.startX, p.startY);
            ctx.lineTo(p.targetX, p.targetY);
            ctx.stroke();
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 3.5;
            ctx.stroke();
            ctx.strokeStyle = '#ecfeff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#ecfeff';
            ctx.fillRect(Math.round(p.targetX) - 4, Math.round(p.targetY) - 4, 8, 8);
          } else if (p.kind === 'unibeam') {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 14;
            ctx.beginPath();
            ctx.moveTo(p.startX, p.startY);
            ctx.lineTo(p.targetX, p.targetY);
            ctx.stroke();
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(p.startX, p.startY);
            ctx.lineTo(p.targetX, p.targetY);
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(p.startX, p.startY);
            ctx.lineTo(p.targetX, p.targetY);
            ctx.stroke();
          } else if (p.kind === 'lightning' && p.chainPts && p.chainPts.length >= 2) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(p.chainPts[0].x, p.chainPts[0].y);
            for (let i = 1; i < p.chainPts.length; i++) {
              const mx = (p.chainPts[i - 1].x + p.chainPts[i].x) / 2 + (Math.random() - 0.5) * 14;
              const my = (p.chainPts[i - 1].y + p.chainPts[i].y) / 2 + (Math.random() - 0.5) * 14;
              ctx.lineTo(mx, my);
              ctx.lineTo(p.chainPts[i].x, p.chainPts[i].y);
            }
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else if (p.kind === 'smoke') {
            // Floating crisp white pixel smoke ring + ember core
            const rx = Math.round(p.x);
            const ry = Math.round(p.y);
            const ringR = Math.round(6 + progress * 4);
            ctx.save();
            ctx.globalAlpha = Math.max(0.35, 1 - progress * 0.45);
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = '#f8fafc';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#fb923c';
            ctx.fillRect(rx - 2, ry - 2, 4, 4);
            ctx.restore();
          } else if (p.kind === 'mandala') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.spin);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.strokeRect(-7, -7, 14, 14);
            ctx.rotate(Math.PI / 4);
            ctx.strokeStyle = '#fde047';
            ctx.strokeRect(-6, -6, 12, 12);
            ctx.restore();
          }
        }

        // 8. Shockwave rings & geometric pixel particles
        for (const rg of simRef.current.rings) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, rg.life / rg.maxLife);
          ctx.strokeStyle = rg.color;
          ctx.lineWidth = rg.lineWidth;
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        for (const pt of simRef.current.particles) {
          ctx.fillStyle = pt.color;
          ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.size / 2), pt.size, pt.size);
        }
      };

      // Background Tab Simulation via Inline Blob Web Worker (20Hz when document.hidden)
      let bgWorker: Worker | null = null;
      let bgWorkerUrl: string | null = null;
      try {
        const workerCode = `let t=null;onmessage=(e)=>{if(e.data==='start'){if(!t)t=setInterval(()=>postMessage(1),50);}else if(e.data==='stop'){if(t){clearInterval(t);t=null;}}};`;
        const blob = new Blob([workerCode], { type: 'application/javascript' });
        bgWorkerUrl = URL.createObjectURL(blob);
        bgWorker = new Worker(bgWorkerUrl);
        bgWorker.onmessage = () => {
          if (!document.hidden) return;
          const now = performance.now();
          const dt = Math.min(0.1, (now - lastTime) / 1000);
          lastTime = now;
          accumulator += dt;
          while (accumulator >= STEP) {
            stepPhysics(STEP);
            accumulator -= STEP;
          }
        };
      } catch {
        bgWorker = null;
      }

      const syncBgWorkerState = () => {
        if (!bgWorker) return;
        if (document.hidden) {
          bgWorker.postMessage('start');
        } else {
          bgWorker.postMessage('stop');
        }
      };

      const onVisibilityChange = () => {
        lastTime = performance.now();
        accumulator = 0;
        syncBgWorkerState();
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      const loop = (now: number) => {
        if (!document.hidden) {
          const dt = Math.min(0.1, (now - lastTime) / 1000);
          lastTime = now;
          accumulator += dt;
          while (accumulator >= STEP) {
            stepPhysics(STEP);
            accumulator -= STEP;
          }
          renderFrame(now);
          if (now - lastHudSync >= 240) {
            lastHudSync = now;
            setHud(getRoomHud());
          }
        }
        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(rafId);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (bgWorker) {
          bgWorker.postMessage('stop');
          bgWorker.terminate();
        }
        if (bgWorkerUrl) {
          URL.revokeObjectURL(bgWorkerUrl);
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const myProgress = hud.progressByPlayer[myId] ?? getDefaultProgress();

    const getCanvasCoords = (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: -1, y: -1 };
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return { x: -1, y: -1 };

      // Compensate for object-fit: contain letterboxing/pillarboxing when wrapper != 16:9
      const targetAspect = TDS_WORLD_W / TDS_WORLD_H;
      const boxAspect = rect.width / rect.height;
      let drawW = rect.width;
      let drawH = rect.height;
      let offsetX = 0;
      let offsetY = 0;
      if (boxAspect > targetAspect) {
        drawW = rect.height * targetAspect;
        offsetX = (rect.width - drawW) / 2;
      } else {
        drawH = rect.width / targetAspect;
        offsetY = (rect.height - drawH) / 2;
      }

      return {
        x: Math.round(((clientX - rect.left - offsetX) / Math.max(1, drawW)) * TDS_WORLD_W),
        y: Math.round(((clientY - rect.top - offsetY) / Math.max(1, drawH)) * TDS_WORLD_H),
      };
    };

    const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = getCanvasCoords(e.clientX, e.clientY);
      simRef.current.hoverX = pt.x;
      simRef.current.hoverY = pt.y;
      simRef.current.hoverInside =
        pt.x >= 0 && pt.x <= TDS_WORLD_W && pt.y >= 0 && pt.y <= TDS_WORLD_H;
    };

    const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      const pt = getCanvasCoords(e.clientX, e.clientY);
      const room = latestRoomRef.current;
      const g = room?.activeGame?.type === 'tds' ? room.activeGame : null;
      if (!g || g.phase !== 'PLAYING') return;

      if (selectedDeckTower) {
        const def = TDS_TOWER_DEFS[selectedDeckTower];
        const ownedCount = g.towers.filter(
          (t) => t.ownerId === myId && t.towerId === selectedDeckTower
        ).length;
        if (ownedCount >= def.maxPerPlayer) {
          return;
        }
        if ((g.cashByPlayer[myId] ?? 0) < def.placeCost) {
          return;
        }
        const activeLanes = g.waypointOverrides?.[g.selectedMap] ?? TDS_MAP_DEFS[g.selectedMap]?.lanes;
        if (!isValidTdsBuildSpot(g.selectedMap, pt.x, pt.y, g.towers, activeLanes)) {
          return;
        }
        soundFX.playTdsPlace();
        runImmediateAction('place_tower', { towerId: selectedDeckTower, x: pt.x, y: pt.y });
        setSelectedDeckTower(null);
        return;
      }

      // Otherwise check if user clicked a placed tower
      let clicked: TdsPlacedTower | null = null;
      let bestDist = 30;
      for (const t of g.towers) {
        const d = Math.hypot(t.x - pt.x, t.y - pt.y);
        if (d < bestDist) {
          bestDist = d;
          clicked = t;
        }
      }
      setSelectedPlacedId(clicked ? clicked.id : null);
    };

    const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      setSelectedDeckTower(null);
      setSelectedPlacedId(null);
    };

    const nowSynced = Date.now() + hud.serverNowOffset;
    const voteSecsLeft = Math.max(0, Math.ceil((hud.phaseEndsAt - nowSynced) / 1000));
    const prepSecsLeft = Math.max(0, Math.ceil((hud.wavePrepEndsAt - nowSynced) / 1000));

    const selectedPlaced = hud.towers.find((t) => t.id === selectedPlacedId) ?? null;

    const renderDevBar = (inMatch: boolean) => (
      <div className="px-3 py-1.5 bg-[#191b24] border border-amber-500/35 rounded-xl flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => runImmediateAction('dev_add_coins', { devKey: 'qlqjs' })}
            className="h-7 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
          >
            💰 +1,000 코인
          </button>
          <button
            type="button"
            disabled={!inMatch}
            onClick={() => runImmediateAction('dev_add_cash', { devKey: 'qlqjs' })}
            className="h-7 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
          >
            💵 +5,000$ 전투돈
          </button>
          <button
            type="button"
            disabled={!inMatch}
            onClick={() => {
              simRef.current.enemies = [];
              simRef.current.wavePlan = [];
              simRef.current.spawnedWaveNumber = 0;
              simRef.current.waveClearedSentFor = 0;
              runImmediateAction('dev_skip_wave', { devKey: 'qlqjs' });
            }}
            className="h-7 px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
          >
            ⏭️ 웨이브 스킵
          </button>
        </div>
        <button
          type="button"
          onClick={handleDevLock}
          className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-300 text-xs font-semibold cursor-pointer"
        >
          🔒 닫기
        </button>
      </div>
    );

    const renderDevPasswordModal = () =>
      devPromptOpen ? (
        <div className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleDevPasswordSubmit}
            className="w-full max-w-xs bg-[#242731] border border-white/15 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-zinc-100">비밀번호 입력</h3>
              <button
                type="button"
                onClick={() => setDevPromptOpen(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <input
              type="password"
              autoFocus
              value={devPassword}
              onChange={(e) => {
                setDevPassword(e.target.value);
                if (devError) setDevError('');
              }}
              placeholder="비밀번호"
              className="w-full h-9 px-3 rounded-lg bg-[#15171e] border border-white/15 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
            />
            {devError && <p className="text-xs text-rose-400">{devError}</p>}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDevPromptOpen(false)}
                className="h-8 px-3 rounded-lg bg-white/8 text-zinc-300 text-xs font-medium cursor-pointer"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-8 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                확인
              </button>
            </div>
          </form>
        </div>
      ) : null;

    // ==================== 1. TDS LOBBY / SHOP ====================
    if (hud.phase === 'LOBBY') {
      return (
        <div className="flex flex-col h-full bg-[#1a1c23] p-4 sm:p-5 overflow-y-auto gap-4">
          {renderDevPasswordModal()}
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#242731] border border-white/10 rounded-xl px-4 py-3">
            <div className="flex items-center gap-3">
              <div
                onClick={handleSecretTitleClick}
                className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-xl select-none"
              >
                🛡️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    onClick={handleSecretTitleClick}
                    className="text-base font-bold text-zinc-100 select-none"
                  >
                    픽셀 디펜스 시뮬레이터
                  </h2>
                  <RulesBadge
                    title="픽셀 디펜스 시뮬레이터 (Pixel TDS)"
                    rules={[
                      '보유 코인과 상점 해금·5슬롯 덱은 이 방이 열려 있는 동안 영구 유지됩니다.',
                      '전투 중 타워를 Lv.3 이상으로 강화하면 숨겨진 각성 모습과 신규 스킬이 해금됩니다!',
                      '담배시윤은 매 웨이브 종료 시 추가 달러($)를 제공하며, 모든 타워는 캐릭터당 최대 3기까지 배치할 수 있습니다.',
                      '방장이 [게임 시작]을 누르면 맵 투표(10초) → 난이도 투표(10초) 후 즉시 디펜스가 시작됩니다.',
                    ]}
                  />
                </div>
                <p className="text-xs text-zinc-400">
                  최대 5기 타워를 덱에 편성하고 Lv.3 히어로 각성으로 몰려오는 적을 막아내세요!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="h-9 px-3 rounded-lg bg-amber-500/15 border border-amber-400/35 flex items-center gap-1.5 text-amber-300 font-bold text-sm font-mono-tabular">
                <span>🪙</span>
                <span>{myProgress.coins.toLocaleString()} 코인</span>
              </div>
              <button
                type="button"
                onClick={() => setShopOpen((prev) => !prev)}
                className={`h-9 px-3.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 border cursor-pointer transition-colors ${
                  shopOpen
                    ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                    : 'bg-[#1a1c23] text-zinc-100 border-white/15 hover:border-emerald-400/50'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{shopOpen ? '덱 편성으로 돌아가기' : '🛒 타워 상점'}</span>
              </button>
              {hud.isHost && (
                <>
                  <button
                    type="button"
                    disabled={myProgress.equippedDeck.length === 0}
                    onClick={() => runImmediateAction('start_match')}
                    className="h-9 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>게임 시작 (맵 투표)</span>
                  </button>
                  <button
                    type="button"
                    onClick={onEndGame}
                    className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-300 text-xs font-medium cursor-pointer"
                  >
                    방 로비로
                  </button>
                </>
              )}
            </div>
          </div>

          {devUnlocked && renderDevBar(false)}

          {shopOpen ? (
            /* SHOP VIEW */
            <div className="bg-[#242731] border border-white/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                  <span>🛒 타워 상점</span>
                  <span className="text-xs font-normal text-zinc-400">
                    방 코인으로 신규 픽셀 캐릭터를 해금하세요 (방 유지 시 영구 보관)
                  </span>
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {TDS_TOWER_ORDER.map((tId) => {
                  const def = TDS_TOWER_DEFS[tId];
                  const unlocked = myProgress.unlockedTowers.includes(tId);
                  const canAfford = myProgress.coins >= def.shopCost;
                  const baseUrl = sprites?.[tId]?.base?.dataUrl;

                  return (
                    <div
                      key={tId}
                      className={`rounded-xl border p-3 flex flex-col justify-between gap-3 ${
                        unlocked
                          ? 'bg-emerald-500/8 border-emerald-500/30'
                          : 'bg-[#191b22] border-white/10'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-zinc-100">{def.name}</div>
                            <div className="text-[11px] text-sky-300 font-semibold">
                              {def.roleTag}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-0.5 shrink-0">
                            <span className="text-[11px] px-2 py-0.5 rounded bg-white/8 text-zinc-300">
                              배치 ${def.placeCost}
                            </span>
                            <span className="text-[10px] text-zinc-400">
                              최대 {def.maxPerPlayer}기
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-[#121318] rounded-lg p-2 border border-white/5">
                          <div className="flex flex-col items-center">
                            {baseUrl ? (
                              <img
                                src={baseUrl}
                                alt={def.name}
                                className="w-14 h-14 object-contain [image-rendering:pixelated]"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded bg-white/5" />
                            )}
                            <span className="text-[10px] text-zinc-400 mt-1">기본 모습</span>
                          </div>
                          <div className="flex flex-col items-center justify-center">
                            <div className="w-14 h-14 rounded-lg bg-[#0b0c10] border border-white/10 flex items-center justify-center text-2xl font-black text-amber-400/80 select-none">
                              ?
                            </div>
                            <span className="text-[10px] text-amber-300/85 mt-1">Lv.3 각성: ???</span>
                          </div>
                        </div>

                        <div className="text-[11px] text-zinc-300 leading-relaxed">
                          <div>• 기본: {def.levels[0].desc}</div>
                          <div className="text-amber-300/85">
                            • 각성: ??? (전투 중 Lv.3 달성 시 해금)
                          </div>
                        </div>
                      </div>

                      {unlocked ? (
                        <div className="h-9 rounded-lg bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-bold flex items-center justify-center">
                          ✓ 보유 중
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => {
                            soundFX.playTdsBuy();
                            runImmediateAction('buy_tower', { towerId: tId });
                          }}
                          className="h-9 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-zinc-950 text-xs font-bold cursor-pointer transition-colors"
                        >
                          🪙 {def.shopCost} 코인 구매
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* 5-SLOT DECK + UNLOCKED ROSTER */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-0">
              <div className="lg:col-span-2 flex flex-col gap-4">
                {/* Equipped 5-slot loadout */}
                <div className="bg-[#242731] border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-zinc-100">
                      내 출전 덱 ({myProgress.equippedDeck.length}/5 슬롯)
                    </h3>
                    <span className="text-xs text-zinc-400">
                      클릭하여 슬롯에서 해제할 수 있습니다
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2.5">
                    {[0, 1, 2, 3, 4].map((slotIdx) => {
                      const tId = myProgress.equippedDeck[slotIdx];
                      const def = tId ? TDS_TOWER_DEFS[tId] : null;
                      const url = tId ? sprites?.[tId]?.base?.dataUrl : undefined;
                      return (
                        <button
                          key={slotIdx}
                          type="button"
                          disabled={!def}
                          onClick={() => {
                            if (!tId || myProgress.equippedDeck.length <= 1) return;
                            const nextDeck = myProgress.equippedDeck.filter((id) => id !== tId);
                            runImmediateAction('equip_deck', { deck: nextDeck });
                          }}
                          className={`h-28 rounded-xl border p-2 flex flex-col items-center justify-center gap-1 transition-colors ${
                            def
                              ? 'bg-[#171920] border-amber-400/45 hover:border-rose-400/60 cursor-pointer'
                              : 'bg-[#14161c] border-dashed border-white/10 cursor-default'
                          }`}
                        >
                          {def ? (
                            <>
                              {url ? (
                                <img
                                  src={url}
                                  alt={def.name}
                                  className="w-12 h-12 object-contain [image-rendering:pixelated]"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded bg-white/5" />
                              )}
                              <span className="text-xs font-bold text-zinc-100 truncate max-w-full">
                                {def.name}
                              </span>
                              <span className="text-[10px] text-amber-300 font-mono-tabular">
                                ${def.placeCost}
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-zinc-500">빈 슬롯</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* All 7 Towers Quick Picker */}
                <div className="bg-[#242731] border border-white/10 rounded-xl p-4 flex-1">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-zinc-100">전체 타워 목록 (클릭하여 편성)</h3>
                    <span className="text-xs text-zinc-400">잠긴 타워는 상점에서 구매 가능</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {TDS_TOWER_ORDER.map((tId) => {
                      const def = TDS_TOWER_DEFS[tId];
                      const unlocked = myProgress.unlockedTowers.includes(tId);
                      const equipped = myProgress.equippedDeck.includes(tId);
                      const baseUrl = sprites?.[tId]?.base?.dataUrl;

                      return (
                        <button
                          key={tId}
                          type="button"
                          onClick={() => {
                            if (!unlocked) {
                              setShopOpen(true);
                              return;
                            }
                            if (equipped) {
                              if (myProgress.equippedDeck.length <= 1) return;
                              runImmediateAction('equip_deck', {
                                deck: myProgress.equippedDeck.filter((id) => id !== tId),
                              });
                            } else if (myProgress.equippedDeck.length < 5) {
                              runImmediateAction('equip_deck', {
                                deck: [...myProgress.equippedDeck, tId],
                              });
                            }
                          }}
                          className={`text-left rounded-xl border p-2.5 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                            equipped
                              ? 'bg-amber-500/15 border-amber-400 text-zinc-100'
                              : unlocked
                              ? 'bg-[#191b22] border-white/10 hover:border-white/30 text-zinc-200'
                              : 'bg-[#14161b] border-white/5 opacity-75 hover:opacity-100 text-zinc-400'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {baseUrl ? (
                              <img
                                src={baseUrl}
                                alt={def.name}
                                className="w-10 h-10 object-contain [image-rendering:pixelated] shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded bg-white/5 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{def.name}</div>
                              <div className="text-[10px] text-sky-300 truncate">{def.roleTag}</div>
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/6">
                            {unlocked ? (
                              <>
                                <span className="text-zinc-400">배치 ${def.placeCost}</span>
                                <span className={equipped ? 'text-amber-300 font-bold' : 'text-emerald-400'}>
                                  {equipped ? '✓ 편성됨' : '+ 편성하기'}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-amber-300 font-bold">🪙 {def.shopCost}</span>
                                <span className="text-zinc-400">상점 해금 →</span>
                              </>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Party Loadouts */}
              <div className="bg-[#242731] border border-white/10 rounded-xl p-4 flex flex-col gap-3">
                <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-400" />
                  <span>참여자 편성 ({hud.players.length}명)</span>
                </h3>
                <div className="space-y-2 overflow-y-auto flex-1">
                  {hud.players.map((p) => {
                    const pProg = hud.progressByPlayer[p.id] ?? getDefaultProgress();
                    return (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-xl bg-[#191b22] border border-white/8 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0"
                              style={{ backgroundColor: p.avatarColor }}
                            >
                              {p.avatarEmoji}
                            </span>
                            <span className="text-xs font-bold text-zinc-100 truncate">
                              {p.nickname}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono-tabular text-amber-300 shrink-0">
                            🪙 {pProg.coins}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {pProg.equippedDeck.map((tId, idx) => {
                            const url = sprites?.[tId]?.base?.dataUrl;
                            return (
                              <div
                                key={`${tId}_${idx}`}
                                title={TDS_TOWER_DEFS[tId].name}
                                className="w-8 h-8 rounded bg-[#111318] border border-white/10 flex items-center justify-center"
                              >
                                {url ? (
                                  <img
                                    src={url}
                                    alt={tId}
                                    className="w-7 h-7 object-contain [image-rendering:pixelated]"
                                  />
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {!hud.isHost && (
                  <div className="text-xs text-center text-zinc-400 py-2 bg-white/4 rounded-lg">
                    방장이 [게임 시작]을 누를 때까지 덱을 편성하세요!
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }

    // ==================== 2. MAP VOTE (10s) ====================
    if (hud.phase === 'MAP_VOTE') {
      const myVote = hud.mapVotes[myId];
      return (
        <div className="flex flex-col items-center justify-center h-full bg-[#1a1c23] p-5 overflow-y-auto">
          <div className="w-full max-w-4xl space-y-5">
            <div className="flex items-center justify-between bg-[#242731] border border-white/10 rounded-xl px-5 py-3.5">
              <div>
                <h2 className="text-lg font-bold text-zinc-100">🗺️ 전장 맵 투표 (1/2단계)</h2>
                <p className="text-xs text-zinc-400">
                  3개의 픽셀 전장 맵 중 원하는 전장에 투표하세요!
                </p>
              </div>
              <div className="px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold font-mono-tabular text-base">
                ⏱ {voteSecsLeft}초
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {hud.mapChoices.map((mId) => {
                const map = TDS_MAP_DEFS[mId] ?? TDS_MAP_DEFS.desert;
                const voters = Object.entries(hud.mapVotes)
                  .filter(([, choice]) => choice === mId)
                  .map(([pid]) => hud.players.find((p) => p.id === pid)?.nickname ?? '참여자');
                const selected = myVote === mId;

                return (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => runImmediateAction('vote_map', { mapId: mId })}
                    className={`text-left rounded-2xl border p-4 flex flex-col gap-3 cursor-pointer transition-colors ${
                      selected
                        ? 'bg-amber-500/15 border-amber-400'
                        : 'bg-[#242731] border-white/10 hover:border-white/35'
                    }`}
                  >
                    {/* Map thumbnail preview (real pixel artwork if available, else mini SVG) */}
                    <div
                      className="w-full h-36 rounded-xl border border-white/10 overflow-hidden"
                      style={{ backgroundColor: map.bgColor }}
                    >
                      {map.mapImage ? (
                        <img
                          src={map.mapImage}
                          alt={map.name}
                          onError={(e) => {
                            const el = e.currentTarget;
                            const curSrc = el.getAttribute('src') ?? '';
                            if (!el.dataset.triedAlt) {
                              const alt = /\.webp$/i.test(curSrc)
                                ? curSrc.replace(/\.webp$/i, '.png')
                                : /\.png$/i.test(curSrc)
                                ? curSrc.replace(/\.png$/i, '.webp')
                                : null;
                              if (alt) {
                                el.dataset.triedAlt = '1';
                                el.src = alt;
                                return;
                              }
                            }
                            el.style.display = 'none';
                          }}
                          className="w-full h-full object-cover [image-rendering:pixelated]"
                        />
                      ) : (
                        <svg viewBox={`0 0 ${TDS_WORLD_W} ${TDS_WORLD_H}`} className="w-full h-full">
                          {map.buildableZones?.map((bz, bIdx) => (
                            <rect
                              key={`bz_${bIdx}`}
                              x={bz.x}
                              y={bz.y}
                              width={bz.w}
                              height={bz.h}
                              rx={6}
                              fill={bz.visual === 'island' ? '#d4a359' : '#6b4226'}
                              opacity={0.78}
                            />
                          ))}
                          {map.unbuildableZones.map((obs, oIdx) =>
                            obs.kind === 'circle' ? (
                              <circle
                                key={`obs_${oIdx}`}
                                cx={obs.x}
                                cy={obs.y}
                                r={obs.r ?? 32}
                                fill={
                                  obs.visual === 'lava'
                                    ? '#ea580c'
                                    : obs.visual === 'pond'
                                    ? '#0284c7'
                                    : obs.visual === 'glacier'
                                    ? '#e0f2fe'
                                    : '#111827'
                                }
                                opacity={0.7}
                              />
                            ) : null
                          )}
                          {map.lanes.map((lane, lIdx) => (
                            <g key={`lane_${lIdx}`}>
                              <polyline
                                fill="none"
                                stroke={map.roadOuter}
                                strokeWidth="44"
                                strokeLinecap="square"
                                strokeLinejoin="miter"
                                points={lane.map((w) => `${w.x},${w.y}`).join(' ')}
                              />
                              <polyline
                                fill="none"
                                stroke={map.roadInner}
                                strokeWidth="28"
                                strokeLinecap="square"
                                strokeLinejoin="miter"
                                points={lane.map((w) => `${w.x},${w.y}`).join(' ')}
                              />
                            </g>
                          ))}
                        </svg>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-bold text-zinc-100">{map.name}</span>
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-white/10 text-amber-300 font-mono-tabular">
                          {voters.length}표
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{map.subtitle}</p>
                    </div>

                    <div className="min-h-[24px] flex flex-wrap gap-1">
                      {voters.map((name, i) => (
                        <span
                          key={i}
                          className="text-[10px] px-2 py-0.5 rounded bg-black/35 text-zinc-200"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    // ==================== 3. DIFFICULTY VOTE (10s) ====================
    if (hud.phase === 'DIFF_VOTE') {
      const selectedMap = TDS_MAP_DEFS[hud.selectedMap] ?? TDS_MAP_DEFS.desert;
      const myDiffVote = hud.diffVotes[myId];
      return (
        <div className="flex flex-col items-center justify-center h-full bg-[#1a1c23] p-5 overflow-y-auto">
          <div className="w-full max-w-2xl space-y-5">
            <div className="flex items-center justify-between bg-[#242731] border border-white/10 rounded-xl px-5 py-3.5">
              <div>
                <h2 className="text-lg font-bold text-zinc-100">⚔️ 난이도 투표 (2/2단계)</h2>
                <p className="text-xs text-zinc-400">
                  확정 맵: <span className="text-amber-300 font-semibold">{selectedMap.name}</span>
                </p>
              </div>
              <div className="px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold font-mono-tabular text-base">
                ⏱ {voteSecsLeft}초
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {TDS_DIFFICULTY_ORDER.map((id) => TDS_DIFFICULTY_META[id]).map((opt) => {
                const voters = Object.entries(hud.diffVotes)
                  .filter(([, choice]) => choice === opt.id)
                  .map(([pid]) => hud.players.find((p) => p.id === pid)?.nickname ?? '참여자');
                const selected = myDiffVote === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => runImmediateAction('vote_diff', { difficulty: opt.id })}
                    className={`text-left rounded-2xl border p-4 space-y-2.5 cursor-pointer transition-colors ${
                      selected ? opt.tone : 'bg-[#242731] border-white/10 hover:border-white/35'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-zinc-100">{opt.title}</span>
                      <span className="text-xs font-bold px-2.5 py-1 rounded bg-black/30 text-amber-300 font-mono-tabular">
                        {voters.length}표
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <span>{opt.waves} 웨이브</span>
                      <span className="text-zinc-500">·</span>
                      <span className="text-amber-300">
                        🪙 클리어 +{opt.clearCoins} 코인 (패배 시 웨이브×{opt.defeatPerWave})
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{opt.desc}</p>
                    <div className="min-h-[22px] flex flex-wrap gap-1">
                      {voters.map((name, i) => (
                        <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-black/35 text-zinc-200">
                          {name}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    // ==================== 4. VICTORY / DEFEAT ====================
    if (hud.phase === 'VICTORY' || hud.phase === 'DEFEAT') {
      const isVictory = hud.phase === 'VICTORY';
      const sortedBoard = [...hud.players].sort(
        (a, b) => (hud.damageByPlayer[b.id] ?? 0) - (hud.damageByPlayer[a.id] ?? 0)
      );

      return (
        <div className="flex flex-col items-center justify-center h-full bg-[#1a1c23] p-5 overflow-y-auto">
          <div className="w-full max-w-xl bg-[#242731] border border-white/12 rounded-2xl p-6 space-y-5">
            <div className="text-center space-y-2">
              <div className="text-4xl">{isVictory ? '🏆' : '💥'}</div>
              <h2
                className={`text-2xl font-extrabold ${
                  isVictory ? 'text-amber-300' : 'text-rose-400'
                }`}
              >
                {isVictory ? '방어 대성공! (VICTORY)' : '기지 함락... (DEFEAT)'}
              </h2>
              <p className="text-xs text-zinc-300">
                도달 웨이브: {hud.wave}/{hud.maxWaves} ({TDS_DIFFICULTY_META[hud.difficulty]?.title ?? hud.difficulty})
              </p>
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold text-sm">
                <span>🪙 이번 판 누적 보상 코인: +{hud.lastRewardCoins} 코인</span>
                <span className="text-zinc-300 text-xs">(현재 보유: {myProgress.coins})</span>
              </div>
            </div>

            <div className="space-y-1.5 bg-[#191b22] rounded-xl p-3 border border-white/8">
              <div className="text-xs font-bold text-zinc-400 mb-2">전투 기여도 순위</div>
              {sortedBoard.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs py-1.5 px-2 rounded bg-white/[0.03]"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-amber-300 w-4">#{idx + 1}</span>
                    <span>{p.avatarEmoji}</span>
                    <span className="font-semibold text-zinc-100">{p.nickname}</span>
                  </div>
                  <div className="font-mono-tabular text-zinc-300">
                    {(hud.damageByPlayer[p.id] ?? 0).toLocaleString()} DMG ·{' '}
                    {hud.killsByPlayer[p.id] ?? 0} 처치
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {hud.isHost ? (
                <>
                  <button
                    type="button"
                    onClick={() => runImmediateAction('return_lobby')}
                    className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>🛡️ TDS 상점 / 덱 편성으로</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRematch}
                    className="h-10 px-4 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>재시작</span>
                  </button>
                  <button
                    type="button"
                    onClick={onEndGame}
                    className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 text-sm font-medium cursor-pointer"
                  >
                    방 로비로
                  </button>
                </>
              ) : (
                <div className="text-xs text-zinc-400">
                  방장이 TDS 상점 또는 다음 매치를 선택할 때까지 잠시 기다려주세요...
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    // ==================== 5. ACTIVE GAMEPLAY CANVAS ====================
    const selectedPlacedDef = selectedPlaced ? TDS_TOWER_DEFS[selectedPlaced.towerId] : null;
    const selectedPlacedSpec =
      selectedPlaced && selectedPlacedDef
        ? selectedPlacedDef.levels[selectedPlaced.level]
        : null;
    const nextUpgradeSpec =
      selectedPlaced && selectedPlacedDef && selectedPlaced.level < 5
        ? selectedPlacedDef.levels[selectedPlaced.level + 1]
        : null;
    const isMySelectedTower = selectedPlaced ? selectedPlaced.ownerId === myId : false;
    const sellRefund = selectedPlaced ? Math.round(selectedPlaced.totalSpent * 0.7) : 0;

    return (
      <div
        className={
          isFullscreen
            ? 'flex flex-col h-full w-full bg-[#1e1f22] select-none overflow-hidden'
            : 'flex flex-col h-full bg-[#15171e] select-none overflow-hidden'
        }
      >
        {/* Compact Top HUD */}
        <div className="px-3 py-2 bg-[#22252f] border-b border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-[#15171e] border border-white/10 text-xs font-bold text-zinc-100 font-mono-tabular">
              🌊 WAVE {hud.wave}/{hud.maxWaves}
            </span>
            {hud.waveStatus === 'PREP' ? (
              <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-xs font-bold font-mono-tabular">
                정비 {prepSecsLeft}초
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold">
                전투 중
              </span>
            )}
            <button
              type="button"
              disabled={!hud.waveCanSkip}
              onClick={() =>
                runImmediateAction('skip_wave', {
                  expectedWave: hud.wave,
                  expectedStatus: hud.waveStatus,
                  canSkipActive: hud.waveCanSkip,
                })
              }
              title={
                hud.waveCanSkip
                  ? '다음 웨이브로 즉시 진행 (클리어 보너스 & 시윤 자금 즉시 지급)'
                  : '웨이브 적이 모두 출현하거나 70% 이상 처치하면 스킵할 수 있습니다'
              }
              className={`h-7 px-2.5 rounded-lg border text-xs font-bold transition-colors ${
                hud.waveCanSkip
                  ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/60 text-amber-200 cursor-pointer'
                  : 'bg-[#15171e] border-white/10 text-zinc-500 cursor-not-allowed opacity-60'
              }`}
            >
              ⏭️ 라운드 스킵
            </button>
            <button
              type="button"
              onClick={() =>
                runImmediateAction('toggle_auto_skip', {
                  enabled: !hud.autoSkip,
                })
              }
              title="웨이브 클리어 후 대기시간 없이 즉시 다음 웨이브를 시작합니다"
              className={`h-7 px-2.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                hud.autoSkip
                  ? 'bg-emerald-500 text-zinc-950 border-emerald-400 hover:bg-emerald-400'
                  : 'bg-[#15171e] text-zinc-300 border-white/15 hover:border-white/30'
              }`}
            >
              🔁 자동 스킵: {hud.autoSkip ? 'ON' : 'OFF'}
            </button>
            <span className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-500/35 text-rose-200 text-xs font-bold font-mono-tabular">
              ❤️ 기지 {hud.baseHp}/{hud.maxBaseHp}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold font-mono-tabular">
              💵 ${hud.myCash.toLocaleString()}
            </span>
            <span className="hidden sm:inline px-2 py-1 rounded bg-white/5 text-amber-300 text-[11px] font-mono-tabular">
              🪙 {myProgress.coins}
            </span>
            {(() => {
              const pCount = Math.max(1, hud.players.length);
              const diffScale = getTdsPlayerDifficultyScale(pCount);
              return (
                <span
                  title={`참여 인원 ${pCount}명 기준 적·보스 체력 ${diffScale.toFixed(1)}배 스케일링`}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold font-mono-tabular ${
                    pCount >= 2
                      ? 'bg-purple-500/20 border-purple-400/40 text-purple-200'
                      : 'bg-white/5 border-white/10 text-zinc-300'
                  }`}
                >
                  {pCount >= 2
                    ? `👥 ${pCount}인 협동 (난이도 ${diffScale.toFixed(1)}x)`
                    : `👤 1인 솔로 (난이도 1.0x)`}
                </span>
              );
            })()}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {hud.isHost && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    runImmediateAction('set_speed', {
                      speed: hud.speedMultiplier === 2 ? 1 : 2,
                    })
                  }
                  className={`h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
                    hud.speedMultiplier === 2
                      ? 'bg-amber-500 text-zinc-950 border-amber-400'
                      : 'bg-[#15171e] text-zinc-200 border-white/15 hover:border-white/30'
                  }`}
                >
                  <FastForward className="w-3.5 h-3.5" />
                  <span>{hud.speedMultiplier}x</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isFullscreen) toggleFullscreen();
                    runImmediateAction('return_lobby');
                  }}
                  className="h-8 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  상점/대기실
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isFullscreen) toggleFullscreen();
                    void onEndGame();
                  }}
                  className="h-8 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-medium cursor-pointer"
                >
                  종료
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              className={`h-8 px-2.5 rounded-lg border text-xs font-bold cursor-pointer ${
                isFullscreen
                  ? 'bg-sky-500 text-zinc-950 border-sky-400'
                  : 'bg-[#15171e] text-zinc-200 border-white/15 hover:border-white/30'
              }`}
            >
              {isFullscreen ? '↙️ 원래대로' : '🖥️ 전체화면'}
            </button>
          </div>
        </div>

        {/* Center Canvas + Floating Tower Inspector */}
        <div
          className={`flex-1 min-h-0 w-full relative flex items-center justify-center ${
            isFullscreen ? 'p-2 sm:p-3 bg-[#1e1f22]' : 'p-2 bg-[#111319]'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={TDS_WORLD_W}
            height={TDS_WORLD_H}
            onPointerMove={handleCanvasPointerMove}
            onPointerLeave={() => {
              simRef.current.hoverInside = false;
            }}
            onClick={handleCanvasClick}
            onContextMenu={handleCanvasContextMenu}
            style={{
              aspectRatio: '16 / 9',
              width: '100%',
              height: '100%',
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              imageRendering: 'pixelated',
            }}
            className="rounded-xl border border-white/12 bg-black cursor-crosshair"
          />

          {hud.lastBanner && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-black/80 border border-amber-400/40 text-xs font-bold text-amber-200">
              {hud.lastBanner}
            </div>
          )}

          {/* Selected Placed Tower Inspector */}
          {selectedPlaced && selectedPlacedDef && selectedPlacedSpec && (
            <div className="absolute top-4 right-4 w-64 rounded-xl bg-[#1d2029] border border-white/15 p-3 space-y-2.5 text-xs z-20">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {sprites?.[selectedPlaced.towerId] && (
                    <img
                      src={
                        selectedPlaced.level >= 3
                          ? sprites[selectedPlaced.towerId].hero.dataUrl
                          : sprites[selectedPlaced.towerId].base.dataUrl
                      }
                      alt={selectedPlacedDef.name}
                      className="w-10 h-10 object-contain [image-rendering:pixelated] bg-black/40 rounded-lg p-0.5"
                    />
                  )}
                  <div>
                    <div className="font-bold text-zinc-100 flex items-center gap-1">
                      <span>
                        {selectedPlaced.level >= 3
                          ? selectedPlacedDef.heroName
                          : selectedPlacedDef.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono-tabular">
                        Lv.{selectedPlaced.level}
                      </span>
                    </div>
                    <div className="text-[10px] text-sky-300">
                      {selectedPlaced.level >= 3
                        ? selectedPlacedDef.heroRoleTag
                        : selectedPlacedDef.roleTag}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      소유자:{' '}
                      {hud.players.find((p) => p.id === selectedPlaced.ownerId)?.nickname ?? '아군'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPlacedId(null)}
                  className="text-zinc-400 hover:text-zinc-100 px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 bg-black/35 rounded-lg p-2 text-center font-mono-tabular">
                <div>
                  <div className="text-[10px] text-zinc-400">공격력</div>
                  <div className="font-bold text-rose-300">{selectedPlacedSpec.damage}</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">사거리</div>
                  <div className="font-bold text-sky-300">{selectedPlacedSpec.range}</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-400">공속</div>
                  <div className="font-bold text-emerald-300">{selectedPlacedSpec.cooldown}s</div>
                </div>
              </div>

              <div className="text-[11px] text-zinc-300 bg-white/5 rounded-lg px-2 py-1.5">
                {selectedPlacedSpec.desc}
                {selectedPlacedSpec.hidden && (
                  <span className="ml-1.5 text-purple-300 font-bold">[은신감지]</span>
                )}
              </div>

              {isMySelectedTower && (
                <>
                  {/* Target Priority */}
                  <div className="flex items-center gap-1">
                    <Target className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    {(
                      [
                        { id: 'first', label: '첫 번째' },
                        { id: 'strong', label: '강한 적' },
                        { id: 'last', label: '마지막' },
                      ] as Array<{ id: TdsTargetMode; label: string }>
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          runImmediateAction('set_target', {
                            placedId: selectedPlaced.id,
                            targetMode: mode.id,
                          })
                        }
                        className={`flex-1 h-7 rounded text-[11px] font-semibold cursor-pointer ${
                          selectedPlaced.targetMode === mode.id
                            ? 'bg-sky-500 text-zinc-950'
                            : 'bg-black/35 text-zinc-300 hover:bg-white/10'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  {/* Upgrade Preview & Button */}
                  {nextUpgradeSpec ? (
                    <button
                      type="button"
                      disabled={hud.myCash < nextUpgradeSpec.upgradeCost}
                      onClick={() => {
                        soundFX.playTdsUpgrade();
                        runImmediateAction('upgrade_tower', { placedId: selectedPlaced.id });
                      }}
                      className={`w-full rounded-lg p-2 text-left border cursor-pointer disabled:opacity-45 transition-colors ${
                        selectedPlaced.level === 2
                          ? 'bg-amber-500/20 border-amber-400 hover:bg-amber-500/30'
                          : 'bg-emerald-500/15 border-emerald-400/50 hover:bg-emerald-500/25'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-zinc-100">
                        <span className="flex items-center gap-1">
                          {selectedPlaced.level === 2 && (
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          <span>
                            {selectedPlaced.level === 2
                              ? `??? 각성 (Lv.3)`
                              : `업그레이드 (Lv.${selectedPlaced.level + 1})`}
                          </span>
                        </span>
                        <span className="text-amber-300 font-mono-tabular">
                          ${nextUpgradeSpec.upgradeCost}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-300 mt-0.5">
                        DMG {selectedPlacedSpec.damage}→{nextUpgradeSpec.damage} · RNG{' '}
                        {selectedPlacedSpec.range}→{nextUpgradeSpec.range}
                        {selectedPlaced.level === 2 ? ' · 비밀 각성 해금!' : ''}
                      </div>
                    </button>
                  ) : (
                    <div className="text-center py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300 font-bold">
                      ★ MAX LEVEL (Lv.5)
                    </div>
                  )}

                  {/* Sell Button */}
                  <button
                    type="button"
                    onClick={() => {
                      runImmediateAction('sell_tower', { placedId: selectedPlaced.id });
                      setSelectedPlacedId(null);
                    }}
                    className="w-full h-8 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>판매 (+${sellRefund})</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {devUnlocked && (
          <div className="px-3 py-1 bg-[#1b1d26] border-t border-white/10 shrink-0">
            {renderDevBar(true)}
          </div>
        )}

        {/* Bottom 5-Slot Deck Bar */}
        <div className="px-3 py-2 bg-[#22252f] border-t border-white/10 flex items-center justify-center gap-2 shrink-0 overflow-x-auto">
          {myProgress.equippedDeck.map((tId, idx) => {
            const def = TDS_TOWER_DEFS[tId];
            const ownedCount = hud.towers.filter(
              (t) => t.ownerId === myId && t.towerId === tId
            ).length;
            const atCap = ownedCount >= def.maxPerPlayer;
            const canAfford = hud.myCash >= def.placeCost;
            const active = selectedDeckTower === tId;
            const url = sprites?.[tId]?.base?.dataUrl;

            return (
              <button
                key={`${tId}_${idx}`}
                type="button"
                disabled={(!canAfford || atCap) && !active}
                onClick={() => {
                  setSelectedPlacedId(null);
                  setSelectedDeckTower((prev) => (prev === tId ? null : tId));
                }}
                className={`relative min-w-[120px] h-16 px-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-amber-500/25 border-amber-400 text-zinc-100'
                    : canAfford && !atCap
                    ? 'bg-[#161820] border-white/12 hover:border-amber-400/60 text-zinc-100'
                    : 'bg-[#12141a] border-white/6 opacity-50 text-zinc-400'
                }`}
              >
                <span className="absolute top-1 left-1.5 text-[10px] font-mono-tabular text-zinc-400">
                  {idx + 1}
                </span>
                <span
                  className={`absolute top-1 right-1.5 text-[10px] font-mono-tabular font-bold ${
                    atCap ? 'text-rose-400' : 'text-zinc-400'
                  }`}
                >
                  {ownedCount}/{def.maxPerPlayer}
                  {atCap ? ' MAX' : ''}
                </span>
                {url ? (
                  <img
                    src={url}
                    alt={def.name}
                    className="w-10 h-10 object-contain [image-rendering:pixelated] shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded bg-white/5 shrink-0" />
                )}
                <div className="text-left min-w-0">
                  <div className="text-xs font-bold truncate">{def.name}</div>
                  <div className="text-[11px] font-bold text-emerald-300 font-mono-tabular">
                    ${def.placeCost}
                  </div>
                </div>
              </button>
            );
          })}
          {selectedDeckTower && (
            <button
              type="button"
              onClick={() => setSelectedDeckTower(null)}
              className="h-10 px-3 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold cursor-pointer shrink-0"
            >
              배치 취소 (ESC)
            </button>
          )}
        </div>
      </div>
    );
  },
  () => true
);

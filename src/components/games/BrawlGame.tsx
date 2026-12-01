import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  BrawlActionKind,
  BrawlAttackKind,
  BrawlState,
  Player,
  RoomClientState,
} from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

interface BrawlGameProps {
  latestRoomRef: React.MutableRefObject<RoomClientState | null>;
  myId: string;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<RoomClientState | void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

const WORLD_W = 960;
const WORLD_H = 540;
const FLOOR_Y = 458;
const LEFT_BOUND = 46;
const RIGHT_BOUND = 914;

const STEP = 1 / 60;
const WALK_SPEED = 325;
const DASH_SPEED = 640;
const JUMP_VY = -685;
const GRAVITY = 1800;
const ENERGY_REGEN_PER_SEC = 9;

interface AttackSpec {
  damage: number;
  duration: number;
  activeStart: number;
  activeEnd: number;
  reach: number;
  knockVx: number;
  knockVy: number;
  isHeavy: boolean;
}

const COMBO_SPECS: Record<'combo1' | 'combo2' | 'combo3', AttackSpec> = {
  combo1: {
    damage: 8,
    duration: 0.22,
    activeStart: 0.04,
    activeEnd: 0.14,
    reach: 74,
    knockVx: 115,
    knockVy: -60,
    isHeavy: false,
  },
  combo2: {
    damage: 10,
    duration: 0.26,
    activeStart: 0.05,
    activeEnd: 0.16,
    reach: 84,
    knockVx: 155,
    knockVy: -100,
    isHeavy: false,
  },
  combo3: {
    damage: 14,
    duration: 0.34,
    activeStart: 0.06,
    activeEnd: 0.2,
    reach: 88,
    knockVx: 270,
    knockVy: -465,
    isHeavy: true,
  },
};

interface FighterLocalSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  ghostHp: number;
  energy: number;
  guarding: boolean;
  action: BrawlActionKind;
  actionTimer: number;
  actionDuration: number;
  actionSeq: number;
  attackDidHit: boolean;
  queuedCombo: boolean;
  comboWindowTimer: number;
  lastComboStep: 0 | 1 | 2 | 3;
  hurtTimer: number;
  dashTimer: number;
  dashDir: 1 | -1;
  lastLeftTapAt: number;
  lastRightTapAt: number;
  walkPhase: number;
  botThinkTimer: number;
}

interface FighterRemoteSim {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  ghostHp: number;
  energy: number;
  guarding: boolean;
  action: BrawlActionKind;
  actionTimer: number;
  actionDuration: number;
  actionSeq: number;
  hurtTimer: number;
  walkPhase: number;
  lastSyncAt: number;
  serverUpdatedAt: number;
}

interface ProjectileSim {
  id: string;
  ownerSide: 1 | 2;
  x: number;
  y: number;
  vx: number;
  createdAt: number;
  hitSent: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
}

interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  until: number;
}

interface SimWorld {
  gameId: string;
  roundNumber: number;
  roundSeq: number;
  wins1: number;
  wins2: number;
  phase: BrawlState['phase'];
  phaseEndsAt: number;
  lastBanner: string | null;
  p1: FighterLocalSim | FighterRemoteSim;
  p2: FighterLocalSim | FighterRemoteSim;
  projectiles: ProjectileSim[];
  sparks: SparkParticle[];
  floatTexts: FloatingText[];
  hitstopUntil: number;
  shakeUntil: number;
  shakeIntensity: number;
  lastHitSeqProcessed: number;
  localHitSeqCounter: number;
  localSpecialSeqCounter: number;
  pendingSpecialSpendUntil: number;
  localRecentHitIds: Set<string>;
}

const FALLBACK_BRAWL: BrawlState = {
  type: 'brawl',
  p1Id: '',
  p2Id: '',
  p2IsBot: false,
  roundNumber: 1,
  roundSeq: 1,
  wins1: 0,
  wins2: 0,
  targetWins: 2,
  phase: 'ROUND_INTRO',
  lastBanner: 'ROUND 1',
  winnerId: null,
  winReason: null,
  p1: {
    id: '',
    side: 1,
    x: 240,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 100,
    energy: 35,
    guarding: false,
    action: 'idle',
    actionSeq: 0,
    updatedAt: 0,
  },
  p2: {
    id: '',
    side: 2,
    x: 720,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    facing: -1,
    hp: 100,
    energy: 35,
    guarding: false,
    action: 'idle',
    actionSeq: 0,
    updatedAt: 0,
  },
  projectiles: [],
  lastHit: null,
};

function makeLocalFighter(f: BrawlState['p1']): FighterLocalSim {
  return {
    x: f.x,
    y: f.y,
    vx: 0,
    vy: 0,
    facing: f.facing,
    hp: f.hp,
    ghostHp: f.hp,
    energy: f.energy,
    guarding: f.guarding,
    action: f.action,
    actionTimer: 0,
    actionDuration: 0.22,
    actionSeq: f.actionSeq,
    attackDidHit: false,
    queuedCombo: false,
    comboWindowTimer: 0,
    lastComboStep: 0,
    hurtTimer: 0,
    dashTimer: 0,
    dashDir: f.facing,
    lastLeftTapAt: -9999,
    lastRightTapAt: -9999,
    walkPhase: 0,
    botThinkTimer: 0,
  };
}

function makeRemoteFighter(f: BrawlState['p1']): FighterRemoteSim {
  return {
    x: f.x,
    y: f.y,
    targetX: f.x,
    targetY: f.y,
    vx: f.vx,
    vy: f.vy,
    facing: f.facing,
    hp: f.hp,
    ghostHp: f.hp,
    energy: f.energy,
    guarding: f.guarding,
    action: f.action,
    actionTimer: 0,
    actionDuration: 0.22,
    actionSeq: f.actionSeq,
    hurtTimer: 0,
    walkPhase: 0,
    lastSyncAt: typeof performance !== 'undefined' ? performance.now() : 0,
    serverUpdatedAt: f.updatedAt,
  };
}

function getActionDuration(action: BrawlActionKind): number {
  if (action === 'combo1') return COMBO_SPECS.combo1.duration;
  if (action === 'combo2') return COMBO_SPECS.combo2.duration;
  if (action === 'combo3') return COMBO_SPECS.combo3.duration;
  if (action === 'special') return 0.34;
  return 0.22;
}

function createInitialSim(g: BrawlState, myId: string): SimWorld {
  const mySide: 1 | 2 | 0 = g.p1Id === myId ? 1 : g.p2Id === myId ? 2 : 0;
  return {
    gameId: g.id ?? `brawl:${g.startedAt ?? 0}`,
    roundNumber: g.roundNumber,
    roundSeq: g.roundSeq,
    wins1: g.wins1,
    wins2: g.wins2,
    phase: g.phase,
    phaseEndsAt: g.phaseEndsAt ?? 0,
    lastBanner: g.lastBanner,
    p1: mySide === 1 ? makeLocalFighter(g.p1) : makeRemoteFighter(g.p1),
    p2:
      mySide === 2 || (mySide === 1 && g.p2IsBot)
        ? makeLocalFighter(g.p2)
        : makeRemoteFighter(g.p2),
    projectiles: (g.projectiles ?? []).map((p) => ({ ...p, hitSent: false })),
    sparks: [],
    floatTexts: [],
    hitstopUntil: 0,
    shakeUntil: 0,
    shakeIntensity: 0,
    lastHitSeqProcessed: g.lastHit?.hitSeq ?? 0,
    localHitSeqCounter: 0,
    localSpecialSeqCounter: 0,
    pendingSpecialSpendUntil: 0,
    localRecentHitIds: new Set<string>(),
  };
}

function buildArenaBackgroundCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = WORLD_W;
  off.height = WORLD_H;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  // Atmospheric twilight rooftop / arcade dojo sky (60% neutral deep slate)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  skyGrad.addColorStop(0, '#131622');
  skyGrad.addColorStop(0.55, '#1e2336');
  skyGrad.addColorStop(1, '#2d3348');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Subtle distant crescent moon & warm arena spotlight beam (no blur)
  ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
  ctx.beginPath();
  ctx.arc(480, 148, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
  ctx.beginPath();
  ctx.arc(480, 148, 44, 0, Math.PI * 2);
  ctx.fill();

  // Distant dojo / city skyline silhouettes
  ctx.fillStyle = '#171b29';
  const buildings = [
    [0, 310, 74, 148],
    [68, 275, 86, 183],
    [148, 332, 68, 126],
    [210, 290, 96, 168],
    [300, 345, 76, 113],
    [590, 340, 82, 118],
    [664, 286, 98, 172],
    [756, 328, 74, 130],
    [824, 268, 86, 190],
    [902, 315, 58, 143],
  ];
  for (const [bx, by, bw, bh] of buildings) {
    ctx.fillRect(bx, by, bw, bh);
  }

  // Subtle lit window dots on background silhouettes
  ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
  for (let i = 0; i < buildings.length; i++) {
    const [bx, by, bw] = buildings[i];
    for (let wy = by + 16; wy < FLOOR_Y - 26; wy += 24) {
      for (let wx = bx + 12; wx < bx + bw - 14; wx += 18) {
        if ((wx + wy + i) % 5 === 0) {
          ctx.fillRect(wx, wy, 5, 7);
        }
      }
    }
  }

  // Dojo wooden stage railing in midground
  ctx.fillStyle = '#252a3b';
  ctx.fillRect(0, FLOOR_Y - 28, WORLD_W, 28);
  ctx.strokeStyle = '#3b425c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y - 28);
  ctx.lineTo(WORLD_W, FLOOR_Y - 28);
  ctx.stroke();

  for (let px = 40; px < WORLD_W; px += 92) {
    ctx.fillStyle = '#31374d';
    ctx.fillRect(px - 4, FLOOR_Y - 32, 8, 32);
  }

  // Arena combat deck floor
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, WORLD_H);
  floorGrad.addColorStop(0, '#3e4459');
  floorGrad.addColorStop(0.18, '#2b3042');
  floorGrad.addColorStop(1, '#181b26');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, WORLD_W, WORLD_H - FLOOR_Y);

  // Crisp top arena edge highlight & perspective mat seams
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y);
  ctx.lineTo(WORLD_W, FLOOR_Y);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 80; x <= 880; x += 100) {
    ctx.moveTo(x, FLOOR_Y);
    ctx.lineTo(x + (x - 480) * 0.16, WORLD_H);
  }
  ctx.stroke();

  // Left & Right arena boundary markers
  ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.fillRect(LEFT_BOUND - 18, FLOOR_Y + 2, 6, 12);
  ctx.fillRect(RIGHT_BOUND + 12, FLOOR_Y + 2, 6, 12);

  return off;
}

export const BrawlGame: React.FC<BrawlGameProps> = React.memo(
  ({ latestRoomRef, myId, onAction, onRematch, onEndGame }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const myIdRef = useRef(myId);
    const onActionRef = useRef(onAction);
    const onRematchRef = useRef(onRematch);
    const onEndGameRef = useRef(onEndGame);

    myIdRef.current = myId;
    onActionRef.current = onAction;
    onRematchRef.current = onRematch;
    onEndGameRef.current = onEndGame;

    const initialRoom = latestRoomRef.current;
    const initialGame =
      initialRoom?.activeGame?.type === 'brawl'
        ? initialRoom.activeGame
        : FALLBACK_BRAWL;

    const simRef = useRef<SimWorld>(createInitialSim(initialGame, myId));
    const keysRef = useRef<{
      left: boolean;
      right: boolean;
      guard: boolean;
      leftEdge: boolean;
      rightEdge: boolean;
      jumpPressed: boolean;
      attackPressed: boolean;
      specialPressed: boolean;
    }>({
      left: false,
      right: false,
      guard: false,
      leftEdge: false,
      rightEdge: false,
      jumpPressed: false,
      attackPressed: false,
      specialPressed: false,
    });

    const syncInFlightRef = useRef(false);
    const lastSyncAtRef = useRef(0);
    const lastSentRef = useRef<{
      x: number;
      y: number;
      action: BrawlActionKind;
      actionSeq: number;
      guarding: boolean;
    }>({
      x: 0,
      y: FLOOR_Y,
      action: 'idle',
      actionSeq: 0,
      guarding: false,
    });
    const lastSentStoppedRef = useRef(true);

    const [hud, setHud] = useState<{
      p1Name: string;
      p2Name: string;
      p2IsBot: boolean;
      mySide: 1 | 2 | 0;
      roundNumber: number;
      wins1: number;
      wins2: number;
      phase: BrawlState['phase'];
      winnerId: string | null;
      winReason: string | null;
      isHost: boolean;
    }>(() => {
      const players: Player[] = initialRoom?.players ?? [];
      const p1Name = players.find((p) => p.id === initialGame.p1Id)?.nickname ?? 'Player 1';
      const p2Name = players.find((p) => p.id === initialGame.p2Id)?.nickname ?? 'Player 2';
      const mySide: 1 | 2 | 0 =
        initialGame.p1Id === myId ? 1 : initialGame.p2Id === myId ? 2 : 0;
      return {
        p1Name,
        p2Name,
        p2IsBot: initialGame.p2IsBot,
        mySide,
        roundNumber: initialGame.roundNumber,
        wins1: initialGame.wins1,
        wins2: initialGame.wins2,
        phase: initialGame.phase,
        winnerId: initialGame.winnerId,
        winReason: initialGame.winReason,
        isHost: initialRoom?.hostId === myId,
      };
    });

    // Keyboard input listeners (mounted once)
    useEffect(() => {
      const isTyping = (el: EventTarget | null) => {
        if (!el || !(el instanceof HTMLElement)) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (isTyping(e.target)) return;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          e.preventDefault();
          if (!keysRef.current.left && !e.repeat) keysRef.current.leftEdge = true;
          keysRef.current.left = true;
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          e.preventDefault();
          if (!keysRef.current.right && !e.repeat) keysRef.current.rightEdge = true;
          keysRef.current.right = true;
        } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          e.preventDefault();
          if (!e.repeat) keysRef.current.jumpPressed = true;
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          e.preventDefault();
          keysRef.current.guard = true;
        } else if (e.code === 'KeyJ' || e.code === 'KeyZ') {
          e.preventDefault();
          if (!e.repeat) keysRef.current.attackPressed = true;
        } else if (e.code === 'KeyK' || e.code === 'KeyX' || e.code === 'Space') {
          e.preventDefault();
          if (!e.repeat) keysRef.current.specialPressed = true;
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          keysRef.current.left = false;
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          keysRef.current.right = false;
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          keysRef.current.guard = false;
        }
      };

      const onBlur = () => {
        keysRef.current.left = false;
        keysRef.current.right = false;
        keysRef.current.guard = false;
        keysRef.current.leftEdge = false;
        keysRef.current.rightEdge = false;
        keysRef.current.jumpPressed = false;
        keysRef.current.attackPressed = false;
        keysRef.current.specialPressed = false;
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
    }, []);

    // 4Hz HUD Sync — reads latestRoomRef directly, zero interference with 60fps loop
    useEffect(() => {
      const timer = setInterval(() => {
        const room = latestRoomRef.current;
        if (!room || room.activeGame?.type !== 'brawl') return;
        const g = room.activeGame;
        const curMyId = myIdRef.current;
        const players = room.players ?? [];
        const p1Name = players.find((p) => p.id === g.p1Id)?.nickname ?? 'Player 1';
        const p2Name = players.find((p) => p.id === g.p2Id)?.nickname ?? 'Player 2';
        const mySide: 1 | 2 | 0 = g.p1Id === curMyId ? 1 : g.p2Id === curMyId ? 2 : 0;
        const isHost = room.hostId === curMyId;

        setHud((prev) => {
          if (
            prev.p1Name === p1Name &&
            prev.p2Name === p2Name &&
            prev.p2IsBot === g.p2IsBot &&
            prev.mySide === mySide &&
            prev.roundNumber === g.roundNumber &&
            prev.wins1 === g.wins1 &&
            prev.wins2 === g.wins2 &&
            prev.phase === g.phase &&
            prev.winnerId === g.winnerId &&
            prev.winReason === g.winReason &&
            prev.isHost === isHost
          ) {
            return prev;
          }
          return {
            p1Name,
            p2Name,
            p2IsBot: g.p2IsBot,
            mySide,
            roundNumber: g.roundNumber,
            wins1: g.wins1,
            wins2: g.wins2,
            phase: g.phase,
            winnerId: g.winnerId,
            winReason: g.winReason,
            isHost,
          };
        });
      }, 250);
      return () => clearInterval(timer);
    }, []);

    // SINGLE-MOUNT 60fps Fixed-Timestep Physics & Canvas Render Loop (STRICT EMPTY DEP ARRAY [])
    useEffect(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = WORLD_W;
        canvas.height = WORLD_H;
      }
      const bgCanvas = buildArenaBackgroundCanvas();

      let rafId = 0;
      let lastTime = performance.now();
      let acc = 0;

      const spawnSparks = (
        sim: SimWorld,
        x: number,
        y: number,
        count: number,
        color: string,
        speedScale = 1
      ) => {
        for (let i = 0; i < count; i++) {
          const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
          const spd = (110 + Math.random() * 210) * speedScale;
          sim.sparks.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 40,
            size: 2.2 + Math.random() * 2.8,
            color,
            life: 1,
          });
        }
        if (sim.sparks.length > 72) {
          sim.sparks.splice(0, sim.sparks.length - 72);
        }
      };

      const applyHitVisuals = (
        sim: SimWorld,
        victimSide: 1 | 2,
        damage: number,
        blocked: boolean,
        isHeavy: boolean,
        hitX: number,
        hitY: number,
        knockVx: number,
        knockVy: number,
        nowPerf: number
      ) => {
        const victim = victimSide === 1 ? sim.p1 : sim.p2;
        if (!blocked) {
          victim.hurtTimer = isHeavy ? 0.24 : 0.14;
          victim.vx = knockVx;
          if (knockVy < 0) victim.vy = knockVy;
          if ('actionTimer' in victim && isHeavy) {
            victim.action = 'hurt';
            victim.actionTimer = 0.22;
            if ('queuedCombo' in victim) {
              victim.queuedCombo = false;
            }
          }
          spawnSparks(
            sim,
            hitX,
            hitY,
            isHeavy ? 16 : 9,
            isHeavy ? '#f97316' : '#fde047',
            isHeavy ? 1.35 : 0.9
          );
          if (isHeavy) {
            sim.hitstopUntil = nowPerf + 40;
            sim.shakeUntil = nowPerf + 140;
            sim.shakeIntensity = 6;
          }
          sim.floatTexts.push({
            text: isHeavy ? `-${damage} 🔥` : `-${damage}`,
            x: hitX,
            y: hitY - 22,
            vy: -55,
            color: isHeavy ? '#fb923c' : '#fef08a',
            until: nowPerf + 650,
          });
        } else {
          spawnSparks(sim, hitX, hitY, 7, '#60a5fa', 0.7);
          sim.floatTexts.push({
            text: `🛡️ -${damage}`,
            x: hitX,
            y: hitY - 22,
            vy: -42,
            color: '#93c5fd',
            until: nowPerf + 550,
          });
        }
        soundFX.playBrawlHit(isHeavy, blocked);
      };

      const sendHitToServer = (
        sim: SimWorld,
        attackerSide: 1 | 2,
        victimSide: 1 | 2,
        kind: BrawlAttackKind,
        damage: number,
        knockVx: number,
        knockVy: number,
        isHeavy: boolean,
        hitX: number,
        hitY: number,
        projId?: string
      ) => {
        sim.localHitSeqCounter += 1;
        const hitId = `${myIdRef.current}:${sim.roundSeq}:${attackerSide}:${sim.localHitSeqCounter}`;
        sim.localRecentHitIds.add(hitId);
        if (sim.localRecentHitIds.size > 40) {
          const first = sim.localRecentHitIds.values().next().value;
          if (first) sim.localRecentHitIds.delete(first);
        }

        const victim = victimSide === 1 ? sim.p1 : sim.p2;
        const attacker = attackerSide === 1 ? sim.p1 : sim.p2;
        const blocked = victim.guarding;
        const finalDmg = blocked ? Math.max(1, Math.round(damage * 0.2)) : damage;
        victim.hp = Math.max(0, victim.hp - finalDmg);
        attacker.energy = Math.min(100, attacker.energy + (blocked ? 4 : 8));
        victim.energy = Math.min(100, victim.energy + 5);

        applyHitVisuals(
          sim,
          victimSide,
          finalDmg,
          blocked,
          isHeavy,
          hitX,
          hitY,
          knockVx,
          knockVy,
          performance.now()
        );

        onActionRef
          .current('hit', {
            roundSeq: sim.roundSeq,
            hitId,
            attackerSide,
            victimSide,
            kind,
            damage,
            knockVx: Math.round(knockVx),
            knockVy: Math.round(knockVy),
            isHeavy,
            x: Math.round(hitX),
            y: Math.round(hitY),
            projId,
          })
          .catch(() => {});
      };

      const reconcileWithServer = (g: BrawlState, nowPerf: number) => {
        const sim = simRef.current;
        const gId = g.id ?? `brawl:${g.startedAt ?? 0}`;
        const curMyId = myIdRef.current;
        const mySide: 1 | 2 | 0 = g.p1Id === curMyId ? 1 : g.p2Id === curMyId ? 2 : 0;

        if (sim.gameId !== gId) {
          simRef.current = createInitialSim(g, curMyId);
          lastSentRef.current = {
            x: 0,
            y: FLOOR_Y,
            action: 'idle',
            actionSeq: 0,
            guarding: false,
          };
          lastSentStoppedRef.current = true;
          lastSyncAtRef.current = 0;
          return;
        }

        const isNewRound = g.roundSeq > sim.roundSeq;
        if (isNewRound) {
          sim.roundNumber = g.roundNumber;
          sim.roundSeq = g.roundSeq;
          sim.wins1 = g.wins1;
          sim.wins2 = g.wins2;
          sim.phase = g.phase;
          sim.phaseEndsAt = g.phaseEndsAt ?? 0;
          sim.lastBanner = g.lastBanner;
          sim.projectiles = (g.projectiles ?? []).map((p) => ({ ...p, hitSent: false }));
          sim.p1 = mySide === 1 ? makeLocalFighter(g.p1) : makeRemoteFighter(g.p1);
          sim.p2 =
            mySide === 2 || (mySide === 1 && g.p2IsBot)
              ? makeLocalFighter(g.p2)
              : makeRemoteFighter(g.p2);
          sim.lastHitSeqProcessed = g.lastHit?.hitSeq ?? 0;
          sim.pendingSpecialSpendUntil = 0;
          return;
        }

        // Sync round / phase metadata
        if (g.phase !== sim.phase && g.phase === 'ROUND_END') {
          soundFX.playBrawlKO();
        }
        sim.roundNumber = g.roundNumber;
        sim.wins1 = g.wins1;
        sim.wins2 = g.wins2;
        sim.phase = g.phase;
        sim.phaseEndsAt = g.phaseEndsAt ?? 0;
        sim.lastBanner = g.lastBanner;

        // Authoritative HP & Energy sync (respect brief optimistic special spend window)
        sim.p1.hp = g.p1.hp;
        sim.p2.hp = g.p2.hp;
        if (mySide !== 1 || nowPerf > sim.pendingSpecialSpendUntil) {
          sim.p1.energy = g.p1.energy;
        }
        if ((mySide !== 2 && !(mySide === 1 && g.p2IsBot)) || nowPerf > sim.pendingSpecialSpendUntil) {
          sim.p2.energy = g.p2.energy;
        }

        // Sync remote fighter position & actions smoothly
        if (mySide !== 1) {
          const r1 = sim.p1 as FighterRemoteSim;
          if (
            g.p1.updatedAt !== r1.serverUpdatedAt ||
            g.p1.x !== r1.targetX ||
            g.p1.y !== r1.targetY
          ) {
            r1.targetX = g.p1.x;
            r1.targetY = g.p1.y;
            r1.vx = g.p1.vx;
            r1.vy = g.p1.vy;
            r1.lastSyncAt = nowPerf;
            r1.serverUpdatedAt = g.p1.updatedAt;
          }
          r1.facing = g.p1.facing;
          r1.guarding = g.p1.guarding;
          if (g.p1.actionSeq > r1.actionSeq) {
            r1.actionSeq = g.p1.actionSeq;
            r1.action = g.p1.action;
            r1.actionDuration = getActionDuration(g.p1.action);
            r1.actionTimer = r1.actionDuration;
            if (g.p1.action === 'combo1') soundFX.playBrawlAttack(1);
            else if (g.p1.action === 'combo2') soundFX.playBrawlAttack(2);
            else if (g.p1.action === 'combo3') soundFX.playBrawlAttack(3);
            else if (g.p1.action === 'special') soundFX.playBrawlSpecial();
          } else if (r1.actionTimer <= 0) {
            r1.action = g.p1.action;
          }
        }

        if (mySide !== 2 && !(mySide === 1 && g.p2IsBot)) {
          const r2 = sim.p2 as FighterRemoteSim;
          if (
            g.p2.updatedAt !== r2.serverUpdatedAt ||
            g.p2.x !== r2.targetX ||
            g.p2.y !== r2.targetY
          ) {
            r2.targetX = g.p2.x;
            r2.targetY = g.p2.y;
            r2.vx = g.p2.vx;
            r2.vy = g.p2.vy;
            r2.lastSyncAt = nowPerf;
            r2.serverUpdatedAt = g.p2.updatedAt;
          }
          r2.facing = g.p2.facing;
          r2.guarding = g.p2.guarding;
          if (g.p2.actionSeq > r2.actionSeq) {
            r2.actionSeq = g.p2.actionSeq;
            r2.action = g.p2.action;
            r2.actionDuration = getActionDuration(g.p2.action);
            r2.actionTimer = r2.actionDuration;
            if (g.p2.action === 'combo1') soundFX.playBrawlAttack(1);
            else if (g.p2.action === 'combo2') soundFX.playBrawlAttack(2);
            else if (g.p2.action === 'combo3') soundFX.playBrawlAttack(3);
            else if (g.p2.action === 'special') soundFX.playBrawlSpecial();
          } else if (r2.actionTimer <= 0) {
            r2.action = g.p2.action;
          }
        }

        // Merge any new projectiles spawned by opponent
        for (const sp of g.projectiles ?? []) {
          if (!sim.projectiles.some((lp) => lp.id === sp.id)) {
            const isLocalOwner =
              (sp.ownerSide === 1 && mySide === 1) ||
              (sp.ownerSide === 2 && (mySide === 2 || (mySide === 1 && g.p2IsBot)));
            if (!isLocalOwner) {
              sim.projectiles.push({ ...sp, hitSent: false });
            }
          }
        }
        // Remove projectiles already resolved on server (for remote projectiles)
        const serverProjIds = new Set((g.projectiles ?? []).map((p) => p.id));
        sim.projectiles = sim.projectiles.filter((lp) => {
          const isLocalOwner =
            (lp.ownerSide === 1 && mySide === 1) ||
            (lp.ownerSide === 2 && (mySide === 2 || (mySide === 1 && g.p2IsBot)));
          if (isLocalOwner) return !lp.hitSent;
          return serverProjIds.has(lp.id);
        });

        // Process opponent hit events (skip ones we already triggered optimistically)
        if (g.lastHit && g.lastHit.hitSeq > sim.lastHitSeqProcessed) {
          sim.lastHitSeqProcessed = g.lastHit.hitSeq;
          const h = g.lastHit;
          const triggeredLocally =
            (h.attackerSide === 1 && mySide === 1) ||
            (h.attackerSide === 2 && (mySide === 2 || (mySide === 1 && g.p2IsBot)));
          if (!triggeredLocally) {
            applyHitVisuals(
              sim,
              h.victimSide,
              h.damage,
              h.blocked,
              h.isHeavy,
              h.x,
              h.y,
              h.knockVx,
              h.knockVy,
              nowPerf
            );
          }
        }
      };

      const startComboStep = (
        f: FighterLocalSim,
        step: 1 | 2 | 3
      ) => {
        const kind: 'combo1' | 'combo2' | 'combo3' =
          step === 1 ? 'combo1' : step === 2 ? 'combo2' : 'combo3';
        const spec = COMBO_SPECS[kind];
        f.action = kind;
        f.actionDuration = spec.duration;
        f.actionTimer = spec.duration;
        f.actionSeq += 1;
        f.attackDidHit = false;
        f.queuedCombo = false;
        f.lastComboStep = step;
        f.comboWindowTimer = 0.28;
        f.guarding = false;
        // Slight forward step-in on punches
        if (f.y >= FLOOR_Y - 2) {
          f.vx = f.facing * (step === 3 ? 180 : 110);
        }
        soundFX.playBrawlAttack(step);
      };

      const updateLocalFighter = (
        sim: SimWorld,
        f: FighterLocalSim,
        opp: FighterLocalSim | FighterRemoteSim,
        side: 1 | 2,
        inputLeft: boolean,
        inputRight: boolean,
        leftEdge: boolean,
        rightEdge: boolean,
        guardHeld: boolean,
        jumpPressed: boolean,
        attackPressed: boolean,
        specialPressed: boolean,
        dt: number,
        nowPerf: number
      ) => {
        const canAct = sim.phase === 'FIGHT' && f.hp > 0;
        const isAttacking =
          f.action === 'combo1' ||
          f.action === 'combo2' ||
          f.action === 'combo3' ||
          f.action === 'special';

        // Double-tap dash detection
        if (canAct && !guardHeld && !isAttacking) {
          if (leftEdge) {
            if (nowPerf - f.lastLeftTapAt < 230) {
              f.dashTimer = 0.15;
              f.dashDir = -1;
              spawnSparks(sim, f.x + 12, FLOOR_Y - 4, 4, '#cbd5e1', 0.45);
            }
            f.lastLeftTapAt = nowPerf;
          }
          if (rightEdge) {
            if (nowPerf - f.lastRightTapAt < 230) {
              f.dashTimer = 0.15;
              f.dashDir = 1;
              spawnSparks(sim, f.x - 12, FLOOR_Y - 4, 4, '#cbd5e1', 0.45);
            }
            f.lastRightTapAt = nowPerf;
          }
        }

        if (f.hurtTimer > 0) f.hurtTimer = Math.max(0, f.hurtTimer - dt);
        if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);
        if (f.comboWindowTimer > 0 && !isAttacking) {
          f.comboWindowTimer = Math.max(0, f.comboWindowTimer - dt);
          if (f.comboWindowTimer === 0) f.lastComboStep = 0;
        }

        // Auto-face opponent when not mid-attack
        if (!isAttacking && Math.abs(opp.x - f.x) > 4) {
          f.facing = opp.x >= f.x ? 1 : -1;
        }

        // Advance active attack timer
        if (f.actionTimer > 0) {
          f.actionTimer = Math.max(0, f.actionTimer - dt);
          if (f.actionTimer === 0) {
            if (f.queuedCombo && canAct && (f.lastComboStep === 1 || f.lastComboStep === 2)) {
              startComboStep(f, f.lastComboStep === 1 ? 2 : 3);
            } else {
              f.action = f.y < FLOOR_Y - 2 ? 'jump' : 'idle';
            }
          }
        }

        const stillAttacking =
          (f.action === 'combo1' ||
            f.action === 'combo2' ||
            f.action === 'combo3' ||
            f.action === 'special') &&
          f.actionTimer > 0;

        if (!canAct) {
          f.guarding = false;
          if (f.hp <= 0) f.action = 'ko';
          else if (!stillAttacking) f.action = 'idle';
          f.vx *= Math.exp(-10 * dt);
        } else {
          // Guard / Attack / Special inputs
          if (specialPressed && !stillAttacking && f.hurtTimer <= 0.05) {
            if (f.energy >= 50) {
              f.energy = Math.max(0, f.energy - 50);
              sim.pendingSpecialSpendUntil = nowPerf + 650;
              f.guarding = false;
              f.action = 'special';
              f.actionDuration = 0.34;
              f.actionTimer = 0.34;
              f.actionSeq += 1;
              f.attackDidHit = false;
              f.lastComboStep = 0;
              f.vx = f.facing * 145;

              sim.localSpecialSeqCounter += 1;
              const projId = `proj_${side}_${sim.roundSeq}_${sim.localSpecialSeqCounter}`;
              const projX = f.x + f.facing * 24;
              const projY = f.y - 44;
              const projVx = f.facing * 650;
              sim.projectiles.push({
                id: projId,
                ownerSide: side,
                x: projX,
                y: projY,
                vx: projVx,
                createdAt: Date.now(),
                hitSent: false,
              });
              spawnSparks(
                sim,
                projX,
                projY,
                8,
                side === 1 ? '#38bdf8' : '#fb923c',
                0.85
              );
              soundFX.playBrawlSpecial();

              onActionRef
                .current('special', {
                  side,
                  roundSeq: sim.roundSeq,
                  projId,
                  x: Math.round(projX),
                  y: Math.round(projY),
                  vx: Math.round(projVx),
                  facing: f.facing,
                  actionSeq: f.actionSeq,
                })
                .catch(() => {});
            } else {
              sim.floatTexts.push({
                text: '⚡ 기력 50% 필요',
                x: f.x,
                y: f.y - 94,
                vy: -28,
                color: '#94a3b8',
                until: nowPerf + 600,
              });
            }
          } else if (attackPressed && f.hurtTimer <= 0.05) {
            if (stillAttacking && (f.action === 'combo1' || f.action === 'combo2')) {
              f.queuedCombo = true;
            } else if (!stillAttacking) {
              const nextStep: 1 | 2 | 3 =
                f.comboWindowTimer > 0 && f.lastComboStep === 1
                  ? 2
                  : f.comboWindowTimer > 0 && f.lastComboStep === 2
                  ? 3
                  : 1;
              startComboStep(f, nextStep);
            }
          }

          const postAttacking =
            (f.action === 'combo1' ||
              f.action === 'combo2' ||
              f.action === 'combo3' ||
              f.action === 'special') &&
            f.actionTimer > 0;

          if (!postAttacking && f.hurtTimer <= 0.05) {
            f.guarding = guardHeld;
            if (f.dashTimer > 0 && !guardHeld) {
              f.vx = f.dashDir * DASH_SPEED;
            } else {
              let moveVx = 0;
              if (inputLeft) moveVx -= WALK_SPEED;
              if (inputRight) moveVx += WALK_SPEED;
              if (guardHeld) moveVx *= 0.35;
              f.vx = moveVx;
            }

            if (jumpPressed && f.y >= FLOOR_Y - 1 && !guardHeld) {
              f.vy = JUMP_VY;
            }

            if (guardHeld) {
              f.action = 'guard';
            } else if (f.y < FLOOR_Y - 2) {
              f.action = 'jump';
            } else if (Math.abs(f.vx) > 20) {
              f.action = 'walk';
            } else {
              f.action = 'idle';
            }
          } else {
            f.guarding = false;
            f.vx *= Math.exp(-8 * dt);
          }
        }

        // Integrate physics
        f.vy += GRAVITY * dt;
        f.x = Math.max(LEFT_BOUND, Math.min(RIGHT_BOUND, f.x + f.vx * dt));
        f.y += f.vy * dt;
        if (f.y >= FLOOR_Y) {
          f.y = FLOOR_Y;
          f.vy = 0;
        }

        if (Math.abs(f.vx) > 20 && f.y >= FLOOR_Y - 2) {
          f.walkPhase += dt * 16;
        }

        // Melee Hitbox Check (during active attack frames)
        if (
          sim.phase === 'FIGHT' &&
          !f.attackDidHit &&
          (f.action === 'combo1' || f.action === 'combo2' || f.action === 'combo3')
        ) {
          const spec = COMBO_SPECS[f.action];
          const elapsed = f.actionDuration - f.actionTimer;
          if (elapsed >= spec.activeStart && elapsed <= spec.activeEnd) {
            const dx = (opp.x - f.x) * f.facing;
            const dy = Math.abs(opp.y - 40 - (f.y - 44));
            if (dx >= -18 && dx <= spec.reach && dy <= 58) {
              f.attackDidHit = true;
              const hitX = (f.x + opp.x) / 2 + f.facing * 12;
              const hitY = opp.y - 46;
              sendHitToServer(
                sim,
                side,
                side === 1 ? 2 : 1,
                f.action,
                spec.damage,
                f.facing * spec.knockVx,
                spec.knockVy,
                spec.isHeavy,
                hitX,
                hitY
              );
            }
          }
        }
      };

      const updateRemoteFighter = (
        rf: FighterRemoteSim,
        dt: number,
        nowPerf: number
      ) => {
        const alpha = 1 - Math.exp(-18 * dt);
        const prevX = rf.x;
        const dist = Math.hypot(rf.targetX - rf.x, rf.targetY - rf.y);
        if (dist > 240) {
          rf.x = rf.targetX;
          rf.y = rf.targetY;
        } else {
          const extrap = Math.min(0.11, Math.max(0, (nowPerf - rf.lastSyncAt) / 1000));
          const predX = Math.max(LEFT_BOUND, Math.min(RIGHT_BOUND, rf.targetX + rf.vx * extrap));
          const predY = Math.min(FLOOR_Y, rf.targetY + rf.vy * extrap);
          rf.x += (predX - rf.x) * alpha;
          rf.y += (predY - rf.y) * alpha;
        }
        if ((Math.abs(rf.x - prevX) > 0.3 || Math.abs(rf.vx) > 20) && rf.y >= FLOOR_Y - 2) {
          rf.walkPhase += dt * 15;
        }
        if (rf.actionTimer > 0) {
          rf.actionTimer = Math.max(0, rf.actionTimer - dt);
          if (rf.actionTimer === 0 && rf.hp > 0) {
            rf.action = rf.guarding ? 'guard' : rf.y < FLOOR_Y - 2 ? 'jump' : 'idle';
          }
        }
        if (rf.hurtTimer > 0) rf.hurtTimer = Math.max(0, rf.hurtTimer - dt);
      };

      const stepPhysics = (dt: number, nowPerf: number) => {
        const room = latestRoomRef.current;
        const g = room?.activeGame?.type === 'brawl' ? room.activeGame : null;
        if (g) {
          reconcileWithServer(g, nowPerf);
        }

        const sim = simRef.current;
        const curMyId = myIdRef.current;
        const mySide: 1 | 2 | 0 =
          g ? (g.p1Id === curMyId ? 1 : g.p2Id === curMyId ? 2 : 0) : 0;
        const isBotMatch = Boolean(g?.p2IsBot && mySide === 1);

        // Hitstop freeze preserves crisp arcade punch feel while allowing sparks/HUD smoothing
        const inHitstop = nowPerf < sim.hitstopUntil;

        // Decay sparks & trailing HP ghost bars even during hitstop
        for (let i = sim.sparks.length - 1; i >= 0; i--) {
          const sp = sim.sparks[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 420 * dt;
          sp.life -= dt * 3.6;
          if (sp.life <= 0) sim.sparks.splice(i, 1);
        }
        for (let i = sim.floatTexts.length - 1; i >= 0; i--) {
          const ft = sim.floatTexts[i];
          ft.y += ft.vy * dt;
          if (nowPerf >= ft.until) sim.floatTexts.splice(i, 1);
        }

        sim.p1.ghostHp += (sim.p1.hp - sim.p1.ghostHp) * Math.min(1, dt * 6);
        sim.p2.ghostHp += (sim.p2.hp - sim.p2.ghostHp) * Math.min(1, dt * 6);

        if (inHitstop) return;

        // Passive energy regeneration during active fight
        if (sim.phase === 'FIGHT') {
          sim.p1.energy = Math.min(100, sim.p1.energy + ENERGY_REGEN_PER_SEC * dt);
          sim.p2.energy = Math.min(100, sim.p2.energy + ENERGY_REGEN_PER_SEC * dt);
        }

        // Consume edge-triggered inputs
        const keys = keysRef.current;
        const leftEdge = keys.leftEdge;
        const rightEdge = keys.rightEdge;
        const jumpPressed = keys.jumpPressed;
        const attackPressed = keys.attackPressed;
        const specialPressed = keys.specialPressed;
        keys.leftEdge = false;
        keys.rightEdge = false;
        keys.jumpPressed = false;
        keys.attackPressed = false;
        keys.specialPressed = false;

        if (mySide === 1) {
          updateLocalFighter(
            sim,
            sim.p1 as FighterLocalSim,
            sim.p2,
            1,
            keys.left,
            keys.right,
            leftEdge,
            rightEdge,
            keys.guard,
            jumpPressed,
            attackPressed,
            specialPressed,
            dt,
            nowPerf
          );
        } else {
          updateRemoteFighter(sim.p1 as FighterRemoteSim, dt, nowPerf);
        }

        if (mySide === 2) {
          updateLocalFighter(
            sim,
            sim.p2 as FighterLocalSim,
            sim.p1,
            2,
            keys.left,
            keys.right,
            leftEdge,
            rightEdge,
            keys.guard,
            jumpPressed,
            attackPressed,
            specialPressed,
            dt,
            nowPerf
          );
        } else if (isBotMatch) {
          // Reactive 60fps Test Bot Martial-Arts AI
          const bot = sim.p2 as FighterLocalSim;
          const player = sim.p1;
          let bLeft = false;
          let bRight = false;
          let bGuard = false;
          let bJump = false;
          let bAttack = false;
          let bSpecial = false;

          if (sim.phase === 'FIGHT' && bot.hp > 0) {
            const dx = player.x - bot.x;
            const absDx = Math.abs(dx);
            const incomingProj = sim.projectiles.some(
              (pr) => pr.ownerSide === 1 && Math.abs(pr.x - bot.x) < 165
            );
            const playerAttacking =
              player.action === 'combo1' ||
              player.action === 'combo2' ||
              player.action === 'combo3';

            bot.botThinkTimer -= dt;
            if (incomingProj && bot.y >= FLOOR_Y - 2) {
              if (Math.random() < 0.65) bJump = true;
              else bGuard = true;
            } else if (playerAttacking && absDx < 96 && bot.actionTimer <= 0) {
              if ((Math.floor(nowPerf / 180) + bot.actionSeq) % 3 === 0) {
                bGuard = true;
              }
            }

            if (!bGuard && !bJump) {
              if (absDx > 78) {
                if (dx < 0) bLeft = true;
                else bRight = true;
              }
              if (absDx > 160 && absDx < 460 && bot.energy >= 50 && bot.botThinkTimer <= 0) {
                bSpecial = true;
                bot.botThinkTimer = 1.1;
              } else if (absDx <= 86 && bot.botThinkTimer <= 0) {
                bAttack = true;
                bot.botThinkTimer =
                  bot.action === 'combo1' || bot.action === 'combo2' ? 0.14 : 0.36;
              }
            }
          }

          updateLocalFighter(
            sim,
            bot,
            player,
            2,
            bLeft,
            bRight,
            false,
            false,
            bGuard,
            bJump,
            bAttack,
            bSpecial,
            dt,
            nowPerf
          );
        } else {
          updateRemoteFighter(sim.p2 as FighterRemoteSim, dt, nowPerf);
        }

        // Prevent fighters from standing directly inside each other
        if (sim.phase === 'FIGHT') {
          const distX = sim.p2.x - sim.p1.x;
          const distY = Math.abs(sim.p2.y - sim.p1.y);
          if (Math.abs(distX) < 34 && distY < 62) {
            const push = (34 - Math.abs(distX)) * 0.5;
            const sign = distX >= 0 ? 1 : -1;
            if (mySide === 1) {
              sim.p1.x = Math.max(LEFT_BOUND, Math.min(RIGHT_BOUND, sim.p1.x - sign * push));
            }
            if (mySide === 2 || isBotMatch) {
              sim.p2.x = Math.max(LEFT_BOUND, Math.min(RIGHT_BOUND, sim.p2.x + sign * push));
            }
          }
        }

        // Advance Energy Wave projectiles & check hit collisions
        for (let i = sim.projectiles.length - 1; i >= 0; i--) {
          const pr = sim.projectiles[i];
          pr.x += pr.vx * dt;
          if (Math.random() < 0.65) {
            sim.sparks.push({
              x: pr.x - Math.sign(pr.vx) * 12,
              y: pr.y + (Math.random() - 0.5) * 10,
              vx: -Math.sign(pr.vx) * 40,
              vy: (Math.random() - 0.5) * 30,
              size: 2.2,
              color: pr.ownerSide === 1 ? '#38bdf8' : '#fb923c',
              life: 0.6,
            });
          }

          if (pr.x < -40 || pr.x > WORLD_W + 40) {
            sim.projectiles.splice(i, 1);
            continue;
          }

          if (sim.phase === 'FIGHT' && !pr.hitSent) {
            const targetSide: 1 | 2 = pr.ownerSide === 1 ? 2 : 1;
            const target = targetSide === 1 ? sim.p1 : sim.p2;
            const ownerControlsProjectile =
              (pr.ownerSide === 1 && mySide === 1) ||
              (pr.ownerSide === 2 && (mySide === 2 || isBotMatch));

            if (
              ownerControlsProjectile &&
              Math.abs(pr.x - target.x) <= 34 &&
              pr.y >= target.y - 84 &&
              pr.y <= target.y - 6
            ) {
              pr.hitSent = true;
              const dir = Math.sign(pr.vx) || 1;
              sendHitToServer(
                sim,
                pr.ownerSide,
                targetSide,
                'special',
                22,
                dir * 340,
                -260,
                true,
                pr.x,
                pr.y,
                pr.id
              );
              sim.projectiles.splice(i, 1);
            }
          }
        }

        // Fast 80ms position + action sync to /api/rooms
        if ((mySide === 1 || mySide === 2) && sim.phase !== 'ENDED') {
          const lf = (mySide === 1 ? sim.p1 : sim.p2) as FighterLocalSim;
          const isMoving = Math.abs(lf.vx) > 4 || lf.y < FLOOR_Y - 1;
          const stoppedJustNow = !lastSentStoppedRef.current && !isMoving;
          const actionChanged =
            lf.actionSeq > lastSentRef.current.actionSeq ||
            lf.action !== lastSentRef.current.action ||
            lf.guarding !== lastSentRef.current.guarding;
          const movedDist = Math.hypot(
            lf.x - lastSentRef.current.x,
            lf.y - lastSentRef.current.y
          );

          if (
            !syncInFlightRef.current &&
            (actionChanged ||
              stoppedJustNow ||
              ((isMoving || movedDist > 2) && nowPerf - lastSyncAtRef.current >= 80))
          ) {
            syncInFlightRef.current = true;
            lastSyncAtRef.current = nowPerf;
            lastSentRef.current = {
              x: lf.x,
              y: lf.y,
              action: lf.action,
              actionSeq: lf.actionSeq,
              guarding: lf.guarding,
            };
            lastSentStoppedRef.current = !isMoving;

            const bot = isBotMatch ? (sim.p2 as FighterLocalSim) : null;
            onActionRef
              .current('sync', {
                x: Math.round(lf.x * 10) / 10,
                y: Math.round(lf.y * 10) / 10,
                vx: Math.round(lf.vx),
                vy: Math.round(lf.vy),
                facing: lf.facing,
                guarding: lf.guarding,
                action: lf.action,
                actionSeq: lf.actionSeq,
                ...(bot
                  ? {
                      botX: Math.round(bot.x * 10) / 10,
                      botY: Math.round(bot.y * 10) / 10,
                      botVx: Math.round(bot.vx),
                      botVy: Math.round(bot.vy),
                      botFacing: bot.facing,
                      botGuarding: bot.guarding,
                      botAction: bot.action,
                      botActionSeq: bot.actionSeq,
                    }
                  : {}),
              })
              .catch(() => {})
              .finally(() => {
                syncInFlightRef.current = false;
              });
          }
        }
      };

      const drawFighter = (
        ctx: CanvasRenderingContext2D,
        f: FighterLocalSim | FighterRemoteSim,
        side: 1 | 2,
        nowPerf: number
      ) => {
        const accent = side === 1 ? '#38bdf8' : '#ef4444';
        const darkAccent = side === 1 ? '#0369a1' : '#991b1b';
        const facing = f.facing;
        const airborne = f.y < FLOOR_Y - 2;
        const hurtShake = f.hurtTimer > 0 ? Math.sin(nowPerf * 0.08) * 4 : 0;
        const x = f.x + hurtShake;
        const y = f.y;

        // Ground shadow
        const hRatio = Math.max(0.35, 1 - (FLOOR_Y - y) / 240);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(f.x, FLOOR_Y + 4, 22 * hRatio, 6 * hRatio, 0, 0, Math.PI * 2);
        ctx.fill();

        if (f.action === 'ko' || f.hp <= 0) {
          // Knocked out flat on the floor
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x - facing * 34, FLOOR_Y - 8);
          ctx.lineTo(x + facing * 10, FLOOR_Y - 10);
          ctx.moveTo(x - facing * 34, FLOOR_Y - 8);
          ctx.lineTo(x - facing * 54, FLOOR_Y - 2);
          ctx.moveTo(x - facing * 12, FLOOR_Y - 9);
          ctx.lineTo(x - facing * 26, FLOOR_Y - 19);
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x + facing * 20, FLOOR_Y - 13, 10.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = accent;
          ctx.fillRect(x + facing * 20 - 9, FLOOR_Y - 18, 18, 4.5);
          return;
        }

        const idleBob = f.action === 'idle' ? Math.sin(nowPerf * 0.009 + side) * 2 : 0;
        const hipY = y - 34 + idleBob;
        const shoulderY = y - 62 + idleBob;
        const headY = y - 76 + idleBob;
        const stride = airborne ? 13 : f.action === 'walk' ? Math.sin(f.walkPhase) * 14 : 0;

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = f.hurtTimer > 0 ? '#fca5a5' : '#0b0f19';
        ctx.lineWidth = 4.5;

        const prog =
          f.actionTimer > 0 && f.actionDuration > 0
            ? Math.max(0, Math.min(1, 1 - f.actionTimer / f.actionDuration))
            : 0;

        // Legs
        ctx.beginPath();
        if (f.action === 'combo2') {
          // High Kick! Standing leg + extended high kick leg
          ctx.moveTo(x, hipY);
          ctx.lineTo(x - facing * 10, y);
          ctx.moveTo(x, hipY);
          const ext = Math.sin(Math.min(1, prog * 1.4) * Math.PI);
          ctx.lineTo(x + facing * (16 + ext * 38), hipY - ext * 26);
        } else {
          ctx.moveTo(x, hipY);
          ctx.lineTo(x - 11 + stride, y);
          ctx.moveTo(x, hipY);
          ctx.lineTo(x + 11 - stride, y);
        }
        // Torso (lean forward on punches / recoil on hurt)
        const lean =
          f.hurtTimer > 0
            ? -facing * 7
            : f.action === 'combo1' || f.action === 'combo3' || f.action === 'special'
            ? facing * 7
            : 0;
        ctx.moveTo(x, hipY);
        ctx.lineTo(x + lean, shoulderY);
        ctx.stroke();

        // Arms based on action
        const shX = x + lean;
        ctx.strokeStyle = f.hurtTimer > 0 ? '#fca5a5' : '#0b0f19';
        ctx.lineWidth = 4;
        ctx.beginPath();
        if (f.guarding || f.action === 'guard') {
          // Crossed guard forearms in front
          ctx.moveTo(shX, shoulderY + 3);
          ctx.lineTo(shX + facing * 14, shoulderY + 12);
          ctx.lineTo(shX + facing * 16, shoulderY - 8);
          ctx.moveTo(shX, shoulderY + 6);
          ctx.lineTo(shX + facing * 12, shoulderY + 16);
          ctx.lineTo(shX + facing * 14, shoulderY - 2);
        } else if (f.action === 'combo1') {
          const punchExt = Math.sin(Math.min(1, prog * 1.5) * Math.PI);
          ctx.moveTo(shX, shoulderY + 3);
          ctx.lineTo(shX - facing * 10, shoulderY + 16);
          ctx.moveTo(shX, shoulderY + 3);
          ctx.lineTo(shX + facing * (16 + punchExt * 34), shoulderY + 3);
        } else if (f.action === 'combo3') {
          // Launching Uppercut!
          const upExt = Math.sin(Math.min(1, prog * 1.35) * Math.PI);
          ctx.moveTo(shX, shoulderY + 4);
          ctx.lineTo(shX - facing * 12, shoulderY + 15);
          ctx.moveTo(shX, shoulderY + 4);
          ctx.lineTo(shX + facing * (14 + upExt * 20), shoulderY + 8 - upExt * 40);
        } else if (f.action === 'special') {
          // Two-handed energy palm thrust
          ctx.moveTo(shX, shoulderY + 3);
          ctx.lineTo(shX + facing * 34, shoulderY + 1);
          ctx.moveTo(shX, shoulderY + 8);
          ctx.lineTo(shX + facing * 34, shoulderY + 8);
        } else {
          // Boxing stance
          ctx.moveTo(shX, shoulderY + 3);
          ctx.lineTo(shX + facing * 14, shoulderY + 12);
          ctx.lineTo(shX + facing * 18, shoulderY + 1);
          ctx.moveTo(shX, shoulderY + 5);
          ctx.lineTo(shX - facing * 8, shoulderY + 16);
          ctx.lineTo(shX + facing * 8, shoulderY + 10);
        }
        ctx.stroke();

        // Crisp stickman white head + colored headband
        ctx.fillStyle = f.hurtTimer > 0 ? '#fecaca' : '#f8fafc';
        ctx.strokeStyle = '#0b0f19';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(shX, headY, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Headband + fluttering tails
        ctx.fillStyle = accent;
        ctx.strokeStyle = darkAccent;
        ctx.lineWidth = 1.4;
        ctx.fillRect(shX - 11, headY - 6.5, 22, 5);
        ctx.strokeRect(shX - 11, headY - 6.5, 22, 5);

        const tailWave = Math.sin(nowPerf * 0.015 + side) * 3;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(shX - facing * 11, headY - 4);
        ctx.lineTo(shX - facing * 22, headY - 7 + tailWave);
        ctx.moveTo(shX - facing * 11, headY - 3);
        ctx.lineTo(shX - facing * 20, headY + 1 - tailWave * 0.6);
        ctx.stroke();

        // Crisp attack slash arc (lightweight stroke only)
        if (f.action === 'combo1' && prog > 0.12 && prog < 0.7) {
          ctx.strokeStyle = accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(shX + facing * 20, shoulderY + 3);
          ctx.lineTo(shX + facing * 54, shoulderY + 3);
          ctx.stroke();
        } else if (f.action === 'combo2' && prog > 0.14 && prog < 0.72) {
          ctx.strokeStyle = accent;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(
            shX + facing * 14,
            hipY - 6,
            34,
            facing === 1 ? -0.95 : Math.PI - 0.55,
            facing === 1 ? 0.55 : Math.PI + 0.95
          );
          ctx.stroke();
        } else if (f.action === 'combo3' && prog > 0.12 && prog < 0.75) {
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(
            shX + facing * 18,
            shoulderY - 8,
            34,
            facing === 1 ? -1.45 : Math.PI + 0.35,
            facing === 1 ? -0.35 : Math.PI + 1.45
          );
          ctx.stroke();
        }

        // Translucent Guard Shield Barrier
        if (f.guarding || f.action === 'guard') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(
            shX + facing * 14,
            y - 46,
            34,
            facing === 1 ? -Math.PI * 0.42 : Math.PI * 0.58,
            facing === 1 ? Math.PI * 0.42 : Math.PI * 1.42
          );
          ctx.stroke();
          ctx.fill();
        }
      };

      const drawProjectiles = (ctx: CanvasRenderingContext2D, sim: SimWorld) => {
        for (const pr of sim.projectiles) {
          const isBlue = pr.ownerSide === 1;
          const outer = isBlue ? 'rgba(56, 189, 248, 0.36)' : 'rgba(249, 115, 22, 0.38)';
          const mid = isBlue ? '#38bdf8' : '#f97316';
          const core = '#fef9c3';
          const dir = Math.sign(pr.vx) || 1;

          // Comet tail
          ctx.fillStyle = outer;
          ctx.beginPath();
          ctx.moveTo(pr.x, pr.y - 16);
          ctx.lineTo(pr.x - dir * 42, pr.y);
          ctx.lineTo(pr.x, pr.y + 16);
          ctx.closePath();
          ctx.fill();

          // Outer ring & bright core (zero shadowBlur!)
          ctx.fillStyle = mid;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, 16, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = core;
          ctx.beginPath();
          ctx.arc(pr.x + dir * 3, pr.y, 9, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      const drawArcadeHud = (
        ctx: CanvasRenderingContext2D,
        sim: SimWorld,
        g: BrawlState | null,
        players: Player[],
        nowPerf: number
      ) => {
        const p1Name =
          (g ? players.find((p) => p.id === g.p1Id)?.nickname : null) ?? 'Player 1';
        const p2Name =
          (g ? players.find((p) => p.id === g.p2Id)?.nickname : null) ?? 'Player 2';

        const barW = 340;
        const barH = 22;
        const topY = 24;
        const leftX = 36;
        const rightX = WORLD_W - 36 - barW;

        // Center Round Pill Box
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(426, 18, 108, 42);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(426, 18, 108, 42);

        ctx.fillStyle = '#fde047';
        ctx.font = '800 15px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`ROUND ${sim.roundNumber}`, 480, 39);

        // P1 HP Bar (fills right-to-left from center toward left edge, or standard left-to-center)
        const p1Pct = Math.max(0, Math.min(1, sim.p1.hp / 100));
        const p1GhostPct = Math.max(p1Pct, Math.min(1, sim.p1.ghostHp / 100));
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(leftX, topY, barW, barH);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(leftX + barW * (1 - p1GhostPct), topY + 2, barW * p1GhostPct, barH - 4);
        ctx.fillStyle = p1Pct > 0.35 ? '#38bdf8' : '#ef4444';
        ctx.fillRect(leftX + barW * (1 - p1Pct), topY + 2, barW * p1Pct, barH - 4);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(leftX, topY, barW, barH);

        // P2 HP Bar (drains from right toward center)
        const p2Pct = Math.max(0, Math.min(1, sim.p2.hp / 100));
        const p2GhostPct = Math.max(p2Pct, Math.min(1, sim.p2.ghostHp / 100));
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(rightX, topY, barW, barH);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(rightX, topY + 2, barW * p2GhostPct, barH - 4);
        ctx.fillStyle = p2Pct > 0.35 ? '#ef4444' : '#f97316';
        ctx.fillRect(rightX, topY + 2, barW * p2Pct, barH - 4);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(rightX, topY, barW, barH);

        // Energy Bars (below HP)
        const enW = 240;
        const enH = 10;
        const enY = topY + barH + 7;

        const e1Pct = Math.max(0, Math.min(1, sim.p1.energy / 100));
        const e1Ready = sim.p1.energy >= 50;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(leftX, enY, enW, enH);
        ctx.fillStyle = e1Ready ? '#facc15' : '#0284c7';
        ctx.fillRect(leftX, enY + 1, enW * e1Pct, enH - 2);
        ctx.strokeStyle = e1Ready ? '#fde047' : '#475569';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(leftX, enY, enW, enH);

        const e2Pct = Math.max(0, Math.min(1, sim.p2.energy / 100));
        const e2Ready = sim.p2.energy >= 50;
        const e2X = WORLD_W - 36 - enW;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(e2X, enY, enW, enH);
        ctx.fillStyle = e2Ready ? '#facc15' : '#ea580c';
        ctx.fillRect(e2X + enW * (1 - e2Pct), enY + 1, enW * e2Pct, enH - 2);
        ctx.strokeStyle = e2Ready ? '#fde047' : '#475569';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(e2X, enY, enW, enH);

        // Player names + HP numbers + Best-of-3 round win pips
        ctx.font = 'bold 13px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(
          `${p1Name}  (${Math.ceil(sim.p1.hp)} HP · ⚡${Math.floor(sim.p1.energy)}%)`,
          leftX,
          enY + 16
        );

        ctx.textAlign = 'right';
        ctx.fillText(
          `(${Math.ceil(sim.p2.hp)} HP · ⚡${Math.floor(sim.p2.energy)}%)  ${p2Name}`,
          WORLD_W - 36,
          enY + 16
        );

        // Round win dots near center
        for (let i = 0; i < 2; i++) {
          ctx.fillStyle = i < sim.wins1 ? '#fde047' : '#1e293b';
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(leftX + barW - 14 - i * 20, enY + 21, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = i < sim.wins2 ? '#fde047' : '#1e293b';
          ctx.beginPath();
          ctx.arc(rightX + 14 + i * 20, enY + 21, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Center Round Intro / KO Banner
        if (sim.phase === 'ROUND_INTRO' || sim.phase === 'ROUND_END') {
          const text =
            sim.phase === 'ROUND_INTRO'
              ? `ROUND ${sim.roundNumber}`
              : sim.lastBanner ?? 'K.O.!';
          const pulse = 1 + Math.sin(nowPerf * 0.015) * 0.04;
          ctx.save();
          ctx.translate(480, 210);
          ctx.scale(pulse, pulse);
          ctx.font = '900 44px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 7;
          ctx.strokeText(text, 0, 0);
          ctx.fillStyle = sim.phase === 'ROUND_END' ? '#f97316' : '#fde047';
          ctx.fillText(text, 0, 0);
          ctx.restore();
        }
      };

      const render = (nowPerf: number) => {
        const c = canvasRef.current;
        const ctx = c?.getContext('2d');
        if (!c || !ctx) return;

        const sim = simRef.current;
        ctx.save();
        if (nowPerf < sim.shakeUntil) {
          const sx = (Math.random() - 0.5) * sim.shakeIntensity * 2;
          const sy = (Math.random() - 0.5) * sim.shakeIntensity * 2;
          ctx.translate(sx, sy);
        }

        if (bgCanvas) {
          ctx.drawImage(bgCanvas, 0, 0);
        } else {
          ctx.fillStyle = '#181b26';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
        }

        drawFighter(ctx, sim.p1, 1, nowPerf);
        drawFighter(ctx, sim.p2, 2, nowPerf);
        drawProjectiles(ctx, sim);

        // Sparks
        for (const sp of sim.sparks) {
          ctx.fillStyle = sp.color;
          ctx.globalAlpha = Math.max(0, Math.min(1, sp.life));
          ctx.fillRect(sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size);
        }
        ctx.globalAlpha = 1;

        // Floating damage / energy callouts
        ctx.font = '800 17px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const ft of sim.floatTexts) {
          const alpha = Math.max(0, Math.min(1, (ft.until - nowPerf) / 260));
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 3.5;
          ctx.strokeText(ft.text, ft.x, ft.y);
          ctx.fillStyle = ft.color;
          ctx.fillText(ft.text, ft.x, ft.y);
        }
        ctx.globalAlpha = 1;

        ctx.restore();

        const room = latestRoomRef.current;
        const g = room?.activeGame?.type === 'brawl' ? room.activeGame : null;
        drawArcadeHud(ctx, sim, g, room?.players ?? [], nowPerf);
      };

      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        acc += dt;
        while (acc >= STEP) {
          stepPhysics(STEP, now);
          acc -= STEP;
        }
        render(now);
        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }, []);

    const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button === 0) {
        keysRef.current.attackPressed = true;
      }
    };

    const isPlayer = hud.mySide === 1 || hud.mySide === 2;
    const activeBrawl =
      latestRoomRef.current?.activeGame?.type === 'brawl'
        ? latestRoomRef.current.activeGame
        : null;
    const winnerLabel =
      hud.winnerId === null
        ? ''
        : hud.winnerId === activeBrawl?.p1Id
        ? hud.p1Name
        : hud.p2Name;

    return (
      <div className="flex flex-col h-full min-h-0 bg-[#1e1f22]">
        {/* Top Match Bar */}
        <div className="px-4 py-2.5 border-b border-white/8 bg-[#2b2d31] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h3 className="text-sm font-bold text-zinc-100 whitespace-nowrap">
              🥊 스틱맨 격투 배틀
            </h3>
            <span className="text-xs text-zinc-400 truncate">
              {hud.p1Name} (블루) <span className="text-zinc-500">vs</span> {hud.p2Name} (레드)
              {!isPlayer && ' · 관전 중'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <RulesBadge
              title="🥊 스틱맨 격투 배틀 규칙"
              rules={[
                '이동/대시: A·D 또는 ←·→ (두 번 빠르게 눌러 대시) · 점프: W / ↑',
                '가드(방어): S 또는 ↓ (피해 80% 감소 및 넉백 무효)',
                '약공격 3단 콤보: J / Z / 좌클릭 (잽 → 하이킥 → 어퍼컷!)',
                '장풍 필살기: K / X / Space (기력 50% 소모, 강력한 에너지파 발사)',
                '3판 2선승제(Best of 3)로 먼저 2라운드를 따내면 승리합니다.',
              ]}
            />
            {hud.isHost && (
              <>
                <button
                  type="button"
                  onClick={() => onRematchRef.current()}
                  className="h-8 px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-zinc-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>다시하기</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEndGameRef.current()}
                  className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs text-rose-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  대기실로
                </button>
              </>
            )}
          </div>
        </div>

        {/* Center Arena Canvas */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 sm:p-4 overflow-hidden relative">
          <div className="relative w-full max-w-[960px] aspect-[960/540] rounded-xl overflow-hidden border border-white/10 shadow-2xl bg-[#131622]">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              className="w-full h-full block cursor-crosshair select-none"
            />

            {/* Winner Modal Overlay */}
            {hud.phase === 'ENDED' && (
              <div className="absolute inset-0 bg-black/68 flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-2xl bg-[#2b2d31] border border-white/12 p-6 text-center space-y-4 shadow-2xl">
                  <div className="text-3xl font-black text-amber-300 font-mono-tabular">
                    {hud.wins1} - {hud.wins2}
                  </div>
                  <div className="space-y-1">
                    <div className="text-lg font-bold text-zinc-100">
                      🏆 {winnerLabel} 최종 승리!
                    </div>
                    {hud.winReason && (
                      <p className="text-xs text-zinc-400">{hud.winReason}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {hud.isHost ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onRematchRef.current()}
                          className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>🔄 리매치</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEndGameRef.current()}
                          className="h-10 px-4 rounded-xl bg-white/8 hover:bg-white/14 text-zinc-200 font-medium text-sm whitespace-nowrap cursor-pointer"
                        >
                          대기실로
                        </button>
                      </>
                    ) : (
                      <div className="text-xs text-zinc-400">
                        방장이 리매치 또는 대기실 이동을 선택할 수 있습니다.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Clean Controls Legend Below Arena */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>이동/대시: A·D / ←·→</span>
            <span aria-hidden="true">·</span>
            <span>점프: W / ↑</span>
            <span aria-hidden="true">·</span>
            <span>가드: S / ↓</span>
            <span aria-hidden="true">·</span>
            <span>3단 콤보: J / Z / 좌클릭</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-medium">장풍 필살기(기력 50%): K / X / Space</span>
          </div>
        </div>
      </div>
    );
  },
  () => true
);

BrawlGame.displayName = 'BrawlGame';

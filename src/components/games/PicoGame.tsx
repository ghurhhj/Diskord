import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  PicoState,
  Player,
  RoomClientState,
} from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';
import {
  CAT_H,
  CAT_W,
  getPicoStage,
  PICO_CAT_COLORS,
  PICO_STAGES,
  PICO_WORLD_H,
  PICO_WORLD_W,
  type PicoRect,
} from './picoStages';

interface PicoGameProps {
  latestRoomRef: React.MutableRefObject<RoomClientState | null>;
  myId: string;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<RoomClientState | void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

const STEP = 1 / 60;
const GRAVITY = 1380;
const JUMP_VY = -530;
const MOVE_SPEED = 225;
const CRATE_SPEED = 98;
const CRUMBLE_DELAY_MS = 1200;
const CRUMBLE_RESPAWN_MS = 3800;

interface LocalCatSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  jumpsUsed: number;
  standingOnId: string | null;
  deadUntil: number;
  enteredDoor: boolean;
  walkPhase: number;
}

interface RemoteCatDisplay {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  lastSyncAt: number;
  facing: 1 | -1;
  onGround: boolean;
  alive: boolean;
  enteredDoor: boolean;
  color: string;
  walkPhase: number;
}

interface SimWorld {
  stage: number;
  stageAttempt: number;
  myCat: LocalCatSim;
  remoteCats: Record<string, RemoteCatDisplay>;
  crates: Record<string, { x: number; y: number; w: number; h: number; requiredPlayers: number; minX: number; maxX: number }>;
  switches: Record<string, boolean>;
  latchedBridges: Record<string, boolean>;
  lifts: Record<string, number>;
  bridges: Record<string, number>;
  crumbleTriggeredAt: Record<string, number>;
  seesawAngle: number;
  enemies: Array<{ id: string; x: number; y: number; vx: number; minX: number; maxX: number }>;
  keyPickedUpBy: string | null;
  doorUnlocked: boolean;
  vaultOpened: boolean;
  pendingCrumbleIds: Set<string>;
  pendingGrabKey: boolean;
  pendingUnlockDoor: boolean;
  pendingDropKey: boolean;
  elapsed: number;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function createInitialSim(g: PicoState, myId: string): SimWorld {
  const def = getPicoStage(g.stage);
  const myServer = g.players[myId];
  const sp = def.spawns[0] ?? { x: 60, y: 444 };

  const nowPerf = typeof performance !== 'undefined' ? performance.now() : 0;
  const remoteCats: Record<string, RemoteCatDisplay> = {};
  for (const [pid, p] of Object.entries(g.players)) {
    if (pid === myId) continue;
    remoteCats[pid] = {
      x: p.x,
      y: p.y,
      prevX: p.x,
      prevY: p.y,
      targetX: p.x,
      targetY: p.y,
      vx: p.vx,
      vy: p.vy,
      lastSyncAt: nowPerf,
      facing: p.facing,
      onGround: p.onGround,
      alive: p.alive,
      enteredDoor: p.enteredDoor,
      color: p.color,
      walkPhase: 0,
    };
  }

  const crates: SimWorld['crates'] = {};
  for (const cDef of def.crates) {
    const sc = g.crates.find((c) => c.id === cDef.id);
    crates[cDef.id] = {
      x: sc ? sc.x : cDef.x,
      y: sc ? sc.y : cDef.y,
      w: cDef.w,
      h: cDef.h,
      requiredPlayers: cDef.requiredPlayers,
      minX: cDef.minX,
      maxX: cDef.maxX,
    };
  }

  const lifts: Record<string, number> = {};
  for (const l of def.lifts) lifts[l.id] = g.lifts[l.id] ?? 0;

  const bridges: Record<string, number> = {};
  const latchedBridges: Record<string, boolean> = {};
  for (const b of def.bridges) {
    const val = g.bridges[b.id] ?? 0;
    bridges[b.id] = val;
    if (b.mode === 'all_latch' && val >= 0.99) latchedBridges[b.id] = true;
  }

  return {
    stage: g.stage,
    stageAttempt: g.stageAttempt,
    myCat: {
      x: myServer?.x ?? sp.x,
      y: myServer?.y ?? sp.y,
      vx: 0,
      vy: 0,
      facing: myServer?.facing ?? 1,
      onGround: false,
      jumpsUsed: 0,
      standingOnId: null,
      deadUntil: 0,
      enteredDoor: Boolean(myServer?.enteredDoor),
      walkPhase: 0,
    },
    remoteCats,
    crates,
    switches: { ...g.switches },
    latchedBridges,
    lifts,
    bridges,
    crumbleTriggeredAt: { ...g.crumbleTriggeredAt },
    seesawAngle: g.seesawAngle ?? 0,
    enemies: def.enemies.map((e) => {
      const se = g.enemies.find((x) => x.id === e.id);
      return {
        id: e.id,
        x: se ? se.x : e.x,
        y: se ? se.y : e.y,
        vx: se ? se.vx : e.speed,
        minX: e.minX,
        maxX: e.maxX,
      };
    }),
    keyPickedUpBy: g.keyPickedUpBy,
    doorUnlocked: g.doorUnlocked,
    vaultOpened: Boolean(
      def.keyVaultSwitches &&
        def.keyVaultSwitches.length > 0 &&
        def.keyVaultSwitches.every((sid) => g.switches[sid])
    ),
    pendingCrumbleIds: new Set(),
    pendingGrabKey: false,
    pendingUnlockDoor: false,
    pendingDropKey: false,
    elapsed: 0,
  };
}

const FALLBACK_PICO_GAME: PicoState = {
  type: 'pico',
  stage: 1,
  totalStages: 10,
  stageAttempt: 0,
  phase: 'ACTIVE',
  players: {},
  crates: [],
  switches: {},
  lifts: {},
  bridges: {},
  crumbleTriggeredAt: {},
  seesawAngle: 0,
  enemies: [],
  keyPickedUpBy: null,
  doorUnlocked: false,
  winReason: null,
  tickSeq: 0,
};

export const PicoGame: React.FC<PicoGameProps> = React.memo(
  ({ latestRoomRef, myId, onAction, onRematch, onEndGame }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const keysRef = useRef<{ left: boolean; right: boolean; jumpPressed: boolean; jumpHeld: boolean }>({
      left: false,
      right: false,
      jumpPressed: false,
      jumpHeld: false,
    });

    const initialRoom = latestRoomRef.current;
    const initialGame =
      initialRoom?.activeGame?.type === 'pico' ? initialRoom.activeGame : FALLBACK_PICO_GAME;

    // Refs read inside single-mount rAF and 4Hz HUD
    const serverGameRef = useRef<PicoState>(initialGame);
    const playersRef = useRef<Player[]>(initialRoom?.players ?? []);
    const myIdRef = useRef<string>(myId);
    const isHostRef = useRef<boolean>(initialRoom?.hostId === myId);
    const onActionRef = useRef(onAction);
    const clockOffsetRef = useRef(
      typeof initialRoom?.serverNow === 'number' ? initialRoom.serverNow - Date.now() : 0
    );

    myIdRef.current = myId;
    onActionRef.current = onAction;

    const simRef = useRef<SimWorld>(createInitialSim(initialGame, myId));
    const syncInFlightRef = useRef(false);
    const lastSyncSentAtRef = useRef(0);
    const lastSentPosRef = useRef<{ x: number; y: number; enteredDoor: boolean }>({
      x: simRef.current.myCat.x,
      y: simRef.current.myCat.y,
      enteredDoor: simRef.current.myCat.enteredDoor,
    });
    const lastSentStoppedRef = useRef<boolean>(true);
    const lastSeenTickRef = useRef<number>(initialGame.tickSeq);
    const prevPhaseRef = useRef<PicoState['phase']>(initialGame.phase);
    const prevDoorUnlockedRef = useRef<boolean>(initialGame.doorUnlocked);
    const prevKeyCarrierRef = useRef<string | null>(initialGame.keyPickedUpBy);

    // 4Hz HUD State (never updated inside 60fps rAF)
    const [hud, setHud] = useState<{
      stage: number;
      title: string;
      subtitle: string;
      phase: PicoState['phase'];
      doorUnlocked: boolean;
      keyTaken: boolean;
      enteredCount: number;
      aliveCount: number;
      countdown: number;
      isHost: boolean;
      winReason: string | null;
    }>(() => {
      const def = getPicoStage(initialGame.stage);
      const list = Object.values(initialGame.players);
      return {
        stage: initialGame.stage,
        title: def.title,
        subtitle: def.subtitle,
        phase: initialGame.phase,
        doorUnlocked: initialGame.doorUnlocked,
        keyTaken: Boolean(initialGame.keyPickedUpBy),
        enteredCount: list.filter((p) => p.enteredDoor).length,
        aliveCount: Math.max(1, list.filter((p) => p.alive).length),
        countdown: 2,
        isHost: initialRoom?.hostId === myId,
        winReason: initialGame.winReason ?? null,
      };
    });

    const handleResetStage = useCallback(() => {
      if (!isHostRef.current) return;
      soundFX.playTick();
      onActionRef.current('resetStage').catch(() => {});
    }, []);

    const handleSelectStage = useCallback((stageNum: number) => {
      if (!isHostRef.current) return;
      soundFX.playTick();
      onActionRef.current('selectStage', { stage: stageNum }).catch(() => {});
    }, []);

    // Keyboard listeners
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
          keysRef.current.left = true;
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          e.preventDefault();
          keysRef.current.right = true;
        } else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
          e.preventDefault();
          if (!keysRef.current.jumpHeld) {
            keysRef.current.jumpPressed = true;
          }
          keysRef.current.jumpHeld = true;
        } else if (e.code === 'KeyR' && !e.repeat && isHostRef.current) {
          e.preventDefault();
          onActionRef.current('resetStage').catch(() => {});
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          keysRef.current.left = false;
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          keysRef.current.right = false;
        } else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') {
          keysRef.current.jumpHeld = false;
        }
      };

      const onBlur = () => {
        keysRef.current.left = false;
        keysRef.current.right = false;
        keysRef.current.jumpHeld = false;
        keysRef.current.jumpPressed = false;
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

    // 4Hz (250ms) HUD Sync — reads latestRoomRef directly, never runs inside 60fps rAF
    useEffect(() => {
      const timer = setInterval(() => {
        const room = latestRoomRef.current;
        if (!room || room.activeGame?.type !== 'pico') return;
        const g = room.activeGame;
        const sim = simRef.current;
        const def = getPicoStage(g.stage);
        const list = Object.values(g.players);
        if (typeof room.serverNow === 'number') {
          clockOffsetRef.current = room.serverNow - Date.now();
        }
        const estNow = Date.now() + clockOffsetRef.current;
        const aliveCount = Math.max(1, list.filter((p) => p.alive).length);
        const enteredCount = list.filter((p) => p.enteredDoor).length;
        const countdown =
          g.phase === 'STAGE_CLEAR' && g.phaseEndsAt
            ? Math.max(1, Math.ceil((g.phaseEndsAt - estNow) / 1000))
            : 0;
        const nextIsHost = room.hostId === myIdRef.current;
        isHostRef.current = nextIsHost;

        const next = {
          stage: g.stage,
          title: def.title,
          subtitle: def.subtitle,
          phase: g.phase,
          doorUnlocked: sim.doorUnlocked || g.doorUnlocked,
          keyTaken: Boolean(sim.keyPickedUpBy || g.keyPickedUpBy),
          enteredCount,
          aliveCount,
          countdown,
          isHost: nextIsHost,
          winReason: g.winReason ?? null,
        };

        setHud((prev) => {
          if (
            prev.stage === next.stage &&
            prev.phase === next.phase &&
            prev.doorUnlocked === next.doorUnlocked &&
            prev.keyTaken === next.keyTaken &&
            prev.enteredCount === next.enteredCount &&
            prev.aliveCount === next.aliveCount &&
            prev.countdown === next.countdown &&
            prev.isHost === next.isHost &&
            prev.winReason === next.winReason
          ) {
            return prev;
          }
          return next;
        });
      }, 250);
      return () => clearInterval(timer);
    }, []);

  // SINGLE-MOUNT 60fps Physics & Canvas Render Loop (STRICT EMPTY DEP ARRAY [])
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = PICO_WORLD_W;
      canvas.height = PICO_WORLD_H;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    const getCatColor = (pid: string, g: PicoState): string => {
      if (g.players[pid]?.color) return g.players[pid].color;
      const pIdx = playersRef.current.findIndex((p) => p.id === pid);
      return PICO_CAT_COLORS[(pIdx >= 0 ? pIdx : 0) % PICO_CAT_COLORS.length];
    };

    const drawSquareCat = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      color: string,
      facing: 1 | -1,
      nickname: string,
      isMe: boolean,
      walkPhase: number,
      isDead: boolean,
      blinkOpen: boolean
    ) => {
      if (isDead) return;
      const bob = Math.sin(walkPhase) * 1.5;
      const drawY = y + bob;

      // Pointed Cat Ears
      ctx.fillStyle = color;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;

      // Left ear
      ctx.beginPath();
      ctx.moveTo(x + 2, drawY + 2);
      ctx.lineTo(x + 6, drawY - 7);
      ctx.lineTo(x + 11, drawY + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right ear
      ctx.beginPath();
      ctx.moveTo(x + CAT_W - 11, drawY + 1);
      ctx.lineTo(x + CAT_W - 6, drawY - 7);
      ctx.lineTo(x + CAT_W - 2, drawY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Square pastel body
      ctx.fillStyle = color;
      ctx.fillRect(x, drawY, CAT_W, CAT_H);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, drawY, CAT_W, CAT_H);

      // Subtle inner highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + 2, drawY + 2, CAT_W - 4, 4);

      // Eyes (blinking)
      const eyeOffsetX = facing === 1 ? 3 : -3;
      const leftEyeX = x + 9 + eyeOffsetX * 0.5;
      const rightEyeX = x + 19 + eyeOffsetX * 0.5;
      const eyeY = drawY + 12;

      if (!blinkOpen) {
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(leftEyeX - 2.5, eyeY);
        ctx.lineTo(leftEyeX + 2.5, eyeY);
        ctx.moveTo(rightEyeX - 2.5, eyeY);
        ctx.lineTo(rightEyeX + 2.5, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(leftEyeX - 2, eyeY - 3, 4, 5);
        ctx.fillRect(rightEyeX - 2, eyeY - 3, 4, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(leftEyeX - 1 + (facing === 1 ? 1 : 0), eyeY - 2, 1.5, 1.5);
        ctx.fillRect(rightEyeX - 1 + (facing === 1 ? 1 : 0), eyeY - 2, 1.5, 1.5);
      }

      // Little cat mouth / whiskers
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(x + CAT_W / 2 - 1.5 + eyeOffsetX * 0.35, drawY + 18, 3, 2);

      // Nickname badge above cat (high contrast)
      const label = isMe ? `★ ${nickname}` : nickname;
      ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(label).width;
      const labelY = drawY - 16;
      ctx.fillStyle = isMe ? '#1c1917' : 'rgba(28, 25, 23, 0.82)';
      ctx.fillRect(x + CAT_W / 2 - tw / 2 - 5, labelY - 7, tw + 10, 14);
      ctx.fillStyle = isMe ? '#fde047' : '#fafaf9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + CAT_W / 2, labelY);
    };

    const stepPhysics = (dt: number, estNow: number) => {
      const g = serverGameRef.current;
      const sim = simRef.current;
      const curMyId = myIdRef.current;
      const def = getPicoStage(sim.stage);

      sim.elapsed += dt;

      // 1. Smooth velocity-extrapolated lerp (capped at 150ms) for remote cats and record prevX/prevY for head-stack carry
      const nowPerf = performance.now();
      const remoteAlpha = 1 - Math.exp(-15 * dt);
      for (const rc of Object.values(sim.remoteCats)) {
        rc.prevX = rc.x;
        rc.prevY = rc.y;
        const distToTarget = Math.hypot(rc.targetX - rc.x, rc.targetY - rc.y);
        if (distToTarget > 220) {
          rc.x = rc.targetX;
          rc.y = rc.targetY;
        } else {
          const extrapSec = Math.min(0.15, Math.max(0, (nowPerf - rc.lastSyncAt) / 1000));
          const predX = Math.max(0, Math.min(PICO_WORLD_W - CAT_W, rc.targetX + rc.vx * extrapSec));
          const predY = Math.max(-60, Math.min(PICO_WORLD_H, rc.targetY + rc.vy * extrapSec));
          rc.x += (predX - rc.x) * remoteAlpha;
          rc.y += (predY - rc.y) * remoteAlpha;
        }
        if ((Math.hypot(rc.x - rc.prevX, rc.y - rc.prevY) > 0.25 || Math.abs(rc.vx) > 10) && rc.onGround) {
          rc.walkPhase += dt * 14;
        }
      }

      // Lerp crates smoothly toward server crate coordinates when not locally pushing
      for (const sc of g.crates) {
        const lc = sim.crates[sc.id];
        if (lc) {
          lc.x += (sc.x - lc.x) * 0.25;
          lc.y += (sc.y - lc.y) * 0.25;
        }
      }

      // Sync patrolling spike-bots smoothly
      for (const se of g.enemies) {
        const le = sim.enemies.find((e) => e.id === se.id);
        if (le) {
          le.x += (se.x - le.x) * 0.35;
          le.y = se.y;
          le.vx = se.vx;
        }
      }

      if (g.phase !== 'ACTIVE') {
        return;
      }

      const myCat = sim.myCat;
      const totalPlayers = Math.max(1, Object.keys(g.players).length);

      // Respawn timer if hit spike-bot or fell in pit
      if (myCat.deadUntil > 0) {
        if (estNow >= myCat.deadUntil) {
          const myIdx = Math.max(0, Object.keys(g.players).indexOf(curMyId));
          const sp = def.spawns[myIdx % def.spawns.length] ?? def.spawns[0];
          myCat.x = sp.x;
          myCat.y = sp.y;
          myCat.vx = 0;
          myCat.vy = 0;
          myCat.onGround = false;
          myCat.jumpsUsed = 0;
          myCat.standingOnId = null;
          myCat.deadUntil = 0;
        } else {
          return;
        }
      }

      if (myCat.enteredDoor) {
        return;
      }

      // 2. Evaluate active switches locally for instant 60fps responsiveness
      const allAliveCatBoxes: Array<{ id: string; x: number; y: number; w: number; h: number }> = [
        { id: curMyId, x: myCat.x, y: myCat.y, w: CAT_W, h: CAT_H },
      ];
      for (const [pid, rc] of Object.entries(sim.remoteCats)) {
        if (rc.alive && !rc.enteredDoor) {
          allAliveCatBoxes.push({ id: pid, x: rc.x, y: rc.y, w: CAT_W, h: CAT_H });
        }
      }

      for (const sw of def.switches) {
        const pressedNow =
          allAliveCatBoxes.some((b) =>
            rectsOverlap(b.x, b.y, b.w, b.h, sw.x - 2, sw.y - 6, sw.w + 4, sw.h + 10)
          ) || Boolean(g.switches[sw.id]);
        sim.switches[sw.id] = pressedNow;
      }

      // Update bridges & lifts & vault smoothly
      for (const b of def.bridges) {
        const allReq = b.requiredSwitches.every((sid) => sim.switches[sid]);
        const anyReq = b.requiredSwitches.some((sid) => sim.switches[sid]);
        if (b.mode === 'all_latch') {
          if (allReq) sim.latchedBridges[b.id] = true;
          const target = sim.latchedBridges[b.id] || (g.bridges[b.id] ?? 0) >= 0.99 ? 1 : 0;
          sim.bridges[b.id] = (sim.bridges[b.id] ?? 0) + (target - (sim.bridges[b.id] ?? 0)) * 0.16;
        } else {
          const target = anyReq ? 1 : 0;
          sim.bridges[b.id] = (sim.bridges[b.id] ?? 0) + (target - (sim.bridges[b.id] ?? 0)) * 0.2;
        }
      }

      for (const l of def.lifts) {
        const active = l.controlledBy.some((sid) => sim.switches[sid]);
        const target = active ? 1 : g.lifts[l.id] ?? 0;
        sim.lifts[l.id] = (sim.lifts[l.id] ?? 0) + (target - (sim.lifts[l.id] ?? 0)) * 0.08;
      }

      if (def.keyVaultSwitches && def.keyVaultSwitches.every((sid) => sim.switches[sid])) {
        sim.vaultOpened = true;
      }

      // Seesaw tilt angle
      if (def.seesaw) {
        let torque = 0;
        for (const b of allAliveCatBoxes) {
          const cx = b.x + b.w / 2;
          const dx = cx - def.seesaw.cx;
          if (Math.abs(dx) <= def.seesaw.halfLen + 14 && b.y + b.h <= def.seesaw.cy + 90 && b.y >= def.seesaw.cy - 140) {
            torque += dx / def.seesaw.halfLen;
          }
        }
        const targetAngle = Math.max(-0.34, Math.min(0.34, torque * 0.34));
        sim.seesawAngle += (targetAngle - sim.seesawAngle) * 0.12;
      }

      // 3. Apply carry if standing on another cat's head
      if (myCat.standingOnId) {
        const carrier = sim.remoteCats[myCat.standingOnId];
        if (carrier && carrier.alive && !carrier.enteredDoor) {
          myCat.x += carrier.x - carrier.prevX;
          myCat.y += carrier.y - carrier.prevY;
        }
      }

      // 4. Local input -> velocity
      const keys = keysRef.current;
      let targetVx = 0;
      if (keys.left) targetVx -= MOVE_SPEED;
      if (keys.right) targetVx += MOVE_SPEED;
      myCat.vx = targetVx;
      if (targetVx > 0) myCat.facing = 1;
      else if (targetVx < 0) myCat.facing = -1;

      if (Math.abs(myCat.vx) > 5 && myCat.onGround) {
        myCat.walkPhase += dt * 16;
      }

      if (keys.jumpPressed) {
        keys.jumpPressed = false;
        if (myCat.onGround) {
          myCat.vy = JUMP_VY;
          myCat.onGround = false;
          myCat.standingOnId = null;
          myCat.jumpsUsed = 1;
          soundFX.playTick();
        }
      }

      // Gravity
      myCat.vy = Math.min(820, myCat.vy + GRAVITY * dt);

      // Build active solid rectangles list
      const solids: Array<PicoRect & { kind?: string; id?: string }> = [...def.platforms];

      for (const b of def.bridges) {
        const prog = sim.bridges[b.id] ?? 0;
        if (b.style === 'bridge') {
          if (prog > 0.35) {
            solids.push({ x: b.x, y: b.y, w: b.w * Math.min(1, prog + 0.15), h: b.h });
          }
        } else {
          // Gate: solid when closed (prog < 0.5)
          if (prog < 0.5) {
            solids.push({ x: b.x, y: b.y, w: b.w, h: b.h });
          }
        }
      }

      for (const l of def.lifts) {
        const prog = sim.lifts[l.id] ?? 0;
        const ly = l.yBottom + (l.yTop - l.yBottom) * prog;
        solids.push({ x: l.x, y: ly, w: l.w, h: l.h, kind: 'lift', id: l.id });
      }

      for (const c of def.crumbles) {
        const trig = sim.crumbleTriggeredAt[c.id];
        if (trig) {
          const age = estNow - trig;
          if (age >= CRUMBLE_DELAY_MS && age < CRUMBLE_RESPAWN_MS) {
            continue; // Fallen!
          }
          if (age >= CRUMBLE_RESPAWN_MS) {
            delete sim.crumbleTriggeredAt[c.id];
          }
        }
        solids.push({ x: c.x, y: c.y, w: c.w, h: c.h, kind: 'crumble', id: c.id });
      }

      // 5. Horizontal movement + crate co-op pushing
      let cratePushAction: { id: string; dir: 1 | -1 } | null = null;
      myCat.x += myCat.vx * dt;
      if (myCat.x < 0) myCat.x = 0;
      if (myCat.x + CAT_W > PICO_WORLD_W) myCat.x = PICO_WORLD_W - CAT_W;

      for (const s of solids) {
        if (rectsOverlap(myCat.x, myCat.y, CAT_W, CAT_H, s.x, s.y, s.w, s.h)) {
          if (myCat.vx > 0) {
            myCat.x = s.x - CAT_W;
          } else if (myCat.vx < 0) {
            myCat.x = s.x + s.w;
          }
        }
      }

      // Crate horizontal interaction
      for (const [cid, crate] of Object.entries(sim.crates)) {
        if (rectsOverlap(myCat.x, myCat.y, CAT_W, CAT_H, crate.x, crate.y, crate.w, crate.h)) {
          const overlapFromLeft = myCat.x + CAT_W - crate.x;
          const overlapFromRight = crate.x + crate.w - myCat.x;
          const myCenterY = myCat.y + CAT_H / 2;
          const isBeside = myCenterY > crate.y + 8 && myCenterY < crate.y + crate.h + 4;

          if (isBeside && myCat.vx > 0 && overlapFromLeft < overlapFromRight) {
            // Count cats pushing right on left face
            let pushers = 1;
            for (const rc of Object.values(sim.remoteCats)) {
              if (!rc.alive || rc.enteredDoor) continue;
              if (
                rc.x + CAT_W >= crate.x - 14 &&
                rc.x + CAT_W <= crate.x + 16 &&
                rc.y + CAT_H > crate.y + 8 &&
                rc.y < crate.y + crate.h
              ) {
                pushers += 1;
              }
            }
            const req = Math.min(crate.requiredPlayers, totalPlayers);
            if (pushers >= req) {
              crate.x = Math.min(crate.maxX, crate.x + CRATE_SPEED * dt);
              cratePushAction = { id: cid, dir: 1 };
            }
            myCat.x = crate.x - CAT_W;
          } else if (isBeside && myCat.vx < 0 && overlapFromRight <= overlapFromLeft) {
            let pushers = 1;
            for (const rc of Object.values(sim.remoteCats)) {
              if (!rc.alive || rc.enteredDoor) continue;
              if (
                rc.x <= crate.x + crate.w + 14 &&
                rc.x >= crate.x + crate.w - 16 &&
                rc.y + CAT_H > crate.y + 8 &&
                rc.y < crate.y + crate.h
              ) {
                pushers += 1;
              }
            }
            const req = Math.min(crate.requiredPlayers, totalPlayers);
            if (pushers >= req) {
              crate.x = Math.max(crate.minX, crate.x - CRATE_SPEED * dt);
              cratePushAction = { id: cid, dir: -1 };
            }
            myCat.x = crate.x + crate.w;
          }
        }
      }

      // 6. Vertical movement + solid platform / crate / seesaw / HEAD-STACKING collision
      const prevBottom = myCat.y + CAT_H;
      myCat.y += myCat.vy * dt;
      myCat.onGround = false;
      myCat.standingOnId = null;

      for (const s of solids) {
        if (rectsOverlap(myCat.x, myCat.y, CAT_W, CAT_H, s.x, s.y, s.w, s.h)) {
          if (myCat.vy >= 0 && prevBottom <= s.y + 12) {
            myCat.y = s.y - CAT_H;
            myCat.vy = 0;
            myCat.onGround = true;
            myCat.jumpsUsed = 0;
            if (s.kind === 'crumble' && s.id) {
              if (!sim.crumbleTriggeredAt[s.id]) {
                sim.crumbleTriggeredAt[s.id] = estNow;
                sim.pendingCrumbleIds.add(s.id);
              }
            }
          } else if (myCat.vy < 0 && myCat.y >= s.y + s.h - 14) {
            myCat.y = s.y + s.h;
            myCat.vy = 0;
          }
        }
      }

      // Crates vertical landing
      for (const crate of Object.values(sim.crates)) {
        if (rectsOverlap(myCat.x, myCat.y, CAT_W, CAT_H, crate.x, crate.y, crate.w, crate.h)) {
          if (myCat.vy >= 0 && prevBottom <= crate.y + 12) {
            myCat.y = crate.y - CAT_H;
            myCat.vy = 0;
            myCat.onGround = true;
            myCat.jumpsUsed = 0;
          }
        }
      }

      // Seesaw plank collision
      if (def.seesaw) {
        const cx = myCat.x + CAT_W / 2;
        if (cx >= def.seesaw.cx - def.seesaw.halfLen - 6 && cx <= def.seesaw.cx + def.seesaw.halfLen + 6) {
          const plankTopY =
            def.seesaw.cy + (cx - def.seesaw.cx) * Math.tan(sim.seesawAngle) - def.seesaw.thickness / 2;
          if (myCat.vy >= 0 && prevBottom <= plankTopY + 14 && myCat.y + CAT_H >= plankTopY - 2) {
            myCat.y = plankTopY - CAT_H;
            myCat.vy = 0;
            myCat.onGround = true;
            myCat.jumpsUsed = 0;
          }
        }
      }

      // SOLID HEAD-STACKING against all other alive cats!
      for (const [pid, rc] of Object.entries(sim.remoteCats)) {
        if (!rc.alive || rc.enteredDoor) continue;
        if (
          myCat.vy >= 0 &&
          myCat.x + CAT_W > rc.x + 3 &&
          myCat.x < rc.x + CAT_W - 3 &&
          prevBottom <= rc.y + 10 &&
          myCat.y + CAT_H >= rc.y
        ) {
          myCat.y = rc.y - CAT_H;
          myCat.vy = 0;
          myCat.onGround = true;
          myCat.jumpsUsed = 0;
          myCat.standingOnId = pid;
        }
      }

      // 7. Pit fall OR Spike-Bot collision -> respawn at stage start
      let died = myCat.y > PICO_WORLD_H + 35;
      if (!died) {
        for (const en of sim.enemies) {
          if (rectsOverlap(myCat.x + 4, myCat.y + 4, CAT_W - 8, CAT_H - 6, en.x - 10, en.y - 10, 20, 20)) {
            died = true;
            break;
          }
        }
      }
      if (died) {
        soundFX.playBoom();
        myCat.deadUntil = estNow + 700;
        if (sim.keyPickedUpBy === curMyId) {
          sim.keyPickedUpBy = null;
          sim.pendingDropKey = true;
        }
        // Immediate death sync
        onActionRef.current('sync', {
          x: myCat.x,
          y: myCat.y,
          vx: 0,
          vy: 0,
          facing: myCat.facing,
          onGround: false,
          enteredDoor: false,
          dropKey: sim.pendingDropKey,
        }).catch(() => {});
        sim.pendingDropKey = false;
        return;
      }

      // 8. Key pickup (check vault lock if stage 9)
      const vaultLocked = Boolean(def.keyVaultSwitches && !sim.vaultOpened);
      if (!sim.keyPickedUpBy && !sim.doorUnlocked && !vaultLocked) {
        if (
          rectsOverlap(
            myCat.x,
            myCat.y,
            CAT_W,
            CAT_H,
            def.keyPos.x - 16,
            def.keyPos.y - 16,
            32,
            32
          )
        ) {
          sim.keyPickedUpBy = curMyId;
          sim.pendingGrabKey = true;
          soundFX.playPop();
        }
      }

      // 9. Door unlock + entry
      const door = def.doorPos;
      const touchingDoor = rectsOverlap(
        myCat.x,
        myCat.y,
        CAT_W,
        CAT_H,
        door.x,
        door.y,
        door.w,
        door.h
      );
      if (touchingDoor && !sim.doorUnlocked && sim.keyPickedUpBy === curMyId) {
        sim.doorUnlocked = true;
        sim.pendingUnlockDoor = true;
        soundFX.playWin();
      }
      if (touchingDoor && sim.doorUnlocked && !myCat.enteredDoor) {
        myCat.enteredDoor = true;
        soundFX.playPop();
      }

      // 10. Fast 85ms position sync while moving + settle sync on stop + immediate event sync
      const hasImportantEvent =
        sim.pendingGrabKey ||
        sim.pendingUnlockDoor ||
        (myCat.enteredDoor && !lastSentPosRef.current.enteredDoor) ||
        sim.pendingCrumbleIds.size > 0 ||
        Boolean(cratePushAction);
      const isMoving = Math.abs(myCat.vx) > 1 || Math.abs(myCat.vy) > 1;
      const stoppedJustNow = !lastSentStoppedRef.current && !isMoving;
      const movedDist = Math.hypot(
        myCat.x - lastSentPosRef.current.x,
        myCat.y - lastSentPosRef.current.y
      );
      const nowMs = performance.now();
      if (
        !syncInFlightRef.current &&
        (hasImportantEvent ||
          stoppedJustNow ||
          ((isMoving || movedDist > 1.5) && nowMs - lastSyncSentAtRef.current >= 85))
      ) {
        syncInFlightRef.current = true;
        lastSyncSentAtRef.current = nowMs;
        lastSentPosRef.current = {
          x: myCat.x,
          y: myCat.y,
          enteredDoor: myCat.enteredDoor,
        };
        lastSentStoppedRef.current = !isMoving;
        const crumblesToSend = Array.from(sim.pendingCrumbleIds);
        const grabKey = sim.pendingGrabKey;
        const unlockDoor = sim.pendingUnlockDoor;
        sim.pendingCrumbleIds.clear();
        sim.pendingGrabKey = false;
        sim.pendingUnlockDoor = false;

        onActionRef
          .current('sync', {
            x: Math.round(myCat.x * 10) / 10,
            y: Math.round(myCat.y * 10) / 10,
            vx: Math.round(myCat.vx),
            vy: Math.round(myCat.vy),
            facing: myCat.facing,
            onGround: myCat.onGround,
            enteredDoor: myCat.enteredDoor,
            grabKey,
            unlockDoor,
            crumbles: crumblesToSend,
            cratePush: cratePushAction,
          })
          .catch(() => {})
          .finally(() => {
            syncInFlightRef.current = false;
          });
      }
    };

    const render = (estNow: number) => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (!c || !ctx) return;

      const g = serverGameRef.current;
      const sim = simRef.current;
      const curMyId = myIdRef.current;
      const def = getPicoStage(sim.stage);
      const pList = playersRef.current;

      // Clean warm pastel cream backdrop (zero shadowBlur!)
      ctx.fillStyle = '#fbf6eb';
      ctx.fillRect(0, 0, PICO_WORLD_W, PICO_WORLD_H);

      // Subtle crisp grid
      ctx.strokeStyle = '#efe7d4';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 40; gx < PICO_WORLD_W; gx += 40) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, PICO_WORLD_H);
      }
      for (let gy = 40; gy < PICO_WORLD_H; gy += 40) {
        ctx.moveTo(0, gy);
        ctx.lineTo(PICO_WORLD_W, gy);
      }
      ctx.stroke();

      // Platforms
      for (const p of def.platforms) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(p.x, p.y, p.w, Math.min(6, p.h));
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
      }

      // Bridges & Gates
      for (const b of def.bridges) {
        const prog = sim.bridges[b.id] ?? 0;
        if (b.style === 'bridge') {
          if (prog > 0.05) {
            const drawW = Math.max(10, b.w * prog);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(b.x, b.y, drawW, b.h);
            ctx.strokeStyle = '#1c1917';
            ctx.lineWidth = 2;
            ctx.strokeRect(b.x, b.y, drawW, b.h);
          } else {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.setLineDash([6, 6]);
            ctx.lineWidth = 2;
            ctx.strokeRect(b.x, b.y, b.w, b.h);
            ctx.setLineDash([]);
          }
        } else {
          // Gate
          if (prog < 0.85) {
            const drawH = b.h * (1 - prog);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(b.x, b.y, b.w, drawH);
            ctx.strokeStyle = '#1c1917';
            ctx.lineWidth = 2;
            ctx.strokeRect(b.x, b.y, b.w, drawH);
          }
        }
      }

      // Lifts
      for (const l of def.lifts) {
        const prog = sim.lifts[l.id] ?? 0;
        const ly = l.yBottom + (l.yTop - l.yBottom) * prog;
        // Guide rail
        ctx.strokeStyle = '#d6cfc0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(l.x + l.w / 2, l.yTop);
        ctx.lineTo(l.x + l.w / 2, l.yBottom + l.h);
        ctx.stroke();

        ctx.fillStyle = '#a855f7';
        ctx.fillRect(l.x, ly, l.w, l.h);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.strokeRect(l.x, ly, l.w, l.h);
      }

      // Crumbling platforms (Stage 6)
      for (const cBlock of def.crumbles) {
        const trig = sim.crumbleTriggeredAt[cBlock.id];
        let shakeX = 0;
        let fallY = 0;
        let alpha = 1;
        let fill = '#d97706';
        if (trig) {
          const age = estNow - trig;
          if (age < CRUMBLE_DELAY_MS) {
            shakeX = Math.sin(age * 0.08) * 3;
            fill = age > 700 ? '#ef4444' : '#f59e0b';
          } else if (age < CRUMBLE_RESPAWN_MS) {
            const fProg = Math.min(1, (age - CRUMBLE_DELAY_MS) / 450);
            fallY = fProg * 140;
            alpha = 1 - fProg;
          }
        }
        if (alpha <= 0.02) {
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
          ctx.setLineDash([5, 5]);
          ctx.strokeRect(cBlock.x, cBlock.y, cBlock.w, cBlock.h);
          ctx.setLineDash([]);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fill;
        ctx.fillRect(cBlock.x + shakeX, cBlock.y + fallY, cBlock.w, cBlock.h);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.strokeRect(cBlock.x + shakeX, cBlock.y + fallY, cBlock.w, cBlock.h);
        // Crack lines
        ctx.beginPath();
        ctx.moveTo(cBlock.x + shakeX + cBlock.w * 0.35, cBlock.y + fallY);
        ctx.lineTo(cBlock.x + shakeX + cBlock.w * 0.45, cBlock.y + fallY + 11);
        ctx.lineTo(cBlock.x + shakeX + cBlock.w * 0.38, cBlock.y + fallY + cBlock.h);
        ctx.stroke();
        ctx.restore();
      }

      // Seesaw (Stage 8 & 10)
      if (def.seesaw) {
        const ss = def.seesaw;
        // Support pillar
        ctx.fillStyle = '#78716c';
        ctx.fillRect(ss.cx - 10, ss.cy, 20, PICO_WORLD_H - ss.cy);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.strokeRect(ss.cx - 10, ss.cy, 20, PICO_WORLD_H - ss.cy);

        // Tilting plank
        ctx.save();
        ctx.translate(ss.cx, ss.cy);
        ctx.rotate(sim.seesawAngle);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(-ss.halfLen, -ss.thickness / 2, ss.halfLen * 2, ss.thickness);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.strokeRect(-ss.halfLen, -ss.thickness / 2, ss.halfLen * 2, ss.thickness);
        ctx.restore();

        // Pivot pin
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(ss.cx, ss.cy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Switches
      for (const sw of def.switches) {
        const active = Boolean(sim.switches[sw.id]);
        const drawH = active ? 5 : sw.h;
        const drawY = sw.y + (sw.h - drawH);
        ctx.fillStyle = active ? '#fde047' : sw.color;
        ctx.fillRect(sw.x, drawY, sw.w, drawH);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.strokeRect(sw.x, drawY, sw.w, drawH);

        if (sw.label) {
          ctx.font = 'bold 10px sans-serif';
          ctx.fillStyle = '#1c1917';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(sw.label, sw.x + sw.w / 2, drawY - 3);
        }
      }

      // Co-op Number Crates ([2명])
      const totalPlayers = Math.max(1, Object.keys(g.players).length);
      for (const crate of Object.values(sim.crates)) {
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(crate.x, crate.y, crate.w, crate.h);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(crate.x, crate.y, crate.w, crate.h);

        // Inner wood frame
        ctx.strokeStyle = 'rgba(28,25,23,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(crate.x + 6, crate.y + 6, crate.w - 12, crate.h - 12);

        const req = Math.min(crate.requiredPlayers, totalPlayers);
        ctx.font = 'bold 14px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.fillStyle = '#1c1917';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`[${req}명]`, crate.x + crate.w / 2, crate.y + crate.h / 2);
      }

      // Stage 9 Key Vault Cage
      if (def.keyVaultSwitches && !sim.vaultOpened) {
        const vx = def.keyPos.x - 42;
        const vy = def.keyPos.y - 34;
        const vw = 84;
        const vh = 76;
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 3;
        ctx.strokeRect(vx, vy, vw, vh);
        const barColors = ['#ef4444', '#3b82f6', '#22c55e'];
        def.keyVaultSwitches.forEach((sid, idx) => {
          if (sim.switches[sid]) return;
          const bx = vx + 18 + idx * 24;
          ctx.fillStyle = barColors[idx % barColors.length];
          ctx.fillRect(bx - 3, vy, 6, vh);
        });
      }

      // Exit Door
      const door = def.doorPos;
      const unlocked = sim.doorUnlocked;
      ctx.fillStyle = unlocked ? '#22c55e' : '#57534e';
      ctx.fillRect(door.x, door.y, door.w, door.h);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(door.x, door.y, door.w, door.h);
      ctx.fillStyle = unlocked ? '#dcfce7' : '#292524';
      ctx.fillRect(door.x + 7, door.y + 8, door.w - 14, door.h - 14);

      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#1c1917';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const enteredCount = Object.values(g.players).filter((p) => p.enteredDoor).length + (sim.myCat.enteredDoor && !g.players[curMyId]?.enteredDoor ? 1 : 0);
      const aliveTotal = Math.max(1, Object.values(g.players).filter((p) => p.alive).length);
      ctx.fillText(
        unlocked ? `EXIT ${Math.min(enteredCount, aliveTotal)}/${aliveTotal}` : 'LOCKED',
        door.x + door.w / 2,
        door.y - 4
      );
      // Vector Padlock icon (zero emoji fillText inside rAF)
      const lockCx = door.x + door.w / 2;
      const lockCy = door.y + door.h / 2 + 2;
      ctx.strokeStyle = unlocked ? '#15803d' : '#a8a29e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (unlocked) {
        ctx.arc(lockCx - 3, lockCy - 7, 5, Math.PI, Math.PI * 1.85);
      } else {
        ctx.arc(lockCx, lockCy - 6, 5, Math.PI, 0);
      }
      ctx.stroke();
      ctx.fillStyle = unlocked ? '#22c55e' : '#eab308';
      ctx.fillRect(lockCx - 7, lockCy - 4, 14, 11);
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(lockCx - 7, lockCy - 4, 14, 11);

      // Patrolling Red Spike-Bots
      for (const en of sim.enemies) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(en.x, en.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Top & side spikes
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.moveTo(en.x - 5, en.y - 11);
        ctx.lineTo(en.x, en.y - 18);
        ctx.lineTo(en.x + 5, en.y - 11);
        ctx.fill();

        // Angry eyes
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(en.x - 6, en.y - 4, 4, 4);
        ctx.fillRect(en.x + 2, en.y - 4, 4, 4);
      }

      // Vector Golden Key (zero emoji fillText inside rAF)
      if (!sim.doorUnlocked) {
        let kx = def.keyPos.x;
        let ky = def.keyPos.y + Math.sin(sim.elapsed * 4) * 4;
        if (sim.keyPickedUpBy) {
          if (sim.keyPickedUpBy === curMyId) {
            kx = sim.myCat.x + CAT_W / 2 - sim.myCat.facing * 20;
            ky = sim.myCat.y - 12;
          } else if (sim.remoteCats[sim.keyPickedUpBy]) {
            const rc = sim.remoteCats[sim.keyPickedUpBy];
            kx = rc.x + CAT_W / 2 - rc.facing * 20;
            ky = rc.y - 12;
          }
        }
        ctx.save();
        ctx.translate(kx, ky);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 2;
        // Key bow
        ctx.beginPath();
        ctx.arc(-6, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbf6eb';
        ctx.beginPath();
        ctx.arc(-6, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
        // Key shaft & teeth
        ctx.fillStyle = '#facc15';
        ctx.fillRect(0, -2, 13, 4);
        ctx.strokeRect(0, -2, 13, 4);
        ctx.fillRect(7, 2, 2.5, 4);
        ctx.fillRect(10.5, 2, 2.5, 5);
        ctx.restore();
      }

      // Blink every 3.4s
      const blinkOpen = sim.elapsed % 3.4 < 3.24;

      // Remote cats
      for (const [pid, rc] of Object.entries(sim.remoteCats)) {
        if (!rc.alive || rc.enteredDoor) continue;
        const pName = pList.find((p) => p.id === pid)?.nickname ?? '고양이';
        drawSquareCat(ctx, rc.x, rc.y, rc.color, rc.facing, pName, false, rc.walkPhase, false, blinkOpen);
      }

      // My cat (drawn on top)
      if (!sim.myCat.enteredDoor) {
        const myName = pList.find((p) => p.id === curMyId)?.nickname ?? '나';
        const myDead = sim.myCat.deadUntil > 0;
        drawSquareCat(
          ctx,
          sim.myCat.x,
          sim.myCat.y,
          getCatColor(curMyId, g),
          sim.myCat.facing,
          myName,
          true,
          sim.myCat.walkPhase,
          myDead,
          blinkOpen
        );
      }
    };

    const reconcileFromLatestRoom = () => {
      const room = latestRoomRef.current;
      if (!room || room.activeGame?.type !== 'pico') return;
      const g = room.activeGame;
      playersRef.current = room.players;
      isHostRef.current = room.hostId === myIdRef.current;
      if (typeof room.serverNow === 'number') {
        clockOffsetRef.current = room.serverNow - Date.now();
      }
      if (g.tickSeq === lastSeenTickRef.current && g === serverGameRef.current) return;
      lastSeenTickRef.current = g.tickSeq;

      const curId = myIdRef.current;
      serverGameRef.current = g;
      const sim = simRef.current;

      if (sim.stage !== g.stage || sim.stageAttempt !== g.stageAttempt) {
        simRef.current = createInitialSim(g, curId);
        soundFX.playTick();
      } else {
        const def = getPicoStage(g.stage);
        const validIds = new Set(Object.keys(g.players));
        for (const id of Object.keys(sim.remoteCats)) {
          if (!validIds.has(id) || id === curId) {
            delete sim.remoteCats[id];
          }
        }
        const syncPerfNow = performance.now();
        for (const [pid, sp] of Object.entries(g.players)) {
          if (pid === curId) {
            if (!sp.enteredDoor && sim.myCat.enteredDoor && !g.doorUnlocked) {
              sim.myCat.enteredDoor = false;
            }
            continue;
          }
          const existing = sim.remoteCats[pid];
          if (!existing) {
            sim.remoteCats[pid] = {
              x: sp.x,
              y: sp.y,
              prevX: sp.x,
              prevY: sp.y,
              targetX: sp.x,
              targetY: sp.y,
              vx: sp.vx,
              vy: sp.vy,
              lastSyncAt: syncPerfNow,
              facing: sp.facing,
              onGround: sp.onGround,
              alive: sp.alive,
              enteredDoor: sp.enteredDoor,
              color: sp.color,
              walkPhase: 0,
            };
          } else {
            if (
              existing.targetX !== sp.x ||
              existing.targetY !== sp.y ||
              existing.vx !== sp.vx ||
              existing.vy !== sp.vy
            ) {
              existing.targetX = sp.x;
              existing.targetY = sp.y;
              existing.vx = sp.vx;
              existing.vy = sp.vy;
              existing.lastSyncAt = syncPerfNow;
            }
            existing.facing = sp.facing;
            existing.onGround = sp.onGround;
            existing.alive = sp.alive;
            existing.enteredDoor = sp.enteredDoor;
            existing.color = sp.color;
          }
        }

        for (const [cid, ts] of Object.entries(g.crumbleTriggeredAt)) {
          if (!sim.crumbleTriggeredAt[cid] || ts > sim.crumbleTriggeredAt[cid]) {
            sim.crumbleTriggeredAt[cid] = ts;
          }
        }

        if (g.keyPickedUpBy !== null || prevKeyCarrierRef.current !== null) {
          sim.keyPickedUpBy = g.keyPickedUpBy;
        }
        if (g.doorUnlocked) {
          sim.doorUnlocked = true;
        }
        if (def.keyVaultSwitches && def.keyVaultSwitches.every((sid) => g.switches[sid])) {
          sim.vaultOpened = true;
        }
      }

      if (g.keyPickedUpBy && !prevKeyCarrierRef.current) {
        soundFX.playPop();
      }
      prevKeyCarrierRef.current = g.keyPickedUpBy;

      if (g.doorUnlocked && !prevDoorUnlockedRef.current) {
        soundFX.playWin();
      }
      prevDoorUnlockedRef.current = g.doorUnlocked;

      if (g.phase === 'STAGE_CLEAR' && prevPhaseRef.current === 'ACTIVE') {
        soundFX.playWin();
      } else if (g.phase === 'GAME_END' && prevPhaseRef.current !== 'GAME_END') {
        soundFX.playWin();
      }
      prevPhaseRef.current = g.phase;
    };

    const loop = (nowPerf: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowPerf - lastTime) / 1000));
      lastTime = nowPerf;
      reconcileFromLatestRoom();
      const estNow = Date.now() + clockOffsetRef.current;

      acc += dt;
      while (acc >= STEP) {
        stepPhysics(STEP, estNow);
        acc -= STEP;
      }

      render(estNow);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []); // STRICT SINGLE-MOUNT rAF — NEVER add room/players/gameState here!

  return (
    <div className="flex flex-col h-full bg-[#1e1f22] overflow-hidden select-none">
      {/* Top HUD */}
      <div className="px-4 py-2.5 border-b border-white/7 bg-[#2b2d31] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/18 border border-amber-400/40 text-amber-200 whitespace-nowrap">
            🐱 {hud.title}
          </span>
          <span className="text-xs text-zinc-300 font-medium whitespace-nowrap">
            {hud.doorUnlocked
              ? `🔓 탈출 문 열림 (${hud.enteredCount}/${hud.aliveCount}명 입장)`
              : hud.keyTaken
              ? '🔑 열쇠 운반 중 · 출구 문으로 가세요!'
              : '🔑 열쇠를 획득하세요'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hud.isHost && (
            <>
              <select
                aria-label="스테이지 선택"
                value={hud.stage}
                onChange={(e) => handleSelectStage(Number(e.target.value))}
                className="h-8 px-2.5 rounded-lg bg-[#181a20] border border-white/12 text-xs font-medium text-zinc-200 focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {PICO_STAGES.map((st) => (
                  <option key={st.stage} value={st.stage}>
                    {st.stage}스테이지 ({st.title.split('·')[1]?.trim() ?? ''})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleResetStage}
                className="h-8 px-3 rounded-lg bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>🔄 스테이지 리셋 (R)</span>
              </button>
            </>
          )}

          <RulesBadge
            title="피코 파크 (PICO PARK — 10 스테이지) 룰"
            rules={[
              '이동: A / D 또는 좌우 방향키 | 점프: W / 위 방향키 / Space',
              '머리 밟고 올라가기: 친구 고양이 머리 위로 점프해 발판처럼 밟고 올라갈 수 있습니다. 아래 고양이가 걸으면 위 고양이도 함께 이동합니다!',
              '협동 기믹: [2명] 숫자 상자는 2명 이상이 함께 밀어야 움직이며, 동시 압력 발판·시소·리프트를 협동해 돌파하세요.',
              '모든 살아있는 팀원이 열쇠로 문을 연 뒤 출구 문(EXIT)에 함께 들어가면 스테이지 클리어! (2명 이상 협동 전용)',
            ]}
          />

          {hud.isHost && (
            <button
              type="button"
              onClick={onEndGame}
              className="h-8 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              대기실로
            </button>
          )}
        </div>
      </div>

      {/* Stage Subtitle Strip */}
      <div className="px-4 py-1.5 bg-[#23252a] border-b border-white/6 flex items-center justify-between gap-3 text-xs text-zinc-300 shrink-0">
        <span className="truncate">{hud.subtitle}</span>
        <span className="font-mono-tabular text-[11px] text-zinc-400 shrink-0">
          {hud.stage} / 10
        </span>
      </div>

      {/* Main 16:9 Canvas Arena */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 gap-2.5 relative bg-[#121318]">
        <div className="relative w-full max-w-[920px] aspect-[16/9] max-h-full rounded-xl overflow-hidden border-2 border-amber-400/30 bg-[#fbf6eb] shadow-2xl">
          <canvas ref={canvasRef} className="w-full h-full block touch-none" />

          {hud.phase === 'STAGE_CLEAR' && (
            <div className="absolute inset-0 bg-black/55 flex items-center justify-center p-4">
              <div className="rounded-2xl bg-[#2b2d31] border border-emerald-400/45 px-7 py-5 text-center space-y-2 shadow-2xl">
                <div className="text-3xl">🎉</div>
                <h3 className="text-base font-bold text-emerald-300">
                  스테이지 {hud.stage} 클리어!
                </h3>
                <p className="text-xs text-zinc-300">
                  {hud.countdown}초 후 다음 스테이지로 이동합니다...
                </p>
              </div>
            </div>
          )}

          {hud.phase === 'GAME_END' && (
            <div className="absolute inset-0 bg-black/75 flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-2xl bg-[#2b2d31] border border-amber-400/45 p-6 text-center space-y-4 shadow-2xl">
                <div className="text-4xl">🏆</div>
                <h3 className="text-xl font-bold text-amber-300">
                  피코 파크 10스테이지 완전 정복!
                </h3>
                <p className="text-xs text-zinc-300">
                  {hud.winReason ?? '모든 팀원이 완벽한 호흡으로 최종 피코 성채를 탈출했습니다!'}
                </p>

                <div className="flex items-center justify-center gap-2 pt-1">
                  {hud.isHost && (
                    <button
                      type="button"
                      onClick={onRematch}
                      className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4" /> 1스테이지부터 다시
                    </button>
                  )}
                  {hud.isHost && (
                    <button
                      type="button"
                      onClick={onEndGame}
                      className="h-10 px-4 rounded-xl bg-white/8 hover:bg-white/14 text-sm text-zinc-200 cursor-pointer whitespace-nowrap"
                    >
                      대기실로
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls + Touch Buttons */}
        <div className="w-full max-w-[920px] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span>
              이동: <strong className="text-zinc-200">A / D · ◀ ▶</strong>
            </span>
            <span>
              점프: <strong className="text-zinc-200">W / ▲ / Space</strong>
            </span>
            <span>
              협동: <strong className="text-amber-300">친구 머리 밟고 탑 쌓기!</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:hidden">
            <button
              type="button"
              onPointerDown={() => {
                keysRef.current.left = true;
              }}
              onPointerUp={() => {
                keysRef.current.left = false;
              }}
              onPointerLeave={() => {
                keysRef.current.left = false;
              }}
              className="w-11 h-10 rounded-lg bg-[#2b2d31] border border-white/12 text-zinc-100 font-bold"
            >
              ◀
            </button>
            <button
              type="button"
              onPointerDown={() => {
                keysRef.current.right = true;
              }}
              onPointerUp={() => {
                keysRef.current.right = false;
              }}
              onPointerLeave={() => {
                keysRef.current.right = false;
              }}
              className="w-11 h-10 rounded-lg bg-[#2b2d31] border border-white/12 text-zinc-100 font-bold"
            >
              ▶
            </button>
            <button
              type="button"
              onPointerDown={() => {
                if (!keysRef.current.jumpHeld) {
                  keysRef.current.jumpPressed = true;
                }
                keysRef.current.jumpHeld = true;
              }}
              onPointerUp={() => {
                keysRef.current.jumpHeld = false;
              }}
              onPointerLeave={() => {
                keysRef.current.jumpHeld = false;
              }}
              className="h-10 px-4 rounded-lg bg-amber-500 text-zinc-950 font-bold"
            >
              점프
            </button>
          </div>
        </div>
      </div>
    </div>
  );
  },
  () => true
);

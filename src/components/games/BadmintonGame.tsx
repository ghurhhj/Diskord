import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { BadmintonState, Player, RoomClientState } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

interface BadmintonGameProps {
  latestRoomRef: React.MutableRefObject<RoomClientState | null>;
  myId: string;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<RoomClientState | void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

const WORLD_W = 960;
const WORLD_H = 560;
const WALL_BOTTOM_Y = 438;
const FLOOR_Y = 494;
const LEFT_WALL_X = 18;
const RIGHT_WALL_X = 942;
const CEILING_Y = 14;
const NET_X = 480;
const NET_HALF_W = 8;
const NET_TOP_Y = 380;

const P1_MIN_X = 28;
const P1_MAX_X = 456;
const P2_MIN_X = 504;
const P2_MAX_X = 932;

const STEP = 1 / 60;
const PLAYER_SPEED = 365;
const JUMP_VY = -640;
const PLAYER_GRAVITY = 1680;
const SHUTTLE_R = 9;
const SHUTTLE_GRAVITY = 640;
const SWING_DURATION = 0.24;
const SWING_COOLDOWN = 0.27;
const RACKET_REACH = 54;

interface LocalPlayerSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  swingTimer: number;
  swingCooldown: number;
  swingDidHit: boolean;
  swingIsSmash: boolean;
  swingSeq: number;
  walkPhase: number;
}

interface RemotePlayerSim {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  vx: number;
  vy: number;
  lastSyncAt: number;
  serverUpdatedAt: number;
  swingTimer: number;
  swingIsSmash: boolean;
  swingSeq: number;
  walkPhase: number;
}

interface ShuttleSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isSmash: boolean;
  lastHitBy: 1 | 2 | null;
  hitSeq: number;
  angle: number;
  onFloorSince: number;
}

interface CalloutSim {
  text: string;
  x: number;
  y: number;
  color: string;
  until: number;
}

interface SimWorld {
  gameId: string;
  rallySeq: number;
  phase: BadmintonState['phase'];
  phaseEndsAt: number;
  serverSide: 1 | 2;
  score1: number;
  score2: number;
  lastPointBanner: string | null;
  p1: LocalPlayerSim | RemotePlayerSim;
  p2: LocalPlayerSim | RemotePlayerSim;
  shuttle: ShuttleSim;
  fireTrail: Array<{ x: number; y: number; life: number }>;
  callout: CalloutSim | null;
  serveEnteredAt: number;
  pointSentForRally: number;
  lastServerVer: number;
}

const FALLBACK_BADMINTON: BadmintonState = {
  type: 'badminton',
  p1Id: '',
  p2Id: '',
  p2IsBot: false,
  score1: 0,
  score2: 0,
  targetScore: 7,
  serverSide: 1,
  rallySeq: 1,
  phase: 'SERVE',
  lastPointBanner: null,
  winnerId: null,
  winReason: null,
  p1: {
    id: '',
    side: 1,
    x: 190,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    swingSeq: 0,
    swingIsSmash: false,
    updatedAt: 0,
  },
  p2: {
    id: '',
    side: 2,
    x: 770,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    swingSeq: 0,
    swingIsSmash: false,
    updatedAt: 0,
  },
  shuttle: {
    x: 224,
    y: FLOOR_Y - 46,
    vx: 0,
    vy: 0,
    isSmash: false,
    lastHitBy: null,
    hitSeq: 0,
    updatedAt: 0,
  },
};

function makeLocalPlayer(x: number, y: number, swingSeq: number): LocalPlayerSim {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    swingTimer: 0,
    swingCooldown: 0,
    swingDidHit: false,
    swingIsSmash: false,
    swingSeq,
    walkPhase: 0,
  };
}

function makeRemotePlayer(
  x: number,
  y: number,
  vx: number,
  vy: number,
  swingSeq: number,
  serverUpdatedAt: number
): RemotePlayerSim {
  return {
    x,
    y,
    targetX: x,
    targetY: y,
    vx,
    vy,
    lastSyncAt: typeof performance !== 'undefined' ? performance.now() : 0,
    serverUpdatedAt,
    swingTimer: 0,
    swingIsSmash: false,
    swingSeq,
    walkPhase: 0,
  };
}

function createInitialSim(g: BadmintonState, myId: string): SimWorld {
  const mySide: 1 | 2 | 0 = g.p1Id === myId ? 1 : g.p2Id === myId ? 2 : 0;
  const nowPerf = typeof performance !== 'undefined' ? performance.now() : 0;
  return {
    gameId: g.id ?? `badminton:${g.startedAt ?? 0}`,
    rallySeq: g.rallySeq,
    phase: g.phase,
    phaseEndsAt: g.phaseEndsAt ?? 0,
    serverSide: g.serverSide,
    score1: g.score1,
    score2: g.score2,
    lastPointBanner: g.lastPointBanner,
    p1:
      mySide === 1
        ? makeLocalPlayer(g.p1.x, g.p1.y, g.p1.swingSeq)
        : makeRemotePlayer(g.p1.x, g.p1.y, g.p1.vx, g.p1.vy, g.p1.swingSeq, g.p1.updatedAt),
    p2:
      mySide === 2 || (mySide === 1 && g.p2IsBot)
        ? makeLocalPlayer(g.p2.x, g.p2.y, g.p2.swingSeq)
        : makeRemotePlayer(g.p2.x, g.p2.y, g.p2.vx, g.p2.vy, g.p2.swingSeq, g.p2.updatedAt),
    shuttle: {
      x: g.shuttle.x,
      y: g.shuttle.y,
      vx: g.shuttle.vx,
      vy: g.shuttle.vy,
      isSmash: g.shuttle.isSmash,
      lastHitBy: g.shuttle.lastHitBy,
      hitSeq: g.shuttle.hitSeq,
      angle: g.serverSide === 1 ? -0.45 : Math.PI + 0.45,
      onFloorSince: 0,
    },
    fireTrail: [],
    callout: null,
    serveEnteredAt: nowPerf,
    pointSentForRally: 0,
    lastServerVer: g.stateVersion ?? 1,
  };
}

// 7-segment bitmasks: [a(top), b(tr), c(br), d(bottom), e(bl), f(tl), g(mid)]
const LED_SEGMENTS: Record<number, number[]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
};

function drawSevenSegmentDigit(
  ctx: CanvasRenderingContext2D,
  digit: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const segs = LED_SEGMENTS[Math.max(0, Math.min(9, digit))] ?? LED_SEGMENTS[0];
  const t = 4;
  const halfH = h / 2;
  const coords: Array<[number, number, number, number]> = [
    [x + t, y, w - t * 2, t], // a: top
    [x + w - t, y + t, t, halfH - t * 1.5], // b: top-right
    [x + w - t, y + halfH + t * 0.5, t, halfH - t * 1.5], // c: bottom-right
    [x + t, y + h - t, w - t * 2, t], // d: bottom
    [x, y + halfH + t * 0.5, t, halfH - t * 1.5], // e: bottom-left
    [x, y + t, t, halfH - t * 1.5], // f: top-left
    [x + t, y + halfH - t / 2, w - t * 2, t], // g: middle
  ];
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = segs[i] ? '#ff3131' : '#351212';
    const [sx, sy, sw, sh] = coords[i];
    ctx.fillRect(sx, sy, sw, sh);
  }
}

function buildCourtBackgroundCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = WORLD_W;
  off.height = WORLD_H;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  // Back & side concrete gym walls
  ctx.fillStyle = '#9b9c98';
  ctx.fillRect(0, 0, WORLD_W, WALL_BOTTOM_Y);

  // Subtle side wall shading (matches classic indoor court corner lines)
  ctx.fillStyle = '#8b8c88';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(126, 0);
  ctx.lineTo(126, WALL_BOTTOM_Y);
  ctx.lineTo(0, WALL_BOTTOM_Y);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(WORLD_W - 126, 0);
  ctx.lineTo(WORLD_W, 0);
  ctx.lineTo(WORLD_W, WALL_BOTTOM_Y);
  ctx.lineTo(WORLD_W - 126, WALL_BOTTOM_Y);
  ctx.closePath();
  ctx.fill();

  // Deterministic lightweight concrete texture speckles (baked once at mount!)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 950; i++) {
    const px = Math.floor(rand() * WORLD_W);
    const py = Math.floor(rand() * WALL_BOTTOM_Y);
    const size = rand() > 0.85 ? 2 : 1;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(60, 62, 58, 0.22)' : 'rgba(225, 226, 220, 0.22)';
    ctx.fillRect(px, py, size, size);
  }

  // Wall corner vertical seams
  ctx.strokeStyle = '#5f615d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(126, 0);
  ctx.lineTo(126, WALL_BOTTOM_Y);
  ctx.moveTo(WORLD_W - 126, 0);
  ctx.lineTo(WORLD_W - 126, WALL_BOTTOM_Y);
  ctx.stroke();

  // Warm wooden court floor
  const floorGrad = ctx.createLinearGradient(0, WALL_BOTTOM_Y, 0, WORLD_H);
  floorGrad.addColorStop(0, '#cf8f46');
  floorGrad.addColorStop(0.28, '#e3a85f');
  floorGrad.addColorStop(1, '#edba76');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, WALL_BOTTOM_Y, WORLD_W, WORLD_H - WALL_BOTTOM_Y);

  // Subtle horizontal wood plank lines
  ctx.strokeStyle = 'rgba(138, 86, 36, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const py of [452, 469, 488, 510, 534]) {
    ctx.moveTo(0, py);
    ctx.lineTo(WORLD_W, py);
  }
  ctx.stroke();

  // Court perspective sidelines & back wall baseboard seam
  ctx.strokeStyle = '#6e4722';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, WALL_BOTTOM_Y);
  ctx.lineTo(WORLD_W, WALL_BOTTOM_Y);
  ctx.moveTo(126, WALL_BOTTOM_Y);
  ctx.lineTo(24, WORLD_H);
  ctx.moveTo(WORLD_W - 126, WALL_BOTTOM_Y);
  ctx.lineTo(WORLD_W - 24, WORLD_H);
  ctx.stroke();

  // Dashed inner service lines (classic Stick Figure Badminton perspective)
  ctx.save();
  ctx.strokeStyle = '#7e5226';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(334, WALL_BOTTOM_Y + 4);
  ctx.lineTo(266, WORLD_H);
  ctx.moveTo(WORLD_W - 334, WALL_BOTTOM_Y + 4);
  ctx.lineTo(WORLD_W - 266, WORLD_H);
  ctx.stroke();
  ctx.restore();

  // Black rectangular digital scoreboard frame centered at top
  ctx.fillStyle = '#151515';
  ctx.fillRect(392, 16, 176, 56);
  ctx.strokeStyle = '#2d2d2d';
  ctx.lineWidth = 2;
  ctx.strokeRect(392, 16, 176, 56);

  return off;
}

export const BadmintonGame: React.FC<BadmintonGameProps> = React.memo(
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
      initialRoom?.activeGame?.type === 'badminton'
        ? initialRoom.activeGame
        : FALLBACK_BADMINTON;

    const simRef = useRef<SimWorld>(createInitialSim(initialGame, myId));
    const keysRef = useRef<{
      left: boolean;
      right: boolean;
      jumpPressed: boolean;
      swingPressed: boolean;
    }>({
      left: false,
      right: false,
      jumpPressed: false,
      swingPressed: false,
    });

    const syncInFlightRef = useRef(false);
    const lastSyncAtRef = useRef(0);
    const lastSentPosRef = useRef({ x: 0, y: FLOOR_Y, swingSeq: 0 });
    const lastSentStoppedRef = useRef(true);
    const clockOffsetRef = useRef(
      typeof initialRoom?.serverNow === 'number' ? initialRoom.serverNow - Date.now() : 0
    );

    const [hud, setHud] = useState<{
      p1Name: string;
      p2Name: string;
      p2IsBot: boolean;
      mySide: 1 | 2 | 0;
      score1: number;
      score2: number;
      phase: BadmintonState['phase'];
      serverSide: 1 | 2;
      winnerId: string | null;
      winReason: string | null;
      lastPointBanner: string | null;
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
        score1: initialGame.score1,
        score2: initialGame.score2,
        phase: initialGame.phase,
        serverSide: initialGame.serverSide,
        winnerId: initialGame.winnerId,
        winReason: initialGame.winReason,
        lastPointBanner: initialGame.lastPointBanner,
        isHost: initialRoom?.hostId === myId,
      };
    });

    // Keyboard & Canvas Click Input Listeners (mounted once)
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
        } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          e.preventDefault();
          if (!e.repeat) keysRef.current.jumpPressed = true;
        } else if (e.code === 'Space' || e.code === 'KeyS' || e.code === 'ArrowDown') {
          e.preventDefault();
          if (!e.repeat) keysRef.current.swingPressed = true;
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          keysRef.current.left = false;
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          keysRef.current.right = false;
        }
      };

      const onBlur = () => {
        keysRef.current.left = false;
        keysRef.current.right = false;
        keysRef.current.jumpPressed = false;
        keysRef.current.swingPressed = false;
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
        if (!room || room.activeGame?.type !== 'badminton') return;
        const g = room.activeGame;
        if (typeof room.serverNow === 'number') {
          clockOffsetRef.current = room.serverNow - Date.now();
        }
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
            prev.score1 === g.score1 &&
            prev.score2 === g.score2 &&
            prev.phase === g.phase &&
            prev.serverSide === g.serverSide &&
            prev.winnerId === g.winnerId &&
            prev.winReason === g.winReason &&
            prev.lastPointBanner === g.lastPointBanner &&
            prev.isHost === isHost
          ) {
            return prev;
          }
          return {
            p1Name,
            p2Name,
            p2IsBot: g.p2IsBot,
            mySide,
            score1: g.score1,
            score2: g.score2,
            phase: g.phase,
            serverSide: g.serverSide,
            winnerId: g.winnerId,
            winReason: g.winReason,
            lastPointBanner: g.lastPointBanner,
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
      const bgCanvas = buildCourtBackgroundCanvas();

      let rafId = 0;
      let lastTime = performance.now();
      let acc = 0;

      const sendHitToServer = (
        sim: SimWorld,
        hitterSide: 1 | 2,
        player: LocalPlayerSim
      ) => {
        const s = sim.shuttle;
        onActionRef
          .current('hit', {
            hitterSide,
            rallySeq: sim.rallySeq,
            hitSeq: s.hitSeq,
            sx: Math.round(s.x * 10) / 10,
            sy: Math.round(s.y * 10) / 10,
            svx: Math.round(s.vx),
            svy: Math.round(s.vy),
            isSmash: s.isSmash,
            px: Math.round(player.x * 10) / 10,
            py: Math.round(player.y * 10) / 10,
            swingSeq: player.swingSeq,
          })
          .catch(() => {});
      };

      const sendPointToServer = (
        sim: SimWorld,
        scorerSide: 1 | 2,
        reason: 'floor' | 'net'
      ) => {
        if (sim.pointSentForRally === sim.rallySeq) return;
        sim.pointSentForRally = sim.rallySeq;
        const mySide =
          latestRoomRef.current?.activeGame?.type === 'badminton'
            ? latestRoomRef.current.activeGame.p1Id === myIdRef.current
              ? 1
              : latestRoomRef.current.activeGame.p2Id === myIdRef.current
              ? 2
              : 0
            : 0;
        if (mySide === scorerSide) {
          soundFX.playBadmintonPoint(true);
        } else if (mySide !== 0) {
          soundFX.playBadmintonPoint(false);
        }
        onActionRef
          .current('point', {
            rallySeq: sim.rallySeq,
            scorerSide,
            reason,
          })
          .catch(() => {});
      };

      const launchShot = (
        sim: SimWorld,
        side: 1 | 2,
        player: LocalPlayerSim,
        isServe: boolean,
        nowPerf: number
      ) => {
        const facing = side === 1 ? 1 : -1;
        const s = sim.shuttle;
        const isAirborne = player.y < FLOOR_Y - 16;
        const isHighShuttle = s.y < FLOOR_Y - 82;
        const isSmash = !isServe && isAirborne && isHighShuttle;

        if (isServe) {
          // Crisp upward-forward serve over the net
          s.vx = facing * 465;
          s.vy = -490;
          s.isSmash = false;
        } else if (isSmash) {
          // Power Jump Smash! Compute safe downward slope so it rockets cleanly over the net
          const speedX = 780;
          const distToNet = Math.max(40, Math.abs(NET_X - s.x));
          const tNet = distToNet / speedX;
          const maxSafeVy = (NET_TOP_Y - 12 - s.y - 0.5 * SHUTTLE_GRAVITY * tNet * tNet) / tNet;
          const desiredVy = 290 + Math.max(0, (365 - s.y) * 0.55);
          s.vx = facing * speedX;
          s.vy = Math.min(desiredVy, maxSafeVy);
          s.isSmash = true;
          sim.callout = {
            text: '🔥 스매시!',
            x: s.x,
            y: Math.max(96, s.y - 26),
            color: '#f97316',
            until: nowPerf + 680,
          };
        } else {
          // Normal clear / drive influenced by player horizontal momentum and shuttle height
          const movingForward = (facing === 1 && player.vx > 20) || (facing === -1 && player.vx < -20);
          const movingBack = (facing === 1 && player.vx < -20) || (facing === -1 && player.vx > 20);
          if (s.y > FLOOR_Y - 46) {
            // Rescue low shuttle with high lift
            s.vx = facing * 440;
            s.vy = -595;
          } else if (movingForward) {
            // Fast flat drive
            s.vx = facing * 575;
            s.vy = -305;
          } else if (movingBack) {
            // High defensive clear
            s.vx = facing * 410;
            s.vy = -610;
          } else {
            // Standard crisp rally arc
            s.vx = facing * 490;
            s.vy = -475;
          }
          s.isSmash = false;
        }

        s.lastHitBy = side;
        s.hitSeq += 1;
        s.onFloorSince = 0;
        player.swingIsSmash = isSmash;
        sim.phase = 'PLAY';
        soundFX.playBadmintonHit(isSmash);
        sendHitToServer(sim, side, player);
      };

      const reconcileWithServer = (g: BadmintonState, nowPerf: number) => {
        const sim = simRef.current;
        const gId = g.id ?? `badminton:${g.startedAt ?? 0}`;
        const curMyId = myIdRef.current;
        const mySide: 1 | 2 | 0 = g.p1Id === curMyId ? 1 : g.p2Id === curMyId ? 2 : 0;

        if (sim.gameId !== gId) {
          simRef.current = createInitialSim(g, curMyId);
          lastSentPosRef.current = { x: 0, y: FLOOR_Y, swingSeq: 0 };
          lastSentStoppedRef.current = true;
          lastSyncAtRef.current = 0;
          return;
        }

        // Update remote player targets smoothly only when server state actually advances
        if (mySide !== 1) {
          const r1 = sim.p1 as RemotePlayerSim;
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
          if (g.p1.swingSeq > r1.swingSeq) {
            r1.swingSeq = g.p1.swingSeq;
            r1.swingTimer = SWING_DURATION;
            r1.swingIsSmash = g.p1.swingIsSmash;
          }
        }
        if (mySide !== 2 && !(mySide === 1 && g.p2IsBot)) {
          const r2 = sim.p2 as RemotePlayerSim;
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
          if (g.p2.swingSeq > r2.swingSeq) {
            r2.swingSeq = g.p2.swingSeq;
            r2.swingTimer = SWING_DURATION;
            r2.swingIsSmash = g.p2.swingIsSmash;
          }
        }

        // Rally / Score progression (guard against stale SERVE snapshot snapping back optimistic serve)
        if (g.rallySeq > sim.rallySeq) {
          sim.rallySeq = g.rallySeq;
          sim.score1 = g.score1;
          sim.score2 = g.score2;
          sim.serverSide = g.serverSide;
          sim.phase = g.phase;
          sim.phaseEndsAt = g.phaseEndsAt ?? 0;
          sim.lastPointBanner = g.lastPointBanner;
          sim.serveEnteredAt = nowPerf;
          sim.pointSentForRally = 0;
          sim.fireTrail.length = 0;
          sim.shuttle.x = g.shuttle.x;
          sim.shuttle.y = g.shuttle.y;
          sim.shuttle.vx = g.shuttle.vx;
          sim.shuttle.vy = g.shuttle.vy;
          sim.shuttle.isSmash = g.shuttle.isSmash;
          sim.shuttle.lastHitBy = g.shuttle.lastHitBy;
          sim.shuttle.hitSeq = g.shuttle.hitSeq;
          sim.shuttle.onFloorSince = 0;

          if (g.phase === 'POINT_PAUSE' && g.lastPointBanner) {
            sim.callout = {
              text: g.lastPointBanner,
              x: WORLD_W / 2,
              y: 205,
              color: '#fde047',
              until: nowPerf + 1000,
            };
          }
        } else if (g.rallySeq === sim.rallySeq) {
          sim.score1 = g.score1;
          sim.score2 = g.score2;
          sim.serverSide = g.serverSide;
          sim.phaseEndsAt = g.phaseEndsAt ?? 0;
          sim.lastPointBanner = g.lastPointBanner;

          const canAdoptSameRallyPhase =
            g.phase === 'POINT_PAUSE' ||
            g.phase === 'ENDED' ||
            (sim.phase === 'SERVE' && g.phase === 'PLAY');

          if (canAdoptSameRallyPhase && g.phase !== sim.phase) {
            sim.phase = g.phase;
            if (g.phase === 'POINT_PAUSE' && g.lastPointBanner) {
              sim.callout = {
                text: g.lastPointBanner,
                x: WORLD_W / 2,
                y: 205,
                color: '#fde047',
                until: nowPerf + 1000,
              };
            }
          }
        }

        // Shuttle hit sync from opponent (higher hitSeq wins within same rally)
        if (g.shuttle.hitSeq > sim.shuttle.hitSeq && g.rallySeq === sim.rallySeq) {
          const prevSeq = sim.shuttle.hitSeq;
          sim.shuttle.x = g.shuttle.x;
          sim.shuttle.y = g.shuttle.y;
          sim.shuttle.vx = g.shuttle.vx;
          sim.shuttle.vy = g.shuttle.vy;
          sim.shuttle.isSmash = g.shuttle.isSmash;
          sim.shuttle.lastHitBy = g.shuttle.lastHitBy;
          sim.shuttle.hitSeq = g.shuttle.hitSeq;
          sim.shuttle.onFloorSince = 0;
          sim.phase = g.phase;
          if (g.shuttle.lastHitBy && g.shuttle.lastHitBy !== mySide && prevSeq >= 0) {
            soundFX.playBadmintonHit(g.shuttle.isSmash);
            if (g.shuttle.isSmash) {
              sim.callout = {
                text: '🔥 스매시!',
                x: g.shuttle.x,
                y: Math.max(96, g.shuttle.y - 26),
                color: '#f97316',
                until: nowPerf + 680,
              };
            }
          }
        }
      };

      const updateLocalPlayer = (
        player: LocalPlayerSim,
        side: 1 | 2,
        inputLeft: boolean,
        inputRight: boolean,
        jumpPressed: boolean,
        swingPressed: boolean,
        dt: number
      ) => {
        const minX = side === 1 ? P1_MIN_X : P2_MIN_X;
        const maxX = side === 1 ? P1_MAX_X : P2_MAX_X;

        let vx = 0;
        if (inputLeft) vx -= PLAYER_SPEED;
        if (inputRight) vx += PLAYER_SPEED;
        player.vx = vx;

        if (jumpPressed && player.y >= FLOOR_Y - 1) {
          player.vy = JUMP_VY;
        }
        player.vy += PLAYER_GRAVITY * dt;

        player.x = Math.max(minX, Math.min(maxX, player.x + player.vx * dt));
        player.y += player.vy * dt;
        if (player.y >= FLOOR_Y) {
          player.y = FLOOR_Y;
          player.vy = 0;
        }

        if (Math.abs(player.vx) > 10 && player.y >= FLOOR_Y - 1) {
          player.walkPhase += dt * 16;
        }

        if (player.swingCooldown > 0) player.swingCooldown = Math.max(0, player.swingCooldown - dt);
        if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);

        if (swingPressed && player.swingCooldown <= 0) {
          player.swingTimer = SWING_DURATION;
          player.swingCooldown = SWING_COOLDOWN;
          player.swingDidHit = false;
          player.swingIsSmash = false;
          player.swingSeq += 1;
        }
      };

      const updateRemotePlayer = (
        rp: RemotePlayerSim,
        side: 1 | 2,
        dt: number,
        nowPerf: number
      ) => {
        const minX = side === 1 ? P1_MIN_X : P2_MIN_X;
        const maxX = side === 1 ? P1_MAX_X : P2_MAX_X;
        const alpha = 1 - Math.exp(-16 * dt);
        const prevX = rp.x;
        const dist = Math.hypot(rp.targetX - rp.x, rp.targetY - rp.y);
        if (dist > 220) {
          rp.x = rp.targetX;
          rp.y = rp.targetY;
        } else {
          const extrap = Math.min(0.12, Math.max(0, (nowPerf - rp.lastSyncAt) / 1000));
          const predX = Math.max(minX, Math.min(maxX, rp.targetX + rp.vx * extrap));
          const predY = Math.min(FLOOR_Y, rp.targetY + rp.vy * extrap);
          rp.x += (predX - rp.x) * alpha;
          rp.y += (predY - rp.y) * alpha;
        }
        if ((Math.abs(rp.x - prevX) > 0.3 || Math.abs(rp.vx) > 10) && rp.y >= FLOOR_Y - 1) {
          rp.walkPhase += dt * 15;
        }
        if (rp.swingTimer > 0) rp.swingTimer = Math.max(0, rp.swingTimer - dt);
      };

      const predictShuttleLandingX = (s: ShuttleSim): number => {
        let tx = s.x;
        let ty = s.y;
        let tvx = s.vx;
        let tvy = s.vy;
        const simDt = 1 / 30;
        for (let i = 0; i < 48; i++) {
          tvy += SHUTTLE_GRAVITY * simDt;
          tvx *= Math.exp(-0.78 * simDt);
          tvy *= Math.exp(-0.35 * simDt);
          tx += tvx * simDt;
          ty += tvy * simDt;
          if (tx < LEFT_WALL_X + SHUTTLE_R) {
            tx = LEFT_WALL_X + SHUTTLE_R;
            tvx = Math.abs(tvx) * 0.85;
          } else if (tx > RIGHT_WALL_X - SHUTTLE_R) {
            tx = RIGHT_WALL_X - SHUTTLE_R;
            tvx = -Math.abs(tvx) * 0.85;
          }
          if (ty >= FLOOR_Y - 76) break;
        }
        return tx;
      };

      const stepPhysics = (dt: number, nowPerf: number) => {
        const room = latestRoomRef.current;
        const g = room?.activeGame?.type === 'badminton' ? room.activeGame : null;
        if (g) {
          reconcileWithServer(g, nowPerf);
        }

        const sim = simRef.current;
        const curMyId = myIdRef.current;
        const mySide: 1 | 2 | 0 =
          g ? (g.p1Id === curMyId ? 1 : g.p2Id === curMyId ? 2 : 0) : 0;
        const isBotMatch = Boolean(g?.p2IsBot && mySide === 1);

        // Update fire trail decay
        for (let i = sim.fireTrail.length - 1; i >= 0; i--) {
          sim.fireTrail[i].life -= dt * 4.5;
          if (sim.fireTrail[i].life <= 0) sim.fireTrail.splice(i, 1);
        }

        // Handle local inputs
        const keys = keysRef.current;
        const jumpPressed = keys.jumpPressed;
        const swingPressed = keys.swingPressed;
        keys.jumpPressed = false;
        keys.swingPressed = false;

        if (sim.phase !== 'ENDED') {
          if (mySide === 1) {
            updateLocalPlayer(
              sim.p1 as LocalPlayerSim,
              1,
              keys.left,
              keys.right,
              jumpPressed,
              swingPressed,
              dt
            );
          } else {
            updateRemotePlayer(sim.p1 as RemotePlayerSim, 1, dt, nowPerf);
          }

          if (mySide === 2) {
            updateLocalPlayer(
              sim.p2 as LocalPlayerSim,
              2,
              keys.left,
              keys.right,
              jumpPressed,
              swingPressed,
              dt
            );
          } else if (isBotMatch) {
            // Smart 60fps Test Bot AI on P2 half-court
            const bot = sim.p2 as LocalPlayerSim;
            let botLeft = false;
            let botRight = false;
            let botJump = false;
            let botSwing = false;

            if (sim.phase === 'SERVE' && sim.serverSide === 2) {
              const targetX = 765;
              if (bot.x > targetX + 10) botLeft = true;
              else if (bot.x < targetX - 10) botRight = true;
              else if (nowPerf - sim.serveEnteredAt > 850) {
                botSwing = true;
              }
            } else if (sim.phase === 'PLAY') {
              const s = sim.shuttle;
              if (s.x > NET_X - 40 || s.vx > 0) {
                const landX = predictShuttleLandingX(s);
                const desiredX = Math.max(P2_MIN_X + 18, Math.min(P2_MAX_X - 18, landX + 16));
                if (bot.x > desiredX + 14) botLeft = true;
                else if (bot.x < desiredX - 14) botRight = true;

                const distToRacket = Math.hypot(s.x - (bot.x - 24), s.y - (bot.y - 48));
                if (
                  s.x > NET_X + 12 &&
                  s.y < FLOOR_Y - 115 &&
                  Math.abs(s.x - bot.x) < 62 &&
                  bot.y >= FLOOR_Y - 1 &&
                  s.vy > -120
                ) {
                  botJump = true;
                }
                if (s.x >= NET_X && distToRacket <= RACKET_REACH + 4 && bot.swingCooldown <= 0) {
                  botSwing = true;
                }
              } else {
                // Return to ready position
                if (bot.x > 745) botLeft = true;
                else if (bot.x < 715) botRight = true;
              }
            }

            updateLocalPlayer(bot, 2, botLeft, botRight, botJump, botSwing, dt);
          } else {
            updateRemotePlayer(sim.p2 as RemotePlayerSim, 2, dt, nowPerf);
          }
        }

        // Serve holding position & serve swing trigger
        if (sim.phase === 'SERVE') {
          const serverPlayer = sim.serverSide === 1 ? sim.p1 : sim.p2;
          const facing = sim.serverSide === 1 ? 1 : -1;
          sim.shuttle.x = serverPlayer.x + facing * 34;
          sim.shuttle.y = serverPlayer.y - 40 + Math.sin(nowPerf * 0.007) * 4;
          sim.shuttle.vx = 0;
          sim.shuttle.vy = 0;
          sim.shuttle.angle = sim.serverSide === 1 ? -0.45 : Math.PI + 0.45;

          const canTriggerServe =
            mySide === sim.serverSide || (isBotMatch && sim.serverSide === 2);
          if (canTriggerServe) {
            const lp = serverPlayer as LocalPlayerSim;
            if (lp.swingTimer > 0.08 && !lp.swingDidHit) {
              lp.swingDidHit = true;
              launchShot(sim, sim.serverSide, lp, true, nowPerf);
            }
          }
        } else if (sim.phase === 'PLAY') {
          const s = sim.shuttle;

          // Local racket hit check (authoritative per player's own side, plus Bot when P1 host)
          const tryCheckHit = (side: 1 | 2) => {
            const lp = (side === 1 ? sim.p1 : sim.p2) as LocalPlayerSim;
            if (lp.swingTimer <= 0.06 || lp.swingDidHit) return;
            const onMySide = side === 1 ? s.x <= NET_X + 26 : s.x >= NET_X - 26;
            if (!onMySide) return;
            // Avoid double-hitting own shuttle immediately while it is still flying fast toward opponent
            if (s.lastHitBy === side && ((side === 1 && s.vx > 180) || (side === 2 && s.vx < -180))) {
              return;
            }
            const facing = side === 1 ? 1 : -1;
            const racketCx = lp.x + facing * 26;
            const racketCy = lp.y - 46 + (lp.y < FLOOR_Y - 12 ? -8 : 0);
            const dist = Math.hypot(s.x - racketCx, s.y - racketCy);
            if (dist <= RACKET_REACH) {
              lp.swingDidHit = true;
              launchShot(sim, side, lp, false, nowPerf);
            }
          };

          if (mySide === 1) tryCheckHit(1);
          if (mySide === 2 || isBotMatch) tryCheckHit(2);

          // Advance shuttlecock physics
          s.vy += SHUTTLE_GRAVITY * dt;
          const dragX = s.isSmash ? 0.42 : 0.78;
          s.vx *= Math.exp(-dragX * dt);
          s.vy *= Math.exp(-0.35 * dt);
          s.x += s.vx * dt;
          s.y += s.vy * dt;

          if (Math.hypot(s.vx, s.vy) > 15) {
            s.angle = Math.atan2(s.vy, s.vx);
          }

          if (s.isSmash) {
            sim.fireTrail.push({ x: s.x, y: s.y, life: 1 });
            if (sim.fireTrail.length > 14) sim.fireTrail.shift();
          }

          // Enclosed Left, Right, and Ceiling Wall Bounces
          if (s.x < LEFT_WALL_X + SHUTTLE_R) {
            s.x = LEFT_WALL_X + SHUTTLE_R;
            s.vx = Math.abs(s.vx) * 0.85;
            s.isSmash = false;
            soundFX.playTick();
          } else if (s.x > RIGHT_WALL_X - SHUTTLE_R) {
            s.x = RIGHT_WALL_X - SHUTTLE_R;
            s.vx = -Math.abs(s.vx) * 0.85;
            s.isSmash = false;
            soundFX.playTick();
          }

          if (s.y < CEILING_Y + SHUTTLE_R) {
            s.y = CEILING_Y + SHUTTLE_R;
            s.vy = Math.abs(s.vy) * 0.82;
            soundFX.playTick();
          }

          // Center Blue Net Collision
          if (
            Math.abs(s.x - NET_X) <= NET_HALF_W + SHUTTLE_R &&
            s.y >= NET_TOP_Y - 4 &&
            s.y <= FLOOR_Y
          ) {
            if (s.y <= NET_TOP_Y + 9) {
              // Top net tape graze
              s.y = NET_TOP_Y - 5;
              s.vy = -Math.abs(s.vy) * 0.45 - 85;
              s.vx *= 0.65;
              s.isSmash = false;
            } else {
              // Hit directly into net mesh -> immediate fault point for opposing side
              const faultSide: 1 | 2 = s.lastHitBy ?? (s.x < NET_X ? 1 : 2);
              const scorerSide: 1 | 2 = faultSide === 1 ? 2 : 1;
              s.vx = faultSide === 1 ? -40 : 40;
              s.vy = 110;
              s.isSmash = false;
              s.x = faultSide === 1 ? NET_X - NET_HALF_W - SHUTTLE_R : NET_X + NET_HALF_W + SHUTTLE_R;
              if (
                sim.pointSentForRally !== sim.rallySeq &&
                (mySide === faultSide || (isBotMatch && mySide === 1) || mySide !== 0)
              ) {
                if (mySide === faultSide || isBotMatch) {
                  sendPointToServer(sim, scorerSide, 'net');
                }
              }
            }
          }

          // Wooden Floor Touchdown -> Point!
          if (s.y >= FLOOR_Y - SHUTTLE_R) {
            s.y = FLOOR_Y - SHUTTLE_R;
            s.vx = 0;
            s.vy = 0;
            s.isSmash = false;
            if (s.onFloorSince === 0) s.onFloorSince = nowPerf;
            const defenderSide: 1 | 2 = s.x < NET_X ? 1 : 2;
            const scorerSide: 1 | 2 = defenderSide === 1 ? 2 : 1;
            const elapsedOnFloor = nowPerf - s.onFloorSince;

            // Defender reports own floor touch immediately; opponent/bot-host handles fallback after 650ms
            const shouldReport =
              mySide === defenderSide ||
              (isBotMatch && mySide === 1) ||
              (mySide !== 0 && elapsedOnFloor > 650);
            if (shouldReport && sim.pointSentForRally !== sim.rallySeq) {
              sendPointToServer(sim, scorerSide, 'floor');
            }
          }
        }

        // Fast 85ms position sync while moving + settle sync on stop + immediate swing sync
        if ((mySide === 1 || mySide === 2) && sim.phase !== 'ENDED') {
          const lp = (mySide === 1 ? sim.p1 : sim.p2) as LocalPlayerSim;
          const isMoving = Math.abs(lp.vx) > 2 || lp.y < FLOOR_Y - 1;
          const stoppedJustNow = !lastSentStoppedRef.current && !isMoving;
          const swungNow = lp.swingSeq > lastSentPosRef.current.swingSeq;
          const movedDist = Math.hypot(
            lp.x - lastSentPosRef.current.x,
            lp.y - lastSentPosRef.current.y
          );
          if (
            !syncInFlightRef.current &&
            (swungNow ||
              stoppedJustNow ||
              ((isMoving || movedDist > 2) && nowPerf - lastSyncAtRef.current >= 85))
          ) {
            syncInFlightRef.current = true;
            lastSyncAtRef.current = nowPerf;
            lastSentPosRef.current = { x: lp.x, y: lp.y, swingSeq: lp.swingSeq };
            lastSentStoppedRef.current = !isMoving;

            const bot = isBotMatch ? (sim.p2 as LocalPlayerSim) : null;
            onActionRef
              .current('sync', {
                x: Math.round(lp.x * 10) / 10,
                y: Math.round(lp.y * 10) / 10,
                vx: Math.round(lp.vx),
                vy: Math.round(lp.vy),
                swingSeq: lp.swingSeq,
                swingIsSmash: lp.swingIsSmash,
                ...(bot
                  ? {
                      botX: Math.round(bot.x * 10) / 10,
                      botY: Math.round(bot.y * 10) / 10,
                      botVx: Math.round(bot.vx),
                      botVy: Math.round(bot.vy),
                      botSwingSeq: bot.swingSeq,
                      botSwingIsSmash: bot.swingIsSmash,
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

      const drawStickman = (
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        swingTimer: number,
        walkPhase: number,
        side: 1 | 2
      ) => {
        const facing = side === 1 ? 1 : -1;
        const airborne = y < FLOOR_Y - 2;
        const stride = airborne ? 11 : Math.sin(walkPhase) * 9;

        // Ground shadow (projected onto floor plane)
        const heightRatio = Math.max(0.35, 1 - (FLOOR_Y - y) / 220);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.beginPath();
        ctx.ellipse(x, FLOOR_Y + 4, 18 * heightRatio, 5 * heightRatio, 0, 0, Math.PI * 2);
        ctx.fill();

        const hipY = y - 28;
        const shoulderY = y - 54;
        const headY = y - 66;

        ctx.strokeStyle = '#111111';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.5;

        // Legs
        ctx.beginPath();
        ctx.moveTo(x, hipY);
        ctx.lineTo(x - 9 + stride, y);
        ctx.moveTo(x, hipY);
        ctx.lineTo(x + 9 - stride, y);
        // Torso
        ctx.moveTo(x, hipY);
        ctx.lineTo(x, shoulderY);
        ctx.stroke();

        // Off-hand (balance arm)
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, shoulderY + 3);
        ctx.lineTo(x - facing * 13, shoulderY + 15);
        ctx.stroke();

        // Racket arm & Swing rotation
        const swingProg = swingTimer > 0 ? 1 - swingTimer / SWING_DURATION : -1;
        // Rest angle points diagonally back-down; swing sweeps overhead to forward-down
        let racketAngle: number;
        if (swingProg < 0) {
          racketAngle = side === 1 ? Math.PI * 0.72 : Math.PI * 0.28;
        } else {
          // Smooth fast whip from -130deg to +40deg (facing direction)
          const arc = -2.2 + swingProg * 2.95;
          racketAngle = side === 1 ? arc : Math.PI - arc;
        }

        const elbowX = x + Math.cos(racketAngle) * 16;
        const elbowY = shoulderY + 4 + Math.sin(racketAngle) * 16;
        const handX = x + Math.cos(racketAngle) * 26;
        const handY = shoulderY + 4 + Math.sin(racketAngle) * 26;

        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, shoulderY + 4);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(handX, handY);
        ctx.stroke();

        // Oval Badminton Racket (shaft + oval hoop + simple cross strings)
        const shaftEndX = handX + Math.cos(racketAngle) * 18;
        const shaftEndY = handY + Math.sin(racketAngle) * 18;
        ctx.strokeStyle = '#27272a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.lineTo(shaftEndX, shaftEndY);
        ctx.stroke();

        ctx.save();
        ctx.translate(
          shaftEndX + Math.cos(racketAngle) * 12,
          shaftEndY + Math.sin(racketAngle) * 12
        );
        ctx.rotate(racketAngle);
        // Subtle string fill
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Crisp 2x2 string crosshairs (lightweight)
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.35)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(8, 0);
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 6);
        ctx.stroke();
        ctx.restore();

        // White-filled Head with crisp black outline
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(x, headY, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (side === 1) {
          // Player 1: Classic White Headband + trailing tie
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 1.4;
          ctx.fillRect(x - 10, headY - 6, 20, 4.2);
          ctx.strokeRect(x - 10, headY - 6, 20, 4.2);
          ctx.beginPath();
          ctx.moveTo(x - 10, headY - 4);
          ctx.lineTo(x - 16, headY - 7);
          ctx.moveTo(x - 10, headY - 3);
          ctx.lineTo(x - 15, headY);
          ctx.stroke();
        } else {
          // Player 2: Classic Red Cap facing left toward the net
          ctx.fillStyle = '#dc2626';
          ctx.strokeStyle = '#7f1d1d';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x, headY - 1.5, 11, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Cap visor pointing left
          ctx.fillStyle = '#b91c1c';
          ctx.beginPath();
          ctx.moveTo(x - 11, headY - 1.5);
          ctx.lineTo(x - 18, headY - 0.5);
          ctx.lineTo(x - 10, headY + 1.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      };

      const drawShuttlecock = (ctx: CanvasRenderingContext2D, s: ShuttleSim) => {
        // Floor shadow
        const hRatio = Math.max(0.28, 1 - (FLOOR_Y - s.y) / 380);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(s.x, FLOOR_Y + 3, 10 * hRatio, 3.2 * hRatio, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fire trail on Power Smash (no shadowBlur!)
        if (simRef.current.fireTrail.length > 0) {
          for (const pt of simRef.current.fireTrail) {
            ctx.fillStyle = `rgba(249, 115, 22, ${Math.max(0, pt.life * 0.55)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4 + pt.life * 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(253, 224, 71, ${Math.max(0, pt.life * 0.45)})`;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2 + pt.life * 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);

        // Feathered cone skirt trailing behind direction of motion
        ctx.fillStyle = s.isSmash ? '#fef3c7' : '#ffffff';
        ctx.strokeStyle = s.isSmash ? '#ea580c' : '#334155';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(3, -3.5);
        ctx.lineTo(-12, -8);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-12, 8);
        ctx.lineTo(3, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Feather ribs
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-2, -2);
        ctx.lineTo(-11, -5);
        ctx.moveTo(-2, 0);
        ctx.lineTo(-10, 0);
        ctx.moveTo(-2, 2);
        ctx.lineTo(-11, 5);
        ctx.stroke();

        // Cork nose tip
        ctx.fillStyle = s.isSmash ? '#f97316' : '#ef4444';
        ctx.beginPath();
        ctx.arc(5, 0, 4.2, -Math.PI / 2, Math.PI / 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(2, -3.6, 2.5, 7.2);

        ctx.restore();
      };

      const drawNet = (ctx: CanvasRenderingContext2D) => {
        // 2.5D Blue center net matching classic Stick Figure Badminton perspective
        const backX = 472;
        const backTopY = 368;
        const backBotY = 446;
        const frontX = 486;
        const frontTopY = 382;
        const frontBotY = 504;

        // Semi-transparent white/blue mesh diamond grid
        ctx.fillStyle = 'rgba(219, 234, 254, 0.26)';
        ctx.beginPath();
        ctx.moveTo(backX, backTopY);
        ctx.lineTo(frontX, frontTopY);
        ctx.lineTo(frontX, frontBotY - 24);
        ctx.lineTo(backX, backBotY - 20);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let r = 1; r <= 5; r++) {
          const t = r / 6;
          const y1 = backTopY + (backBotY - 20 - backTopY) * t;
          const y2 = frontTopY + (frontBotY - 24 - frontTopY) * t;
          ctx.moveTo(backX, y1);
          ctx.lineTo(frontX, y2);
        }
        ctx.stroke();

        // Blue net poles
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(backX, backTopY);
        ctx.lineTo(backX, backBotY);
        ctx.moveTo(frontX, frontTopY);
        ctx.lineTo(frontX, frontBotY);
        ctx.stroke();

        // Crisp white top net tape
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(backX, backTopY);
        ctx.lineTo(frontX, frontTopY);
        ctx.stroke();
      };

      const render = (nowPerf: number) => {
        const c = canvasRef.current;
        const ctx = c?.getContext('2d');
        if (!c || !ctx) return;

        const sim = simRef.current;
        if (bgCanvas) {
          ctx.drawImage(bgCanvas, 0, 0);
        } else {
          ctx.fillStyle = '#9b9c98';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
        }

        // Digital Red-LED Scoreboard digits (inside x=392..568, y=16..72)
        drawSevenSegmentDigit(ctx, sim.score1 % 10, 422, 26, 20, 36);
        // LED hyphen
        ctx.fillStyle = '#ff3131';
        ctx.fillRect(468, 42, 22, 4);
        drawSevenSegmentDigit(ctx, sim.score2 % 10, 516, 26, 20, 36);

        // Players & Net depth draw
        drawStickman(ctx, sim.p1.x, sim.p1.y, sim.p1.swingTimer, sim.p1.walkPhase, 1);
        drawNet(ctx);
        drawStickman(ctx, sim.p2.x, sim.p2.y, sim.p2.swingTimer, sim.p2.walkPhase, 2);

        if (sim.phase !== 'ENDED') {
          drawShuttlecock(ctx, sim.shuttle);
        }

        // Serve prompt on court
        const g =
          latestRoomRef.current?.activeGame?.type === 'badminton'
            ? latestRoomRef.current.activeGame
            : null;
        const curMySide: 1 | 2 | 0 =
          g ? (g.p1Id === myIdRef.current ? 1 : g.p2Id === myIdRef.current ? 2 : 0) : 0;

        if (sim.phase === 'SERVE' && curMySide === sim.serverSide) {
          ctx.font = 'bold 14px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const sx = sim.serverSide === 1 ? sim.p1.x : sim.p2.x;
          ctx.fillStyle = 'rgba(17, 24, 39, 0.78)';
          ctx.fillRect(sx - 96, 282, 192, 28);
          ctx.fillStyle = '#fde047';
          ctx.fillText('Space / 클릭으로 서브!', sx, 296);
        }

        // Transient callout (🔥 스매시! / 득점!)
        if (sim.callout && nowPerf < sim.callout.until) {
          const alpha = Math.min(1, (sim.callout.until - nowPerf) / 280);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = '800 22px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 4;
          ctx.strokeText(sim.callout.text, sim.callout.x, sim.callout.y);
          ctx.fillStyle = sim.callout.color;
          ctx.fillText(sim.callout.text, sim.callout.x, sim.callout.y);
          ctx.restore();
        }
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

    const handleCanvasPointerDown = () => {
      keysRef.current.swingPressed = true;
    };

    const isPlayer = hud.mySide === 1 || hud.mySide === 2;
    const activeBadminton =
      latestRoomRef.current?.activeGame?.type === 'badminton'
        ? latestRoomRef.current.activeGame
        : null;
    const winnerLabel =
      hud.winnerId === null
        ? ''
        : hud.winnerId === activeBadminton?.p1Id
        ? hud.p1Name
        : hud.p2Name;

    return (
      <div className="flex flex-col h-full min-h-0 bg-[#1e1f22]">
        {/* Top Match Bar */}
        <div className="px-4 py-2.5 border-b border-white/8 bg-[#2b2d31] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h3 className="text-sm font-bold text-zinc-100 whitespace-nowrap">
              🏸 스틱맨 배드민턴
            </h3>
            <span className="text-xs text-zinc-400 truncate">
              {hud.p1Name} (헤드밴드) <span className="text-zinc-500">vs</span> {hud.p2Name} (레드캡)
              {!isPlayer && ' · 관전 중'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <RulesBadge
              title="🏸 스틱맨 배드민턴 규칙"
              rules={[
                '이동: A/D 또는 ←/→ 방향키 · 점프: W 또는 ↑',
                '스윙: Space / S / ↓ 또는 화면 클릭',
                '점프 상태에서 높은 셔틀콕을 치면 🔥 파워 스매시!',
                '좌·우·천장 벽에 셔틀콕이 튕기며 7점 선승제로 승리합니다.',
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

        {/* Center Court Canvas */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 sm:p-4 overflow-hidden relative">
          <div className="relative w-full max-w-[960px] aspect-[960/560] rounded-xl overflow-hidden border border-white/10 shadow-2xl bg-[#9b9c98]">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              className="w-full h-full block cursor-pointer select-none"
            />

            {/* Winner Modal Overlay */}
            {hud.phase === 'ENDED' && (
              <div className="absolute inset-0 bg-black/65 flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-2xl bg-[#2b2d31] border border-white/12 p-6 text-center space-y-4 shadow-2xl">
                  <div className="text-3xl font-black text-amber-300 font-mono-tabular">
                    {hud.score1} - {hud.score2}
                  </div>
                  <div className="space-y-1">
                    <div className="text-lg font-bold text-zinc-100">
                      🏆 {winnerLabel} 승리!
                    </div>
                    {hud.winReason && (
                      <p className="text-xs text-zinc-400">{hud.winReason}</p>
                    )}
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    {hud.isHost && (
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
                    )}
                    {!hud.isHost && (
                      <div className="text-xs text-zinc-400">
                        방장이 리매치 또는 대기실 이동을 선택할 수 있습니다.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Clean Controls Legend Below Court */}
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-zinc-400">
            <span>이동: A·D / ←·→</span>
            <span aria-hidden="true">·</span>
            <span>점프: W / ↑</span>
            <span aria-hidden="true">·</span>
            <span>스윙: Space / S / ↓ / 클릭</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-medium">점프 스매시 + 벽 쿠션 · 7점 선승제</span>
          </div>
        </div>
      </div>
    );
  },
  () => true
);

BadmintonGame.displayName = 'BadmintonGame';

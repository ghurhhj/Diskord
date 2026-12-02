import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Bot, Eye, Gavel, RotateCcw, Sparkles, Swords, Zap } from 'lucide-react';
import type {
  AuctionBox,
  AuctionMonsterId,
  AuctionPlayerState,
  AuctionState,
  RoomClientState,
} from '../../types/game';
import { soundFX } from '../../utils/sound';
import { AuctionCodexModal } from './AuctionCodexModal';
import {
  AUCTION_ARENA_CX,
  AUCTION_ARENA_CY,
  AUCTION_ARENA_RX,
  AUCTION_ARENA_RY,
  AUCTION_ARENAS,
  AUCTION_BATTLE_MAX_SEC,
  AUCTION_BLUFF_PRESETS,
  AUCTION_LAVA_START_SEC,
  AUCTION_MONSTER_ORDER,
  AUCTION_MONSTERS,
  AUCTION_WORLD_H,
  AUCTION_WORLD_W,
  computeFighterCombatStats,
  createAuctionBattleWorld,
  stepAuctionBattleTick,
  type AuctionBattleWorld,
} from './auctionConfig';
import {
  getCachedAuctionArenas,
  getCachedAuctionSprites,
  loadAuctionArenas,
  loadAuctionSprites,
  type AuctionArenaRegistry,
  type AuctionSpriteRegistry,
} from './auctionSprites';

interface AuctionGameProps {
  latestRoomRef: React.MutableRefObject<RoomClientState | null>;
  myId: string;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<RoomClientState | void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

const STEP = 1 / 60;

const FALLBACK_AUCTION: AuctionState = {
  type: 'auction',
  phase: 'PICK',
  round: 1,
  maxRounds: 7,
  arenaMap: 'colosseum',
  players: [],
  boxes: [
    {
      index: 0,
      kind: 'weapon',
      title: '무기 상자',
      icon: '⚔️',
      desc: '공격 스탯 강화',
      isMystery: false,
      effect: { id: 'f0', name: '무기 상자', desc: '', icon: '⚔️' },
    },
    {
      index: 1,
      kind: 'defense',
      title: '방어 상자',
      icon: '🛡️',
      desc: '방어/생존 강화',
      isMystery: false,
      effect: { id: 'f1', name: '방어 상자', desc: '', icon: '🛡️' },
    },
    {
      index: 2,
      kind: 'mystery',
      title: '❓ 미스터리 상자',
      icon: '❓',
      desc: '전설 70% / 저주 30%',
      isMystery: true,
      effect: { id: 'f2', name: '미스터리', desc: '', icon: '❓' },
    },
  ],
  eyeingBox: {},
  submittedBids: {},
  bluffEmotes: [],
  betrayalEligibleIds: [],
  betrayalCardUsedBy: {},
  battleSeed: 1,
  battleUltimates: [],
  lastBanner: null,
  winnerId: null,
  winReason: null,
};

function isTypingInInput(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || (el as HTMLElement).isContentEditable;
}

export const AuctionGame: React.FC<AuctionGameProps> = React.memo(
  ({ latestRoomRef, myId, onAction, onRematch, onEndGame }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const spritesRef = useRef<AuctionSpriteRegistry | null>(getCachedAuctionSprites());
    const arenasRef = useRef<AuctionArenaRegistry | null>(getCachedAuctionArenas());
    const [sprites, setSprites] = useState<AuctionSpriteRegistry | null>(() =>
      getCachedAuctionSprites()
    );
    const [codexOpen, setCodexOpen] = useState(false);

    const myIdRef = useRef(myId);
    myIdRef.current = myId;
    const onActionRef = useRef(onAction);
    onActionRef.current = onAction;
    const onRematchRef = useRef(onRematch);
    onRematchRef.current = onRematch;
    const onEndGameRef = useRef(onEndGame);
    onEndGameRef.current = onEndGame;

    // Monotonic local stateVersion guard so stale snapshots never overwrite newer state
    const acceptedStateRef = useRef<{ gameId: string; version: number; state: AuctionState }>({
      gameId: '',
      version: 0,
      state: FALLBACK_AUCTION,
    });

    const getMonotonicState = (): { state: AuctionState; isHost: boolean } => {
      const room = latestRoomRef.current;
      const g = room?.activeGame;
      const isHost = room?.hostId === myIdRef.current;
      if (g?.type !== 'auction') {
        return { state: acceptedStateRef.current.state, isHost };
      }
      const gId = g.id ?? `auction:${g.startedAt ?? 0}`;
      const ver = g.stateVersion ?? 0;
      if (acceptedStateRef.current.gameId !== gId) {
        acceptedStateRef.current = { gameId: gId, version: ver, state: g };
      } else if (ver >= acceptedStateRef.current.version) {
        acceptedStateRef.current = { gameId: gId, version: ver, state: g };
      }
      return { state: acceptedStateRef.current.state, isHost };
    };

    const initial = getMonotonicState();
    const [hud, setHud] = useState<{
      state: AuctionState;
      isHost: boolean;
      now: number;
    }>(() => ({
      state: initial.state,
      isHost: initial.isHost,
      now: Date.now(),
    }));

    // Local bidding draft state
    const [draftBox, setDraftBox] = useState<number>(0);
    const [draftBid, setDraftBid] = useState<number>(0);
    const draftRef = useRef<{ box: number; bid: number; round: number; gameId: string }>({
      box: 0,
      bid: 0,
      round: 0,
      gameId: '',
    });

    // Battle deterministic world refs
    const battleWorldRef = useRef<AuctionBattleWorld | null>(null);
    const battleKeyRef = useRef<string>('');
    const battleUltCountRef = useRef<number>(0);
    const ultSentRoundRef = useRef<number>(-1);
    const prevPhaseRef = useRef<string>('');
    const prevRoundRef = useRef<number>(0);
    const lastHitSfxAtRef = useRef<number>(0);

    const submitBidSelection = (nextBox: number, nextBid: number, lock: boolean) => {
      const g = acceptedStateRef.current.state;
      const me = g.players.find((p) => p.id === myIdRef.current);
      if (!me?.alive || g.phase !== 'BIDDING') return;
      const maxBox = Math.max(1, g.boxes.length) - 1;
      const clampedBox = Math.max(0, Math.min(maxBox, nextBox));
      const clampedBid = Math.max(0, Math.min(me.gold, Math.floor(nextBid / 10) * 10));
      draftRef.current.box = clampedBox;
      draftRef.current.bid = clampedBid;
      setDraftBox(clampedBox);
      setDraftBid(clampedBid);
      if (lock) {
        soundFX.playStone();
      } else {
        soundFX.playPop();
      }
      onActionRef.current('place_bid', { boxIndex: clampedBox, amount: clampedBid, lock });
    };

    const selectBoxOnly = (nextBox: number) => {
      const g = acceptedStateRef.current.state;
      if (g.phase !== 'BIDDING' || g.submittedBids[myIdRef.current]) return;
      const maxBox = Math.max(1, g.boxes.length) - 1;
      const clampedBox = Math.max(0, Math.min(maxBox, nextBox));
      draftRef.current.box = clampedBox;
      setDraftBox(clampedBox);
      soundFX.playPop();
      onActionRef.current('eye_box', { boxIndex: clampedBox });
    };

    const triggerMyUltimate = () => {
      const g = acceptedStateRef.current.state;
      const me = g.players.find((p) => p.id === myIdRef.current);
      if (g.phase !== 'BATTLE' || !me?.alive || (me.ultimateCooldown ?? 0) > 0) return;
      if (ultSentRoundRef.current === g.round) return;
      if ((g.battleUltimates ?? []).some((u) => u.playerId === myIdRef.current)) return;

      ultSentRoundRef.current = g.round;
      const elapsed = battleWorldRef.current?.elapsed ?? 0.5;
      soundFX.playBoom();
      onActionRef.current('trigger_ultimate', { elapsed: Number(elapsed.toFixed(2)) });
    };

    // Single-mount useEffect for sprites, arenas, keyboard shortcuts, HUD timer & 60fps battle canvas
    useEffect(() => {
      let active = true;
      loadAuctionSprites().then((reg) => {
        if (!active) return;
        spritesRef.current = reg;
        setSprites(reg);
      });
      loadAuctionArenas().then((arenas) => {
        if (!active) return;
        arenasRef.current = arenas;
      });

      const handleKeyDown = (e: KeyboardEvent) => {
        if (isTypingInInput()) return;
        if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setCodexOpen((prev) => !prev);
          return;
        }
        if (e.key === 'Escape') {
          setCodexOpen(false);
          return;
        }
        const { state: g } = getMonotonicState();
        const me = g.players.find((p) => p.id === myIdRef.current);

        if (g.phase === 'PICK') {
          if (e.key >= '1' && e.key <= '8') {
            const idx = Number(e.key) - 1;
            const mId = AUCTION_MONSTER_ORDER[idx];
            if (mId) {
              e.preventDefault();
              soundFX.playPop();
              onActionRef.current('pick_monster', { monsterId: mId });
            }
          }
          return;
        }

        if (g.phase === 'BIDDING' && me?.alive && !g.submittedBids[myIdRef.current]) {
          const boxTotal = Math.max(1, g.boxes.length);
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            const nextBox = (draftRef.current.box + boxTotal - 1) % boxTotal;
            selectBoxOnly(nextBox);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            const nextBox = (draftRef.current.box + 1) % boxTotal;
            selectBoxOnly(nextBox);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const nextAmt = Math.min(me.gold, draftRef.current.bid + 10);
            const clean = Math.floor(nextAmt / 10) * 10;
            draftRef.current.bid = clean;
            setDraftBid(clean);
            soundFX.playTick();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            const nextAmt = Math.max(0, draftRef.current.bid - 10);
            const clean = Math.floor(nextAmt / 10) * 10;
            draftRef.current.bid = clean;
            setDraftBid(clean);
            soundFX.playTick();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            submitBidSelection(draftRef.current.box, draftRef.current.bid, true);
          }
          return;
        }

        if (
          g.phase === 'BETRAYAL' &&
          me?.alive &&
          g.betrayalEligibleIds.includes(myIdRef.current) &&
          !g.betrayalCardUsedBy[myIdRef.current] &&
          (e.key === 'b' || e.key === 'B')
        ) {
          e.preventDefault();
          soundFX.playAlert();
          onActionRef.current('use_betrayal', { mode: 'swap' });
          return;
        }

        if (g.phase === 'BATTLE' && e.code === 'Space') {
          e.preventDefault();
          triggerMyUltimate();
        }
      };

      window.addEventListener('keydown', handleKeyDown);

      let rafId = 0;
      let lastTs = performance.now();
      let accumulator = 0;
      let lastHudSyncAt = 0;

      const drawArena = (world: AuctionBattleWorld | null, state: AuctionState) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        // Lock dpr = 1 & imageSmoothingEnabled = false for crisp 60fps school laptop performance
        if (canvas.width !== AUCTION_WORLD_W || canvas.height !== AUCTION_WORLD_H) {
          canvas.width = AUCTION_WORLD_W;
          canvas.height = AUCTION_WORLD_H;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;

        // 1. Cached Pixel Arena Backdrop
        const arenaCanvas = arenasRef.current?.[state.arenaMap ?? 'colosseum'];
        if (arenaCanvas) {
          ctx.drawImage(arenaCanvas, 0, 0, AUCTION_WORLD_W, AUCTION_WORLD_H);
        } else {
          ctx.fillStyle = '#0f1016';
          ctx.fillRect(0, 0, AUCTION_WORLD_W, AUCTION_WORLD_H);
          ctx.fillStyle = '#242736';
          ctx.beginPath();
          ctx.ellipse(
            AUCTION_ARENA_CX,
            AUCTION_ARENA_CY,
            AUCTION_ARENA_RX,
            AUCTION_ARENA_RY,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        // 2. Elliptical Shrinking Lava Hazard Zone
        const lavaScale = world ? world.lavaScale : 1;
        const safeRx = Math.max(36, AUCTION_ARENA_RX * lavaScale);
        const safeRy = Math.max(24, AUCTION_ARENA_RY * lavaScale);

        if (world && world.elapsed >= AUCTION_LAVA_START_SEC) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, AUCTION_WORLD_W, AUCTION_WORLD_H);
          ctx.ellipse(AUCTION_ARENA_CX, AUCTION_ARENA_CY, safeRx, safeRy, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(220, 38, 38, 0.36)';
          ctx.fill('evenodd');
          ctx.restore();
        }

        const pulse = 0.72 + Math.sin((world?.elapsed ?? 0) * 7) * 0.28;
        ctx.save();
        ctx.strokeStyle =
          world && world.elapsed >= AUCTION_LAVA_START_SEC
            ? `rgba(251, 146, 60, ${pulse})`
            : 'rgba(250, 204, 21, 0.34)';
        ctx.lineWidth = world && world.elapsed >= AUCTION_LAVA_START_SEC ? 5 : 3;
        ctx.beginPath();
        ctx.ellipse(AUCTION_ARENA_CX, AUCTION_ARENA_CY, safeRx, safeRy, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (!world) return;

        // 3. Expanding Explosion / Ultimate Rings
        for (const ring of world.rings) {
          const alpha = Math.max(0, ring.life / ring.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(ring.x, ring.y, ring.r, ring.r * 0.56, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 4. Depth-Sorted Fighters (clean pixel sprite + 0.10s 1.12x scale-punch, NO white rectangle box)
        const ordered = [...world.fighters].sort((a, b) => {
          if (a.alive !== b.alive) return a.alive ? 1 : -1;
          return a.y - b.y;
        });

        const reg = spritesRef.current;

        for (const f of ordered) {
          const isMe = f.id === myIdRef.current;
          const spriteSet = reg?.[f.monsterId];
          const pose =
            !f.alive || f.stunTimer > 0.15
              ? spriteSet?.ko
              : f.dashTimer > 0
              ? spriteSet?.attack
              : spriteSet?.idle;

          // Ground shadow
          ctx.fillStyle = 'rgba(0,0,0,0.48)';
          ctx.beginPath();
          ctx.ellipse(f.x, f.y + 18, 22, 8, 0, 0, Math.PI * 2);
          ctx.fill();

          // Status & player indicator rings underneath
          if (f.alive) {
            ctx.strokeStyle =
              f.frostTimer > 0
                ? '#38bdf8'
                : f.shieldTimer > 0
                ? '#c084fc'
                : f.poisonTimer > 0
                ? '#4ade80'
                : isMe
                ? '#facc15'
                : f.color;
            ctx.lineWidth = isMe || f.shieldTimer > 0 ? 3 : 2;
            ctx.beginPath();
            ctx.ellipse(f.x, f.y + 18, 25, 10, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          const drawSize = 68 * (pose?.relScale ?? 1);
          const drawW = pose ? (pose.width / Math.max(1, pose.height)) * drawSize : 58;
          const drawH = drawSize;
          // Crisp 0.10s 1.12x sprite scale-punch on impact (replaces white box flash)
          const punchScale = f.punchTimer > 0 ? 1 + Math.min(1, f.punchTimer / 0.1) * 0.12 : 1;

          ctx.save();
          ctx.translate(Math.round(f.x), Math.round(f.y + 18));
          if (!f.alive) ctx.globalAlpha = 0.72;
          if (f.invulnTimer > 0 && Math.floor(f.invulnTimer * 18) % 2 === 0) {
            ctx.globalAlpha = 0.55;
          }
          ctx.scale((f.facing < 0 ? -1 : 1) * punchScale, punchScale);

          if (pose?.canvas) {
            ctx.drawImage(
              pose.canvas,
              Math.round(-drawW * pose.anchorX),
              Math.round(-drawH),
              Math.round(drawW),
              Math.round(drawH)
            );
          } else {
            ctx.fillStyle = f.color;
            ctx.fillRect(-20, -48, 40, 48);
          }
          ctx.restore();

          // Crisp Pixel Name & HP Bar above head
          const barW = 60;
          const barH = 7;
          const bx = Math.round(f.x - barW / 2);
          const by = Math.round(f.y - 58);

          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(0,0,0,0.82)';
          ctx.fillText(f.nickname, Math.round(f.x) + 1, by - 4);
          ctx.fillStyle = isMe ? '#fde047' : '#f4f4f5';
          ctx.fillText(f.nickname, Math.round(f.x), by - 5);

          ctx.fillStyle = '#09090b';
          ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
          const hpRatio = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
          ctx.fillStyle = !f.alive
            ? '#52525b'
            : isMe
            ? '#22c55e'
            : hpRatio > 0.45
            ? '#ef4444'
            : '#f97316';
          ctx.fillRect(bx, by, Math.round(barW * hpRatio), barH);

          // Tiny Ready/Status badge next to HP bar
          if (f.alive && f.ultReady && isMe) {
            ctx.fillStyle = '#facc15';
            ctx.font = 'bold 9px sans-serif';
            ctx.fillText('⚡ULT READY', Math.round(f.x), by - 17);
          } else if (f.alive && f.stunTimer > 0.05) {
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 10px sans-serif';
            ctx.fillText('💫기절', Math.round(f.x), by - 17);
          }
        }

        // 5. Directional Slash Arcs
        for (const sl of world.slashes) {
          const alpha = Math.max(0, sl.life / sl.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(sl.x, sl.y);
          ctx.rotate(sl.angle);
          ctx.strokeStyle = sl.color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, sl.radius, -0.75, 0.75);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, sl.radius - 3, -0.55, 0.55);
          ctx.stroke();
          ctx.restore();
        }

        // 6. Incoming Meteors
        for (const m of world.meteors) {
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.75)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(m.startX, m.startY);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(m.x, m.y, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(m.x, m.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 7. Chain Lightning Arcs
        for (const arc of world.arcs) {
          if (arc.pts.length < 2) continue;
          ctx.save();
          ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
          ctx.strokeStyle = arc.color;
          ctx.lineWidth = arc.width;
          ctx.beginPath();
          ctx.moveTo(arc.pts[0].x, arc.pts[0].y);
          for (let i = 1; i < arc.pts.length; i++) {
            const mx = (arc.pts[i - 1].x + arc.pts[i].x) * 0.5;
            const my = (arc.pts[i - 1].y + arc.pts[i].y) * 0.5 - 12;
            ctx.lineTo(mx, my);
            ctx.lineTo(arc.pts[i].x, arc.pts[i].y);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 8. Impact Sparks
        for (const s of world.sparks) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
          ctx.fillStyle = s.color;
          ctx.fillRect(
            Math.round(s.x - s.size / 2),
            Math.round(s.y - s.size / 2),
            Math.ceil(s.size),
            Math.ceil(s.size)
          );
          ctx.restore();
        }

        // 9. Floating Damage Numbers
        for (const pop of world.popups) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / 0.35));
          ctx.font = pop.isCrit ? '900 15px sans-serif' : '700 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#09090b';
          ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
          ctx.restore();
        }

        // 10. Corner HUD: Arena Name, Timer & Lava Warning
        const arenaMeta = AUCTION_ARENAS[state.arenaMap ?? 'colosseum'];
        ctx.save();
        ctx.fillStyle = 'rgba(12, 13, 18, 0.84)';
        ctx.fillRect(14, 14, 210, 56);
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.strokeRect(14, 14, 210, 56);
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = arenaMeta.accent;
        ctx.fillText(`🏟️ ${arenaMeta.name}`, 24, 31);
        ctx.font = 'bold 12px monospace';
        ctx.fillStyle = world.elapsed >= AUCTION_LAVA_START_SEC ? '#fb923c' : '#e4e4e7';
        ctx.fillText(
          `전투: ${world.elapsed.toFixed(1)}s / ${AUCTION_BATTLE_MAX_SEC}s`,
          24,
          47
        );
        ctx.font = '11px sans-serif';
        ctx.fillStyle = world.elapsed >= AUCTION_LAVA_START_SEC ? '#fca5a5' : '#94a3b8';
        ctx.fillText(
          world.elapsed >= AUCTION_LAVA_START_SEC
            ? '🔥 용암 장판 축소 중!'
            : `용암 축소까지 ${Math.max(0, AUCTION_LAVA_START_SEC - world.elapsed).toFixed(1)}s`,
          24,
          62
        );
        ctx.restore();

        // 11. Top Combat Event Banner
        if (world.banner && world.elapsed <= world.banner.until) {
          ctx.save();
          ctx.fillStyle = 'rgba(12, 13, 18, 0.9)';
          ctx.fillRect(AUCTION_WORLD_W / 2 - 220, 14, 440, 32);
          ctx.strokeStyle = world.banner.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(AUCTION_WORLD_W / 2 - 220, 14, 440, 32);
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = world.banner.color;
          ctx.fillText(world.banner.text, AUCTION_WORLD_W / 2, 35);
          ctx.restore();
        }

        // 12. Winner Banner when brawl finishes
        if (world.finished) {
          const aliveWinner = world.fighters.find((f) => f.alive);
          const winName = aliveWinner
            ? aliveWinner.nickname
            : state.players.find((p) => p.id === state.battleSummary?.rankings[0])?.nickname ??
              '승자';
          ctx.save();
          ctx.fillStyle = 'rgba(12, 13, 18, 0.9)';
          ctx.fillRect(AUCTION_WORLD_W / 2 - 190, AUCTION_WORLD_H - 64, 380, 44);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2;
          ctx.strokeRect(AUCTION_WORLD_W / 2 - 190, AUCTION_WORLD_H - 64, 380, 44);
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fde047';
          ctx.fillText(`🏆 ${winName} 라운드 1위! (+40G)`, AUCTION_WORLD_W / 2, AUCTION_WORLD_H - 36);
          ctx.restore();
        }
      };

      const frame = (ts: number) => {
        if (!active) return;
        const dt = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
        lastTs = ts;

        const { state, isHost } = getMonotonicState();
        const gId = state.id ?? `auction:${state.startedAt ?? 0}`;

        // Reset local bid draft cleanly when round or game changes
        if (
          draftRef.current.gameId !== gId ||
          draftRef.current.round !== state.round
        ) {
          draftRef.current = {
            box: state.myBid?.boxIndex ?? 0,
            bid: state.myBid?.amount ?? 0,
            round: state.round,
            gameId: gId,
          };
          ultSentRoundRef.current = -1;
          setDraftBox(draftRef.current.box);
          setDraftBid(draftRef.current.bid);
        }

        // Phase transition SFX
        if (prevPhaseRef.current !== state.phase || prevRoundRef.current !== state.round) {
          if (state.phase === 'BIDDING' && prevPhaseRef.current) soundFX.playPop();
          if (state.phase === 'BETRAYAL') soundFX.playAlert();
          if (state.phase === 'BATTLE') soundFX.playChessMove(true);
          if (state.phase === 'RESULT') soundFX.playWin();
          prevPhaseRef.current = state.phase;
          prevRoundRef.current = state.round;
        }

        if (state.phase === 'BATTLE') {
          const ults = state.battleUltimates ?? [];
          const key = `${gId}:${state.round}:${state.battleSeed}`;
          if (battleKeyRef.current !== key || !battleWorldRef.current) {
            battleKeyRef.current = key;
            battleWorldRef.current = createAuctionBattleWorld(
              state.players,
              state.battleSeed,
              ults
            );
            battleUltCountRef.current = ults.length;
            accumulator = 0;
          } else if (ults.length > battleUltCountRef.current) {
            // Fast deterministic catch-up replay with newly confirmed ultimates (< 0.5ms)
            const curElapsed = battleWorldRef.current.elapsed;
            const latestTrig = ults[ults.length - 1]?.triggerAtSec ?? curElapsed;
            const targetElapsed = Math.max(curElapsed, latestTrig);
            const replayed = createAuctionBattleWorld(state.players, state.battleSeed, ults);
            let guard = 0;
            while (!replayed.finished && replayed.elapsed < targetElapsed && guard < 1200) {
              stepAuctionBattleTick(replayed, STEP);
              guard++;
            }
            battleWorldRef.current = replayed;
            battleUltCountRef.current = ults.length;
            soundFX.playBoom();
          }

          accumulator = Math.min(0.2, accumulator + dt);
          while (accumulator >= STEP) {
            const ev = stepAuctionBattleTick(battleWorldRef.current, STEP);
            const nowMs = performance.now();
            if (ev.ultimates > 0 || ev.explosions > 0 || ev.revives > 0) {
              soundFX.playBoom();
              lastHitSfxAtRef.current = nowMs;
            } else if (ev.lightnings > 0) {
              soundFX.playBrawlHit(true);
              lastHitSfxAtRef.current = nowMs;
            } else if (ev.hits > 0 && nowMs - lastHitSfxAtRef.current > 110) {
              soundFX.playBrawlHit(ev.crits > 0);
              lastHitSfxAtRef.current = nowMs;
            }
            accumulator -= STEP;
          }
          drawArena(battleWorldRef.current, state);
        } else {
          battleWorldRef.current = null;
          battleKeyRef.current = '';
          battleUltCountRef.current = 0;
        }

        const nowMs = Date.now();
        if (nowMs - lastHudSyncAt >= 100) {
          lastHudSyncAt = nowMs;
          setHud({ state, isHost, now: nowMs });
        }

        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);

      return () => {
        active = false;
        cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, []);

    const g = hud.state;
    const isHost = hud.isHost;
    const me = g.players.find((p) => p.id === myId);
    const isSlime = me?.monsterId === 'slime';
    const remSec = g.phaseEndsAt ? Math.max(0, (g.phaseEndsAt - hud.now) / 1000) : 0;
    const myLocked = Boolean(g.submittedBids[myId]);
    const canBetray =
      g.phase === 'BETRAYAL' &&
      Boolean(me?.alive) &&
      g.betrayalEligibleIds.includes(myId) &&
      !g.betrayalCardUsedBy[myId];

    const myMeta = me?.monsterId ? AUCTION_MONSTERS[me.monsterId] : null;
    const myUltAlreadyThisBattle = (g.battleUltimates ?? []).some((u) => u.playerId === myId);
    const myUltReady =
      g.phase === 'BATTLE' &&
      Boolean(me?.alive) &&
      (me?.ultimateCooldown ?? 0) <= 0 &&
      !myUltAlreadyThisBattle;

    const getMonsterIconUrl = (
      mId: AuctionMonsterId | null,
      pose: 'idle' | 'attack' | 'ko' = 'idle'
    ) => {
      if (!mId || !sprites) return '';
      return sprites[mId]?.[pose]?.dataUrl ?? '';
    };

    const getLatestBluff = (pid: string): string | null => {
      for (let i = g.bluffEmotes.length - 1; i >= 0; i--) {
        const b = g.bluffEmotes[i];
        if (b.playerId === pid && hud.now - b.at < 4500) {
          return b.text;
        }
      }
      return null;
    };

    const renderPlayerCard = (p: AuctionPlayerState) => {
      const mMeta = p.monsterId ? AUCTION_MONSTERS[p.monsterId] : null;
      const imgUrl = getMonsterIconUrl(p.monsterId, p.alive ? 'idle' : 'ko');
      const eyeIdx = g.eyeingBox[p.id];
      const locked = Boolean(g.submittedBids[p.id]);
      const bluffText = getLatestBluff(p.id);
      const isMe = p.id === myId;
      const stats = p.monsterId ? computeFighterCombatStats(p) : null;
      const isEligibleBetray =
        g.phase === 'BETRAYAL' && g.betrayalEligibleIds.includes(p.id);

      return (
        <div
          key={p.id}
          className={`relative rounded-xl border p-2.5 transition-all ${
            !p.alive
              ? 'bg-zinc-950/70 border-zinc-800 opacity-55'
              : isMe
              ? 'bg-[#252836] border-amber-400/60 shadow-lg shadow-amber-500/5'
              : 'bg-[#1d1f2a] border-white/10'
          }`}
        >
          {/* Floating Bluff Speech Bubble */}
          {bluffText && g.phase === 'BIDDING' && (
            <div className="absolute -top-3.5 right-2 z-20 px-2 py-0.5 rounded-lg bg-amber-400 text-zinc-950 text-[11px] font-extrabold shadow-md animate-bounce whitespace-nowrap">
              💬 {bluffText}
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-lg bg-black/40 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={mMeta?.name ?? p.nickname}
                  className="w-10 h-10 object-contain [image-rendering:pixelated]"
                />
              ) : (
                <span className="text-xl">{p.avatarEmoji}</span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-zinc-100 truncate">
                  {p.nickname}
                  {isMe && <span className="text-amber-300 ml-1">(나)</span>}
                </span>
                {!p.alive && (
                  <span className="text-[10px] px-1.5 rounded bg-rose-500/20 text-rose-300 font-bold">
                    탈락
                  </span>
                )}
                {p.hasFreeBetrayalCard && p.alive && (
                  <span className="text-[10px] px-1.5 rounded bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-200 font-bold">
                    🃏배신권
                  </span>
                )}
              </div>

              <div className="text-[10px] text-zinc-400 truncate flex items-center gap-1.5">
                <span>{mMeta ? `${mMeta.emoji} ${mMeta.shortName}` : '몬스터 선택 중...'}</span>
                {p.alive && mMeta && (
                  <span
                    className={
                      (p.ultimateCooldown ?? 0) === 0 ? 'text-amber-300 font-semibold' : 'text-zinc-500'
                    }
                  >
                    · {(p.ultimateCooldown ?? 0) === 0 ? '⚡궁 준비' : `⏳${p.ultimateCooldown}턴`}
                  </span>
                )}
                {stats && p.monsterId === 'golem' && (
                  <span className="text-sky-300">· 방어 {stats.armor}</span>
                )}
              </div>

              <div className="mt-1 flex items-center gap-2">
                <div className="flex-1 h-2 bg-zinc-900 rounded-full overflow-hidden border border-white/10">
                  <div
                    className={`h-full transition-all ${
                      p.hp > 50 ? 'bg-emerald-500' : p.hp > 25 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100))}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono-tabular font-bold text-zinc-200 shrink-0">
                  {p.hp}HP
                </span>
                <span className="text-[11px] font-mono-tabular font-extrabold text-amber-300 shrink-0">
                  {p.gold}G
                </span>
              </div>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] min-h-[18px]">
            <div className="flex items-center gap-1 truncate">
              {p.items.length === 0 ? (
                <span className="text-zinc-500">장착 유물 없음</span>
              ) : (
                p.items.slice(-5).map((it, i) => (
                  <span
                    key={`${it.id}_${i}`}
                    title={`${it.name}: ${it.desc}`}
                    className={`px-1 rounded border ${
                      it.isCurse
                        ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                        : 'bg-white/6 border-white/10 text-zinc-200'
                    }`}
                  >
                    {it.icon}
                  </span>
                ))
              )}
            </div>

            {g.phase === 'BIDDING' && p.alive && (
              <span
                className={`font-semibold shrink-0 ${
                  locked ? 'text-emerald-300' : 'text-amber-200'
                }`}
              >
                {locked
                  ? '🔒 입찰 확정'
                  : eyeIdx !== undefined && eyeIdx !== null
                  ? `👀 ${eyeIdx + 1}번 주시`
                  : '고민 중...'}
              </span>
            )}
            {isEligibleBetray && (
              <span className="text-fuchsia-300 font-bold shrink-0">
                {g.betrayalCardUsedBy[p.id] ? '🃏 배신 완료!' : '🃏 배신 가능!'}
              </span>
            )}
            {g.phase === 'PICK' && p.monsterId && (
              <span className="text-emerald-300 font-bold shrink-0">✓ 준비 완료</span>
            )}
          </div>
        </div>
      );
    };

    const renderBoxCard = (box: AuctionBox, idx: number) => {
      const selected = draftBox === idx;
      const watchers = g.players.filter((p) => p.alive && g.eyeingBox[p.id] === idx);
      const isRevealed = g.phase !== 'BIDDING';
      const showMysterySecret = !box.isMystery || isRevealed || isSlime;
      const boxWinner = box.winnerId ? g.players.find((p) => p.id === box.winnerId) : null;

      return (
        <div
          key={idx}
          onClick={() => {
            if (g.phase === 'BIDDING' && !myLocked && me?.alive) {
              selectBoxOnly(idx);
            }
          }}
          className={`relative rounded-2xl border p-3.5 transition-all flex flex-col justify-between ${
            g.phase === 'BIDDING' && !myLocked && me?.alive ? 'cursor-pointer' : ''
          } ${
            selected && g.phase === 'BIDDING'
              ? 'bg-[#2a2d40] border-amber-400 shadow-xl shadow-amber-500/15 scale-[1.01]'
              : box.isMystery
              ? 'bg-[#211b2e] border-fuchsia-400/35 hover:border-fuchsia-400/70'
              : 'bg-[#1c1f2b] border-white/12 hover:border-white/25'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span
                className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${
                  box.isMystery
                    ? 'bg-fuchsia-500/25 text-fuchsia-200'
                    : box.kind === 'weapon'
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-sky-500/20 text-sky-300'
                }`}
              >
                {box.isMystery
                  ? `${idx + 1}번 · 미스터리 암시장`
                  : box.kind === 'weapon'
                  ? `${idx + 1}번 · 공개 공격/스킬`
                  : `${idx + 1}번 · 공개 방어/유틸`}
              </span>

              {box.isMystery && isSlime && g.phase === 'BIDDING' && (
                <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-purple-500/30 border border-purple-300/50 text-purple-100 flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  슬라임 투시!
                </span>
              )}
            </div>

            <div className="flex items-start gap-3">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 border ${
                  box.isCurse && showMysterySecret
                    ? 'bg-rose-950/60 border-rose-500/50'
                    : box.isMystery
                    ? 'bg-fuchsia-950/60 border-fuchsia-400/40'
                    : 'bg-black/35 border-white/10'
                }`}
              >
                {showMysterySecret ? box.icon : '❓'}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-zinc-100 leading-snug">
                  {showMysterySecret ? box.title : '❓ 미확인 암시장 상자'}
                </div>
                <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                  {showMysterySecret
                    ? box.desc
                    : '70% 전설 OP 유물 vs 30% 악마 저주 폭탄! (슬라임만 투시 가능)'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
            {g.phase === 'BIDDING' ? (
              <>
                <span className="text-amber-200/90 font-medium truncate">
                  {watchers.length > 0
                    ? `👀 ${watchers.map((w) => w.nickname).join(', ')}`
                    : '👀 주시자 없음'}
                </span>
                {selected && (
                  <span className="text-amber-300 font-extrabold shrink-0">✓ 선택됨</span>
                )}
              </>
            ) : boxWinner ? (
              <div className="w-full flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-300 truncate">
                  🏆 낙찰: {boxWinner.nickname}
                </span>
                <span className="font-mono-tabular font-extrabold text-amber-300 shrink-0">
                  {box.winningBid}G{box.doubledCost ? ' (×2배!)' : ''}
                </span>
              </div>
            ) : (
              <span className="text-zinc-500">유찰됨 (낙찰자 없음)</span>
            )}
          </div>
        </div>
      );
    };

    const champion = g.winnerId
      ? g.players.find((p) => p.id === g.winnerId)
      : [...g.players].sort((a, b) => b.hp - a.hp || b.gold - a.gold)[0];

    const aliveCount = g.players.filter((p) => p.alive).length;
    const playerGridCols =
      g.players.length <= 2
        ? 'grid-cols-2'
        : g.players.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-2 lg:grid-cols-4';
    const boxGridCols =
      g.boxes.length >= 4
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
        : 'grid-cols-1 md:grid-cols-3';

    return (
      <div className="flex-1 min-h-0 flex flex-col bg-[#16171f] text-zinc-100 overflow-hidden">
        {/* Top Header */}
        <div className="h-12 px-3 sm:px-4 bg-[#1e202b] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="text-sm sm:text-base font-extrabold text-amber-300 whitespace-nowrap">
              ⚖️ 배신의 경매장
            </span>
            <button
              type="button"
              onClick={() => setCodexOpen(true)}
              className="h-7 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/28 border border-amber-400/45 text-[11px] font-extrabold text-amber-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>📖 게임 규칙 & 도감</span>
              <span className="hidden md:inline text-[10px] text-amber-300/80 font-mono-tabular">(H)</span>
            </button>
            <span className="px-2 py-0.5 rounded-md bg-white/8 text-[11px] font-mono-tabular font-bold text-zinc-200 whitespace-nowrap">
              ROUND {g.round}/{g.maxRounds}
            </span>
            {g.phase !== 'RESULT' && (
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-extrabold whitespace-nowrap ${
                  remSec <= 3.5
                    ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                }`}
              >
                {g.phase === 'PICK'
                  ? `선택 ${remSec.toFixed(0)}s`
                  : g.phase === 'BIDDING'
                  ? `비밀 입찰 ${remSec.toFixed(1)}s`
                  : g.phase === 'BETRAYAL'
                  ? `배신 찬스 ${remSec.toFixed(1)}s`
                  : '전투 난투 중!'}
              </span>
            )}
            {g.lastBanner && (
              <span className="hidden xl:inline-block text-xs text-zinc-300 truncate">
                {g.lastBanner}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isHost && (
              <>
                <button
                  type="button"
                  onClick={() => onRematchRef.current()}
                  className="h-8 px-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-xs text-zinc-200 flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>다시하기</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEndGameRef.current()}
                  className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs text-rose-200 whitespace-nowrap cursor-pointer"
                >
                  대기실로
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Player Strip (2 to 4 players) */}
        <div className={`px-3 py-2 bg-[#1a1c26] border-b border-white/8 grid ${playerGridCols} gap-2 shrink-0`}>
          {g.players.map((p) => renderPlayerCard(p))}
        </div>

        {/* Main Phase Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 flex flex-col">
          {g.lastBanner && (
            <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-xs font-semibold text-amber-200 text-center">
              {g.lastBanner}
            </div>
          )}

          {/* PHASE 1: MONSTER PICK (8 Monsters, optional Host Add Bot) */}
          {g.phase === 'PICK' && (
            <div className="flex-1 flex flex-col justify-center max-w-6xl w-full mx-auto space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-zinc-100">
                      참전할 암시장 몬스터를 선택하세요 (키보드 1~8)
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      시작 체력 100HP · 시작 자금 200G · 현재 {g.players.length}/4명 참전 중 (전원 선택 시 즉시 시작)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCodexOpen(true)}
                    className="h-9 px-3.5 rounded-xl bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-extrabold text-amber-200 flex items-center gap-1.5 cursor-pointer transition-colors shadow-md shadow-amber-500/10"
                  >
                    <BookOpen className="w-4 h-4 text-amber-300" />
                    <span>📖 게임 규칙 & 도감 (H)</span>
                  </button>
                </div>
                {isHost && g.players.length < 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.playPop();
                      onActionRef.current('add_bot');
                    }}
                    className="h-9 px-3.5 rounded-xl bg-white/8 hover:bg-amber-400/20 border border-white/15 hover:border-amber-400/50 text-xs font-extrabold text-amber-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Bot className="w-4 h-4" />
                    <span>+ AI 봇 추가</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {AUCTION_MONSTER_ORDER.map((mId, idx) => {
                  const meta = AUCTION_MONSTERS[mId];
                  const isMine = me?.monsterId === mId;
                  const spriteUrl = getMonsterIconUrl(mId, isMine ? 'attack' : 'idle');
                  const pickers = g.players.filter((p) => p.monsterId === mId);

                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => {
                        soundFX.playPop();
                        onActionRef.current('pick_monster', { monsterId: mId });
                      }}
                      className={`text-left rounded-2xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isMine
                          ? 'bg-amber-500/15 border-amber-400 shadow-lg shadow-amber-500/10'
                          : 'bg-[#202330] border-white/10 hover:border-amber-400/50 hover:bg-[#262a3a]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-14 h-14 rounded-xl bg-black/35 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                          {spriteUrl ? (
                            <img
                              src={spriteUrl}
                              alt={meta.name}
                              className="w-12 h-12 object-contain [image-rendering:pixelated]"
                            />
                          ) : (
                            <span className="text-2xl">{meta.emoji}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-extrabold text-zinc-100 truncate">
                              <span className="text-amber-300 font-mono-tabular mr-1">[{idx + 1}]</span>
                              {meta.shortName}
                            </span>
                            {isMine && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 font-extrabold shrink-0">
                                선택
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-zinc-400 font-mono-tabular">
                            <span>HP {meta.baseHp}</span>
                            <span>·</span>
                            <span>ATK {meta.baseAtk}</span>
                            <span>·</span>
                            <span>SPD {meta.atkSpeed.toFixed(1)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-bold text-amber-300">
                          패시브 · {meta.passiveTitle}
                        </div>
                        <p className="text-[10px] text-zinc-300 leading-snug">{meta.passiveDesc}</p>
                        <div className="pt-1 border-t border-white/8 text-[11px] font-bold text-sky-300">
                          [Space] {meta.ultName}
                        </div>
                        <p className="text-[10px] text-zinc-400 leading-snug">{meta.ultDesc}</p>
                      </div>

                      {pickers.length > 0 && (
                        <div className="text-[10px] font-bold text-emerald-300 truncate">
                          ✓ {pickers.map((pk) => pk.nickname).join(', ')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* PHASE 2 & 3: BIDDING OR BETRAYAL */}
          {(g.phase === 'BIDDING' || g.phase === 'BETRAYAL') && (
            <div className="flex-1 flex flex-col justify-between max-w-6xl w-full mx-auto gap-3">
              {/* Dynamic 3 or 4 Auction Boxes */}
              <div className={`grid ${boxGridCols} gap-3`}>
                {g.boxes.map((box, idx) => renderBoxCard(box, idx))}
              </div>

              {/* BIDDING CONTROLS */}
              {g.phase === 'BIDDING' && (
                <div className="rounded-2xl bg-[#1e212e] border border-white/10 p-3.5 space-y-3">
                  {me?.alive ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                            <Gavel className="w-4 h-4 text-amber-300" />
                            <span>
                              비밀 입찰 패널 · 현재 선택:{' '}
                              <span className="text-amber-300">{draftBox + 1}번 상자</span>
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            ←/→ 상자 선택 · ↑/↓ 10G 조절 · Enter 확정 (다른 플레이어에겐 금액 비공개!)
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={myLocked}
                            onClick={() => {
                              draftRef.current.bid = 0;
                              setDraftBid(0);
                              soundFX.playTick();
                            }}
                            className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-zinc-300 cursor-pointer"
                          >
                            0G (포기)
                          </button>
                          <button
                            type="button"
                            disabled={myLocked || draftBid <= 0}
                            onClick={() => {
                              const next = Math.max(0, draftBid - 10);
                              draftRef.current.bid = next;
                              setDraftBid(next);
                              soundFX.playTick();
                            }}
                            className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-zinc-200 cursor-pointer"
                          >
                            -10G
                          </button>
                          <div className="min-w-[82px] h-9 px-3 rounded-lg bg-black/45 border border-amber-400/40 flex items-center justify-center font-mono-tabular text-sm font-extrabold text-amber-300">
                            {draftBid}G
                          </div>
                          <button
                            type="button"
                            disabled={myLocked || draftBid >= me.gold}
                            onClick={() => {
                              const next = Math.min(me.gold, draftBid + 10);
                              const clean = Math.floor(next / 10) * 10;
                              draftRef.current.bid = clean;
                              setDraftBid(clean);
                              soundFX.playTick();
                            }}
                            className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-zinc-200 cursor-pointer"
                          >
                            +10G
                          </button>
                          <button
                            type="button"
                            disabled={myLocked || draftBid >= me.gold}
                            onClick={() => {
                              const next = Math.min(me.gold, draftBid + 50);
                              const clean = Math.floor(next / 10) * 10;
                              draftRef.current.bid = clean;
                              setDraftBid(clean);
                              soundFX.playTick();
                            }}
                            className="h-9 px-2.5 rounded-lg bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-zinc-200 cursor-pointer"
                          >
                            +50G
                          </button>

                          <button
                            type="button"
                            disabled={myLocked}
                            onClick={() => submitBidSelection(draftBox, draftBid, true)}
                            className={`h-9 px-4 rounded-lg font-extrabold text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                              myLocked
                                ? 'bg-emerald-500/25 border border-emerald-400/40 text-emerald-200'
                                : 'bg-amber-400 hover:bg-amber-300 text-zinc-950 shadow-md shadow-amber-500/20'
                            }`}
                          >
                            <span>{myLocked ? '🔒 입찰 완료! 대기 중' : '🔒 비밀 입찰 확정 (Enter)'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-white/8 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-zinc-400 mr-1">🎭 심리전 블러핑:</span>
                        {AUCTION_BLUFF_PRESETS.map((txt) => (
                          <button
                            key={txt}
                            type="button"
                            onClick={() => {
                              soundFX.playPop();
                              onActionRef.current('send_bluff', { text: txt });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white/6 hover:bg-amber-400/20 border border-white/10 hover:border-amber-400/40 text-[11px] text-zinc-200 cursor-pointer transition-colors"
                          >
                            {txt}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-2 text-xs text-zinc-400">
                      💀 탈락하여 경매 관전 중입니다.
                    </div>
                  )}
                </div>
              )}

              {/* BETRAYAL CONTROLS & REVEALED BIDS */}
              {g.phase === 'BETRAYAL' && (
                <div className="rounded-2xl bg-[#271b2d] border border-fuchsia-400/40 p-4 space-y-3 shadow-xl">
                  {g.revealedBids && (
                    <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                      {g.players
                        .filter((p) => p.alive && g.revealedBids?.[p.id])
                        .map((p) => {
                          const rb = g.revealedBids![p.id];
                          return (
                            <span
                              key={p.id}
                              className="px-2.5 py-1 rounded-lg bg-black/35 border border-white/10 text-zinc-200"
                            >
                              {p.nickname}:{' '}
                              <strong className="text-amber-300">
                                {rb.boxIndex + 1}번 ({rb.amount}G)
                              </strong>
                            </span>
                          );
                        })}
                    </div>
                  )}

                  {canBetray ? (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      <div>
                        <div className="text-sm font-extrabold text-fuchsia-200 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-fuchsia-300" />
                          <span>🃏 암시장 배신권 발동 가능!</span>
                        </div>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          전투 시작 전, 1등의 낙찰 상자를 훔치거나 라이벌의 낙찰 비용을 2배로 만드세요!
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playAlert();
                            onActionRef.current('use_betrayal', { mode: 'swap' });
                          }}
                          className="h-10 px-4 rounded-xl bg-fuchsia-500 hover:bg-fuchsia-400 text-zinc-950 font-extrabold text-xs cursor-pointer shadow-lg shadow-fuchsia-500/20"
                        >
                          🔄 1등 상자 강탈 (B)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playAlert();
                            onActionRef.current('use_betrayal', { mode: 'double_cost' });
                          }}
                          className="h-10 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 text-zinc-950 font-extrabold text-xs cursor-pointer shadow-lg shadow-rose-500/20"
                        >
                          💸 입찰가 2배 폭탄
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-1 text-xs font-bold text-fuchsia-200">
                      {g.betrayalCardUsedBy[myId]
                        ? '🃏 배신권 발동 완료! 곧 투기장 난투가 시작됩니다!'
                        : g.betrayalEligibleIds.length > 0
                        ? `🃏 ${g.betrayalEligibleIds
                            .map((id) => g.players.find((p) => p.id === id)?.nickname ?? '플레이어')
                            .join(', ')}님이 암시장 배신권을 고민 중입니다...`
                        : '⚔️ 곧 투기장 난투가 시작됩니다!'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PHASE 4: DETERMINISTIC 60FPS BATTLE CANVAS + SPACE ULTIMATE BAR */}
          {g.phase === 'BATTLE' && (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2.5">
              <div className="relative w-full max-w-[960px] aspect-[960/540] rounded-2xl overflow-hidden border border-white/12 shadow-2xl bg-[#0f1016]">
                <canvas
                  ref={canvasRef}
                  className="w-full h-full block select-none [image-rendering:pixelated]"
                />
              </div>

              <div className="w-full max-w-[960px] flex flex-wrap items-center justify-between gap-3">
                {me?.alive && myMeta ? (
                  <button
                    type="button"
                    disabled={!myUltReady}
                    onClick={triggerMyUltimate}
                    className={`h-10 px-4 rounded-xl font-extrabold text-xs flex items-center gap-2 transition-all cursor-pointer ${
                      myUltReady
                        ? 'bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-zinc-950 shadow-lg shadow-amber-500/25'
                        : 'bg-white/6 border border-white/10 text-zinc-400 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="w-4 h-4" />
                    {myUltReady ? (
                      <span>
                        ⚡ 필살기 발동: [{myMeta.ultName}] (Space)
                      </span>
                    ) : myUltAlreadyThisBattle ? (
                      <span>✓ 이번 라운드 필살기 발동 완료 (쿨타임 2턴)</span>
                    ) : (
                      <span>⏳ 필살기 재충전 중 (쿨타임: {me.ultimateCooldown}턴)</span>
                    )}
                  </button>
                ) : (
                  <span className="text-xs text-zinc-500">관전 중...</span>
                )}

                <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1 text-amber-300 font-semibold">
                    <Swords className="w-3.5 h-3.5" />
                    1등: 0피해 +40G
                  </span>
                  {aliveCount <= 2 ? (
                    <span className="text-rose-300">· 2등: -20 HP + 배신권</span>
                  ) : aliveCount === 3 ? (
                    <>
                      <span>· 2등: -12 HP</span>
                      <span className="text-rose-300">· 3등: -24 HP + 배신권</span>
                    </>
                  ) : (
                    <>
                      <span>· 2등: -10 HP</span>
                      <span>· 3등: -20 HP</span>
                      <span className="text-rose-300">· 4등: -30 HP + 배신권</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PHASE 5: FINAL CHAMPION PODIUM */}
          {g.phase === 'RESULT' && (
            <div className="flex-1 flex flex-col items-center justify-center max-w-2xl w-full mx-auto space-y-4">
              <div className="w-full rounded-2xl bg-[#202330] border border-amber-400/50 p-6 text-center shadow-2xl space-y-4">
                <div className="flex justify-center">
                  <div className="w-24 h-24 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center overflow-hidden">
                    {champion?.monsterId && getMonsterIconUrl(champion.monsterId, 'attack') ? (
                      <img
                        src={getMonsterIconUrl(champion.monsterId, 'attack')}
                        alt={champion.nickname}
                        className="w-20 h-20 object-contain [image-rendering:pixelated]"
                      />
                    ) : (
                      <span className="text-4xl">🏆</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-extrabold text-amber-300 uppercase tracking-wider">
                    BETRAYAL AUCTION CHAMPION
                  </div>
                  <h2 className="text-2xl font-black text-zinc-100 mt-1">
                    🏆 {champion?.nickname ?? '우승자'} 최종 우승!
                  </h2>
                  {g.winReason && (
                    <p className="text-xs text-zinc-300 mt-1">{g.winReason}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                  {[...g.players]
                    .sort((a, b) => b.hp - a.hp || b.gold - a.gold)
                    .map((p, rank) => (
                      <div
                        key={p.id}
                        className="rounded-xl bg-black/30 border border-white/10 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-black text-amber-300 w-5">
                            #{rank + 1}
                          </span>
                          <span className="text-xs font-bold text-zinc-100 truncate">
                            {p.nickname}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-tabular text-zinc-300 shrink-0">
                          {p.hp}HP · <span className="text-amber-300">{p.gold}G</span>
                        </div>
                      </div>
                    ))}
                </div>

                <div className="flex items-center justify-center gap-2 pt-2">
                  {isHost ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRematchRef.current()}
                        className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-sm flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>다시하기</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEndGameRef.current()}
                        className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/16 text-zinc-200 font-semibold text-sm cursor-pointer"
                      >
                        대기실로
                      </button>
                    </>
                  ) : (
                    <div className="text-xs text-zinc-400">
                      방장이 다시하기 또는 대기실 이동을 선택할 수 있습니다.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <AuctionCodexModal open={codexOpen} onClose={() => setCodexOpen(false)} />
      </div>
    );
  },
  () => true
);

AuctionGame.displayName = 'AuctionGame';

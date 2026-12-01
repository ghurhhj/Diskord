import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  FarmAnimalPenState,
  FarmCargoItem,
  FarmCarryingItem,
  FarmCropType,
  FarmDishType,
  FarmPlotState,
  FarmProductType,
  FarmState,
  FarmWeatherEvent,
  Player,
  RoomClientState,
} from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

interface FarmGameProps {
  latestRoomRef: React.MutableRefObject<RoomClientState | null>;
  myId: string;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<RoomClientState | void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

const WORLD_W = 960;
const WORLD_H = 540;
const CAT_SIZE = 30;
const PLOT_SIZE = 66;

const CROP_META: Record<
  FarmCropType,
  {
    label: string;
    shortLabel: string;
    unlockLevel: number;
    growSec: number;
    sellGold: number;
    x: number;
    y: number;
    color: string;
    accent: string;
  }
> = {
  wheat: {
    label: '밀',
    shortLabel: '밀',
    unlockLevel: 1,
    growSec: 5,
    sellGold: 12,
    x: 68,
    y: 74,
    color: '#eab308',
    accent: '#fef08a',
  },
  carrot: {
    label: '당근',
    shortLabel: '당근',
    unlockLevel: 2,
    growSec: 6,
    sellGold: 22,
    x: 142,
    y: 74,
    color: '#f97316',
    accent: '#4ade80',
  },
  strawberry: {
    label: '딸기',
    shortLabel: '딸기',
    unlockLevel: 3,
    growSec: 7,
    sellGold: 36,
    x: 216,
    y: 74,
    color: '#f43f5e',
    accent: '#fecdd3',
  },
  corn: {
    label: '옥수수',
    shortLabel: '옥수수',
    unlockLevel: 4,
    growSec: 9,
    sellGold: 56,
    x: 290,
    y: 74,
    color: '#facc15',
    accent: '#4ade80',
  },
  watermelon: {
    label: '수박',
    shortLabel: '수박',
    unlockLevel: 5,
    growSec: 11,
    sellGold: 85,
    x: 364,
    y: 74,
    color: '#16a34a',
    accent: '#ef4444',
  },
  pumpkin: {
    label: '황금 호박',
    shortLabel: '호박',
    unlockLevel: 6,
    growSec: 13,
    sellGold: 135,
    x: 438,
    y: 74,
    color: '#ea580c',
    accent: '#fde047',
  },
};

const PRODUCT_META: Record<FarmProductType, { label: string; sellGold: number; color: string }> = {
  egg: { label: '달걀', sellGold: 45, color: '#fef3c7' },
  milk: { label: '우유', sellGold: 75, color: '#f8fafc' },
};

const DISH_META: Record<FarmDishType, { label: string; sellGold: number; color: string; accent: string }> = {
  bread: { label: '빵', sellGold: 170, color: '#d97706', accent: '#fde68a' },
  soup: { label: '당근수프', sellGold: 290, color: '#fb923c', accent: '#fef3c7' },
  cake: { label: '딸기케이크', sellGold: 555, color: '#fda4af', accent: '#f43f5e' },
  juice: { label: '과일콘주스', sellGold: 495, color: '#fde047', accent: '#22c55e' },
  pie: { label: '호박파이', sellGold: 1080, color: '#f59e0b', accent: '#fffbeb' },
};

const WELL_POS = { x: 526, y: 74 };
const COOP_POS = { x: 614, y: 74 };
const BARN_POS = { x: 702, y: 74 };
const KITCHEN_POS = { x: 794, y: 74 };
const BIN_POS = { x: 888, y: 74 };

const PLOT_COSTS = [0, 60, 180];
const SEED_COSTS = [0, 40, 95, 175, 290, 450];
const SPRINKLER_COSTS = [100, 240, 450];
const CART_COSTS = [70, 200];
const BOOT_COSTS = [45, 120, 260];
const COOP_COST = 80;
const BARN_COST = 180;

const MILESTONES = [
  { level: 1, title: 'Lv.1 첫 수확 (5)' },
  { level: 2, title: 'Lv.2 당근 (12)' },
  { level: 3, title: 'Lv.3 바구니 (22)' },
  { level: 4, title: 'Lv.4 닭장 (34)' },
  { level: 5, title: 'Lv.5 제과 (48)' },
  { level: 6, title: 'Lv.6 16칸+물 (65)' },
  { level: 7, title: 'Lv.7 외양간 (85)' },
  { level: 8, title: 'Lv.8 수박 (110)' },
  { level: 9, title: 'Lv.9 24칸 (140)' },
  { level: 10, title: 'Lv.10 대농장 (180)' },
];

const RECIPES_HINT = [
  '밀+달걀=빵(170G)',
  '당근+우유=수프(290G)',
  '딸기+우유=케이크(555G)',
  '옥수수+수박=주스(495G)',
  '호박=파이(1080G)',
];

const CAT_PALETTE = [
  '#fb923c',
  '#38bdf8',
  '#f472b6',
  '#a3e635',
  '#facc15',
  '#c084fc',
  '#f87171',
  '#60a5fa',
];

const FALLBACK_FARM: FarmState = {
  type: 'farm',
  gold: 0,
  totalHarvested: 0,
  totalCrafted: 0,
  milestoneLevel: 0,
  plotLevel: 1,
  seedLevel: 1,
  sprinklerLevel: 0,
  cartLevel: 0,
  bootLevel: 0,
  coop: { unlocked: false, progress: 0, ready: false, fedBoostUntil: 0 },
  barn: { unlocked: false, progress: 0, ready: false, fedBoostUntil: 0 },
  kitchenSlots: [],
  activeEvent: null,
  nextEventAt: 0,
  lastSprinklerAt: 0,
  players: {},
  plots: [],
  tickSeq: 0,
};

interface RemoteFarmCat {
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
  color: string;
  carrying: FarmCarryingItem;
  walkPhase: number;
}

interface FarmSim {
  myCat: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    facing: 1 | -1;
    walkPhase: number;
    carrying: FarmCarryingItem;
  };
  remoteCats: Record<string, RemoteFarmCat>;
  plots: FarmPlotState[];
  gold: number;
  totalHarvested: number;
  totalCrafted: number;
  milestoneLevel: number;
  plotLevel: number;
  seedLevel: number;
  sprinklerLevel: number;
  cartLevel: number;
  bootLevel: number;
  coop: FarmAnimalPenState;
  barn: FarmAnimalPenState;
  kitchenSlots: FarmCargoItem[];
  activeEvent: FarmWeatherEvent | null;
  elapsed: number;
}

function getCargoLabel(c: FarmCargoItem): string {
  let name = '';
  if (c.category === 'crop') {
    name = CROP_META[c.item as FarmCropType]?.label ?? '작물';
  } else if (c.category === 'product') {
    name = PRODUCT_META[c.item as FarmProductType]?.label ?? '축산';
  } else {
    name = DISH_META[c.item as FarmDishType]?.label ?? '요리';
  }
  return c.golden ? `✨황금 ${name}` : name;
}

function getCargoColors(c: FarmCargoItem): { main: string; accent: string } {
  if (c.category === 'crop') {
    const m = CROP_META[c.item as FarmCropType] ?? CROP_META.wheat;
    return { main: m.color, accent: m.accent };
  }
  if (c.category === 'product') {
    const m = PRODUCT_META[c.item as FarmProductType] ?? PRODUCT_META.egg;
    return { main: m.color, accent: '#fde047' };
  }
  const m = DISH_META[c.item as FarmDishType] ?? DISH_META.bread;
  return { main: m.color, accent: m.accent };
}

function describeCarrying(item: FarmCarryingItem, cartLevel: number): string {
  const cap = Math.min(3, 1 + cartLevel);
  if (!item) return `빈손 (바구니 최대 ${cap}칸)`;
  if (item.kind === 'seed') return `${CROP_META[item.crop].label} 씨앗 (${item.count}개)`;
  if (item.kind === 'water') return `물뿌리개 (${item.charges}회)`;
  const names = item.items.map(getCargoLabel).join(', ');
  return `${names} (${item.items.length}/${cap})`;
}

function getFarmStateVersion(g: FarmState): number {
  return typeof g.stateVersion === 'number' && Number.isFinite(g.stateVersion)
    ? g.stateVersion
    : g.tickSeq + 1;
}

function addLocalCargoToBasket(sim: FarmSim, cargo: FarmCargoItem): boolean {
  const cap = Math.min(3, 1 + sim.cartLevel);
  const cur = sim.myCat.carrying;
  if (!cur) {
    sim.myCat.carrying = { kind: 'basket', items: [cargo] };
    return true;
  }
  if (cur.kind === 'basket' && cur.items.length < cap) {
    sim.myCat.carrying = { kind: 'basket', items: [...cur.items, cargo] };
    return true;
  }
  return false;
}

function applyOptimisticFarmInteract(sim: FarmSim): boolean {
  const cx = sim.myCat.x + CAT_SIZE / 2;
  const cy = sim.myCat.y + CAT_SIZE / 2;
  const INTERACT_RADIUS = 68;

  type Candidate =
    | { kind: 'bin'; dist: number }
    | { kind: 'kitchen'; dist: number }
    | { kind: 'coop'; dist: number }
    | { kind: 'barn'; dist: number }
    | { kind: 'well'; dist: number }
    | { kind: 'seed'; cropKey: FarmCropType; unlockLevel: number; dist: number }
    | { kind: 'plot'; plot: FarmPlotState; dist: number };

  const candidates: Candidate[] = [];

  const dBin = Math.hypot(cx - BIN_POS.x, cy - BIN_POS.y);
  if (dBin <= INTERACT_RADIUS) candidates.push({ kind: 'bin', dist: dBin });

  const dKitchen = Math.hypot(cx - KITCHEN_POS.x, cy - KITCHEN_POS.y);
  if (dKitchen <= INTERACT_RADIUS) candidates.push({ kind: 'kitchen', dist: dKitchen });

  const dCoop = Math.hypot(cx - COOP_POS.x, cy - COOP_POS.y);
  if (dCoop <= INTERACT_RADIUS) candidates.push({ kind: 'coop', dist: dCoop });

  const dBarn = Math.hypot(cx - BARN_POS.x, cy - BARN_POS.y);
  if (dBarn <= INTERACT_RADIUS) candidates.push({ kind: 'barn', dist: dBarn });

  const dWell = Math.hypot(cx - WELL_POS.x, cy - WELL_POS.y);
  if (dWell <= INTERACT_RADIUS) candidates.push({ kind: 'well', dist: dWell });

  for (const [cropKey, meta] of Object.entries(CROP_META) as Array<
    [FarmCropType, (typeof CROP_META)[FarmCropType]]
  >) {
    const dSeed = Math.hypot(cx - meta.x, cy - meta.y);
    if (dSeed <= INTERACT_RADIUS) {
      candidates.push({ kind: 'seed', cropKey, unlockLevel: meta.unlockLevel, dist: dSeed });
    }
  }

  for (const plot of sim.plots) {
    if (!plot.unlocked) continue;
    const pcx = plot.x + PLOT_SIZE / 2;
    const pcy = plot.y + PLOT_SIZE / 2;
    const dPlot = Math.hypot(cx - pcx, cy - pcy);
    if (dPlot <= INTERACT_RADIUS) {
      candidates.push({ kind: 'plot', plot, dist: dPlot });
    }
  }

  if (candidates.length === 0) return false;
  candidates.sort((a, b) => a.dist - b.dist);
  const target = candidates[0];
  const carrying = sim.myCat.carrying;

  if (target.kind === 'bin') {
    if (carrying?.kind === 'basket' && carrying.items.length > 0) {
      sim.myCat.carrying = null;
      return true;
    }
    return false;
  }

  if (target.kind === 'kitchen') {
    if (!carrying && sim.kitchenSlots.length > 0) {
      const taken = sim.kitchenSlots.pop()!;
      addLocalCargoToBasket(sim, taken);
      return true;
    }
    if (carrying?.kind === 'basket' && carrying.items.length > 0) {
      const rawIdx = carrying.items.findIndex((it) => it.category !== 'dish');
      if (rawIdx !== -1 && sim.kitchenSlots.length < 4) {
        const nextItems = [...carrying.items];
        const [moved] = nextItems.splice(rawIdx, 1);
        sim.kitchenSlots.push(moved);
        sim.myCat.carrying = nextItems.length > 0 ? { kind: 'basket', items: nextItems } : null;
        return true;
      }
    }
    return false;
  }

  if (target.kind === 'coop') {
    if (!sim.coop.unlocked) return false;
    if (sim.coop.ready) {
      if (addLocalCargoToBasket(sim, { category: 'product', item: 'egg', golden: false })) {
        sim.coop.ready = false;
        sim.coop.progress = 0;
        return true;
      }
      return false;
    }
    if (carrying?.kind === 'basket') {
      const cropIdx = carrying.items.findIndex((it) => it.category === 'crop');
      if (cropIdx !== -1) {
        const nextItems = [...carrying.items];
        nextItems.splice(cropIdx, 1);
        sim.myCat.carrying = nextItems.length > 0 ? { kind: 'basket', items: nextItems } : null;
        sim.coop.progress = Math.min(1, sim.coop.progress + 0.45);
        if (sim.coop.progress >= 1) sim.coop.ready = true;
        return true;
      }
    } else if (carrying?.kind === 'seed' && carrying.count > 0) {
      const nextCount = carrying.count - 1;
      sim.myCat.carrying = nextCount > 0 ? { ...carrying, count: nextCount } : null;
      sim.coop.progress = Math.min(1, sim.coop.progress + 0.3);
      if (sim.coop.progress >= 1) sim.coop.ready = true;
      return true;
    }
    return false;
  }

  if (target.kind === 'barn') {
    if (!sim.barn.unlocked) return false;
    if (sim.barn.ready) {
      if (addLocalCargoToBasket(sim, { category: 'product', item: 'milk', golden: false })) {
        sim.barn.ready = false;
        sim.barn.progress = 0;
        return true;
      }
      return false;
    }
    if (carrying?.kind === 'basket') {
      const cropIdx = carrying.items.findIndex((it) => it.category === 'crop');
      if (cropIdx !== -1) {
        const nextItems = [...carrying.items];
        nextItems.splice(cropIdx, 1);
        sim.myCat.carrying = nextItems.length > 0 ? { kind: 'basket', items: nextItems } : null;
        sim.barn.progress = Math.min(1, sim.barn.progress + 0.45);
        if (sim.barn.progress >= 1) sim.barn.ready = true;
        return true;
      }
    } else if (carrying?.kind === 'seed' && carrying.count > 0) {
      const nextCount = carrying.count - 1;
      sim.myCat.carrying = nextCount > 0 ? { ...carrying, count: nextCount } : null;
      sim.barn.progress = Math.min(1, sim.barn.progress + 0.3);
      if (sim.barn.progress >= 1) sim.barn.ready = true;
      return true;
    }
    return false;
  }

  if (target.kind === 'well') {
    if (carrying?.kind !== 'basket') {
      sim.myCat.carrying = { kind: 'water', charges: 5 };
      return true;
    }
    return false;
  }

  if (target.kind === 'seed') {
    if (sim.seedLevel < target.unlockLevel) return false;
    if (carrying?.kind !== 'basket') {
      sim.myCat.carrying = { kind: 'seed', crop: target.cropKey, count: 4 };
      return true;
    }
    return false;
  }

  const plot = target.plot;
  if (plot.crop && plot.ready) {
    if (
      addLocalCargoToBasket(sim, {
        category: 'crop',
        item: plot.crop,
        golden: Boolean(plot.golden),
      })
    ) {
      plot.crop = null;
      plot.progress = 0;
      plot.watered = false;
      plot.ready = false;
      plot.golden = false;
      return true;
    }
    return false;
  }

  if (!plot.crop && carrying?.kind === 'seed' && carrying.count > 0) {
    plot.crop = carrying.crop;
    plot.progress = 0;
    plot.watered = sim.activeEvent?.kind === 'rain';
    plot.ready = false;
    plot.golden = false;
    const nextCount = carrying.count - 1;
    sim.myCat.carrying = nextCount > 0 ? { ...carrying, count: nextCount } : null;
    return true;
  }

  if (plot.crop && !plot.ready && !plot.watered && carrying?.kind === 'water' && carrying.charges > 0) {
    plot.watered = true;
    const nextCharges = carrying.charges - 1;
    sim.myCat.carrying = nextCharges > 0 ? { kind: 'water', charges: nextCharges } : null;
    return true;
  }

  return false;
}

export const FarmGame: React.FC<FarmGameProps> = React.memo(
  ({ latestRoomRef, myId, onAction, onRematch, onEndGame }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const keysRef = useRef({
      up: false,
      down: false,
      left: false,
      right: false,
    });

    const initialRoom = latestRoomRef.current;
    const initialGame =
      initialRoom?.activeGame?.type === 'farm' ? initialRoom.activeGame : FALLBACK_FARM;

    const serverGameRef = useRef<FarmState>(initialGame);
    const playersRef = useRef<Player[]>(initialRoom?.players ?? []);
    const myIdRef = useRef(myId);
    const isHostRef = useRef(initialRoom?.hostId === myId);
    const onActionRef = useRef(onAction);

    myIdRef.current = myId;
    onActionRef.current = onAction;

    const myInitial = initialGame.players[myId];
    const simRef = useRef<FarmSim>({
      myCat: {
        x: myInitial?.x ?? 240,
        y: myInitial?.y ?? 472,
        vx: 0,
        vy: 0,
        facing: myInitial?.facing ?? 1,
        walkPhase: 0,
        carrying: myInitial?.carrying ?? null,
      },
      remoteCats: {},
      plots: initialGame.plots.map((p) => ({ ...p })),
      gold: initialGame.gold,
      totalHarvested: initialGame.totalHarvested,
      totalCrafted: initialGame.totalCrafted ?? 0,
      milestoneLevel: initialGame.milestoneLevel,
      plotLevel: initialGame.plotLevel,
      seedLevel: initialGame.seedLevel,
      sprinklerLevel: initialGame.sprinklerLevel,
      cartLevel: initialGame.cartLevel ?? 0,
      bootLevel: initialGame.bootLevel,
      coop: { ...initialGame.coop },
      barn: { ...initialGame.barn },
      kitchenSlots: [...(initialGame.kitchenSlots ?? [])],
      activeEvent: initialGame.activeEvent ? { ...initialGame.activeEvent } : null,
      elapsed: 0,
    });

    const lastSeenTickRef = useRef<number>(initialGame.tickSeq);
    const lastSentPosRef = useRef<{ x: number; y: number }>({
      x: simRef.current.myCat.x,
      y: simRef.current.myCat.y,
    });
    const lastSentStoppedRef = useRef<boolean>(true);
    const lastSyncSentAtRef = useRef(0);
    const syncInFlightRef = useRef(false);
    const interactInFlightRef = useRef(0);
    const localActionHoldUntilRef = useRef(0);
    const minExpectedVerRef = useRef(getFarmStateVersion(initialGame));
    const prevGoldRef = useRef(initialGame.gold);
    const prevMilestoneRef = useRef(initialGame.milestoneLevel);

    const [hud, setHud] = useState(() => ({
      gold: initialGame.gold,
      totalHarvested: initialGame.totalHarvested,
      totalCrafted: initialGame.totalCrafted ?? 0,
      milestoneLevel: initialGame.milestoneLevel,
      plotLevel: initialGame.plotLevel,
      seedLevel: initialGame.seedLevel,
      sprinklerLevel: initialGame.sprinklerLevel,
      cartLevel: initialGame.cartLevel ?? 0,
      bootLevel: initialGame.bootLevel,
      coopUnlocked: Boolean(initialGame.coop?.unlocked),
      barnUnlocked: Boolean(initialGame.barn?.unlocked),
      activeEventLabel: initialGame.activeEvent?.label ?? '',
      activeEventKind: initialGame.activeEvent?.kind ?? '',
      activeEventSec: initialGame.activeEvent
        ? Math.max(0, Math.ceil((initialGame.activeEvent.endsAt - Date.now()) / 1000))
        : 0,
      kitchenCount: initialGame.kitchenSlots?.length ?? 0,
      kitchenText:
        (initialGame.kitchenSlots?.length ?? 0) > 0
          ? initialGame.kitchenSlots.map(getCargoLabel).join(' + ')
          : '비어 있음',
      carryingText: describeCarrying(myInitial?.carrying ?? null, initialGame.cartLevel ?? 0),
      isHost: initialRoom?.hostId === myId,
    }));

    const triggerInteract = useCallback(() => {
      const sim = simRef.current;
      const cat = sim.myCat;
      const didMutate = applyOptimisticFarmInteract(sim);
      soundFX.playPop();
      interactInFlightRef.current += 1;
      localActionHoldUntilRef.current = performance.now() + 1400;
      if (didMutate) {
        const nextVer = Math.max(minExpectedVerRef.current, getFarmStateVersion(serverGameRef.current)) + 1;
        minExpectedVerRef.current = nextVer;
        serverGameRef.current = {
          ...serverGameRef.current,
          stateVersion: nextVer,
        };
      }
      onActionRef
        .current('interact', {
          x: Math.round(cat.x * 10) / 10,
          y: Math.round(cat.y * 10) / 10,
          facing: cat.facing,
        })
        .then((updatedRoom) => {
          if (updatedRoom && updatedRoom.activeGame?.type === 'farm') {
            const g = updatedRoom.activeGame;
            const gVer = getFarmStateVersion(g);
            if (gVer >= minExpectedVerRef.current) {
              minExpectedVerRef.current = gVer;
              serverGameRef.current = g;
              lastSeenTickRef.current = g.tickSeq;
            }
            if (interactInFlightRef.current <= 1) {
              const me = g.players[myIdRef.current];
              if (me) {
                simRef.current.myCat.carrying = me.carrying;
              }
              simRef.current.kitchenSlots = [...(g.kitchenSlots ?? [])];
              simRef.current.plots = g.plots.map((p) => ({ ...p }));
              simRef.current.coop = g.coop ? { ...g.coop } : simRef.current.coop;
              simRef.current.barn = g.barn ? { ...g.barn } : simRef.current.barn;
              simRef.current.gold = g.gold;
              localActionHoldUntilRef.current = 0;
            }
          }
        })
        .catch(() => {
          localActionHoldUntilRef.current = 0;
        })
        .finally(() => {
          interactInFlightRef.current = Math.max(0, interactInFlightRef.current - 1);
        });
    }, []);

    const handleKitchenTakeBack = useCallback(() => {
      soundFX.playPop();
      interactInFlightRef.current += 1;
      localActionHoldUntilRef.current = performance.now() + 1400;
      const nextVer = Math.max(minExpectedVerRef.current, getFarmStateVersion(serverGameRef.current)) + 1;
      minExpectedVerRef.current = nextVer;
      onActionRef
        .current('kitchenTakeBack')
        .then((updatedRoom) => {
          if (updatedRoom && updatedRoom.activeGame?.type === 'farm') {
            const g = updatedRoom.activeGame;
            minExpectedVerRef.current = Math.max(minExpectedVerRef.current, getFarmStateVersion(g));
            serverGameRef.current = g;
            lastSeenTickRef.current = g.tickSeq;
            const me = g.players[myIdRef.current];
            if (me) {
              simRef.current.myCat.carrying = me.carrying;
            }
            simRef.current.kitchenSlots = [...(g.kitchenSlots ?? [])];
            localActionHoldUntilRef.current = 0;
          }
        })
        .catch(() => {
          localActionHoldUntilRef.current = 0;
        })
        .finally(() => {
          interactInFlightRef.current = Math.max(0, interactInFlightRef.current - 1);
        });
    }, []);

    const triggerDrop = useCallback(() => {
      if (!simRef.current.myCat.carrying) return;
      soundFX.playTick();
      simRef.current.myCat.carrying = null;
      interactInFlightRef.current += 1;
      localActionHoldUntilRef.current = performance.now() + 1400;
      const nextVer = Math.max(minExpectedVerRef.current, getFarmStateVersion(serverGameRef.current)) + 1;
      minExpectedVerRef.current = nextVer;
      onActionRef
        .current('drop')
        .then((updatedRoom) => {
          if (updatedRoom && updatedRoom.activeGame?.type === 'farm') {
            const g = updatedRoom.activeGame;
            minExpectedVerRef.current = Math.max(minExpectedVerRef.current, getFarmStateVersion(g));
            serverGameRef.current = g;
            lastSeenTickRef.current = g.tickSeq;
            const me = g.players[myIdRef.current];
            if (me) {
              simRef.current.myCat.carrying = me.carrying;
            }
            localActionHoldUntilRef.current = 0;
          }
        })
        .catch(() => {
          localActionHoldUntilRef.current = 0;
        })
        .finally(() => {
          interactInFlightRef.current = Math.max(0, interactInFlightRef.current - 1);
        });
    }, []);

    const handleUpgrade = useCallback(
      (upgrade: 'plot' | 'seed' | 'coop' | 'barn' | 'sprinkler' | 'cart' | 'boot') => {
        soundFX.playTick();
        onActionRef.current('upgrade', { upgrade }).catch(() => {});
      },
      []
    );

    const handleResetFarm = useCallback(() => {
      if (!isHostRef.current) return;
      soundFX.playTick();
      onRematch().catch(() => {});
    }, [onRematch]);

    // Keyboard listeners
    useEffect(() => {
      const isTyping = (el: EventTarget | null) => {
        if (!el || !(el instanceof HTMLElement)) return false;
        const tag = el.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (isTyping(e.target)) return;
        if (e.code === 'KeyW' || e.code === 'ArrowUp') {
          e.preventDefault();
          keysRef.current.up = true;
        } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
          e.preventDefault();
          keysRef.current.down = true;
        } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          e.preventDefault();
          keysRef.current.left = true;
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          e.preventDefault();
          keysRef.current.right = true;
        } else if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) {
          e.preventDefault();
          triggerInteract();
        } else if (e.code === 'KeyQ' && !e.repeat) {
          e.preventDefault();
          triggerDrop();
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'KeyW' || e.code === 'ArrowUp') keysRef.current.up = false;
        else if (e.code === 'KeyS' || e.code === 'ArrowDown') keysRef.current.down = false;
        else if (e.code === 'KeyA' || e.code === 'ArrowLeft') keysRef.current.left = false;
        else if (e.code === 'KeyD' || e.code === 'ArrowRight') keysRef.current.right = false;
      };

      const onBlur = () => {
        keysRef.current = { up: false, down: false, left: false, right: false };
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
      };
    }, [triggerInteract, triggerDrop]);

    // 4Hz (250ms) HUD Sync — reads latestRoomRef directly
    useEffect(() => {
      const timer = setInterval(() => {
        const room = latestRoomRef.current;
        if (!room || room.activeGame?.type !== 'farm') return;
        const g = room.activeGame;
        const nextIsHost = room.hostId === myIdRef.current;
        isHostRef.current = nextIsHost;
        const cartLevel = g.cartLevel ?? 0;
        const carryingText = describeCarrying(simRef.current.myCat.carrying, cartLevel);
        const nowMs = Date.now();
        const activeEventLabel = g.activeEvent?.label ?? '';
        const activeEventKind = g.activeEvent?.kind ?? '';
        const activeEventSec = g.activeEvent
          ? Math.max(0, Math.ceil((g.activeEvent.endsAt - nowMs) / 1000))
          : 0;
        const coopUnlocked = Boolean(g.coop?.unlocked);
        const barnUnlocked = Boolean(g.barn?.unlocked);
        const totalCrafted = g.totalCrafted ?? 0;
        const slots = g.kitchenSlots ?? [];
        const kitchenCount = slots.length;
        const kitchenText = kitchenCount > 0 ? slots.map(getCargoLabel).join(' + ') : '비어 있음';

        setHud((prev) => {
          if (
            prev.gold === g.gold &&
            prev.totalHarvested === g.totalHarvested &&
            prev.totalCrafted === totalCrafted &&
            prev.milestoneLevel === g.milestoneLevel &&
            prev.plotLevel === g.plotLevel &&
            prev.seedLevel === g.seedLevel &&
            prev.sprinklerLevel === g.sprinklerLevel &&
            prev.cartLevel === cartLevel &&
            prev.bootLevel === g.bootLevel &&
            prev.coopUnlocked === coopUnlocked &&
            prev.barnUnlocked === barnUnlocked &&
            prev.activeEventLabel === activeEventLabel &&
            prev.activeEventKind === activeEventKind &&
            prev.activeEventSec === activeEventSec &&
            prev.kitchenCount === kitchenCount &&
            prev.kitchenText === kitchenText &&
            prev.carryingText === carryingText &&
            prev.isHost === nextIsHost
          ) {
            return prev;
          }
          return {
            gold: g.gold,
            totalHarvested: g.totalHarvested,
            totalCrafted,
            milestoneLevel: g.milestoneLevel,
            plotLevel: g.plotLevel,
            seedLevel: g.seedLevel,
            sprinklerLevel: g.sprinklerLevel,
            cartLevel,
            bootLevel: g.bootLevel,
            coopUnlocked,
            barnUnlocked,
            activeEventLabel,
            activeEventKind,
            activeEventSec,
            kitchenCount,
            kitchenText,
            carryingText,
            isHost: nextIsHost,
          };
        });
      }, 250);
      return () => clearInterval(timer);
    }, []);

    // SINGLE-MOUNT 60fps Physics & Canvas Render Loop (STRICT EMPTY DEP ARRAY [])
    useEffect(() => {
      const canvas = canvasRef.current;
      if (canvas) {
        // Strictly 1x logical resolution set ONCE on mount
        canvas.width = WORLD_W;
        canvas.height = WORLD_H;
      }

      let rafId = 0;
      let lastTime = performance.now();

      const reconcileFromLatestRoom = () => {
        const room = latestRoomRef.current;
        if (!room || room.activeGame?.type !== 'farm') return;
        playersRef.current = room.players;
        isHostRef.current = room.hostId === myIdRef.current;

        const g = room.activeGame;
        const incomingVer = getFarmStateVersion(g);
        if (incomingVer < minExpectedVerRef.current) return;
        if (g.tickSeq === lastSeenTickRef.current && incomingVer <= getFarmStateVersion(serverGameRef.current)) {
          return;
        }
        lastSeenTickRef.current = g.tickSeq;
        serverGameRef.current = g;
        minExpectedVerRef.current = Math.max(minExpectedVerRef.current, incomingVer);

        if (g.gold > prevGoldRef.current) {
          soundFX.playPop();
        }
        if (g.milestoneLevel > prevMilestoneRef.current) {
          soundFX.playWin();
        }
        prevGoldRef.current = g.gold;
        prevMilestoneRef.current = g.milestoneLevel;

        const sim = simRef.current;
        sim.gold = g.gold;
        sim.totalHarvested = g.totalHarvested;
        sim.totalCrafted = g.totalCrafted ?? 0;
        sim.milestoneLevel = g.milestoneLevel;
        sim.plotLevel = g.plotLevel;
        sim.seedLevel = g.seedLevel;
        sim.sprinklerLevel = g.sprinklerLevel;
        sim.cartLevel = g.cartLevel ?? 0;
        sim.bootLevel = g.bootLevel;
        sim.activeEvent = g.activeEvent ? { ...g.activeEvent } : null;

        const holdActive =
          interactInFlightRef.current > 0 || performance.now() < localActionHoldUntilRef.current;
        if (!holdActive) {
          sim.coop = g.coop ? { ...g.coop } : { unlocked: false, progress: 0, ready: false, fedBoostUntil: 0 };
          sim.barn = g.barn ? { ...g.barn } : { unlocked: false, progress: 0, ready: false, fedBoostUntil: 0 };
          sim.kitchenSlots = [...(g.kitchenSlots ?? [])];
          sim.plots = g.plots.map((p) => ({ ...p }));

          const myServer = g.players[myIdRef.current];
          if (myServer) {
            sim.myCat.carrying = myServer.carrying;
          }
        }

        const syncPerfNow = performance.now();
        const nextRemoteIds = new Set<string>();
        for (const [pid, sp] of Object.entries(g.players)) {
          if (pid === myIdRef.current) continue;
          nextRemoteIds.add(pid);
          const existing = sim.remoteCats[pid];
          if (!existing) {
            sim.remoteCats[pid] = {
              x: sp.x,
              y: sp.y,
              prevX: sp.x,
              prevY: sp.y,
              targetX: sp.x,
              targetY: sp.y,
              vx: sp.vx ?? 0,
              vy: sp.vy ?? 0,
              lastSyncAt: syncPerfNow,
              facing: sp.facing,
              color: sp.color,
              carrying: sp.carrying,
              walkPhase: 0,
            };
          } else {
            if (
              existing.targetX !== sp.x ||
              existing.targetY !== sp.y ||
              existing.vx !== (sp.vx ?? 0) ||
              existing.vy !== (sp.vy ?? 0)
            ) {
              existing.targetX = sp.x;
              existing.targetY = sp.y;
              existing.vx = sp.vx ?? 0;
              existing.vy = sp.vy ?? 0;
              existing.lastSyncAt = syncPerfNow;
            }
            existing.facing = sp.facing;
            existing.color = sp.color;
            existing.carrying = sp.carrying;
          }
        }
        for (const pid of Object.keys(sim.remoteCats)) {
          if (!nextRemoteIds.has(pid)) delete sim.remoteCats[pid];
        }
      };

      const drawSparkleStar = (
        ctx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        r: number,
        color: string
      ) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r * 0.32, cy - r * 0.32);
        ctx.lineTo(cx + r, cy);
        ctx.lineTo(cx + r * 0.32, cy + r * 0.32);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r * 0.32, cy + r * 0.32);
        ctx.lineTo(cx - r, cy);
        ctx.lineTo(cx - r * 0.32, cy - r * 0.32);
        ctx.closePath();
        ctx.fill();
      };

      const drawCargoGlyph = (
        ctx: CanvasRenderingContext2D,
        cargo: FarmCargoItem,
        cx: number,
        cy: number
      ) => {
        const { main, accent } = getCargoColors(cargo);
        if (cargo.category === 'product') {
          if (cargo.item === 'egg') {
            ctx.fillStyle = main;
            ctx.beginPath();
            ctx.ellipse(cx, cy, 4.2, 5.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#d97706';
            ctx.lineWidth = 1;
            ctx.stroke();
          } else {
            // Milk bottle
            ctx.fillStyle = main;
            ctx.fillRect(cx - 3.5, cy - 3, 7, 8);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(cx - 3.5, cy, 7, 2.5);
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(cx - 2, cy - 5.5, 4, 2.5);
          }
        } else if (cargo.category === 'dish') {
          ctx.fillStyle = main;
          ctx.fillRect(cx - 5, cy - 4, 10, 8);
          ctx.fillStyle = accent;
          ctx.fillRect(cx - 3, cy - 2, 6, 3);
        } else {
          ctx.fillStyle = main;
          ctx.beginPath();
          ctx.arc(cx, cy + 0.5, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = accent;
          ctx.fillRect(cx - 1.5, cy - 6, 3, 3);
        }
        if (cargo.golden) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      };

      const drawHeldBadge = (
        ctx: CanvasRenderingContext2D,
        cx: number,
        topY: number,
        item: FarmCarryingItem
      ) => {
        if (!item) return;

        if (item.kind === 'seed') {
          ctx.fillStyle = '#1c1917';
          ctx.fillRect(cx - 13, topY - 22, 26, 18);
          ctx.strokeStyle = '#fafaf9';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - 13, topY - 22, 26, 18);

          const col = CROP_META[item.crop].color;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx - 4, topY - 13, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fafaf9';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${item.count}`, cx + 3, topY - 12);
          return;
        }

        if (item.kind === 'water') {
          ctx.fillStyle = '#1c1917';
          ctx.fillRect(cx - 13, topY - 22, 26, 18);
          ctx.strokeStyle = '#fafaf9';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - 13, topY - 22, 26, 18);

          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(cx - 4, topY - 18);
          ctx.lineTo(cx - 8, topY - 10);
          ctx.lineTo(cx, topY - 10);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#fafaf9';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${item.charges}`, cx + 3, topY - 12);
          return;
        }

        // Basket (1..3 items)
        const count = Math.max(1, item.items.length);
        const boxW = count * 15 + 6;
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(cx - boxW / 2, topY - 23, boxW, 19);
        ctx.strokeStyle = item.items.some((it) => it.golden) ? '#fde047' : '#fafaf9';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - boxW / 2, topY - 23, boxW, 19);

        const startX = cx - ((count - 1) * 14) / 2;
        item.items.forEach((cargo, idx) => {
          drawCargoGlyph(ctx, cargo, startX + idx * 14, topY - 13.5);
        });
      };

      const drawFarmerCat = (
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        color: string,
        facing: 1 | -1,
        nickname: string,
        isMe: boolean,
        walkPhase: number,
        carrying: FarmCarryingItem,
        blinkOpen: boolean
      ) => {
        const bob = Math.sin(walkPhase) * 1.6;
        const drawY = y + bob;

        // Ground shadow ellipse (fast fill, zero shadowBlur)
        ctx.fillStyle = 'rgba(28, 25, 23, 0.16)';
        ctx.beginPath();
        ctx.ellipse(x + CAT_SIZE / 2, y + CAT_SIZE + 1, 13, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pointed cat ears peeking beneath straw hat
        ctx.fillStyle = color;
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + 2, drawY + 2);
        ctx.lineTo(x + 6, drawY - 7);
        ctx.lineTo(x + 11, drawY + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x + CAT_SIZE - 11, drawY + 1);
        ctx.lineTo(x + CAT_SIZE - 6, drawY - 7);
        ctx.lineTo(x + CAT_SIZE - 2, drawY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Square pastel cat body
        ctx.fillStyle = color;
        ctx.fillRect(x, drawY, CAT_SIZE, CAT_SIZE);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, drawY, CAT_SIZE, CAT_SIZE);

        // Cute Straw Farmer Hat
        ctx.fillStyle = '#fde047';
        ctx.fillRect(x - 4, drawY - 3, CAT_SIZE + 8, 5);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 4, drawY - 3, CAT_SIZE + 8, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 4, drawY - 10, CAT_SIZE - 8, 7);
        ctx.strokeRect(x + 4, drawY - 10, CAT_SIZE - 8, 7);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(x + 4, drawY - 5, CAT_SIZE - 8, 2);

        // Blinking eyes
        const eyeOffsetX = facing === 1 ? 2.5 : -2.5;
        const leftEyeX = x + 9 + eyeOffsetX * 0.5;
        const rightEyeX = x + 20 + eyeOffsetX * 0.5;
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
          ctx.fillRect(leftEyeX - 2, eyeY - 2.5, 4, 4.5);
          ctx.fillRect(rightEyeX - 2, eyeY - 2.5, 4, 4.5);
        }

        // Little mouth
        ctx.fillStyle = '#1c1917';
        ctx.fillRect(x + CAT_SIZE / 2 - 1.5 + eyeOffsetX * 0.3, drawY + 19, 3, 2);

        // Held item badge + nickname
        const topBase = drawY - 12;
        if (carrying) {
          drawHeldBadge(ctx, x + CAT_SIZE / 2, topBase, carrying);
        }

        const labelY = carrying ? topBase - 30 : topBase - 9;
        const label = isMe ? `★ ${nickname}` : nickname;
        ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = isMe ? '#1c1917' : 'rgba(28, 25, 23, 0.78)';
        ctx.fillRect(x + CAT_SIZE / 2 - tw / 2 - 5, labelY - 7, tw + 10, 14);
        ctx.fillStyle = isMe ? '#fde047' : '#fafaf9';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + CAT_SIZE / 2, labelY);
      };

      const drawCropIcon = (
        ctx: CanvasRenderingContext2D,
        crop: FarmCropType,
        cx: number,
        cy: number,
        progress: number,
        ready: boolean,
        golden: boolean,
        elapsed: number
      ) => {
        if (progress < 0.34) {
          // Stage 1: Seed dots
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(cx - 7, cy + 8, 3, 0, Math.PI * 2);
          ctx.arc(cx + 6, cy + 5, 3, 0, Math.PI * 2);
          ctx.arc(cx, cy + 12, 3, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        if (progress < 0.68) {
          // Stage 2: Little green sprout
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(cx - 2, cy - 2, 4, 16);
          ctx.beginPath();
          ctx.ellipse(cx - 7, cy, 6, 3.5, -0.4, 0, Math.PI * 2);
          ctx.ellipse(cx + 7, cy, 6, 3.5, 0.4, 0, Math.PI * 2);
          ctx.fill();
          return;
        }
        if (!ready) {
          // Stage 3: Growing leafy plant
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(cx - 2.5, cy - 8, 5, 22);
          ctx.beginPath();
          ctx.ellipse(cx - 10, cy - 2, 8, 4.5, -0.45, 0, Math.PI * 2);
          ctx.ellipse(cx + 10, cy - 2, 8, 4.5, 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = CROP_META[crop].color;
          ctx.beginPath();
          ctx.arc(cx, cy - 9, 5, 0, Math.PI * 2);
          ctx.fill();
          return;
        }

        // Stage 4: Ready to harvest (gentle bounce + golden sparkle if mutant!)
        const bounce = Math.sin(elapsed * 5) * 2.5;
        const y = cy + bounce;

        if (golden) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
          ctx.beginPath();
          ctx.arc(cx, y, 18, 0, Math.PI * 2);
          ctx.fill();
        }

        if (crop === 'wheat') {
          ctx.fillStyle = golden ? '#facc15' : '#eab308';
          ctx.fillRect(cx - 10, y - 8, 4, 22);
          ctx.fillRect(cx - 2, y - 12, 4, 26);
          ctx.fillRect(cx + 6, y - 8, 4, 22);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(cx - 11, y - 13, 6, 8);
          ctx.fillRect(cx - 3, y - 17, 6, 10);
          ctx.fillRect(cx + 5, y - 13, 6, 8);
        } else if (crop === 'carrot') {
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(cx - 6, y - 15, 3, 8);
          ctx.fillRect(cx - 1, y - 17, 3, 10);
          ctx.fillRect(cx + 4, y - 15, 3, 8);
          ctx.fillStyle = golden ? '#fde047' : '#f97316';
          ctx.beginPath();
          ctx.moveTo(cx - 8, y - 7);
          ctx.lineTo(cx + 8, y - 7);
          ctx.lineTo(cx, y + 14);
          ctx.closePath();
          ctx.fill();
        } else if (crop === 'strawberry') {
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(cx - 8, y - 11, 16, 6);
          ctx.fillStyle = golden ? '#facc15' : '#f43f5e';
          ctx.beginPath();
          ctx.arc(cx, y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fecdd3';
          ctx.fillRect(cx - 4, y - 3, 2, 2);
          ctx.fillRect(cx + 3, y + 1, 2, 2);
          ctx.fillRect(cx - 1, y + 5, 2, 2);
        } else if (crop === 'corn') {
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.ellipse(cx - 7, y + 4, 6, 12, -0.3, 0, Math.PI * 2);
          ctx.ellipse(cx + 7, y + 4, 6, 12, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = golden ? '#fef08a' : '#facc15';
          ctx.beginPath();
          ctx.ellipse(cx, y - 3, 7, 13, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (crop === 'watermelon') {
          ctx.fillStyle = golden ? '#facc15' : '#16a34a';
          ctx.beginPath();
          ctx.arc(cx, y + 1, 12.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = golden ? '#ca8a04' : '#14532d';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, y + 1, 7, -1.1, 1.1);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, y + 1, 7, 2.0, 4.2);
          ctx.stroke();
        } else {
          // Golden pumpkin
          ctx.fillStyle = '#15803d';
          ctx.fillRect(cx - 2.5, y - 17, 5, 7);
          ctx.fillStyle = golden ? '#fde047' : '#ea580c';
          ctx.beginPath();
          ctx.ellipse(cx - 6, y, 9, 12, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + 6, y, 9, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = golden ? '#fef9c3' : '#fb923c';
          ctx.beginPath();
          ctx.ellipse(cx, y, 7, 13, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        if (golden) {
          const pulse = 5 + Math.sin(elapsed * 8) * 1.5;
          drawSparkleStar(ctx, cx - 14, y - 12, pulse, '#fef08a');
          drawSparkleStar(ctx, cx + 15, y - 6, pulse * 0.8, '#fde047');
        }
      };

      const stepPhysics = (dt: number) => {
        const sim = simRef.current;
        sim.elapsed += dt;

        // 1. Smooth velocity-extrapolated lerp (capped at 150ms) for remote cats & bots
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
            const predX = Math.max(12, Math.min(WORLD_W - CAT_SIZE - 12, rc.targetX + rc.vx * extrapSec));
            const predY = Math.max(16, Math.min(WORLD_H - CAT_SIZE - 12, rc.targetY + rc.vy * extrapSec));
            rc.x += (predX - rc.x) * remoteAlpha;
            rc.y += (predY - rc.y) * remoteAlpha;
          }
          if (Math.hypot(rc.x - rc.prevX, rc.y - rc.prevY) > 0.25 || Math.hypot(rc.vx, rc.vy) > 10) {
            rc.walkPhase += dt * 14;
          }
        }

        // 2. Smooth local crop & livestock progress prediction between server ticks
        const sunMult = sim.activeEvent?.kind === 'sunshine' ? 2.0 : 1.0;
        for (const pl of sim.plots) {
          if (!pl.unlocked || !pl.crop || pl.ready) continue;
          const growSec = CROP_META[pl.crop].growSec;
          const rate = (pl.watered ? 1 / growSec : 0.16 / growSec) * sunMult;
          pl.progress = Math.min(1, pl.progress + rate * dt);
          if (pl.progress >= 1) {
            pl.progress = 1;
            pl.ready = true;
          }
        }

        const nowEpoch = Date.now();
        if (sim.coop.unlocked && !sim.coop.ready) {
          const boost = nowEpoch < sim.coop.fedBoostUntil ? 2.4 : 1;
          sim.coop.progress = Math.min(1, sim.coop.progress + (dt / 14) * boost);
          if (sim.coop.progress >= 1) sim.coop.ready = true;
        }
        if (sim.barn.unlocked && !sim.barn.ready) {
          const boost = nowEpoch < sim.barn.fedBoostUntil ? 2.4 : 1;
          sim.barn.progress = Math.min(1, sim.barn.progress + (dt / 18) * boost);
          if (sim.barn.progress >= 1) sim.barn.ready = true;
        }

        // 3. Move local cat
        const k = keysRef.current;
        let dx = 0;
        let dy = 0;
        if (k.left) dx -= 1;
        if (k.right) dx += 1;
        if (k.up) dy -= 1;
        if (k.down) dy += 1;

        const speed = 185 * (1 + sim.bootLevel * 0.16);
        const cat = sim.myCat;
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy);
          cat.vx = (dx / len) * speed;
          cat.vy = (dy / len) * speed;
          if (dx > 0) cat.facing = 1;
          else if (dx < 0) cat.facing = -1;
          cat.x = Math.max(12, Math.min(WORLD_W - CAT_SIZE - 12, cat.x + cat.vx * dt));
          cat.y = Math.max(16, Math.min(WORLD_H - CAT_SIZE - 12, cat.y + cat.vy * dt));
          cat.walkPhase += dt * 16;
        } else {
          cat.vx = 0;
          cat.vy = 0;
        }

        // 4. Fast 85ms sync while moving + settle sync on stop (paused while interact is in flight)
        const isMoving = dx !== 0 || dy !== 0;
        const stoppedJustNow = !lastSentStoppedRef.current && !isMoving;
        const movedDist = Math.hypot(
          cat.x - lastSentPosRef.current.x,
          cat.y - lastSentPosRef.current.y
        );
        const nowMs = performance.now();
        if (
          !syncInFlightRef.current &&
          interactInFlightRef.current === 0 &&
          (stoppedJustNow || ((isMoving || movedDist > 1.5) && nowMs - lastSyncSentAtRef.current >= 85))
        ) {
          syncInFlightRef.current = true;
          lastSyncSentAtRef.current = nowMs;
          lastSentPosRef.current = { x: cat.x, y: cat.y };
          lastSentStoppedRef.current = !isMoving;
          onActionRef
            .current('sync', {
              x: Math.round(cat.x * 10) / 10,
              y: Math.round(cat.y * 10) / 10,
              vx: Math.round(cat.vx),
              vy: Math.round(cat.vy),
              facing: cat.facing,
            })
            .catch(() => {})
            .finally(() => {
              syncInFlightRef.current = false;
            });
        }
      };

      const render = () => {
        const c = canvasRef.current;
        const ctx = c?.getContext('2d');
        if (!c || !ctx) return;

        const sim = simRef.current;
        const pList = playersRef.current;
        const curMyId = myIdRef.current;

        // Sunny meadow grass backdrop
        ctx.fillStyle = '#86efac';
        ctx.fillRect(0, 0, WORLD_W, WORLD_H);

        // Soft grass checker patches
        ctx.fillStyle = '#74e39c';
        for (let gx = 0; gx < WORLD_W; gx += 96) {
          for (let gy = 0; gy < WORLD_H; gy += 96) {
            if (((gx / 96 + gy / 96) & 1) === 0) {
              ctx.fillRect(gx, gy, 48, 48);
            }
          }
        }

        // Top wooden deck floor (Seed Crates + Well + Coop + Barn + Kitchen + Shipping Bin)
        ctx.fillStyle = '#d6b48a';
        ctx.fillRect(24, 18, WORLD_W - 48, 118);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.strokeRect(24, 18, WORLD_W - 48, 118);

        // 1. 6 Seed Crates
        for (const meta of Object.values(CROP_META)) {
          const unlocked = sim.seedLevel >= meta.unlockLevel;
          const bx = meta.x - 31;
          const by = meta.y - 30;
          ctx.fillStyle = unlocked ? '#b45309' : '#64748b';
          ctx.fillRect(bx, by, 62, 54);
          ctx.strokeStyle = '#292524';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, 62, 54);

          if (unlocked) {
            ctx.fillStyle = meta.color;
            ctx.beginPath();
            ctx.arc(meta.x, meta.y - 8, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#1c1917';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(meta.x - 6, meta.y - 11, 12, 9);
          }

          ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.fillStyle = '#fefce8';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(unlocked ? meta.shortLabel : '잠금', meta.x, meta.y + 13);
        }

        // 2. Stone Water Well
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(WELL_POS.x, WELL_POS.y - 4, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(WELL_POS.x, WELL_POS.y - 4, 15, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('물 우물', WELL_POS.x, WELL_POS.y + 24);

        // 3. Chicken Coop
        {
          const x = COOP_POS.x - 35;
          const y = COOP_POS.y - 30;
          ctx.fillStyle = sim.coop.unlocked ? '#fef3c7' : '#64748b';
          ctx.fillRect(x, y, 70, 54);
          ctx.strokeStyle = sim.coop.ready ? '#fde047' : '#78350f';
          ctx.lineWidth = sim.coop.ready ? 3 : 2;
          ctx.strokeRect(x, y, 70, 54);

          // Red Coop Roof
          ctx.fillStyle = sim.coop.unlocked ? '#dc2626' : '#475569';
          ctx.beginPath();
          ctx.moveTo(x - 3, y + 6);
          ctx.lineTo(COOP_POS.x, y - 11);
          ctx.lineTo(x + 73, y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#292524';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (sim.coop.unlocked) {
            // Little geometric hen
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(COOP_POS.x - 8, COOP_POS.y - 6, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(COOP_POS.x - 10, COOP_POS.y - 15, 4, 3);
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(COOP_POS.x - 16, COOP_POS.y - 7, 3, 2);

            if (sim.coop.ready) {
              // Ready Egg!
              const bounce = Math.sin(sim.elapsed * 6) * 2;
              ctx.fillStyle = '#fef9c3';
              ctx.beginPath();
              ctx.ellipse(COOP_POS.x + 12, COOP_POS.y - 6 + bounce, 6, 8, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#d97706';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            } else {
              ctx.fillStyle = 'rgba(0,0,0,0.35)';
              ctx.fillRect(x + 8, y + 44, 54, 5);
              ctx.fillStyle = '#fbbf24';
              ctx.fillRect(x + 8, y + 44, 54 * Math.min(1, sim.coop.progress), 5);
            }
          }

          ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.fillStyle = sim.coop.unlocked ? '#78350f' : '#e2e8f0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sim.coop.unlocked ? '닭장' : '닭장(잠금)', COOP_POS.x, COOP_POS.y + 11);
        }

        // 4. Cow Barn
        {
          const x = BARN_POS.x - 35;
          const y = BARN_POS.y - 30;
          ctx.fillStyle = sim.barn.unlocked ? '#fee2e2' : '#64748b';
          ctx.fillRect(x, y, 70, 54);
          ctx.strokeStyle = sim.barn.ready ? '#fde047' : '#78350f';
          ctx.lineWidth = sim.barn.ready ? 3 : 2;
          ctx.strokeRect(x, y, 70, 54);

          // Barn Gable Roof
          ctx.fillStyle = sim.barn.unlocked ? '#991b1b' : '#475569';
          ctx.beginPath();
          ctx.moveTo(x - 3, y + 6);
          ctx.lineTo(BARN_POS.x, y - 11);
          ctx.lineTo(x + 73, y + 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#292524';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (sim.barn.unlocked) {
            // Little spotted cow
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(BARN_POS.x - 18, BARN_POS.y - 13, 18, 12);
            ctx.strokeStyle = '#1c1917';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(BARN_POS.x - 18, BARN_POS.y - 13, 18, 12);
            ctx.fillStyle = '#1c1917';
            ctx.fillRect(BARN_POS.x - 13, BARN_POS.y - 11, 5, 5);
            ctx.fillStyle = '#fbcfe8';
            ctx.fillRect(BARN_POS.x - 18, BARN_POS.y - 5, 7, 4);

            if (sim.barn.ready) {
              // Ready Milk Bottle!
              const bounce = Math.sin(sim.elapsed * 6) * 2;
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(BARN_POS.x + 8, BARN_POS.y - 14 + bounce, 9, 13);
              ctx.fillStyle = '#38bdf8';
              ctx.fillRect(BARN_POS.x + 8, BARN_POS.y - 9 + bounce, 9, 4);
              ctx.strokeStyle = '#0284c7';
              ctx.lineWidth = 1.2;
              ctx.strokeRect(BARN_POS.x + 8, BARN_POS.y - 14 + bounce, 9, 13);
            } else {
              ctx.fillStyle = 'rgba(0,0,0,0.35)';
              ctx.fillRect(x + 8, y + 44, 54, 5);
              ctx.fillStyle = '#38bdf8';
              ctx.fillRect(x + 8, y + 44, 54 * Math.min(1, sim.barn.progress), 5);
            }
          }

          ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.fillStyle = sim.barn.unlocked ? '#7f1d1d' : '#e2e8f0';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(sim.barn.unlocked ? '외양간' : '외양간(잠금)', BARN_POS.x, BARN_POS.y + 11);
        }

        // 5. Co-Op Kitchen / Processing Table
        {
          const x = KITCHEN_POS.x - 38;
          const y = KITCHEN_POS.y - 30;
          ctx.fillStyle = '#334155';
          ctx.fillRect(x, y, 76, 54);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, 76, 54);

          // Cooking pot / stove circle
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(KITCHEN_POS.x, KITCHEN_POS.y - 8, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Render up to 4 ingredients queued on table
          if (sim.kitchenSlots.length > 0) {
            const slotStartX = KITCHEN_POS.x - ((sim.kitchenSlots.length - 1) * 14) / 2;
            sim.kitchenSlots.slice(0, 4).forEach((slot, idx) => {
              drawCargoGlyph(ctx, slot, slotStartX + idx * 14, KITCHEN_POS.y - 8);
            });
          } else {
            ctx.fillStyle = '#94a3b8';
            ctx.fillRect(KITCHEN_POS.x - 6, KITCHEN_POS.y - 9, 12, 3);
          }

          ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('요리대', KITCHEN_POS.x, KITCHEN_POS.y + 14);
        }

        // 6. Shipping Bin
        ctx.fillStyle = '#92400e';
        ctx.fillRect(BIN_POS.x - 40, BIN_POS.y - 30, 80, 54);
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(BIN_POS.x - 40, BIN_POS.y - 30, 80, 54);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(BIN_POS.x, BIN_POS.y - 9, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fefce8';
        ctx.font = 'bold 11px "Plus Jakarta Sans", "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('출하 상자', BIN_POS.x, BIN_POS.y + 13);

        // Farm Plots Grid (3 rows x 8 cols)
        for (const plot of sim.plots) {
          if (!plot.unlocked) {
            ctx.fillStyle = 'rgba(22, 101, 52, 0.25)';
            ctx.fillRect(plot.x, plot.y, PLOT_SIZE, PLOT_SIZE);
            ctx.strokeStyle = 'rgba(20, 83, 45, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(plot.x, plot.y, PLOT_SIZE, PLOT_SIZE);
            ctx.setLineDash([]);
            continue;
          }

          // Tilled or watered soil
          ctx.fillStyle = plot.watered ? '#5c3a21' : '#926239';
          ctx.fillRect(plot.x, plot.y, PLOT_SIZE, PLOT_SIZE);
          ctx.strokeStyle = plot.ready
            ? plot.golden
              ? '#facc15'
              : '#fde047'
            : '#451a03';
          ctx.lineWidth = plot.ready ? 3 : 2;
          ctx.strokeRect(plot.x, plot.y, PLOT_SIZE, PLOT_SIZE);

          // Furrow lines
          ctx.fillStyle = plot.watered ? '#422814' : '#784e2b';
          ctx.fillRect(plot.x + 8, plot.y + 14, PLOT_SIZE - 16, 4);
          ctx.fillRect(plot.x + 8, plot.y + 31, PLOT_SIZE - 16, 4);
          ctx.fillRect(plot.x + 8, plot.y + 48, PLOT_SIZE - 16, 4);

          if (plot.crop) {
            const pcx = plot.x + PLOT_SIZE / 2;
            const pcy = plot.y + PLOT_SIZE / 2;
            drawCropIcon(
              ctx,
              plot.crop,
              pcx,
              pcy,
              plot.progress,
              plot.ready,
              Boolean(plot.golden),
              sim.elapsed
            );

            if (!plot.ready) {
              ctx.fillStyle = 'rgba(0,0,0,0.45)';
              ctx.fillRect(plot.x + 6, plot.y + PLOT_SIZE - 9, PLOT_SIZE - 12, 5);
              ctx.fillStyle = plot.watered ? '#38bdf8' : '#fbbf24';
              ctx.fillRect(
                plot.x + 6,
                plot.y + PLOT_SIZE - 9,
                (PLOT_SIZE - 12) * Math.min(1, plot.progress),
                5
              );
            }
          }
        }

        // Automatic Sprinklers
        if (sim.sprinklerLevel > 0) {
          const poles = [
            { x: 64, y: 218 },
            ...(sim.sprinklerLevel >= 2 ? [{ x: 896, y: 218 }] : []),
            ...(sim.sprinklerLevel >= 3
              ? [
                  { x: 64, y: 312 },
                  { x: 896, y: 312 },
                ]
              : []),
          ];
          const sprayRadius = 8 + Math.abs(Math.sin(sim.elapsed * 3)) * 8;
          for (const pole of poles) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pole.x, pole.y, sprayRadius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = '#0284c7';
            ctx.fillRect(pole.x - 5, pole.y - 5, 10, 10);
            ctx.strokeStyle = '#0c4a6e';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(pole.x - 5, pole.y - 5, 10, 10);
          }
        }

        // Depth-sort all cats by Y for cozy top-down overlap
        const blinkOpen = Math.floor(sim.elapsed * 0.45) % 9 !== 0 || sim.elapsed % 3.2 > 0.14;
        const drawList: Array<{
          id: string;
          x: number;
          y: number;
          color: string;
          facing: 1 | -1;
          walkPhase: number;
          carrying: FarmCarryingItem;
          isMe: boolean;
        }> = [];

        for (const [pid, rc] of Object.entries(sim.remoteCats)) {
          drawList.push({
            id: pid,
            x: rc.x,
            y: rc.y,
            color: rc.color,
            facing: rc.facing,
            walkPhase: rc.walkPhase,
            carrying: rc.carrying,
            isMe: false,
          });
        }

        const myIdx = Math.max(0, pList.findIndex((p) => p.id === curMyId));
        const myColor =
          serverGameRef.current.players[curMyId]?.color ??
          CAT_PALETTE[myIdx % CAT_PALETTE.length];

        drawList.push({
          id: curMyId,
          x: sim.myCat.x,
          y: sim.myCat.y,
          color: myColor,
          facing: sim.myCat.facing,
          walkPhase: sim.myCat.walkPhase,
          carrying: sim.myCat.carrying,
          isMe: true,
        });

        drawList.sort((a, b) => a.y - b.y);
        for (const cat of drawList) {
          const nick = pList.find((p) => p.id === cat.id)?.nickname ?? '농부냥';
          drawFarmerCat(
            ctx,
            cat.x,
            cat.y,
            cat.color,
            cat.facing,
            nick,
            cat.isMe,
            cat.walkPhase,
            cat.carrying,
            blinkOpen
          );
        }

        // Lightweight Weather Event Overlay (zero shadowBlur, fast primitives)
        if (sim.activeEvent?.kind === 'rain') {
          ctx.fillStyle = 'rgba(14, 116, 144, 0.08)';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          const shiftY = (sim.elapsed * 320) % 72;
          const shiftX = (sim.elapsed * 90) % 72;
          for (let rx = -72; rx < WORLD_W + 72; rx += 54) {
            for (let ry = -72; ry < WORLD_H; ry += 72) {
              const sx = rx + shiftX;
              const sy = ry + shiftY;
              ctx.moveTo(sx, sy);
              ctx.lineTo(sx - 5, sy + 14);
            }
          }
          ctx.stroke();
        } else if (sim.activeEvent?.kind === 'sunshine') {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.1)';
          ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          const rayPulse = 0.09 + Math.abs(Math.sin(sim.elapsed * 2)) * 0.05;
          ctx.fillStyle = `rgba(254, 240, 138, ${rayPulse})`;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(260, 0);
          ctx.lineTo(520, WORLD_H);
          ctx.lineTo(140, WORLD_H);
          ctx.closePath();
          ctx.fill();
        }
      };

      const loop = (now: number) => {
        reconcileFromLatestRoom();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        stepPhysics(dt);
        render();
        rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => cancelAnimationFrame(rafId);
    }, []); // STRICT SINGLE-MOUNT rAF — NEVER add room/players/gameState here!

    const nextPlotCost = hud.plotLevel < 3 ? PLOT_COSTS[hud.plotLevel] : null;
    const nextSeedCost = hud.seedLevel < 6 ? SEED_COSTS[hud.seedLevel] : null;
    const nextSprinklerCost = hud.sprinklerLevel < 3 ? SPRINKLER_COSTS[hud.sprinklerLevel] : null;
    const nextCartCost = hud.cartLevel < 2 ? CART_COSTS[hud.cartLevel] : null;
    const nextBootCost = hud.bootLevel < 3 ? BOOT_COSTS[hud.bootLevel] : null;

    return (
      <div className="flex flex-col h-full bg-[#1e1f22] overflow-hidden select-none">
        {/* Top HUD */}
        <div className="px-4 py-2 border-b border-white/7 bg-[#2b2d31] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 whitespace-nowrap">
              💰 공동 골드: {hud.gold}G
            </span>
            <span className="font-mono-tabular text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 whitespace-nowrap">
              🌾 출하: {hud.totalHarvested}개
            </span>
            <span className="font-mono-tabular text-xs font-semibold px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-400/35 text-orange-200 whitespace-nowrap">
              🍳 요리: {hud.totalCrafted}회
            </span>
            <span className="text-xs font-semibold text-amber-200 whitespace-nowrap">
              🏆 목표 {hud.milestoneLevel}/10단계
            </span>
            {hud.activeEventLabel && hud.activeEventSec > 0 && (
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                  hud.activeEventKind === 'rain'
                    ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                    : 'bg-yellow-500/20 border-yellow-400/45 text-yellow-200'
                }`}
              >
                {hud.activeEventLabel} · {hud.activeEventSec}s
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {hud.isHost && (
              <button
                type="button"
                onClick={handleResetFarm}
                className="h-8 px-3 rounded-lg bg-amber-500/18 hover:bg-amber-500/28 border border-amber-400/35 text-xs font-semibold text-amber-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>농장 초기화</span>
              </button>
            )}

            <RulesBadge
              title="다함께 농장 (Co-Op Farm) 확장 룰"
              rules={[
                '이동: WASD / 방향키 | 행동(집기·심기·물주기·먹이·요리·출하): Space 또는 E | 손 비우기: Q',
                '1. 6종 작물(밀→당근→딸기→옥수수→수박→황금 호박)을 심고 물을 주면 10% 확률로 3배 가치 ✨황금 대박 작물이 뜹니다!',
                '2. 닭장(80G)·외양간(180G)을 지어 작물이나 씨앗을 먹이로 주면 빠르게 🥚달걀·🥛우유가 생산됩니다.',
                '3. 요리대에 재료를 얹어 요리를 완성하세요. 잘못 올렸다면 빈손으로 요리대(Space/E) 또는 [↩️ 재료 내리기] 버튼으로 바로 회수할 수 있습니다!',
                '4. 가끔 발생하는 🌦️축복의 단비(자동 물주기)와 ☀️풍년 햇살(성장 2배)을 활용해 Lv.1~Lv.10 대농장을 완성하세요!',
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

        {/* Milestones + Recipes + Shared Upgrade Shop Strip */}
        <div className="px-4 py-2 bg-[#23252a] border-b border-white/7 flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-[11px] font-bold text-zinc-400 mr-0.5">🎯 승급:</span>
              {MILESTONES.map((m) => {
                const done = hud.milestoneLevel >= m.level;
                const current = hud.milestoneLevel + 1 === m.level;
                return (
                  <span
                    key={m.level}
                    title={m.title}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap border ${
                      done
                        ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-200'
                        : current
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                        : 'bg-white/4 border-white/8 text-zinc-400'
                    }`}
                  >
                    {done ? '✓' : ''}
                    {m.title}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-1 flex-wrap text-[10px] text-orange-200/90">
              <span className="font-bold text-zinc-400">🍳 레시피:</span>
              {RECIPES_HINT.map((r) => (
                <span key={r} className="px-1.5 py-0.5 rounded bg-orange-500/10 border border-orange-400/20 whitespace-nowrap">
                  {r}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-zinc-400 mr-0.5">🛠️ 공동 상점:</span>

              <button
                type="button"
                disabled={nextPlotCost === null || hud.gold < nextPlotCost}
                onClick={() => handleUpgrade('plot')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                🌱 밭 Lv.{hud.plotLevel} {nextPlotCost !== null ? `(${nextPlotCost}G)` : 'MAX'}
              </button>

              <button
                type="button"
                disabled={nextSeedCost === null || hud.gold < nextSeedCost}
                onClick={() => handleUpgrade('seed')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                🎃 씨앗 Lv.{hud.seedLevel} {nextSeedCost !== null ? `(${nextSeedCost}G)` : 'MAX'}
              </button>

              <button
                type="button"
                disabled={hud.coopUnlocked || hud.gold < COOP_COST}
                onClick={() => handleUpgrade('coop')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                🐔 닭장 {hud.coopUnlocked ? '해금됨' : `(${COOP_COST}G)`}
              </button>

              <button
                type="button"
                disabled={hud.barnUnlocked || hud.gold < BARN_COST}
                onClick={() => handleUpgrade('barn')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                🐄 외양간 {hud.barnUnlocked ? '해금됨' : `(${BARN_COST}G)`}
              </button>

              <button
                type="button"
                disabled={nextSprinklerCost === null || hud.gold < nextSprinklerCost}
                onClick={() => handleUpgrade('sprinkler')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                💦 자동물 Lv.{hud.sprinklerLevel}{' '}
                {nextSprinklerCost !== null ? `(${nextSprinklerCost}G)` : 'MAX'}
              </button>

              <button
                type="button"
                disabled={nextCartCost === null || hud.gold < nextCartCost}
                onClick={() => handleUpgrade('cart')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                🛒 바구니 Lv.{hud.cartLevel + 1} {nextCartCost !== null ? `(${nextCartCost}G)` : 'MAX'}
              </button>

              <button
                type="button"
                disabled={nextBootCost === null || hud.gold < nextBootCost}
                onClick={() => handleUpgrade('boot')}
                className="h-7 px-2 rounded-lg bg-[#181a20] hover:bg-[#2a2e39] disabled:opacity-45 border border-white/12 text-[11px] font-semibold text-zinc-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                👢 이속 Lv.{hud.bootLevel} {nextBootCost !== null ? `(${nextBootCost}G)` : 'MAX'}
              </button>
            </div>

            {/* Processing Table / Kitchen Status + Take Back Ingredient Button */}
            <div className="flex items-center gap-1.5 flex-wrap bg-[#1b1d23] px-2.5 py-1 rounded-lg border border-orange-400/25">
              <span className="text-[11px] font-semibold text-zinc-300 whitespace-nowrap">
                🍳 요리대: <span className="text-orange-200">{hud.kitchenText}</span>
              </span>
              <button
                type="button"
                disabled={hud.kitchenCount === 0}
                onClick={handleKitchenTakeBack}
                title="요리대에 올려둔 마지막 재료를 내 손으로 다시 가져옵니다"
                className="h-6 px-2 rounded-md bg-orange-500/20 hover:bg-orange-500/35 disabled:opacity-40 border border-orange-400/40 text-[11px] font-bold text-orange-100 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                ↩️ 재료 내리기
              </button>
            </div>
          </div>
        </div>

        {/* Main 16:9 Canvas Arena */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-2.5 gap-2 relative bg-[#121318]">
          <div className="relative w-full max-w-[940px] aspect-[16/9] max-h-full rounded-xl overflow-hidden border-2 border-emerald-400/35 bg-[#86efac]">
            <canvas ref={canvasRef} className="w-full h-full block touch-none" />
          </div>

          {/* Footer Controls + Mobile Touch Pad */}
          <div className="w-full max-w-[940px] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 shrink-0">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-white/6 text-zinc-200 font-semibold">
                손에 든 것: <span className="text-amber-300">{hud.carryingText}</span>
              </span>
              <span>
                이동: <strong className="text-zinc-200">WASD / 방향키</strong>
              </span>
              <span>
                행동: <strong className="text-zinc-200">Space / E</strong>
              </span>
              <span>
                비우기: <strong className="text-zinc-200">Q</strong>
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
                className="w-10 h-9 rounded-lg bg-[#2b2d31] border border-white/12 text-zinc-100 font-bold"
              >
                ◀
              </button>
              <button
                type="button"
                onPointerDown={() => {
                  keysRef.current.up = true;
                }}
                onPointerUp={() => {
                  keysRef.current.up = false;
                }}
                onPointerLeave={() => {
                  keysRef.current.up = false;
                }}
                className="w-10 h-9 rounded-lg bg-[#2b2d31] border border-white/12 text-zinc-100 font-bold"
              >
                ▲
              </button>
              <button
                type="button"
                onPointerDown={() => {
                  keysRef.current.down = true;
                }}
                onPointerUp={() => {
                  keysRef.current.down = false;
                }}
                onPointerLeave={() => {
                  keysRef.current.down = false;
                }}
                className="w-10 h-9 rounded-lg bg-[#2b2d31] border border-white/12 text-zinc-100 font-bold"
              >
                ▼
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
                className="w-10 h-9 rounded-lg bg-[#2b2d31] border border-white/12 text-zinc-100 font-bold"
              >
                ▶
              </button>
              <button
                type="button"
                onClick={triggerInteract}
                className="px-3 h-9 rounded-lg bg-emerald-500 text-white font-bold"
              >
                동작
              </button>
              <button
                type="button"
                onClick={triggerDrop}
                className="px-2.5 h-9 rounded-lg bg-zinc-700 text-zinc-100 font-bold"
              >
                비우기
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  },
  () => true
);

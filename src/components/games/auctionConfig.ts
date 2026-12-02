import type {
  AuctionArenaId,
  AuctionBattleSummary,
  AuctionMonsterId,
  AuctionPlayerState,
  AuctionUltimateEvent,
} from '../../types/game';

export const AUCTION_WORLD_W = 960;
export const AUCTION_WORLD_H = 540;
export const AUCTION_ARENA_CX = 480;
export const AUCTION_ARENA_CY = 294;
export const AUCTION_ARENA_RX = 286;
export const AUCTION_ARENA_RY = 132;
export const AUCTION_MIN_LAVA_SCALE = 0.24;
export const AUCTION_BATTLE_MAX_SEC = 18;
export const AUCTION_LAVA_START_SEC = 10;

export interface AuctionArenaMeta {
  id: AuctionArenaId;
  name: string;
  src: string;
  accent: string;
}

export const AUCTION_ARENAS: Record<AuctionArenaId, AuctionArenaMeta> = {
  colosseum: {
    id: 'colosseum',
    name: '고대 로마 콜로세움',
    src: '/maps/arena_colosseum.webp',
    accent: '#fbbf24',
  },
  lava: {
    id: 'lava',
    name: '지옥 용암 투기장',
    src: '/maps/arena_lava.webp',
    accent: '#fb7185',
  },
  ice: {
    id: 'ice',
    name: '만년설 빙결 아레나',
    src: '/maps/arena_ice.webp',
    accent: '#38bdf8',
  },
};

export const AUCTION_ARENA_ORDER: AuctionArenaId[] = ['colosseum', 'lava', 'ice'];

export interface AuctionMonsterMeta {
  id: AuctionMonsterId;
  sheet: 0 | 1;
  row: 0 | 1 | 2 | 3;
  name: string;
  shortName: string;
  emoji: string;
  accent: string;
  passiveTitle: string;
  passiveDesc: string;
  ultName: string;
  ultDesc: string;
  baseHp: number;
  baseAtk: number;
  atkSpeed: number;
  moveSpeed: number;
  critChance: number;
  baseArmor: number;
  baseLifesteal: number;
  range: number;
}

export const AUCTION_MONSTER_ORDER: AuctionMonsterId[] = [
  'goblin',
  'bombknight',
  'slime',
  'golem',
  'gamblercat',
  'vampire',
  'mushroom',
  'hourglass',
];

export const AUCTION_MONSTERS: Record<AuctionMonsterId, AuctionMonsterMeta> = {
  goblin: {
    id: 'goblin',
    sheet: 0,
    row: 0,
    name: '황금 탐욕 고블린',
    shortName: '탐욕 고블린',
    emoji: '👑',
    accent: '#facc15',
    passiveTitle: '황금 이자',
    passiveDesc: '매 라운드 시작 시 +25G 추가 수입을 얻습니다.',
    ultName: '황금 자루 강타',
    ultDesc: '보유 골드 비례 90~170 피해 + 적 30G 강탈 (쿨타임 2턴)',
    baseHp: 144,
    baseAtk: 17,
    atkSpeed: 1.2,
    moveSpeed: 132,
    critChance: 0.14,
    baseArmor: 1,
    baseLifesteal: 0,
    range: 46,
  },
  bombknight: {
    id: 'bombknight',
    sheet: 0,
    row: 1,
    name: '폭탄 머리 해골 기사',
    shortName: '폭탄 해골',
    emoji: '💣',
    accent: '#fb7185',
    passiveTitle: '자폭 도화선',
    passiveDesc: '빠른 공속 + 사망 시 주변 적에게 최대 체력 35% 광역 폭발 피해!',
    ultName: '대폭발 돌진',
    ultDesc: '적에게 돌진해 135 광역 폭발 피해 + 0.9초 기절 (쿨타임 2턴)',
    baseHp: 128,
    baseAtk: 16,
    atkSpeed: 1.56,
    moveSpeed: 140,
    critChance: 0.16,
    baseArmor: 1,
    baseLifesteal: 0,
    range: 48,
  },
  slime: {
    id: 'slime',
    sheet: 0,
    row: 2,
    name: '슬라임 대왕 주머니',
    shortName: '슬라임 대왕',
    emoji: '🔮',
    accent: '#c084fc',
    passiveTitle: '투시 점액',
    passiveDesc: '입찰 중 미스터리 상자 내부(전설/저주 폭탄)를 혼자 투시합니다.',
    ultName: '대왕 젤리 흡수',
    ultDesc: '1.2초 방어막 + 주변 85 피해 및 피해량 100% 흡수 회복 (쿨타임 2턴)',
    baseHp: 154,
    baseAtk: 15,
    atkSpeed: 1.15,
    moveSpeed: 126,
    critChance: 0.12,
    baseArmor: 2,
    baseLifesteal: 0,
    range: 48,
  },
  golem: {
    id: 'golem',
    sheet: 0,
    row: 3,
    name: '강철 저금통 골렘',
    shortName: '저금통 골렘',
    emoji: '🐷',
    accent: '#94a3b8',
    passiveTitle: '황금 장갑',
    passiveDesc: '높은 기본 체력 + 보유 골드 10G당 방어력 +1을 얻습니다.',
    ultName: '대지 충격파',
    ultDesc: '주변 적에게 95+방어×3 피해 + 1.3초 넉백 기절 (쿨타임 2턴)',
    baseHp: 192,
    baseAtk: 15,
    atkSpeed: 0.94,
    moveSpeed: 112,
    critChance: 0.08,
    baseArmor: 3,
    baseLifesteal: 0,
    range: 52,
  },
  gamblercat: {
    id: 'gamblercat',
    sheet: 1,
    row: 0,
    name: '트릭스터 도박냥',
    shortName: '도박냥',
    emoji: '🎲',
    accent: '#fbbf24',
    passiveTitle: '럭키 다이스',
    passiveDesc: '기본 치명타 +22% + 유찰 위로금 +15G 추가 획득 (총 +35G).',
    ultName: '잭팟 번개 카드',
    ultDesc: '85~210 랜덤 카드 폭격 + 3초간 공속 +60% 폭주 (쿨타임 2턴)',
    baseHp: 132,
    baseAtk: 16,
    atkSpeed: 1.28,
    moveSpeed: 138,
    critChance: 0.22,
    baseArmor: 1,
    baseLifesteal: 0,
    range: 50,
  },
  vampire: {
    id: 'vampire',
    sheet: 1,
    row: 1,
    name: '뱀파이어 백작',
    shortName: '뱀파이어',
    emoji: '🩸',
    accent: '#e11d48',
    passiveTitle: '진홍의 갈증',
    passiveDesc: '기본 공격 피해의 18%를 상시 흡혈 회복합니다.',
    ultName: '혈액 성배 폭풍',
    ultDesc: '주변 적에게 95 피해 + 총 피해량의 50% 흡혈 회복 (쿨타임 2턴)',
    baseHp: 142,
    baseAtk: 16,
    atkSpeed: 1.24,
    moveSpeed: 134,
    critChance: 0.14,
    baseArmor: 1,
    baseLifesteal: 0.18,
    range: 48,
  },
  mushroom: {
    id: 'mushroom',
    sheet: 1,
    row: 2,
    name: '폭주 화염버섯',
    shortName: '화염버섯',
    emoji: '🍄',
    accent: '#f97316',
    passiveTitle: '열기 광폭화',
    passiveDesc: '체력 50% 이하 시 공격력 +35% 및 공격 속도 +35% 폭주!',
    ultName: '맹독 포자 폭발',
    ultDesc: '주변 적 70 화염 피해 + 3초간 매초 22 맹독 피해 (쿨타임 2턴)',
    baseHp: 156,
    baseAtk: 17,
    atkSpeed: 1.12,
    moveSpeed: 124,
    critChance: 0.14,
    baseArmor: 2,
    baseLifesteal: 0,
    range: 48,
  },
  hourglass: {
    id: 'hourglass',
    sheet: 1,
    row: 3,
    name: '시공의 모래시계',
    shortName: '모래시계',
    emoji: '⏳',
    accent: '#38bdf8',
    passiveTitle: '시간 가속',
    passiveDesc: '장착 유물 능력치 12% 증폭 + 메테오 등 스킬 주기 20% 단축.',
    ultName: '타임 프리즈',
    ultDesc: '자신 외 모든 적을 1.6초 완전 정지 + 85 시공간 피해 (쿨타임 2턴)',
    baseHp: 140,
    baseAtk: 16,
    atkSpeed: 1.22,
    moveSpeed: 130,
    critChance: 0.15,
    baseArmor: 2,
    baseLifesteal: 0,
    range: 50,
  },
};

export const AUCTION_BLUFF_PRESETS: string[] = [
  '이건 무조건 전설임 ㅋㅋ',
  '폭탄 냄새 나네~',
  '올인 간다 ㄹㅇ',
  '형 양보할게 ㅎㅎ',
  '미스터리 함정각!',
];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CombatStats {
  maxHp: number;
  atk: number;
  atkSpeed: number;
  moveSpeed: number;
  critChance: number;
  critMult: number;
  armor: number;
  regenPerSec: number;
  lifesteal: number;
  thorns: number;
  chainLightning: boolean;
  chainAlways: boolean;
  meteorScroll: boolean;
  frostShield: boolean;
  reviveOnce: boolean;
  reviveExplosionDmg: number;
  bombCursePct: number;
  slipCurse: boolean;
  range: number;
}

export function computeFighterCombatStats(p: AuctionPlayerState): CombatStats {
  const mId: AuctionMonsterId = p.monsterId ?? 'goblin';
  const meta = AUCTION_MONSTERS[mId];
  const relicScale = mId === 'hourglass' ? 1.12 : 1.0;

  let hpAdd = 0;
  let atkAdd = 0;
  let atkMult = 1;
  let atkSpeedMult = 1;
  let moveSpeedMult = 1;
  let allStatsMult = 1;
  let critAdd = 0;
  let critMultBonus = 0;
  let armorAdd = mId === 'golem' ? Math.floor(Math.max(0, p.gold) / 10) : 0;
  let regenPerSec = 0;
  let lifesteal = meta.baseLifesteal;
  let thorns = 0;
  let chainLightning = false;
  let chainAlways = false;
  let meteorScroll = false;
  let frostShield = false;
  let reviveOnce = false;
  let reviveExplosionDmg = 0;
  let bombCursePct = 0;
  let slipCurse = false;

  for (const item of p.items ?? []) {
    const rs = item.isCurse ? 1 : relicScale;
    if (item.hpAdd) hpAdd += Math.round(item.hpAdd * rs);
    if (item.atkAdd) atkAdd += Math.round(item.atkAdd * rs);
    if (item.atkMult) atkMult *= item.atkMult;
    if (item.atkSpeedMult) atkSpeedMult *= item.atkSpeedMult;
    if (item.moveSpeedMult) moveSpeedMult *= item.moveSpeedMult;
    if (item.allStatsMult) allStatsMult *= item.allStatsMult;
    if (item.critChanceAdd) critAdd += item.critChanceAdd * rs;
    if (item.critMultBonus) critMultBonus += item.critMultBonus;
    if (item.armorAdd) armorAdd += Math.round(item.armorAdd * rs);
    if (item.regenPerSec) regenPerSec += item.regenPerSec * rs;
    if (item.lifestealAdd) lifesteal += item.lifestealAdd * rs;
    if (item.thornsAdd) thorns += item.thornsAdd * rs;
    if (item.chainLightning) chainLightning = true;
    if (item.chainAlways) chainAlways = true;
    if (item.meteorScroll) meteorScroll = true;
    if (item.frostShield) frostShield = true;
    if (item.reviveOnce) reviveOnce = true;
    if (item.reviveExplosionDmg) reviveExplosionDmg += Math.round(item.reviveExplosionDmg * rs);
    if (item.bombCursePct) bombCursePct = Math.min(0.65, bombCursePct + item.bombCursePct);
    if (item.atkPenalty) atkAdd -= item.atkPenalty;
    if (item.slipCurse) slipCurse = true;
  }

  return {
    maxHp: Math.max(70, Math.round((meta.baseHp + hpAdd) * allStatsMult)),
    atk: Math.max(4, Math.round((meta.baseAtk + atkAdd) * atkMult * allStatsMult)),
    atkSpeed: Math.max(0.45, Math.min(3.8, meta.atkSpeed * atkSpeedMult * (allStatsMult > 1 ? 1.35 : 1))),
    moveSpeed: Math.max(70, Math.round(meta.moveSpeed * moveSpeedMult * (allStatsMult > 1 ? 1.15 : 1))),
    critChance: Math.max(0.02, Math.min(0.88, meta.critChance + critAdd)),
    critMult: 1.65 + critMultBonus,
    armor: Math.max(0, Math.round((meta.baseArmor + armorAdd) * allStatsMult)),
    regenPerSec,
    lifesteal: Math.min(0.65, lifesteal),
    thorns: Math.min(0.55, thorns),
    chainLightning,
    chainAlways,
    meteorScroll,
    frostShield,
    reviveOnce,
    reviveExplosionDmg,
    bombCursePct,
    slipCurse,
    range: meta.range,
  };
}

export interface FighterSimEntity {
  id: string;
  nickname: string;
  monsterId: AuctionMonsterId;
  color: string;
  gold: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  stats: CombatStats;
  alive: boolean;
  koAt: number;
  atkCooldown: number;
  meteorTimer: number;
  slipTimer: number;
  attackCounter: number;
  dashTimer: number;
  stunTimer: number;
  frostTimer: number;
  poisonTimer: number;
  poisonTickAcc: number;
  atkBuffTimer: number;
  punchTimer: number; // 0.10s sprite scale-punch (1.12x) replacing ugly white box
  shieldTimer: number; // Slime Ult damage reduction shield
  invulnTimer: number;
  revivedUsed: boolean;
  curseTriggered: boolean;
  deathExploded: boolean;
  ultUsed: boolean;
  ultReady: boolean;
  damageDealt: number;
  goldStolen: number;
  targetId: string | null;
}

export interface FloatingDamageSim {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  isCrit?: boolean;
  life: number;
  maxLife: number;
}

export interface BattleSparkSim {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BattleSlashSim {
  x: number;
  y: number;
  angle: number;
  color: string;
  radius: number;
  life: number;
  maxLife: number;
}

export interface BattleMeteorSim {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  attackerId: string;
}

export interface BattleArcSim {
  pts: Array<{ x: number; y: number }>;
  color: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface BattleRingSim {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface BattleBannerSim {
  text: string;
  color: string;
  until: number;
}

export interface AuctionBattleWorld {
  seed: number;
  rng: () => number;
  fxRng: () => number;
  elapsed: number;
  finished: boolean;
  finishHoldTimer: number;
  lavaScale: number;
  fighters: FighterSimEntity[];
  popups: FloatingDamageSim[];
  sparks: BattleSparkSim[];
  slashes: BattleSlashSim[];
  meteors: BattleMeteorSim[];
  arcs: BattleArcSim[];
  rings: BattleRingSim[];
  banner: BattleBannerSim | null;
  nextPopupId: number;
  koOrder: string[];
  scheduledUltimates: AuctionUltimateEvent[];
  triggeredUltIndices: Set<number>;
}

export interface BattleStepEvents {
  hits: number;
  crits: number;
  explosions: number;
  lightnings: number;
  revives: number;
  ultimates: number;
  koCount: number;
}

export function createAuctionBattleWorld(
  players: AuctionPlayerState[],
  seed: number,
  ultimates: AuctionUltimateEvent[] = []
): AuctionBattleWorld {
  const rng = mulberry32(seed || 123456);
  const alivePlayers = players.filter((p) => p.alive);
  const count = Math.max(1, alivePlayers.length);

  const fighters: FighterSimEntity[] = alivePlayers.map((p, idx) => {
    const angle = -Math.PI * 0.72 + (idx * Math.PI * 2) / count;
    const mId: AuctionMonsterId = p.monsterId ?? AUCTION_MONSTER_ORDER[idx % AUCTION_MONSTER_ORDER.length];
    const stats = computeFighterCombatStats(p);
    return {
      id: p.id,
      nickname: p.nickname,
      monsterId: mId,
      color: AUCTION_MONSTERS[mId].accent,
      gold: p.gold,
      x: AUCTION_ARENA_CX + Math.cos(angle) * AUCTION_ARENA_RX * 0.62,
      y: AUCTION_ARENA_CY + Math.sin(angle) * AUCTION_ARENA_RY * 0.62,
      vx: 0,
      vy: 0,
      facing: Math.cos(angle) >= 0 ? -1 : 1,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      stats,
      alive: true,
      koAt: 0,
      atkCooldown: 0.25 + rng() * 0.28,
      meteorTimer: mId === 'hourglass' ? 2.4 : 3.0,
      slipTimer: 2.2 + rng() * 1.4,
      attackCounter: 0,
      dashTimer: 0,
      stunTimer: 0,
      frostTimer: 0,
      poisonTimer: 0,
      poisonTickAcc: 0,
      atkBuffTimer: 0,
      punchTimer: 0,
      shieldTimer: 0,
      invulnTimer: 0,
      revivedUsed: false,
      curseTriggered: false,
      deathExploded: false,
      ultUsed: (p.ultimateCooldown ?? 0) > 0,
      ultReady: (p.ultimateCooldown ?? 0) <= 0,
      damageDealt: 0,
      goldStolen: 0,
      targetId: null,
    };
  });

  const fxRng = mulberry32((seed || 123456) ^ 0x9e3779b9);

  return {
    seed,
    rng,
    fxRng,
    elapsed: 0,
    finished: fighters.length <= 1,
    finishHoldTimer: 0,
    lavaScale: 1,
    fighters,
    popups: [],
    sparks: [],
    slashes: [],
    meteors: [],
    arcs: [],
    rings: [],
    banner: null,
    nextPopupId: 1,
    koOrder: [],
    scheduledUltimates: [...ultimates],
    triggeredUltIndices: new Set<number>(),
  };
}

function addPopup(
  w: AuctionBattleWorld,
  x: number,
  y: number,
  text: string,
  color: string,
  isCrit = false
) {
  if (w.popups.length > 40) w.popups.shift();
  w.popups.push({
    id: w.nextPopupId++,
    x: x + (w.fxRng() - 0.5) * 16,
    y: y - 26,
    vy: isCrit ? -62 : -46,
    text,
    color,
    isCrit,
    life: 0.72,
    maxLife: 0.72,
  });
}

function addBurstSparks(
  w: AuctionBattleWorld,
  x: number,
  y: number,
  color: string,
  count: number,
  speed = 155
) {
  for (let i = 0; i < count; i++) {
    if (w.sparks.length >= 120) w.sparks.shift();
    const ang = w.fxRng() * Math.PI * 2;
    const spd = speed * (0.35 + w.fxRng() * 0.75);
    w.sparks.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 2.5 + w.fxRng() * 3.5,
      color,
      life: 0.25 + w.fxRng() * 0.22,
      maxLife: 0.48,
    });
  }
}

function applyFighterDamage(
  w: AuctionBattleWorld,
  target: FighterSimEntity,
  attacker: FighterSimEntity | null,
  rawDamage: number,
  isMagicOrTrue: boolean,
  isCrit: boolean,
  events: BattleStepEvents,
  labelPrefix = '-'
) {
  if (!target.alive || target.invulnTimer > 0) return;

  const shieldMult = target.shieldTimer > 0 ? 0.45 : 1.0;
  const armorMitigation = isMagicOrTrue ? 0 : target.stats.armor * 0.85;
  const dmg = Math.max(2, Math.round((rawDamage - armorMitigation) * shieldMult));
  target.hp = Math.max(0, target.hp - dmg);
  target.punchTimer = 0.1; // Crisp 0.10s sprite scale-punch (1.12x)

  if (attacker) {
    attacker.damageDealt += dmg;
    if (attacker.stats.lifesteal > 0 && attacker.alive) {
      const heal = Math.max(1, Math.round(dmg * attacker.stats.lifesteal));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
    }
    if (!isMagicOrTrue && target.stats.frostShield && attacker.alive) {
      attacker.frostTimer = Math.max(attacker.frostTimer, 2.0);
    }
    if (!isMagicOrTrue && target.stats.thorns > 0 && attacker.alive && attacker.invulnTimer <= 0) {
      const thornDmg = Math.max(1, Math.round(dmg * target.stats.thorns));
      attacker.hp = Math.max(0, attacker.hp - thornDmg);
      attacker.punchTimer = 0.08;
      addPopup(w, attacker.x, attacker.y - 10, `🌵-${thornDmg}`, '#86efac', false);
      if (attacker.hp <= 0) {
        handlePossibleDeath(w, attacker, events);
      }
    }
  }

  addPopup(
    w,
    target.x,
    target.y,
    `${isCrit ? 'CRIT! ' : ''}${labelPrefix}${dmg}`,
    isCrit ? '#fde047' : isMagicOrTrue ? '#c084fc' : '#ffffff',
    isCrit
  );
  addBurstSparks(w, target.x, target.y - 6, isCrit ? '#facc15' : '#fb7185', isCrit ? 10 : 6, 145);

  if (target.hp <= 0) {
    handlePossibleDeath(w, target, events);
  }
}

function handlePossibleDeath(
  w: AuctionBattleWorld,
  target: FighterSimEntity,
  events: BattleStepEvents
) {
  if (!target.alive) return;
  if (target.stats.reviveOnce && !target.revivedUsed) {
    target.revivedUsed = true;
    target.hp = Math.max(24, Math.round(target.maxHp * 0.5));
    target.invulnTimer = 0.85;
    target.stunTimer = 0;
    events.revives += 1;
    w.rings.push({
      x: target.x,
      y: target.y,
      r: 10,
      maxR: 110,
      color: '#fb923c',
      life: 0.45,
      maxLife: 0.45,
    });
    addBurstSparks(w, target.x, target.y, '#fbbf24', 18, 210);
    addPopup(w, target.x, target.y - 8, '🔥 불사조 부활!', '#fde047', true);
    w.banner = {
      text: `🔥 ${target.nickname} 불사조의 깃털로 부활 + 화염 폭발!`,
      color: '#fde047',
      until: w.elapsed + 1.8,
    };
    const boomDmg = target.stats.reviveExplosionDmg || 90;
    for (const other of w.fighters) {
      if (!other.alive || other.id === target.id) continue;
      if (Math.hypot(other.x - target.x, other.y - target.y) <= 145) {
        applyFighterDamage(w, other, target, boomDmg, true, true, events, '🔥-');
      }
    }
    return;
  }

  target.alive = false;
  target.hp = 0;
  target.koAt = w.elapsed;
  target.stunTimer = 99;
  events.koCount += 1;
  if (!w.koOrder.includes(target.id)) {
    w.koOrder.push(target.id);
  }

  if (target.monsterId === 'bombknight' && !target.deathExploded) {
    target.deathExploded = true;
    events.explosions += 1;
    const blastDmg = Math.max(18, Math.round(target.maxHp * 0.35));
    w.rings.push({
      x: target.x,
      y: target.y,
      r: 12,
      maxR: 138,
      color: '#fb7185',
      life: 0.42,
      maxLife: 0.42,
    });
    addBurstSparks(w, target.x, target.y, '#fb923c', 18, 220);
    w.banner = {
      text: `💣 ${target.nickname} 자폭 폭발! (${blastDmg} 광역 피해)`,
      color: '#fb7185',
      until: w.elapsed + 1.8,
    };
    for (const other of w.fighters) {
      if (!other.alive || other.id === target.id) continue;
      if (Math.hypot(other.x - target.x, other.y - target.y) <= 138) {
        applyFighterDamage(w, other, target, blastDmg, true, true, events, '💣-');
      }
    }
  }
}

function triggerMonsterUltimate(
  w: AuctionBattleWorld,
  caster: FighterSimEntity,
  events: BattleStepEvents
) {
  if (!caster.alive || caster.ultUsed) return;
  caster.ultUsed = true;
  caster.ultReady = false;
  caster.dashTimer = 0.35;
  events.ultimates += 1;

  const enemies = w.fighters.filter((f) => f.alive && f.id !== caster.id);
  if (enemies.length === 0) return;

  const nearest = [...enemies].sort(
    (a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y)
  )[0];

  w.rings.push({
    x: caster.x,
    y: caster.y,
    r: 14,
    maxR: 140,
    color: caster.color,
    life: 0.45,
    maxLife: 0.45,
  });

  switch (caster.monsterId) {
    case 'goblin': {
      const dmg = Math.round(90 + Math.min(80, caster.gold * 0.3));
      caster.goldStolen += 30;
      addPopup(w, caster.x, caster.y - 16, '👑 +30G 강탈!', '#facc15', true);
      w.banner = {
        text: `👑 ${caster.nickname} 필살기 [황금 자루 강타]! (+30G 강탈)`,
        color: '#facc15',
        until: w.elapsed + 1.8,
      };
      if (nearest) {
        applyFighterDamage(w, nearest, caster, dmg, true, true, events, '💰-');
      }
      break;
    }
    case 'bombknight': {
      if (nearest) {
        caster.x = nearest.x + (caster.x < nearest.x ? -28 : 28);
        caster.y = nearest.y;
      }
      w.banner = {
        text: `💣 ${caster.nickname} 필살기 [대폭발 돌진]!`,
        color: '#fb7185',
        until: w.elapsed + 1.8,
      };
      events.explosions += 1;
      for (const e of enemies) {
        if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 155) {
          e.stunTimer = Math.max(e.stunTimer, 0.9);
          applyFighterDamage(w, e, caster, 135, true, true, events, '💥-');
        }
      }
      break;
    }
    case 'slime': {
      caster.shieldTimer = 1.25;
      let totalHeal = 0;
      w.banner = {
        text: `🔮 ${caster.nickname} 필살기 [대왕 젤리 흡수]!`,
        color: '#c084fc',
        until: w.elapsed + 1.8,
      };
      for (const e of enemies) {
        if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 155) {
          const before = e.hp;
          applyFighterDamage(w, e, caster, 85, true, false, events, '🔮-');
          totalHeal += Math.max(0, before - e.hp);
        }
      }
      if (totalHeal > 0) {
        caster.hp = Math.min(caster.maxHp, caster.hp + totalHeal);
        addPopup(w, caster.x, caster.y - 12, `+${totalHeal} 흡수!`, '#4ade80', true);
      }
      break;
    }
    case 'golem': {
      const dmg = 95 + caster.stats.armor * 3;
      w.banner = {
        text: `🐷 ${caster.nickname} 필살기 [대지 충격파]!`,
        color: '#94a3b8',
        until: w.elapsed + 1.8,
      };
      for (const e of enemies) {
        const dist = Math.hypot(e.x - caster.x, e.y - caster.y);
        if (dist <= 165) {
          const nx = (e.x - caster.x) / Math.max(1, dist);
          const ny = (e.y - caster.y) / Math.max(1, dist);
          e.x += nx * 38;
          e.y += ny * 38;
          e.stunTimer = Math.max(e.stunTimer, 1.3);
          applyFighterDamage(w, e, caster, dmg, true, true, events, '🔨-');
        }
      }
      break;
    }
    case 'gamblercat': {
      const dmg = Math.round(85 + w.rng() * 125);
      caster.atkBuffTimer = 3.0;
      w.banner = {
        text: `🎲 ${caster.nickname} 필살기 [잭팟 럭키 다이스]! (${dmg} 피해)`,
        color: '#fbbf24',
        until: w.elapsed + 1.8,
      };
      if (nearest) {
        w.arcs.push({
          pts: [{ x: caster.x, y: caster.y - 10 }, { x: nearest.x, y: nearest.y - 10 }],
          color: '#fde047',
          life: 0.28,
          maxLife: 0.28,
          width: 4,
        });
        applyFighterDamage(w, nearest, caster, dmg, true, true, events, '🃏-');
      }
      break;
    }
    case 'vampire': {
      let drained = 0;
      w.banner = {
        text: `🩸 ${caster.nickname} 필살기 [혈액 성배 폭풍]!`,
        color: '#e11d48',
        until: w.elapsed + 1.8,
      };
      for (const e of enemies) {
        if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 170) {
          const before = e.hp;
          applyFighterDamage(w, e, caster, 95, true, false, events, '🩸-');
          drained += Math.max(0, before - e.hp);
        }
      }
      const heal = Math.round(drained * 0.5);
      if (heal > 0) {
        caster.hp = Math.min(caster.maxHp, caster.hp + heal);
        addPopup(w, caster.x, caster.y - 12, `+${heal} 흡혈!`, '#fb7185', true);
      }
      break;
    }
    case 'mushroom': {
      w.banner = {
        text: `🍄 ${caster.nickname} 필살기 [맹독 포자 폭발]!`,
        color: '#f97316',
        until: w.elapsed + 1.8,
      };
      for (const e of enemies) {
        if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 165) {
          e.poisonTimer = 3.0;
          e.poisonTickAcc = 0;
          applyFighterDamage(w, e, caster, 70, true, false, events, '🍄-');
        }
      }
      break;
    }
    case 'hourglass': {
      w.banner = {
        text: `⏳ ${caster.nickname} 필살기 [타임 프리즈]! (전체 정지)`,
        color: '#38bdf8',
        until: w.elapsed + 1.9,
      };
      for (const e of enemies) {
        e.stunTimer = Math.max(e.stunTimer, 1.6);
        applyFighterDamage(w, e, caster, 85, true, false, events, '⏳-');
      }
      break;
    }
  }
}

export function stepAuctionBattleTick(
  w: AuctionBattleWorld,
  dt = 1 / 60
): BattleStepEvents {
  const events: BattleStepEvents = {
    hits: 0,
    crits: 0,
    explosions: 0,
    lightnings: 0,
    revives: 0,
    ultimates: 0,
    koCount: 0,
  };

  for (let i = w.popups.length - 1; i >= 0; i--) {
    const p = w.popups[i];
    p.y += p.vy * dt;
    p.vy *= 0.94;
    p.life -= dt;
    if (p.life <= 0) w.popups.splice(i, 1);
  }
  for (let i = w.sparks.length - 1; i >= 0; i--) {
    const s = w.sparks[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.92;
    s.vy *= 0.92;
    s.life -= dt;
    if (s.life <= 0) w.sparks.splice(i, 1);
  }
  for (let i = w.slashes.length - 1; i >= 0; i--) {
    w.slashes[i].life -= dt;
    if (w.slashes[i].life <= 0) w.slashes.splice(i, 1);
  }
  for (let i = w.arcs.length - 1; i >= 0; i--) {
    w.arcs[i].life -= dt;
    if (w.arcs[i].life <= 0) w.arcs.splice(i, 1);
  }
  for (let i = w.rings.length - 1; i >= 0; i--) {
    const r = w.rings[i];
    r.life -= dt;
    const t = 1 - Math.max(0, r.life / r.maxLife);
    r.r = 10 + (r.maxR - 10) * t;
    if (r.life <= 0) w.rings.splice(i, 1);
  }
  for (let i = w.meteors.length - 1; i >= 0; i--) {
    const m = w.meteors[i];
    m.life -= dt;
    const t = 1 - Math.max(0, m.life / m.maxLife);
    m.x = m.startX + (m.targetX - m.startX) * t;
    m.y = m.startY + (m.targetY - m.startY) * t;
    if (m.life <= 0) {
      w.meteors.splice(i, 1);
      events.explosions += 1;
      w.rings.push({
        x: m.targetX,
        y: m.targetY,
        r: 10,
        maxR: 92,
        color: '#f97316',
        life: 0.35,
        maxLife: 0.35,
      });
      addBurstSparks(w, m.targetX, m.targetY, '#fb923c', 16, 200);
      const caster = w.fighters.find((f) => f.id === m.attackerId) ?? null;
      for (const f of w.fighters) {
        if (!f.alive || f.id === m.attackerId) continue;
        if (Math.hypot(f.x - m.targetX, f.y - m.targetY) <= 95) {
          applyFighterDamage(w, f, caster, 120, true, true, events, '☄️-');
        }
      }
    }
  }

  if (w.finished) {
    w.finishHoldTimer += dt;
    return events;
  }

  w.elapsed += dt;

  // Trigger deterministic Space Active Ultimates at exact triggerAtSec
  for (let idx = 0; idx < w.scheduledUltimates.length; idx++) {
    if (w.triggeredUltIndices.has(idx)) continue;
    const ev = w.scheduledUltimates[idx];
    if (w.elapsed >= ev.triggerAtSec) {
      w.triggeredUltIndices.add(idx);
      const f = w.fighters.find((ft) => ft.id === ev.playerId);
      if (f) triggerMonsterUltimate(w, f, events);
    }
  }

  // Shrinking lava scale after 10s
  if (w.elapsed >= AUCTION_LAVA_START_SEC) {
    const shrinkT = Math.min(
      1,
      (w.elapsed - AUCTION_LAVA_START_SEC) /
        Math.max(1, AUCTION_BATTLE_MAX_SEC - AUCTION_LAVA_START_SEC)
    );
    w.lavaScale = 1 - (1 - AUCTION_MIN_LAVA_SCALE) * shrinkT;
  } else {
    w.lavaScale = 1;
  }

  // Trigger curse bombs at t >= 3.0s
  if (w.elapsed >= 3.0) {
    for (const f of w.fighters) {
      if (f.alive && f.stats.bombCursePct > 0 && !f.curseTriggered) {
        f.curseTriggered = true;
        events.explosions += 1;
        const curseDmg = Math.max(14, Math.round(f.maxHp * f.stats.bombCursePct));
        w.rings.push({
          x: f.x,
          y: f.y,
          r: 8,
          maxR: 68,
          color: '#ef4444',
          life: 0.4,
          maxLife: 0.4,
        });
        addBurstSparks(w, f.x, f.y, '#ef4444', 14, 175);
        w.banner = {
          text: `💣 ${f.nickname} 시한폭탄 조끼 폭발!`,
          color: '#fca5a5',
          until: w.elapsed + 1.8,
        };
        applyFighterDamage(w, f, null, curseDmg, true, true, events, '💣-');
      }
    }
  }

  const aliveFighters = w.fighters.filter((f) => f.alive);

  for (const f of aliveFighters) {
    if (!f.alive) continue;

    f.atkCooldown = Math.max(0, f.atkCooldown - dt);
    f.dashTimer = Math.max(0, f.dashTimer - dt);
    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.frostTimer = Math.max(0, f.frostTimer - dt);
    f.atkBuffTimer = Math.max(0, f.atkBuffTimer - dt);
    f.punchTimer = Math.max(0, f.punchTimer - dt);
    f.shieldTimer = Math.max(0, f.shieldTimer - dt);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);

    // HP Regeneration (Guardian Chalice)
    if (f.stats.regenPerSec > 0 && f.hp < f.maxHp) {
      f.hp = Math.min(f.maxHp, f.hp + f.stats.regenPerSec * dt);
    }

    // Poison damage (Mushroom ult)
    if (f.poisonTimer > 0) {
      f.poisonTimer = Math.max(0, f.poisonTimer - dt);
      f.poisonTickAcc += dt;
      if (f.poisonTickAcc >= 0.85) {
        f.poisonTickAcc -= 0.85;
        applyFighterDamage(w, f, null, 20, true, false, events, '☠️-');
        if (!f.alive) continue;
      }
    }

    // Slip curse (Slippery Banana)
    if (f.stats.slipCurse && f.stunTimer <= 0) {
      f.slipTimer -= dt;
      if (f.slipTimer <= 0) {
        f.slipTimer = 2.6 + w.rng() * 1.8;
        if (w.rng() < 0.55) {
          f.stunTimer = Math.max(f.stunTimer, 0.75);
          addPopup(w, f.x, f.y - 12, '🍌미끄러짐!', '#fde047', false);
        }
      }
    }

    // Meteor Scroll (every 4.5s, 3.6s for Hourglass)
    if (f.stats.meteorScroll && f.stunTimer <= 0) {
      f.meteorTimer -= dt;
      if (f.meteorTimer <= 0) {
        f.meteorTimer = f.monsterId === 'hourglass' ? 3.6 : 4.5;
        const highHpTarget = aliveFighters
          .filter((o) => o.alive && o.id !== f.id)
          .sort((a, b) => b.hp - a.hp)[0];
        if (highHpTarget) {
          w.meteors.push({
            startX: highHpTarget.x - 45,
            startY: highHpTarget.y - 180,
            targetX: highHpTarget.x,
            targetY: highHpTarget.y,
            x: highHpTarget.x - 45,
            y: highHpTarget.y - 180,
            life: 0.42,
            maxLife: 0.42,
            attackerId: f.id,
          });
        }
      }
    }

    // Lava ring elliptical check
    const safeRx = Math.max(36, AUCTION_ARENA_RX * w.lavaScale);
    const safeRy = Math.max(24, AUCTION_ARENA_RY * w.lavaScale);
    const ellipNorm = Math.hypot((f.x - AUCTION_ARENA_CX) / safeRx, (f.y - AUCTION_ARENA_CY) / safeRy);
    if (ellipNorm > 0.96) {
      const burnPerSec = Math.max(18, f.maxHp * 0.22);
      f.hp = Math.max(0, f.hp - burnPerSec * dt);
      if (Math.floor((w.elapsed - dt) * 3) !== Math.floor(w.elapsed * 3)) {
        addPopup(w, f.x, f.y - 12, '🔥용암', '#fb923c', false);
      }
      if (f.hp <= 0) {
        handlePossibleDeath(w, f, events);
        continue;
      }
    }

    // Nearest target
    let nearest: FighterSimEntity | null = null;
    let nearestDist = Number.POSITIVE_INFINITY;
    for (const other of aliveFighters) {
      if (!other.alive || other.id === f.id) continue;
      const d = Math.hypot(other.x - f.x, other.y - f.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = other;
      }
    }
    if (!nearest) continue;
    f.targetId = nearest.id;

    const dx = nearest.x - f.x;
    const dy = nearest.y - f.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    if (Math.abs(dx) > 2) f.facing = dx >= 0 ? 1 : -1;

    const isBerserk = f.monsterId === 'mushroom' && f.hp <= f.maxHp * 0.5;
    const speedFactor =
      (f.frostTimer > 0 ? 0.65 : 1.0) *
      (f.atkBuffTimer > 0 ? 1.25 : 1.0) *
      (isBerserk ? 1.2 : 1.0);

    let moveX = (dx / dist) * f.stats.moveSpeed * speedFactor;
    let moveY = (dy / dist) * f.stats.moveSpeed * speedFactor;

    if (ellipNorm > 0.85) {
      const toCenterDist = Math.max(1, Math.hypot(AUCTION_ARENA_CX - f.x, AUCTION_ARENA_CY - f.y));
      moveX += ((AUCTION_ARENA_CX - f.x) / toCenterDist) * f.stats.moveSpeed * 1.15;
      moveY += ((AUCTION_ARENA_CY - f.y) / toCenterDist) * f.stats.moveSpeed * 1.15;
    }

    if (f.stunTimer <= 0) {
      if (dist > f.stats.range * 0.78) {
        const dashBoost = f.dashTimer > 0 ? 1.6 : 1;
        f.vx = moveX * dashBoost;
        f.vy = moveY * dashBoost;
      } else {
        f.vx *= 0.75;
        f.vy *= 0.75;
      }
    } else {
      f.vx *= 0.85;
      f.vy *= 0.85;
    }

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Clamp cleanly inside outer elliptical stage
    const ex = (f.x - AUCTION_ARENA_CX) / (AUCTION_ARENA_RX - 14);
    const ey = (f.y - AUCTION_ARENA_CY) / (AUCTION_ARENA_RY - 10);
    const eNorm = Math.hypot(ex, ey);
    if (eNorm > 1) {
      f.x = AUCTION_ARENA_CX + (ex / eNorm) * (AUCTION_ARENA_RX - 14);
      f.y = AUCTION_ARENA_CY + (ey / eNorm) * (AUCTION_ARENA_RY - 10);
    }

    // Attack
    const atkSpdFactor =
      (f.frostTimer > 0 ? 0.65 : 1.0) *
      (f.atkBuffTimer > 0 ? 1.6 : 1.0) *
      (isBerserk ? 1.35 : 1.0);
    if (f.stunTimer <= 0 && dist <= f.stats.range + 10 && f.atkCooldown <= 0) {
      f.atkCooldown = 1 / Math.max(0.35, f.stats.atkSpeed * atkSpdFactor);
      f.dashTimer = 0.24;
      f.attackCounter += 1;

      f.x += (dx / dist) * 10;
      f.y += (dy / dist) * 8;

      const isCrit = w.rng() < f.stats.critChance;
      const atkBonus = isBerserk ? 1.35 : 1.0;
      const dmg = f.stats.atk * atkBonus * (isCrit ? f.stats.critMult : 0.92 + w.rng() * 0.16);
      events.hits += 1;
      if (isCrit) events.crits += 1;

      w.slashes.push({
        x: (f.x + nearest.x) * 0.5,
        y: (f.y + nearest.y) * 0.5 - 6,
        angle: Math.atan2(dy, dx),
        color: isCrit ? '#fde047' : f.color,
        radius: isCrit ? 32 : 24,
        life: 0.14,
        maxLife: 0.14,
      });

      if (isCrit) {
        nearest.x += (dx / dist) * 12;
        nearest.y += (dy / dist) * 10;
        nearest.stunTimer = Math.max(nearest.stunTimer, 0.14);
      }

      applyFighterDamage(w, nearest, f, dmg, false, isCrit, events);

      // Chain Lightning (always or every 3rd hit)
      if (f.stats.chainAlways || (f.stats.chainLightning && f.attackCounter % 3 === 0)) {
        events.lightnings += 1;
        const zapTargets = aliveFighters
          .filter((o) => o.alive && o.id !== f.id && o.id !== nearest!.id)
          .sort(
            (a, b) =>
              Math.hypot(a.x - nearest!.x, a.y - nearest!.y) -
              Math.hypot(b.x - nearest!.x, b.y - nearest!.y)
          )
          .slice(0, f.stats.chainAlways ? 2 : 1);

        const pts: Array<{ x: number; y: number }> = [
          { x: f.x, y: f.y - 8 },
          { x: nearest.x, y: nearest.y - 8 },
        ];
        const zapDmg = Math.max(8, Math.round(f.stats.atk * 0.7));
        for (const zt of zapTargets) {
          pts.push({ x: zt.x, y: zt.y - 8 });
          applyFighterDamage(w, zt, f, zapDmg, true, false, events, '⚡-');
        }
        if (pts.length >= 2) {
          w.arcs.push({
            pts,
            color: '#38bdf8',
            life: 0.22,
            maxLife: 0.22,
            width: 3,
          });
        }
      }
    }
  }

  for (let i = 0; i < aliveFighters.length; i++) {
    const a = aliveFighters[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < aliveFighters.length; j++) {
      const b = aliveFighters[j];
      if (!b.alive) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01 && dist < 38) {
        const push = (38 - dist) * 0.45;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  const remaining = w.fighters.filter((f) => f.alive);
  if (remaining.length <= 1 || w.elapsed >= AUCTION_BATTLE_MAX_SEC) {
    w.finished = true;
  }

  return events;
}

export function computeAuctionBattleSummary(
  players: AuctionPlayerState[],
  seed: number,
  ultimates: AuctionUltimateEvent[] = []
): AuctionBattleSummary {
  const world = createAuctionBattleWorld(players, seed, ultimates);
  let guard = 0;
  const maxSteps = Math.ceil(AUCTION_BATTLE_MAX_SEC * 60) + 5;
  while (!world.finished && guard < maxSteps) {
    stepAuctionBattleTick(world, 1 / 60);
    guard++;
  }

  const aliveSorted = world.fighters
    .filter((f) => f.alive)
    .sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp || b.damageDealt - a.damageDealt);

  const koReversed = [...world.koOrder]
    .reverse()
    .map((id) => world.fighters.find((f) => f.id === id)!)
    .filter(Boolean);

  const alreadyEliminatedPlayers = players.filter((p) => !p.alive).map((p) => p.id);

  const rankings = [
    ...aliveSorted.map((f) => f.id),
    ...koReversed.map((f) => f.id),
    ...alreadyEliminatedPlayers,
  ];

  const koTimes: Record<string, number> = {};
  const damageDealt: Record<string, number> = {};
  const goldStolen: Record<string, number> = {};
  for (const f of world.fighters) {
    koTimes[f.id] = f.alive ? world.elapsed : f.koAt;
    damageDealt[f.id] = Math.round(f.damageDealt);
    if (f.goldStolen > 0) goldStolen[f.id] = f.goldStolen;
  }

  return {
    rankings,
    koTimes,
    damageDealt,
    goldStolen,
    durationSec: Number(world.elapsed.toFixed(2)),
  };
}

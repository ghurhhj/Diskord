import type {
  TdsDifficulty,
  TdsEnemyKind,
  TdsMapId,
  TdsPlacedTower,
  TdsTowerId,
} from '../../types/game';

export const TDS_WORLD_W = 960;
export const TDS_WORLD_H = 540;
export const TDS_ROAD_HALF_W = 22; // 44px total road width
export const TDS_TOWER_RADIUS = 20;
export const TDS_TOWER_CLEARANCE = 40; // 2 * 20px tower collision radius
export const TDS_ROAD_CLEARANCE = TDS_ROAD_HALF_W; // 44px-wide road exclusion mask (22px half width)

export interface TdsLevelSpec {
  upgradeCost: number; // cost to upgrade FROM previous level TO this level (0 for Lv.0)
  damage: number;
  range: number;
  cooldown: number; // seconds
  hidden: boolean;
  desc: string;
}

export interface TdsTowerDef {
  id: TdsTowerId;
  sheet: 'animals' | 'humans';
  row: number;
  name: string;
  heroName: string;
  roleTag: string; // Spoiler-free base role tag shown in shop & Lv.0~2
  heroRoleTag: string; // Revealed only at Lv.3+
  shopCost: number; // 0 = free starter
  placeCost: number;
  maxPerPlayer: number;
  accentColor: string;
  heroColor: string;
  levels: [
    TdsLevelSpec,
    TdsLevelSpec,
    TdsLevelSpec,
    TdsLevelSpec,
    TdsLevelSpec,
    TdsLevelSpec,
  ];
}

export const TDS_TOWER_ORDER: TdsTowerId[] = [
  'guinea',
  'spaniel',
  'ostrich',
  'dohyun',
  'woobin',
  'siyoon',
  'gibeom',
];

export const TDS_STARTER_TOWERS: TdsTowerId[] = ['guinea', 'spaniel', 'ostrich'];

const UPGRADE_MULTS = [0, 1, 1.7, 3.0, 5.2, 8.5] as const;

function scaleDmg(baseDmg: number, level: number): number {
  return Math.round(baseDmg * Math.pow(1.45, level));
}

function scaleRange(baseRange: number, level: number): number {
  return Math.round(baseRange * Math.pow(1.05, level));
}

function scaleUpgradeCost(baseUpgrade: number, level: number): number {
  if (level <= 0) return 0;
  return Math.round(baseUpgrade * (UPGRADE_MULTS[level] ?? 1));
}

export const TDS_TOWER_DEFS: Record<TdsTowerId, TdsTowerDef> = {
  guinea: {
    id: 'guinea',
    sheet: 'animals',
    row: 0,
    name: '기니피그',
    heroName: '캡틴 기니피그',
    roleTag: '초고속 연사',
    heroRoleTag: '별 방패 3연쇄 반사',
    shopCost: 0,
    placeCost: 100,
    maxPerPlayer: 8,
    accentColor: '#f59e0b',
    heroColor: '#3b82f6',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(120, 0),
        damage: scaleDmg(9, 0),
        range: scaleRange(105, 0),
        cooldown: 0.52,
        hidden: false,
        desc: '해바라기씨 & 당근 조각 빠른 연사',
      },
      {
        upgradeCost: scaleUpgradeCost(120, 1),
        damage: scaleDmg(9, 1),
        range: scaleRange(105, 1),
        cooldown: 0.49,
        hidden: false,
        desc: '아작아작 속사 연격 강화',
      },
      {
        upgradeCost: scaleUpgradeCost(120, 2),
        damage: scaleDmg(9, 2),
        range: scaleRange(105, 2),
        cooldown: 0.46,
        hidden: true,
        desc: '은신 감지 해금 + 고속 탄환 연사',
      },
      {
        upgradeCost: scaleUpgradeCost(120, 3),
        damage: scaleDmg(9, 3),
        range: scaleRange(105, 3),
        cooldown: 0.44,
        hidden: true,
        desc: '캡틴 각성! 최대 3명 튕기는 별 방패 (80% 연쇄 피해)',
      },
      {
        upgradeCost: scaleUpgradeCost(120, 4),
        damage: scaleDmg(9, 4),
        range: scaleRange(105, 4),
        cooldown: 0.41,
        hidden: true,
        desc: '고출력 비브라늄 별 방패 3연쇄 반사',
      },
      {
        upgradeCost: scaleUpgradeCost(120, 5),
        damage: scaleDmg(9, 5),
        range: scaleRange(105, 5),
        cooldown: 0.38,
        hidden: true,
        desc: '쌍둥이 불꽃 방패 + 4타마다 140 광역 푸른 충격파',
      },
    ],
  },
  spaniel: {
    id: 'spaniel',
    sheet: 'animals',
    row: 1,
    name: '코커스패니얼',
    heroName: '헐크 스패니얼',
    roleTag: '근접 광역 강타',
    heroRoleTag: '감마 스매시 · 기절',
    shopCost: 0,
    placeCost: 200,
    maxPerPlayer: 8,
    accentColor: '#a855f7',
    heroColor: '#22c55e',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(220, 0),
        damage: scaleDmg(22, 0),
        range: scaleRange(85, 0),
        cooldown: 1.3,
        hidden: false,
        desc: '점프 후 짖기 & 50px 폭발 흙먼지 강타',
      },
      {
        upgradeCost: scaleUpgradeCost(220, 1),
        damage: scaleDmg(22, 1),
        range: scaleRange(85, 1),
        cooldown: 1.24,
        hidden: false,
        desc: '더 강력한 50px 모래·뼈다귀 범위 강타',
      },
      {
        upgradeCost: scaleUpgradeCost(220, 2),
        damage: scaleDmg(22, 2),
        range: scaleRange(85, 2),
        cooldown: 1.18,
        hidden: false,
        desc: '땅울림 왈왈 음파 파동 강화',
      },
      {
        upgradeCost: scaleUpgradeCost(220, 3),
        damage: scaleDmg(22, 3),
        range: scaleRange(85, 3),
        cooldown: 1.12,
        hidden: true,
        desc: '헐크 각성! 감마 점프 스매시 + 0.6초 기절 (면역 4초)',
      },
      {
        upgradeCost: scaleUpgradeCost(220, 4),
        damage: scaleDmg(22, 4),
        range: scaleRange(85, 4),
        cooldown: 1.06,
        hidden: true,
        desc: '이중 네온 그린 감마 충격파 + 0.6초 기절',
      },
      {
        upgradeCost: scaleUpgradeCost(220, 5),
        damage: scaleDmg(22, 5),
        range: scaleRange(85, 5),
        cooldown: 1.0,
        hidden: true,
        desc: '85px 3중 감마 분쇄 크레이터 + 0.6초 기절',
      },
    ],
  },
  ostrich: {
    id: 'ostrich',
    sheet: 'animals',
    row: 2,
    name: '타조',
    heroName: '호크아이 타조',
    roleTag: '장거리 · 방어 무시',
    heroRoleTag: '관통 보라 화살 · 폭발',
    shopCost: 0,
    placeCost: 240,
    maxPerPlayer: 8,
    accentColor: '#fb923c',
    heroColor: '#a855f7',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(260, 0),
        damage: scaleDmg(30, 0),
        range: scaleRange(165, 0),
        cooldown: 1.8,
        hidden: false,
        desc: '방어력 무시 장거리 부리 쪼기 저격',
      },
      {
        upgradeCost: scaleUpgradeCost(260, 1),
        damage: scaleDmg(30, 1),
        range: scaleRange(165, 1),
        cooldown: 1.7,
        hidden: false,
        desc: '날카로운 깃털 창 저격 + 사거리 확장',
      },
      {
        upgradeCost: scaleUpgradeCost(260, 2),
        damage: scaleDmg(30, 2),
        range: scaleRange(165, 2),
        cooldown: 1.6,
        hidden: true,
        desc: '은신 감지 해금 + 방어 무시 정밀 저격',
      },
      {
        upgradeCost: scaleUpgradeCost(260, 3),
        damage: scaleDmg(30, 3),
        range: scaleRange(165, 3),
        cooldown: 1.48,
        hidden: true,
        desc: '호크아이 각성! 최대 2명 관통 보라 화살',
      },
      {
        upgradeCost: scaleUpgradeCost(260, 4),
        damage: scaleDmg(30, 4),
        range: scaleRange(165, 4),
        cooldown: 1.38,
        hidden: true,
        desc: '초음속 보라 에너지 2중 관통 저격',
      },
      {
        upgradeCost: scaleUpgradeCost(260, 5),
        damage: scaleDmg(30, 5),
        range: scaleRange(165, 5),
        cooldown: 1.28,
        hidden: true,
        desc: '2명 관통 보라 화살 + 끝단 160 광역 폭발',
      },
    ],
  },
  dohyun: {
    id: 'dohyun',
    sheet: 'humans',
    row: 0,
    name: '알파메일 도현',
    heroName: '스파이더 도현',
    roleTag: '둔화 서포터',
    heroRoleTag: '거미줄 폭탄 · 감전 마비',
    shopCost: 300,
    placeCost: 180,
    maxPerPlayer: 8,
    accentColor: '#64748b',
    heroColor: '#ef4444',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(180, 0),
        damage: scaleDmg(10, 0),
        range: scaleRange(115, 0),
        cooldown: 1.1,
        hidden: false,
        desc: '하품파 & 보풀 탄환 (45% 둔화 2.5s / 보스 25%)',
      },
      {
        upgradeCost: scaleUpgradeCost(180, 1),
        damage: scaleDmg(10, 1),
        range: scaleRange(115, 1),
        cooldown: 1.04,
        hidden: true,
        desc: '은신 감지 + 묵직한 피곤 둔화 파동',
      },
      {
        upgradeCost: scaleUpgradeCost(180, 2),
        damage: scaleDmg(10, 2),
        range: scaleRange(115, 2),
        cooldown: 0.98,
        hidden: true,
        desc: '광역 하품 웨이브로 이동 속도 억제',
      },
      {
        upgradeCost: scaleUpgradeCost(180, 3),
        damage: scaleDmg(10, 3),
        range: scaleRange(115, 3),
        cooldown: 0.92,
        hidden: true,
        desc: '스파이더 각성! 60px 거미줄 폭탄 (55% 둔화)',
      },
      {
        upgradeCost: scaleUpgradeCost(180, 4),
        damage: scaleDmg(10, 4),
        range: scaleRange(115, 4),
        cooldown: 0.86,
        hidden: true,
        desc: '넓은 거미줄 덫 + 빠른 웹 연사 (55% 둔화)',
      },
      {
        upgradeCost: scaleUpgradeCost(180, 5),
        damage: scaleDmg(10, 5),
        range: scaleRange(115, 5),
        cooldown: 0.8,
        hidden: true,
        desc: '테이저 감전 거미줄 (0.8초 마비 + 4초 스턴 면역)',
      },
    ],
  },
  woobin: {
    id: 'woobin',
    sheet: 'humans',
    row: 1,
    name: '폐급우빈',
    heroName: '아이언 우빈',
    roleTag: '와플 투척 딜러',
    heroRoleTag: '리펄서 레이저 · 유니빔',
    shopCost: 500,
    placeCost: 350,
    maxPerPlayer: 8,
    accentColor: '#d97706',
    heroColor: '#06b6d4',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(400, 0),
        damage: scaleDmg(34, 0),
        range: scaleRange(125, 0),
        cooldown: 0.78,
        hidden: false,
        desc: '안경 반짝! 격자 버터와플 과자 파편 투척',
      },
      {
        upgradeCost: scaleUpgradeCost(400, 1),
        damage: scaleDmg(34, 1),
        range: scaleRange(125, 1),
        cooldown: 0.74,
        hidden: false,
        desc: '바삭 버터와플 고속 투척 + 부스러기 피해',
      },
      {
        upgradeCost: scaleUpgradeCost(400, 2),
        damage: scaleDmg(34, 2),
        range: scaleRange(125, 2),
        cooldown: 0.7,
        hidden: true,
        desc: '안경 빛 번쩍(은신 감지) + 황금 와플 연타',
      },
      {
        upgradeCost: scaleUpgradeCost(400, 3),
        damage: scaleDmg(34, 3),
        range: scaleRange(125, 3),
        cooldown: 0.65,
        hidden: true,
        desc: '아이언 각성! 손바닥 시안 리펄서 레이저 빔',
      },
      {
        upgradeCost: scaleUpgradeCost(400, 4),
        damage: scaleDmg(34, 4),
        range: scaleRange(125, 4),
        cooldown: 0.6,
        hidden: true,
        desc: '초고출력 아크 리펄서 연속 발사',
      },
      {
        upgradeCost: scaleUpgradeCost(400, 5),
        damage: scaleDmg(34, 5),
        range: scaleRange(125, 5),
        cooldown: 0.55,
        hidden: true,
        desc: '5타마다 520 DMG 가슴 유니빔 관통 레이저포',
      },
    ],
  },
  siyoon: {
    id: 'siyoon',
    sheet: 'humans',
    row: 3,
    name: '담배시윤',
    heroName: '닥터 시윤',
    roleTag: '웨이브 자금 · 화상 (최대 3기)',
    heroRoleTag: '미스틱 만다라 공속 오라',
    shopCost: 800,
    placeCost: 300,
    maxPerPlayer: 3,
    accentColor: '#14b8a6',
    heroColor: '#f59e0b',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(350, 0),
        damage: scaleDmg(6, 0),
        range: scaleRange(115, 0),
        cooldown: 1.4,
        hidden: false,
        desc: '연기 고리 화상 공격 + 매 웨이브 +$130',
      },
      {
        upgradeCost: scaleUpgradeCost(350, 1),
        damage: scaleDmg(6, 1),
        range: scaleRange(115, 1),
        cooldown: 1.32,
        hidden: false,
        desc: '연기 도넛 확산 + 매 웨이브 +$250',
      },
      {
        upgradeCost: scaleUpgradeCost(350, 2),
        damage: scaleDmg(6, 2),
        range: scaleRange(115, 2),
        cooldown: 1.24,
        hidden: false,
        desc: '진한 연무 화상 둔화 + 매 웨이브 +$420',
      },
      {
        upgradeCost: scaleUpgradeCost(350, 3),
        damage: scaleDmg(6, 3),
        range: scaleRange(115, 3),
        cooldown: 1.15,
        hidden: true,
        desc: '닥터 각성! 주변 공속+25%·은신감지 오라 + $700',
      },
      {
        upgradeCost: scaleUpgradeCost(350, 4),
        damage: scaleDmg(6, 4),
        range: scaleRange(115, 4),
        cooldown: 1.06,
        hidden: true,
        desc: '황금 미스틱 만다라 공명 (공속+25%) + $1,100',
      },
      {
        upgradeCost: scaleUpgradeCost(350, 5),
        damage: scaleDmg(6, 5),
        range: scaleRange(115, 5),
        cooldown: 0.96,
        hidden: true,
        desc: '이중 엘드리치 채찍 + 공속 +40% 오라 + $1,750',
      },
    ],
  },
  gibeom: {
    id: 'gibeom',
    sheet: 'humans',
    row: 2,
    name: '출정 기범',
    heroName: '토르 기범',
    roleTag: '강력 근접 슬램 (최대 4기)',
    heroRoleTag: '묠니르 연쇄 번개 · 뇌우',
    shopCost: 1000,
    placeCost: 750,
    maxPerPlayer: 4,
    accentColor: '#fb7185',
    heroColor: '#38bdf8',
    levels: [
      {
        upgradeCost: scaleUpgradeCost(800, 0),
        damage: scaleDmg(80, 0),
        range: scaleRange(95, 0),
        cooldown: 1.55,
        hidden: false,
        desc: '통통 배치기 바디슬램 (주황 지진파 + 넉백)',
      },
      {
        upgradeCost: scaleUpgradeCost(800, 1),
        damage: scaleDmg(80, 1),
        range: scaleRange(95, 1),
        cooldown: 1.48,
        hidden: false,
        desc: '강력한 출정 몸통박치기 광역 충격파',
      },
      {
        upgradeCost: scaleUpgradeCost(800, 2),
        damage: scaleDmg(80, 2),
        range: scaleRange(95, 2),
        cooldown: 1.4,
        hidden: false,
        desc: '대지 흔들기 광역 넉백 파동',
      },
      {
        upgradeCost: scaleUpgradeCost(800, 3),
        damage: scaleDmg(80, 3),
        range: scaleRange(95, 3),
        cooldown: 1.3,
        hidden: true,
        desc: '토르 각성! 묠니르 최대 4명 푸른 연쇄 번개',
      },
      {
        upgradeCost: scaleUpgradeCost(800, 4),
        damage: scaleDmg(80, 4),
        range: scaleRange(95, 4),
        cooldown: 1.22,
        hidden: true,
        desc: '천둥의 신 4연쇄 번개 + 감전 둔화',
      },
      {
        upgradeCost: scaleUpgradeCost(800, 5),
        damage: scaleDmg(80, 5),
        range: scaleRange(95, 5),
        cooldown: 1.12,
        hidden: true,
        desc: '비프로스트 뇌우 기둥 + 보스 추가 피해 +60%',
      },
    ],
  },
};

export interface TdsObstacleZone {
  kind: 'circle' | 'rect';
  x: number;
  y: number;
  r?: number;
  w?: number;
  h?: number;
  visual: 'pond' | 'grove' | 'mesa' | 'glacier' | 'lava' | 'neonPillar' | 'ruin' | 'reactor';
}

export interface TdsBuildableRect {
  x: number;
  y: number;
  w: number;
  h: number;
  visual: 'dock' | 'island';
}

export interface TdsMapDef {
  id: TdsMapId;
  name: string;
  subtitle: string;
  mapImage?: string;
  bgColor: string;
  tileA: string;
  tileB: string;
  roadOuter: string;
  roadInner: string;
  roadEdge: string;
  accentColor: string;
  lanes: Array<Array<{ x: number; y: number }>>;
  waypoints: Array<{ x: number; y: number }>; // primary lane
  unbuildableZones: TdsObstacleZone[];
  buildableZones?: TdsBuildableRect[]; // If defined (e.g. pirate), towers can ONLY be built inside these rects
  props: Array<{
    x: number;
    y: number;
    kind: 'tree' | 'rock' | 'cactus' | 'crystal' | 'lava' | 'neon' | 'crate' | 'star';
    size: number;
  }>;
}

const MEADOW_LANE_0 = [
  { x: 42, y: 162 },
  { x: 782, y: 162 },
  { x: 782, y: 245 },
  { x: 198, y: 245 },
  { x: 198, y: 365 },
  { x: 745, y: 365 },
  { x: 810, y: 445 },
  { x: 880, y: 455 },
];

const DESERT_LANE_0 = [
  { x: 315, y: 28 },
  { x: 335, y: 112 },
  { x: 665, y: 118 },
  { x: 665, y: 222 },
  { x: 335, y: 228 },
  { x: 335, y: 332 },
  { x: 682, y: 338 },
  { x: 682, y: 442 },
  { x: 385, y: 455 },
  { x: 375, y: 512 },
];

const SNOW_LANE_0 = [
  { x: 32, y: 248 },
  { x: 72, y: 248 },
  { x: 72, y: 112 },
  { x: 915, y: 112 },
  { x: 915, y: 278 },
  { x: 625, y: 278 },
  { x: 575, y: 278 },
  { x: 480, y: 278 },
];

const NEON_LANE_0 = [
  { x: 38, y: 260 },
  { x: 245, y: 260 },
  { x: 325, y: 175 },
  { x: 425, y: 185 },
  { x: 535, y: 315 },
  { x: 650, y: 390 },
  { x: 785, y: 365 },
  { x: 835, y: 265 },
  { x: 780, y: 170 },
  { x: 645, y: 165 },
  { x: 535, y: 255 },
  { x: 425, y: 365 },
  { x: 280, y: 390 },
  { x: 165, y: 325 },
  { x: 165, y: 260 },
  { x: 535, y: 315 },
  { x: 885, y: 305 },
];

const FOREST_LANE_0 = [
  { x: 75, y: 95 },
  { x: 285, y: 160 },
  { x: 480, y: 285 },
  { x: 905, y: 285 },
];

const FOREST_LANE_1 = [
  { x: 75, y: 430 },
  { x: 285, y: 375 },
  { x: 480, y: 285 },
  { x: 905, y: 285 },
];

export const TDS_MAP_DEFS: Record<TdsMapId, TdsMapDef> = {
  meadow: {
    id: 'meadow',
    name: '🌿 초원 교차로',
    subtitle: '아름다운 숲속 다리에서 푸른 차원 포탈까지 이어지는 S자 흙길',
    mapImage: '/maps/grass.webp',
    bgColor: '#2d5a27',
    tileA: '#35692e',
    tileB: '#2b5526',
    roadOuter: '#785535',
    roadInner: '#b58654',
    roadEdge: '#5c3f26',
    accentColor: '#86efac',
    lanes: [MEADOW_LANE_0],
    waypoints: MEADOW_LANE_0,
    unbuildableZones: [{ kind: 'circle', x: 865, y: 445, r: 34, visual: 'pond' }],
    props: [],
  },
  desert: {
    id: 'desert',
    name: '🏜️ 사막 협곡',
    subtitle: '선인장과 공룡 뼈 사이를 굽이치는 사암 협곡 S자 방어선',
    mapImage: '/maps/desert.webp',
    bgColor: '#b47b38',
    tileA: '#c28741',
    tileB: '#a97030',
    roadOuter: '#7c4d24',
    roadInner: '#e6be7a',
    roadEdge: '#5c3617',
    accentColor: '#fde047',
    lanes: [DESERT_LANE_0],
    waypoints: DESERT_LANE_0,
    unbuildableZones: [],
    props: [],
  },
  snow: {
    id: 'snow',
    name: '❄️ 설원 기지',
    subtitle: '얼음 외곽 순환로를 돌아 중앙 수정 코어로 향하는 설원 요새',
    mapImage: '/maps/snow.webp',
    bgColor: '#9dbbd4',
    tileA: '#adc9e0',
    tileB: '#8fb0cc',
    roadOuter: '#476885',
    roadInner: '#d8ebf8',
    roadEdge: '#324d66',
    accentColor: '#7dd3fc',
    lanes: [SNOW_LANE_0],
    waypoints: SNOW_LANE_0,
    unbuildableZones: [{ kind: 'circle', x: 480, y: 268, r: 42, visual: 'glacier' }],
    props: [],
  },
  neon: {
    id: 'neon',
    name: '🏙️ 네온 시티',
    subtitle: '중앙 교차로에서 적이 두 번 지나는 진정한 8자 무한 루프 도시',
    mapImage: '/maps/neon.webp',
    bgColor: '#121329',
    tileA: '#171936',
    tileB: '#101124',
    roadOuter: '#06b6d4',
    roadInner: '#26293e',
    roadEdge: '#ec4899',
    accentColor: '#22d3ee',
    lanes: [NEON_LANE_0],
    waypoints: NEON_LANE_0,
    unbuildableZones: [],
    props: [],
  },
  forest: {
    id: 'forest',
    name: '🌲 고대 유적 숲',
    subtitle: '좌상단·좌하단 두 포탈에서 출발해 중앙 룬 제단에서 합류하는 숲길',
    mapImage: '/maps/forest.webp',
    bgColor: '#1b3b2b',
    tileA: '#224735',
    tileB: '#183325',
    roadOuter: '#44574c',
    roadInner: '#8a998d',
    roadEdge: '#2c3b32',
    accentColor: '#34d399',
    lanes: [FOREST_LANE_0, FOREST_LANE_1],
    waypoints: FOREST_LANE_0,
    unbuildableZones: [
      { kind: 'circle', x: 480, y: 285, r: 40, visual: 'ruin' },
      { kind: 'rect', x: 865, y: 15, w: 95, h: 185, visual: 'pond' },
      { kind: 'rect', x: 745, y: 390, w: 195, h: 150, visual: 'pond' },
    ],
    props: [],
  },
};

export const TDS_ALL_MAP_IDS: TdsMapId[] = [
  'meadow',
  'desert',
  'snow',
  'neon',
  'forest',
];

export function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

const roadMaskCache = new Map<string, Uint8Array>();

function buildRoadMaskFromLanes(lanes: Array<Array<{ x: number; y: number }>>): Uint8Array | null {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = TDS_WORLD_W;
    c.height = TDS_WORLD_H;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, TDS_WORLD_W, TDS_WORLD_H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = TDS_ROAD_HALF_W * 2; // 44px-wide road placement exclusion mask
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const lane of lanes) {
      if (lane.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(lane[0].x, lane[0].y);
      for (let i = 1; i < lane.length; i++) {
        ctx.lineTo(lane[i].x, lane[i].y);
      }
      ctx.stroke();
    }
    const imgData = ctx.getImageData(0, 0, TDS_WORLD_W, TDS_WORLD_H).data;
    const mask = new Uint8Array(TDS_WORLD_W * TDS_WORLD_H);
    for (let i = 0; i < mask.length; i++) {
      mask[i] = imgData[i * 4 + 3] > 0 ? 1 : 0;
    }
    return mask;
  } catch {
    return null;
  }
}

export function rebuildTdsRoadMask(
  mapId: TdsMapId,
  customLanes?: Array<Array<{ x: number; y: number }>>
): Uint8Array | null {
  const map = TDS_MAP_DEFS[mapId] ?? TDS_MAP_DEFS.meadow;
  const lanes = customLanes && customLanes.length > 0 ? customLanes : map.lanes;
  const key = `${mapId}:${JSON.stringify(lanes)}`;
  const built = buildRoadMaskFromLanes(lanes);
  if (built) {
    if (roadMaskCache.size > 24) roadMaskCache.clear();
    roadMaskCache.set(key, built);
  }
  return built;
}

export function getTdsRoadMask(
  mapId: TdsMapId,
  customLanes?: Array<Array<{ x: number; y: number }>>
): Uint8Array | null {
  const map = TDS_MAP_DEFS[mapId] ?? TDS_MAP_DEFS.meadow;
  const lanes = customLanes && customLanes.length > 0 ? customLanes : map.lanes;
  const key = `${mapId}:${JSON.stringify(lanes)}`;
  const cached = roadMaskCache.get(key);
  if (cached) return cached;
  return rebuildTdsRoadMask(mapId, lanes);
}

export function isValidTdsBuildSpot(
  mapId: TdsMapId,
  x: number,
  y: number,
  existingTowers: TdsPlacedTower[],
  customLanes?: Array<Array<{ x: number; y: number }>>
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (x < 28 || x > TDS_WORLD_W - 28 || y < 28 || y > TDS_WORLD_H - 28) return false;

  const map = TDS_MAP_DEFS[mapId] ?? TDS_MAP_DEFS.meadow;

  // If map restricts placement to specific docks/islands (e.g. pirate ocean map)
  if (map.buildableZones && map.buildableZones.length > 0) {
    const insideAny = map.buildableZones.some(
      (z) => x >= z.x + 14 && x <= z.x + z.w - 14 && y >= z.y + 14 && y <= z.y + z.h - 14
    );
    if (!insideAny) return false;
  }

  // Must stay clear of ALL lanes via 44px-wide road placement exclusion mask (with segment fallback)
  const lanesToCheck = customLanes && customLanes.length > 0 ? customLanes : map.lanes;
  const roadMask = getTdsRoadMask(mapId, lanesToCheck);
  if (roadMask) {
    const mx = Math.max(0, Math.min(TDS_WORLD_W - 1, Math.round(x)));
    const my = Math.max(0, Math.min(TDS_WORLD_H - 1, Math.round(y)));
    if (roadMask[my * TDS_WORLD_W + mx] === 1) {
      return false;
    }
  } else {
    for (const lane of lanesToCheck) {
      for (let i = 0; i < lane.length - 1; i++) {
        const a = lane[i];
        const b = lane[i + 1];
        if (distancePointToSegment(x, y, a.x, a.y, b.x, b.y) <= TDS_ROAD_CLEARANCE) {
          return false;
        }
      }
    }
  }

  // Must stay clear of unbuildable terrain obstacles
  for (const obs of map.unbuildableZones) {
    if (obs.kind === 'circle') {
      if (Math.hypot(x - obs.x, y - obs.y) < (obs.r ?? 30) + TDS_TOWER_RADIUS - 2) {
        return false;
      }
    } else if (obs.kind === 'rect') {
      const rx = obs.x;
      const ry = obs.y;
      const rw = obs.w ?? 40;
      const rh = obs.h ?? 40;
      if (x >= rx - 14 && x <= rx + rw + 14 && y >= ry - 14 && y <= ry + rh + 14) {
        return false;
      }
    }
  }

  for (const p of map.props) {
    if (Math.hypot(x - p.x, y - p.y) < p.size + TDS_TOWER_RADIUS - 4) {
      return false;
    }
  }

  for (const t of existingTowers) {
    if (Math.hypot(x - t.x, y - t.y) < TDS_TOWER_CLEARANCE) {
      return false;
    }
  }
  return true;
}

export interface TdsDifficultyMeta {
  id: TdsDifficulty;
  title: string;
  waves: number;
  hpMult: number;
  clearCoins: number;
  defeatPerWave: number;
  desc: string;
  tone: string;
}

export const TDS_DIFFICULTY_META: Record<TdsDifficulty, TdsDifficultyMeta> = {
  easy: {
    id: 'easy',
    title: '🟢 쉬움 (Easy)',
    waves: 20,
    hpMult: 0.8,
    clearCoins: 120,
    defeatPerWave: 3,
    desc: '무료 기본 3인방만으로도 100% 클리어 가능! (W10 미니보스 1,400 / W20 최종 4,800 HP)',
    tone: 'border-emerald-400 bg-emerald-500/15',
  },
  normal: {
    id: 'normal',
    title: '🟡 중간 (Normal)',
    waves: 25,
    hpMult: 1.0,
    clearCoins: 220,
    defeatPerWave: 5,
    desc: '표준 밸런스! 기본 + 상점 타워 1~2기 추천 (W15 3,000 / W25 12,500 HP)',
    tone: 'border-amber-400 bg-amber-500/15',
  },
  hard: {
    id: 'hard',
    title: '🔴 어려움 (Hard)',
    waves: 32,
    hpMult: 1.35,
    clearCoins: 380,
    defeatPerWave: 8,
    desc: '고화력 상점 딜러 & 경제 운영 필수! (W20 7,000 / W32 28,000 HP)',
    tone: 'border-rose-400 bg-rose-500/15',
  },
  nightmare: {
    id: 'nightmare',
    title: '💀 악몽 (Nightmare)',
    waves: 40,
    hpMult: 1.8,
    clearCoins: 650,
    defeatPerWave: 12,
    desc: '풀 로스터 & Lv.5 풀강 극한 도전! (W30 쌍둥이 보스 / W40 58,000 HP)',
    tone: 'border-purple-400 bg-purple-500/20',
  },
};

export const TDS_DIFFICULTY_ORDER: TdsDifficulty[] = ['easy', 'normal', 'hard', 'nightmare'];

export interface TdsWaveSpawnItem {
  kind: TdsEnemyKind;
  delay: number; // seconds after previous spawn
  hpScale: number;
  hpOverride?: number;
}

export function getEnemyBaseStats(
  kind: TdsEnemyKind,
  wave: number,
  difficulty: TdsDifficulty
): { hp: number; speed: number; armor: number; hidden: boolean; reward: number } {
  const diffMult = TDS_DIFFICULTY_META[difficulty]?.hpMult ?? 1.0;
  const waveMult = Math.pow(1.095, Math.max(0, wave - 1));
  switch (kind) {
    case 'fast':
      return {
        hp: Math.round(25 * waveMult * diffMult),
        speed: 108 + Math.min(44, wave * 1.15),
        armor: 0,
        hidden: false,
        reward: 7,
      };
    case 'hidden':
      return {
        hp: Math.round(35 * waveMult * diffMult),
        speed: 80 + Math.min(26, wave * 0.8),
        armor: 0,
        hidden: true,
        reward: 9,
      };
    case 'armored':
      return {
        hp: Math.round(66 * waveMult * diffMult),
        speed: 52 + Math.min(18, wave * 0.45),
        armor: 5 + Math.floor(wave * 0.55),
        hidden: false,
        reward: 14,
      };
    case 'tank':
      return {
        hp: Math.round(160 * waveMult * diffMult),
        speed: 40 + Math.min(14, wave * 0.35),
        armor: 4 + Math.floor(wave * 0.4),
        hidden: false,
        reward: 20,
      };
    case 'boss':
      return {
        hp: Math.round(700 * waveMult * diffMult),
        speed: 34 + Math.min(10, wave * 0.2),
        armor: 6 + Math.floor(wave * 0.4),
        hidden: false,
        reward: 150,
      };
    case 'normal':
    default:
      return {
        hp: Math.round(34 * waveMult * diffMult),
        speed: 68 + Math.min(24, wave * 0.7),
        armor: 0,
        hidden: false,
        reward: 5,
      };
  }
}

export function buildTdsWavePlan(wave: number, difficulty: TdsDifficulty): TdsWaveSpawnItem[] {
  const items: TdsWaveSpawnItem[] = [];
  const extraCount = difficulty === 'nightmare' ? 5 : difficulty === 'hard' ? 3 : difficulty === 'normal' ? 1 : 0;
  const count = Math.min(36, 6 + wave + extraCount);

  for (let i = 0; i < count; i++) {
    let kind: TdsEnemyKind = 'normal';
    if (wave >= 6 && i % 5 === 3) {
      kind = 'hidden';
    } else if (wave >= 9 && i % 4 === 2) {
      kind = 'armored';
    } else if (wave >= 13 && i % 6 === 5) {
      kind = 'tank';
    } else if (wave >= 3 && i % 3 === 1) {
      kind = 'fast';
    }
    items.push({
      kind,
      delay: Math.max(0.26, 0.88 - wave * 0.015),
      hpScale: 1,
    });
  }

  // Calibrated Boss Milestones per 4-tier Difficulty
  if (difficulty === 'easy') {
    if (wave === 10) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 1400 });
    else if (wave === 20) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 4800 });
    else if (wave % 5 === 0) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: wave === 5 ? 550 : 2600 });
  } else if (difficulty === 'normal') {
    if (wave === 15) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 3000 });
    else if (wave === 25) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 12500 });
    else if (wave % 5 === 0) {
      const hp = wave === 5 ? 650 : wave === 10 ? 1600 : 6200;
      items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: hp });
    }
  } else if (difficulty === 'hard') {
    if (wave === 20) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 7000 });
    else if (wave === 32) items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 28000 });
    else if (wave % 5 === 0) {
      const hp = wave === 5 ? 850 : wave === 10 ? 2200 : wave === 15 ? 4200 : wave === 25 ? 13500 : 20000;
      items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: hp });
    }
  } else {
    // nightmare (40 waves)
    if (wave === 20) {
      items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 11000 });
    } else if (wave === 30) {
      // Twin Guards: 16,000 HP each
      items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: 16000 });
      items.push({ kind: 'boss', delay: 2.0, hpScale: 1, hpOverride: 16000 });
    } else if (wave === 40) {
      // Nightmare Overlord Boss
      items.push({ kind: 'boss', delay: 1.4, hpScale: 1, hpOverride: 58000 });
    } else if (wave % 5 === 0) {
      const hp = wave === 5 ? 1100 : wave === 10 ? 2900 : wave === 15 ? 5800 : wave === 25 ? 17500 : 34000;
      items.push({ kind: 'boss', delay: 1.2, hpScale: 1, hpOverride: hp });
    }
  }

  return items;
}

export function getSiyoonWaveCashBonus(level: number): number {
  const bonuses = [130, 250, 420, 700, 1100, 1750];
  return bonuses[Math.max(0, Math.min(5, level))] ?? 130;
}

export function getWaveClearCashBonus(wave: number, playerCount = 1): number {
  const total = 40 + wave * 6;
  return Math.max(1, Math.floor(total / Math.max(1, playerCount)));
}

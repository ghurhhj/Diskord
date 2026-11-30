export const PICO_WORLD_W = 960;
export const PICO_WORLD_H = 540;
export const CAT_W = 28;
export const CAT_H = 30;

export const PICO_CAT_COLORS = [
  '#fb923c', // orange
  '#22d3ee', // cyan
  '#f472b6', // pink
  '#a3e635', // lime
  '#facc15', // yellow
  '#a78bfa', // violet
  '#f87171', // red
  '#60a5fa', // blue
];

export interface PicoRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PicoSwitchDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  label?: string;
}

export interface PicoCrumbleDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PicoLiftDef {
  id: string;
  x: number;
  w: number;
  h: number;
  yBottom: number;
  yTop: number;
  controlledBy: string[]; // switch ids that raise it
}

export interface PicoBridgeDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  requiredSwitches: string[];
  mode: 'all_latch' | 'any_hold';
  style: 'bridge' | 'gate'; // bridge = solid when active, gate = solid when INACTIVE
}

export interface PicoCrateDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  requiredPlayers: number;
  minX: number;
  maxX: number;
}

export interface PicoSeesawDef {
  cx: number;
  cy: number;
  halfLen: number;
  thickness: number;
}

export interface PicoEnemyDef {
  id: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
}

export interface PicoStageDef {
  stage: number;
  title: string;
  subtitle: string;
  spawns: Array<{ x: number; y: number }>;
  platforms: PicoRect[];
  crumbles: PicoCrumbleDef[];
  switches: PicoSwitchDef[];
  lifts: PicoLiftDef[];
  bridges: PicoBridgeDef[];
  crates: PicoCrateDef[];
  seesaw: PicoSeesawDef | null;
  enemies: PicoEnemyDef[];
  keyPos: { x: number; y: number };
  keyVaultSwitches?: string[]; // stage 9: all must latch/hold to open key cage
  doorPos: { x: number; y: number; w: number; h: number };
}

export const PICO_STAGES: PicoStageDef[] = [
  // STAGE 1: 인간 탑 계단
  {
    stage: 1,
    title: '스테이지 1 · 인간 탑 계단',
    subtitle: '친구 머리 위로 점프해 탑을 쌓고 높은 곳의 열쇠를 획득하세요!',
    spawns: [
      { x: 52, y: 444 },
      { x: 94, y: 444 },
      { x: 136, y: 444 },
      { x: 178, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 960, h: 60 },
      { x: 235, y: 405, w: 145, h: 20 },
      { x: 415, y: 290, w: 205, h: 22 },
      { x: 675, y: 175, w: 185, h: 22 },
    ],
    crumbles: [],
    switches: [],
    lifts: [],
    bridges: [],
    crates: [],
    seesaw: null,
    enemies: [],
    keyPos: { x: 765, y: 132 },
    doorPos: { x: 875, y: 424, w: 44, h: 56 },
  },

  // STAGE 2: 동시 압력 발판
  {
    stage: 2,
    title: '스테이지 2 · 동시 압력 발판',
    subtitle: '양쪽 높은 발판의 빨간 스위치를 동시에 밟아 다리를 내리세요!',
    spawns: [
      { x: 45, y: 444 },
      { x: 92, y: 444 },
      { x: 139, y: 444 },
      { x: 186, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 295, h: 60 },
      { x: 55, y: 390, w: 165, h: 20 },
      { x: 315, y: 432, w: 85, h: 20 },
      { x: 418, y: 480, w: 144, h: 60 },
      { x: 415, y: 390, w: 150, h: 20 },
      { x: 760, y: 480, w: 200, h: 60 },
    ],
    crumbles: [],
    switches: [
      { id: 's1', x: 112, y: 378, w: 46, h: 12, color: '#ef4444', label: '1' },
      { id: 's2', x: 468, y: 378, w: 46, h: 12, color: '#ef4444', label: '2' },
    ],
    lifts: [],
    bridges: [
      {
        id: 'b_main',
        x: 562,
        y: 480,
        w: 198,
        h: 24,
        requiredSwitches: ['s1', 's2'],
        mode: 'all_latch',
        style: 'bridge',
      },
    ],
    crates: [],
    seesaw: null,
    enemies: [],
    keyPos: { x: 658, y: 435 },
    doorPos: { x: 875, y: 424, w: 44, h: 56 },
  },

  // STAGE 3: 협동 밀기 숫자 상자
  {
    stage: 3,
    title: '스테이지 3 · 협동 밀기 상자',
    subtitle: '[2명] 표시 상자는 최소 2명이 함께 밀어야 움직입니다!',
    spawns: [
      { x: 44, y: 444 },
      { x: 88, y: 444 },
      { x: 132, y: 444 },
      { x: 176, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 960, h: 60 },
      { x: 595, y: 356, w: 32, h: 124 },
      { x: 595, y: 334, w: 225, h: 22 },
    ],
    crumbles: [],
    switches: [],
    lifts: [],
    bridges: [],
    crates: [
      {
        id: 'crate1',
        x: 270,
        y: 410,
        w: 70,
        h: 70,
        requiredPlayers: 2,
        minX: 20,
        maxX: 525,
      },
    ],
    seesaw: null,
    enemies: [],
    keyPos: { x: 710, y: 290 },
    doorPos: { x: 875, y: 424, w: 44, h: 56 },
  },

  // STAGE 4: 징검다리 스위치
  {
    stage: 4,
    title: '스테이지 4 · 징검다리 스위치',
    subtitle: '한 명이 스위치를 눌러 다리를 펼쳐주면 건너가 맞은편 스위치를 밟으세요!',
    spawns: [
      { x: 38, y: 444 },
      { x: 76, y: 444 },
      { x: 114, y: 444 },
      { x: 152, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 250, h: 60 },
      { x: 472, y: 465, w: 86, h: 22 },
      { x: 732, y: 480, w: 228, h: 60 },
      { x: 792, y: 396, w: 86, h: 18 },
    ],
    crumbles: [],
    switches: [
      { id: 's1', x: 170, y: 468, w: 48, h: 12, color: '#f59e0b', label: 'A' },
      { id: 's2', x: 745, y: 468, w: 48, h: 12, color: '#f59e0b', label: 'B' },
    ],
    lifts: [],
    bridges: [
      {
        id: 'b_left',
        x: 255,
        y: 465,
        w: 210,
        h: 20,
        requiredSwitches: ['s1', 's2'],
        mode: 'any_hold',
        style: 'bridge',
      },
      {
        id: 'b_right',
        x: 565,
        y: 465,
        w: 162,
        h: 20,
        requiredSwitches: ['s1', 's2'],
        mode: 'any_hold',
        style: 'bridge',
      },
    ],
    crates: [],
    seesaw: null,
    enemies: [],
    keyPos: { x: 834, y: 352 },
    doorPos: { x: 892, y: 424, w: 44, h: 56 },
  },

  // STAGE 5: 이중 릴레이 엘레베이터
  {
    stage: 5,
    title: '스테이지 5 · 이중 릴레이 엘레베이터',
    subtitle: '하단과 상단 버튼을 번갈아 밟아 리프트를 타고 열쇠 발판으로 올라가세요!',
    spawns: [
      { x: 38, y: 444 },
      { x: 80, y: 444 },
      { x: 185, y: 444 },
      { x: 225, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 280, h: 60 },
      { x: 398, y: 255, w: 185, h: 22 },
      { x: 702, y: 255, w: 180, h: 22 },
      { x: 645, y: 480, w: 315, h: 60 },
    ],
    crumbles: [],
    switches: [
      { id: 'b_bot', x: 112, y: 468, w: 50, h: 12, color: '#38bdf8', label: 'UP1' },
      { id: 'b_top', x: 468, y: 243, w: 50, h: 12, color: '#a855f7', label: 'UP2' },
    ],
    lifts: [
      {
        id: 'lift1',
        x: 294,
        w: 92,
        h: 18,
        yBottom: 462,
        yTop: 264,
        controlledBy: ['b_bot', 'b_top'],
      },
      {
        id: 'lift2',
        x: 596,
        w: 92,
        h: 18,
        yBottom: 462,
        yTop: 264,
        controlledBy: ['b_top'],
      },
    ],
    bridges: [],
    crates: [],
    seesaw: null,
    enemies: [],
    keyPos: { x: 792, y: 210 },
    doorPos: { x: 878, y: 424, w: 44, h: 56 },
  },

  // STAGE 6: 무너지는 발판 릴레이
  {
    stage: 6,
    title: '스테이지 6 · 무너지는 발판 릴레이',
    subtitle: '금 간 발판은 밟으면 1.2초 뒤 무너집니다! 중앙에서 머리를 밟고 열쇠를 잡으세요!',
    spawns: [
      { x: 34, y: 444 },
      { x: 68, y: 444 },
      { x: 102, y: 444 },
      { x: 136, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 170, h: 60 },
      { x: 405, y: 280, w: 100, h: 20 },
      { x: 795, y: 480, w: 165, h: 60 },
    ],
    crumbles: [
      { id: 'c1', x: 192, y: 455, w: 80, h: 22 },
      { id: 'c2', x: 292, y: 425, w: 80, h: 22 },
      { id: 'c3', x: 398, y: 395, w: 112, h: 22 },
      { id: 'c4', x: 525, y: 412, w: 80, h: 22 },
      { id: 'c5', x: 622, y: 440, w: 80, h: 22 },
      { id: 'c6', x: 712, y: 464, w: 72, h: 22 },
    ],
    switches: [],
    lifts: [],
    bridges: [],
    crates: [],
    seesaw: null,
    enemies: [],
    keyPos: { x: 455, y: 236 },
    doorPos: { x: 882, y: 424, w: 44, h: 56 },
  },

  // STAGE 7: 열쇠 호위 미로
  {
    stage: 7,
    title: '스테이지 7 · 열쇠 호위 미로',
    subtitle: '빨간 가시봇을 피해 열쇠를 운반하는 동안 동료가 문을 열어주세요!',
    spawns: [
      { x: 42, y: 444 },
      { x: 86, y: 444 },
      { x: 130, y: 444 },
      { x: 174, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 960, h: 60 },
      { x: 25, y: 410, w: 95, h: 18 },
      { x: 140, y: 340, w: 820, h: 20 },
      { x: 840, y: 270, w: 95, h: 18 },
      { x: 0, y: 200, w: 820, h: 20 },
    ],
    crumbles: [],
    switches: [
      { id: 's1', x: 395, y: 468, w: 48, h: 12, color: '#22c55e', label: '문1' },
      { id: 's2', x: 685, y: 328, w: 48, h: 12, color: '#3b82f6', label: '문2' },
      { id: 's2_exit', x: 800, y: 468, w: 48, h: 12, color: '#3b82f6', label: '문2' },
    ],
    lifts: [],
    bridges: [
      {
        id: 'gate1',
        x: 475,
        y: 220,
        w: 22,
        h: 120,
        requiredSwitches: ['s1'],
        mode: 'any_hold',
        style: 'gate',
      },
      {
        id: 'gate2',
        x: 752,
        y: 360,
        w: 22,
        h: 120,
        requiredSwitches: ['s2', 's2_exit'],
        mode: 'any_hold',
        style: 'gate',
      },
    ],
    crates: [],
    seesaw: null,
    enemies: [
      { id: 'e1', x: 300, y: 172, minX: 190, maxX: 700, speed: 68 },
      { id: 'e2', x: 560, y: 312, minX: 220, maxX: 640, speed: 64 },
    ],
    keyPos: { x: 70, y: 156 },
    doorPos: { x: 888, y: 424, w: 44, h: 56 },
  },

  // STAGE 8: 시소 균형 다리
  {
    stage: 8,
    title: '스테이지 8 · 시소 균형 다리',
    subtitle: '한쪽에서 시소 무게를 눌러 반대편 동료를 높은 열쇠 발판으로 올려보내세요!',
    spawns: [
      { x: 42, y: 444 },
      { x: 86, y: 444 },
      { x: 130, y: 444 },
      { x: 174, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 265, h: 60 },
      { x: 695, y: 480, w: 265, h: 60 },
      { x: 685, y: 286, w: 195, h: 22 },
    ],
    crumbles: [],
    switches: [],
    lifts: [],
    bridges: [],
    crates: [],
    seesaw: { cx: 478, cy: 424, halfLen: 175, thickness: 18 },
    enemies: [],
    keyPos: { x: 782, y: 242 },
    doorPos: { x: 878, y: 424, w: 44, h: 56 },
  },

  // STAGE 9: 3단 압력 금고
  {
    stage: 9,
    title: '스테이지 9 · 3단 압력 금고',
    subtitle: '빨강·파랑·초록 3개의 스위치를 동시에 눌러 중앙 열쇠 금고를 여세요!',
    spawns: [
      { x: 250, y: 444 },
      { x: 310, y: 444 },
      { x: 640, y: 444 },
      { x: 700, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 960, h: 60 },
      { x: 165, y: 405, w: 95, h: 18 },
      { x: 35, y: 315, w: 155, h: 20 },
      { x: 700, y: 405, w: 95, h: 18 },
      { x: 770, y: 315, w: 155, h: 20 },
      { x: 418, y: 400, w: 124, h: 18 },
    ],
    crumbles: [],
    switches: [
      { id: 'red', x: 86, y: 303, w: 46, h: 12, color: '#ef4444', label: '빨강' },
      { id: 'blue', x: 457, y: 468, w: 46, h: 12, color: '#3b82f6', label: '파랑' },
      { id: 'green', x: 825, y: 303, w: 46, h: 12, color: '#22c55e', label: '초록' },
    ],
    lifts: [],
    bridges: [],
    crates: [],
    seesaw: null,
    enemies: [],
    keyPos: { x: 480, y: 358 },
    keyVaultSwitches: ['red', 'blue', 'green'],
    doorPos: { x: 885, y: 424, w: 44, h: 56 },
  },

  // STAGE 10: 최종 피코 성채
  {
    stage: 10,
    title: '스테이지 10 · 최종 피코 성채',
    subtitle: '시소, 협동 상자, 동시 스위치, 인간 탑을 모두 돌파해 전원 함께 탈출하세요!',
    spawns: [
      { x: 26, y: 444 },
      { x: 58, y: 444 },
      { x: 90, y: 444 },
      { x: 122, y: 444 },
    ],
    platforms: [
      { x: 0, y: 480, w: 155, h: 60 },
      { x: 342, y: 480, w: 285, h: 60 },
      { x: 568, y: 357, w: 32, h: 123 },
      { x: 568, y: 335, w: 215, h: 22 },
      { x: 590, y: 220, w: 245, h: 22 },
      { x: 648, y: 112, w: 124, h: 20 },
      { x: 675, y: 455, w: 64, h: 18 },
      { x: 788, y: 480, w: 172, h: 60 },
    ],
    crumbles: [],
    switches: [
      { id: 's1', x: 616, y: 323, w: 44, h: 12, color: '#ef4444', label: '1' },
      { id: 's2', x: 706, y: 323, w: 44, h: 12, color: '#3b82f6', label: '2' },
    ],
    lifts: [],
    bridges: [
      {
        id: 'citadel_step',
        x: 428,
        y: 256,
        w: 145,
        h: 20,
        requiredSwitches: ['s1', 's2'],
        mode: 'all_latch',
        style: 'bridge',
      },
    ],
    crates: [
      {
        id: 'crate10',
        x: 372,
        y: 414,
        w: 66,
        h: 66,
        requiredPlayers: 2,
        minX: 345,
        maxX: 500,
      },
    ],
    seesaw: { cx: 248, cy: 438, halfLen: 88, thickness: 16 },
    enemies: [
      { id: 'e10', x: 660, y: 192, minX: 605, maxX: 800, speed: 68 },
    ],
    keyPos: { x: 710, y: 68 },
    doorPos: { x: 886, y: 424, w: 44, h: 56 },
  },
];

export function getPicoStage(stageNum: number): PicoStageDef {
  const idx = Math.max(0, Math.min(PICO_STAGES.length - 1, Math.floor(stageNum) - 1));
  return PICO_STAGES[idx];
}

import crypto from 'crypto';
import fs from 'fs';
import type {
  ActiveGameState,
  BombState,
  CatchMindState,
  ChatMessage,
  ChessPieceType,
  ChessState,
  DrawStroke,
  GameType,
  GarticBook,
  GarticPhase,
  GarticPlayerTask,
  GarticStepEntry,
  GomokuState,
  LiarState,
  MafiaPlayerState,
  MafiaRole,
  MafiaState,
  Player,
  RoomClientState,
  RoomPublicSummary,
  UserProfile,
  WordChainState,
} from '../../src/types/game';
import {
  createInitialChessBoard,
  executeChessMove,
  getChessPositionKey,
  pickBestChessBotMove,
} from './chessLogic';
import {
  checkGomokuWin,
  createEmptyGomokuBoard,
  getRenjuForbiddenReason,
  GOMOKU_SIZE,
  pickBestGomokuBotMove,
} from './gomokuLogic';
import { isWordInLocalDictionary, validateKoreanWord } from './koreanDict';
import {
  buildBotDrawingStrokes,
  CATCHMIND_WORDS,
  findWordChainExampleWord,
  GARTIC_BOT_GUESSES,
  GARTIC_FALLBACK_PROMPTS,
  generateBombPrompt,
  getAllowedWordChainStarts,
  getWordChainPoints,
  isMannerDeadEndChar,
  pickLiarBotHint,
  pickLiarPrompt,
  pickWordChainBotWord,
  validateBombAnswer,
  WORDCHAIN_STARTERS,
} from './wordBanks';

interface InternalBombExtras {
  expectedTarget: string;
  sampleAnswers: string[];
  botWillFail?: boolean;
}

interface InternalMafiaExtras {
  submittedRoles: Record<string, boolean>; // playerId -> submitted this night
  policeLogs: Record<string, Array<{ targetId: string; targetName: string; isMafia: boolean; day: number }>>;
  dayChattedBots?: Record<string, boolean>;
  lastDoctorTarget?: string;
}

interface InternalWordChainExtras {
  usedWords: string[];
  botWillFail?: boolean;
}

interface InternalLiarExtras {
  botDebated?: Record<string, boolean>;
  usedWords?: string[];
}

interface InternalGarticExtras {
  books: GarticBook[];
  drafts: Record<string, { text?: string; strokes?: DrawStroke[]; submitted: boolean }>;
}

interface InternalRoom {
  id: string;
  name: string;
  inviteCode: string;
  isPublic: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  maxPlayers: number;
  hostId: string;
  players: Player[];
  messages: ChatMessage[];
  activeGame: ActiveGameState | null;
  chessSnapshots?: ChessState[];
  bombExtras?: InternalBombExtras;
  mafiaExtras?: InternalMafiaExtras;
  wordChainExtras?: InternalWordChainExtras;
  liarExtras?: InternalLiarExtras;
  garticExtras?: InternalGarticExtras;
  createdAt: number;
}

const SNAPSHOT_PATH = '/tmp/diskord_rooms_v1.json';
const HEARTBEAT_TIMEOUT_MS = 10_000;
const MAX_CHAT_MESSAGES = 100;

const BOT_PROFILES: Array<{ nickname: string; avatarColor: string; avatarEmoji: string }> = [
  { nickname: '테스트봇 A', avatarColor: '#6366f1', avatarEmoji: '🤖' },
  { nickname: '테스트봇 B', avatarColor: '#10b981', avatarEmoji: '🦊' },
  { nickname: '테스트봇 C', avatarColor: '#f59e0b', avatarEmoji: '🦁' },
  { nickname: '테스트봇 D', avatarColor: '#ec4899', avatarEmoji: '🐱' },
  { nickname: '테스트봇 E', avatarColor: '#06b6d4', avatarEmoji: '🐼' },
  { nickname: '테스트봇 F', avatarColor: '#f97316', avatarEmoji: '🐙' },
  { nickname: '테스트봇 G', avatarColor: '#3b82f6', avatarEmoji: '🐺' },
  { nickname: '테스트봇 H', avatarColor: '#e11d48', avatarEmoji: '🐰' },
];

declare global {
  // eslint-disable-next-line no-var
  var __DISKORD_ROOMS__: Map<string, InternalRoom> | undefined;
  // eslint-disable-next-line no-var
  var __DISKORD_LOADED__: boolean | undefined;
}

function getStore(): Map<string, InternalRoom> {
  if (!globalThis.__DISKORD_ROOMS__) {
    globalThis.__DISKORD_ROOMS__ = new Map<string, InternalRoom>();
  }
  const store = globalThis.__DISKORD_ROOMS__;
  if (!globalThis.__DISKORD_LOADED__) {
    globalThis.__DISKORD_LOADED__ = true;
    try {
      if (fs.existsSync(SNAPSHOT_PATH)) {
        const raw = fs.readFileSync(SNAPSHOT_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as InternalRoom[];
        if (Array.isArray(parsed)) {
          for (const r of parsed) {
            if (r && r.id && Array.isArray(r.players) && r.players.some((p) => !p.isBot)) {
              store.set(r.id, r);
            }
          }
        }
      }
    } catch {
      // Ignore snapshot read failures
    }
  }
  return store;
}

let lastSaveAt = 0;
function persistSnapshot(force = false) {
  const now = Date.now();
  if (!force && now - lastSaveAt < 1200) return;
  lastSaveAt = now;
  try {
    const store = globalThis.__DISKORD_ROOMS__;
    if (!store) return;
    const list = Array.from(store.values());
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(list));
  } catch {
    // Ignore ephemeral filesystem errors
  }
}

function makeId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function generateInviteCode(store: Map<string, InternalRoom>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const exists = Array.from(store.values()).some((r) => r.inviteCode === code);
    if (!exists) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function hashRoomPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return { salt, hash };
}

function verifyRoomPassword(room: InternalRoom, password: string): boolean {
  if (!room.passwordHash || !room.passwordSalt) return true;
  const derived = crypto.scryptSync(password, room.passwordSalt, 32);
  const stored = Buffer.from(room.passwordHash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function pushMessage(room: InternalRoom, msg: Omit<ChatMessage, 'id' | 'timestamp' | 'reactions'> & { id?: string; timestamp?: number }) {
  room.messages.push({
    id: msg.id ?? makeId('msg'),
    type: msg.type,
    senderId: msg.senderId,
    senderName: msg.senderName,
    avatarColor: msg.avatarColor,
    avatarEmoji: msg.avatarEmoji,
    content: msg.content,
    timestamp: msg.timestamp ?? Date.now(),
    reactions: {},
    poll: msg.poll,
  });
  if (room.messages.length > MAX_CHAT_MESSAGES) {
    room.messages = room.messages.slice(-MAX_CHAT_MESSAGES);
  }
}

// No pre-seeded starter bot rooms; public room list strictly contains rooms created by real human players.

function getGameLabel(type: GameType | null): string {
  switch (type) {
    case 'gomoku':
      return '⚫⚪ 오목';
    case 'chess':
      return '♟️ 정통 체스';
    case 'wordchain':
      return '🔤 끝말잇기';
    case 'liar':
      return '🎭 라이어 게임';
    case 'mafia':
      return '🕵️ 밤의 마피아';
    case 'catchmind':
      return '📞 갈틱폰 릴레이';
    case 'bomb':
      return '💣 폭탄 돌리기';
    case 'pico':
      return '🐱 피코 파크';
    case 'farm':
      return '🌾 다함께 농장';
    case 'badminton':
      return '🏸 스틱맨 배드민턴';
    case 'brawl':
      return '🥊 스틱맨 격투 배틀';
    default:
      return '대기실';
  }
}

function pruneInactivePlayers(room: InternalRoom, now: number): number {
  const beforeCount = room.players.length;
  const removed: Player[] = [];
  room.players = room.players.filter((p) => {
    if (p.isBot) return true;
    const active = now - p.lastSeen <= HEARTBEAT_TIMEOUT_MS;
    if (!active) removed.push(p);
    return active;
  });

  if (removed.length > 0) {
    for (const r of removed) {
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '시스템',
        content: `${r.nickname}님이 연결 종료로 퇴장했습니다.`,
      });
    }
  }

  const humans = room.players.filter((p) => !p.isBot);
  if (humans.length === 0) {
    room.activeGame = null;
    room.chessSnapshots = undefined;
    room.bombExtras = undefined;
    room.mafiaExtras = undefined;
    room.wordChainExtras = undefined;
    room.liarExtras = undefined;
    room.garticExtras = undefined;
    return 0;
  }

  // Ensure host is a living human
  const hostPlayer = room.players.find((p) => p.id === room.hostId);
  if (!hostPlayer || hostPlayer.isBot) {
    room.hostId = humans[0].id;
    if (beforeCount > 0) {
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '시스템',
        content: `👑 ${humans[0].nickname}님이 새로운 방장이 되었습니다.`,
      });
    }
  }
  return humans.length;
}

function cleanupRooms(store: Map<string, InternalRoom>, now: number) {
  for (const [id, room] of store.entries()) {
    const humanCount = pruneInactivePlayers(room, now);
    if (humanCount === 0) {
      store.delete(id);
    }
  }
}

/* ==================== GAME INITIALIZERS ==================== */

function pickTwoDistinctPlayers(
  room: InternalRoom,
  preferredIds: Array<string | undefined>
): [string, string] {
  const candidates = room.players;
  const validPreferred: string[] = [];
  for (const id of preferredIds) {
    if (id && candidates.some((p) => p.id === id) && !validPreferred.includes(id)) {
      validPreferred.push(id);
    }
  }
  const p1 = validPreferred[0] ?? candidates[0]?.id ?? '';
  const p2 =
    validPreferred[1] ??
    candidates.find((p) => p.id !== p1)?.id ??
    p1;
  return [p1, p2];
}

function resolveSidePair(
  p1: string,
  p2: string,
  colorChoice: unknown,
  requesterId: string | undefined,
  p1DefaultRandom: boolean
): { blackId: string; whiteId: string; assignmentMode: 'random' | 'manual' } {
  const choice = colorChoice === 'black' || colorChoice === 'white' ? colorChoice : 'random';
  if (choice === 'black') {
    const blackId = requesterId === p1 || requesterId === p2 ? requesterId : p1;
    const whiteId = blackId === p1 ? p2 : p1;
    return { blackId, whiteId, assignmentMode: 'manual' };
  }
  if (choice === 'white') {
    const whiteId = requesterId === p1 || requesterId === p2 ? requesterId : p1;
    const blackId = whiteId === p1 ? p2 : p1;
    return { blackId, whiteId, assignmentMode: 'manual' };
  }
  const blackId = p1DefaultRandom ? p1 : p2;
  const whiteId = p1DefaultRandom ? p2 : p1;
  return { blackId, whiteId, assignmentMode: 'random' };
}

function initGomoku(
  room: InternalRoom,
  options?: {
    playerIds?: string[];
    blackId?: string;
    whiteId?: string;
    renju33?: boolean;
    colorChoice?: 'random' | 'black' | 'white';
    requesterId?: string;
  }
) {
  const [p1, p2] = pickTwoDistinctPlayers(room, [
    ...(options?.playerIds ?? []),
    options?.blackId,
    options?.whiteId,
  ]);
  const { blackId, whiteId, assignmentMode } = resolveSidePair(
    p1,
    p2,
    options?.colorChoice,
    options?.requesterId,
    Math.random() < 0.5
  );

  const now = Date.now();
  const blackPlayer = room.players.find((p) => p.id === blackId);

  const state: GomokuState = {
    type: 'gomoku',
    board: createEmptyGomokuBoard(),
    blackId,
    whiteId,
    turn: 1,
    renju33: options?.renju33 ?? true,
    lastMove: null,
    moveCount: 0,
    winnerId: null,
    winReason: null,
    winLine: null,
    startedAt: now,
    assignmentMode,
    nextBotMoveAt: blackPlayer?.isBot ? now + 700 : undefined,
  };
  room.activeGame = state;
}

function cloneChessSnapshot(state: ChessState): ChessState {
  return {
    ...state,
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
    castling: { ...state.castling },
    enPassant: state.enPassant ? [state.enPassant[0], state.enPassant[1]] : null,
    lastMove: state.lastMove
      ? { from: [state.lastMove.from[0], state.lastMove.from[1]], to: [state.lastMove.to[0], state.lastMove.to[1]] }
      : null,
    history: state.history.map((h) => ({
      ...h,
      from: [h.from[0], h.from[1]],
      to: [h.to[0], h.to[1]],
    })),
    capturedByWhite: [...state.capturedByWhite],
    capturedByBlack: [...state.capturedByBlack],
    positionCounts: state.positionCounts ? { ...state.positionCounts } : undefined,
    nextBotMoveAt: undefined,
    takebackRequest: null,
  };
}

function initChess(
  room: InternalRoom,
  options?: {
    playerIds?: string[];
    whiteId?: string;
    blackId?: string;
    colorChoice?: 'random' | 'black' | 'white';
    requesterId?: string;
  }
) {
  const [p1, p2] = pickTwoDistinctPlayers(room, [
    ...(options?.playerIds ?? []),
    options?.whiteId,
    options?.blackId,
  ]);
  const { blackId, whiteId, assignmentMode } = resolveSidePair(
    p1,
    p2,
    options?.colorChoice,
    options?.requesterId,
    Math.random() < 0.5
  );

  const now = Date.now();
  const whitePlayer = room.players.find((p) => p.id === whiteId);
  const initialBoard = createInitialChessBoard();
  const initialCastling = { wK: true, wQ: true, bK: true, bQ: true };
  const initialKey = getChessPositionKey(initialBoard, 'w', initialCastling, null);

  const state: ChessState = {
    type: 'chess',
    board: initialBoard,
    whiteId,
    blackId,
    turn: 'w',
    castling: initialCastling,
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    lastMove: null,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: null,
    winnerId: null,
    winReason: null,
    startedAt: now,
    assignmentMode,
    positionCounts: { [initialKey]: 1 },
    nextBotMoveAt: whitePlayer?.isBot ? now + 700 : undefined,
    takebackRequest: null,
  };
  room.activeGame = state;
  room.chessSnapshots = [];
}

function getWordChainTurnDuration(chainCount: number): number {
  return Math.round(Math.max(3.5, 12.0 - chainCount * 0.6) * 1000);
}

function initWordChain(
  room: InternalRoom,
  options?: { maxRounds?: number; mannerMode?: boolean }
) {
  const aliveIds = room.players.map((p) => p.id);
  const firstTurnId = aliveIds[Math.floor(Math.random() * aliveIds.length)];
  const starterWord =
    WORDCHAIN_STARTERS[Math.floor(Math.random() * WORDCHAIN_STARTERS.length)];
  const lastChar = starterWord[starterWord.length - 1];
  const requiredChars = getAllowedWordChainStarts(lastChar);
  const now = Date.now();
  const firstPlayer = room.players.find((p) => p.id === firstTurnId);
  const maxRounds = options?.maxRounds === 5 ? 5 : 3;
  const mannerMode = options?.mannerMode ?? true;
  const scores: Record<string, number> = {};
  for (const p of room.players) scores[p.id] = 0;

  const state: WordChainState = {
    type: 'wordchain',
    round: 1,
    maxRounds,
    mannerMode,
    scores,
    currentTurnId: firstTurnId,
    aliveIds,
    eliminatedIds: [],
    currentWord: starterWord,
    requiredChars,
    history: [],
    streak: 0,
    turnStartedAt: now,
    turnEndsAt: now + 12_000,
    turnDurationMs: 12_000,
    phase: 'ACTIVE',
    alertText: null,
    timeoutExample: null,
    winnerId: null,
    nextBotMoveAt: firstPlayer?.isBot ? now + 1400 + Math.random() * 1100 : undefined,
  };

  room.activeGame = state;
  room.wordChainExtras = {
    usedWords: [starterWord],
    botWillFail: false,
  };
}

const ALLOWED_LIAR_ROUNDS = new Set([1, 2, 3, 5, 7, 10]);

function initLiar(room: InternalRoom, options?: { totalRounds?: number }) {
  const participants = room.players.slice(0, 12);
  const speakerOrder = [...participants]
    .sort(() => Math.random() - 0.5)
    .map((p) => p.id);
  const liarId = speakerOrder[Math.floor(Math.random() * speakerOrder.length)];
  const { category, secretWord } = pickLiarPrompt();
  const now = Date.now();
  const requestedRounds = Number(options?.totalRounds);
  const totalRounds = ALLOWED_LIAR_ROUNDS.has(requestedRounds) ? requestedRounds : 3;
  const scores: Record<string, number> = {};
  for (const p of participants) scores[p.id] = 0;

  const state: LiarState = {
    type: 'liar',
    currentRound: 1,
    totalRounds,
    scores,
    category,
    secretWord,
    liarId,
    phase: 'ROLE_REVEAL',
    phaseEndsAt: now + 5_000,
    speakerOrder,
    currentSpeakerIdx: 0,
    explanations: [],
    votes: {},
    voteCounts: undefined,
    accusedId: null,
    liarCaught: false,
    liarGuessText: null,
    roundWinnerTeam: null,
    roundPointsDelta: undefined,
    winnerTeam: null,
    winReason: null,
  };

  room.activeGame = state;
  room.liarExtras = { botDebated: {}, usedWords: [secretWord] };
}

function initMafia(room: InternalRoom) {
  const participants = room.players.slice(0, 12);
  const shuffled = [...participants].sort(() => Math.random() - 0.5);
  const count = participants.length;
  // Standard balanced role distribution: 4-5: 1M/1P/1D, 6-8: 2M/1P/1D, 9-12: 3M/1P/1D
  const mafiaCount = count >= 9 ? 3 : count >= 6 ? 2 : 1;
  const roles: MafiaRole[] = [];
  for (let i = 0; i < mafiaCount; i++) roles.push('mafia');
  if (count >= 3) roles.push('police');
  if (count >= 4) roles.push('doctor');
  while (roles.length < count) roles.push('citizen');

  const playersMap: Record<string, MafiaPlayerState> = {};
  shuffled.forEach((p, idx) => {
    playersMap[p.id] = {
      id: p.id,
      alive: true,
      role: roles[idx],
    };
  });

  const now = Date.now();
  // Start from Day 1 Morning (60s) right after the 3.5s Role Roulette reveal
  const state: MafiaState = {
    type: 'mafia',
    dayNumber: 1,
    phase: 'DAY',
    startedAt: now,
    phaseEndsAt: now + 3_500 + 60_000,
    players: playersMap,
    nightActions: {},
    morningAnnouncement: '☀️ 1일차 낮이 밝았습니다! 60초간 자유롭게 토론한 뒤 첫 투표를 진행하세요.',
    votes: {},
    winnerTeam: null,
    winReason: null,
  };
  room.activeGame = state;
  room.mafiaExtras = {
    submittedRoles: {},
    policeLogs: {},
    dayChattedBots: {},
    lastDoctorTarget: undefined,
  };
}

function getGarticStepKind(step: number): 'prompt' | 'draw' | 'guess' {
  if (step === 0) return 'prompt';
  return step % 2 === 1 ? 'draw' : 'guess';
}

function getGarticPhaseForStep(step: number): GarticPhase {
  if (step === 0) return 'PROMPT';
  return step % 2 === 1 ? 'DRAW' : 'GUESS';
}

function getGarticStepDuration(phase: GarticPhase): number {
  return phase === 'DRAW' ? 60_000 : 30_000;
}

function getGarticBookIdxForPlayer(
  playerOrder: string[],
  playerId: string,
  step: number
): number {
  const j = playerOrder.indexOf(playerId);
  if (j === -1 || playerOrder.length === 0) return -1;
  const n = playerOrder.length;
  return (((j - step) % n) + n) % n;
}

function sanitizeGarticStrokes(raw: unknown): DrawStroke[] {
  if (!Array.isArray(raw)) return [];
  const out: DrawStroke[] = [];
  for (const item of raw.slice(-220)) {
    if (!item || typeof item !== 'object') continue;
    const st = item as DrawStroke;
    if (!Array.isArray(st.points) || st.points.length === 0) continue;
    out.push({
      id: String(st.id ?? makeId('st')).slice(0, 32),
      color: String(st.color ?? '#111827').slice(0, 16),
      size: Math.max(2, Math.min(32, Number(st.size) || 6)),
      isEraser: Boolean(st.isEraser),
      points: st.points.slice(0, 400).map((pt) => ({
        x: Math.max(0, Math.min(1, Number(pt.x) || 0)),
        y: Math.max(0, Math.min(1, Number(pt.y) || 0)),
      })),
    });
  }
  return out;
}

function finalizeGarticDraftsForStep(
  room: InternalRoom,
  g: CatchMindState,
  now: number
) {
  const extras = room.garticExtras;
  if (!extras) return;
  const kind = getGarticStepKind(g.step);

  for (const pid of g.playerOrder) {
    const bookIdx = getGarticBookIdxForPlayer(g.playerOrder, pid, g.step);
    const book = extras.books[bookIdx];
    if (!book) continue;

    const meta = room.players.find((p) => p.id === pid);
    const draft = extras.drafts[pid];
    const baseEntry = {
      step: g.step,
      kind,
      authorId: pid,
      authorName: meta?.nickname ?? '참여자',
      authorEmoji: meta?.avatarEmoji ?? '🙂',
      authorColor: meta?.avatarColor ?? '#6366f1',
      submittedAt: now,
    };

    if (kind === 'prompt') {
      const text =
        draft?.text?.trim() ||
        GARTIC_FALLBACK_PROMPTS[Math.floor(Math.random() * GARTIC_FALLBACK_PROMPTS.length)];
      const entry: GarticStepEntry = { ...baseEntry, text };
      book.entries.push(entry);
    } else if (kind === 'draw') {
      const entry: GarticStepEntry = {
        ...baseEntry,
        strokes: draft?.strokes ?? [],
      };
      book.entries.push(entry);
    } else {
      const text = draft?.text?.trim() || '(미입력 — 자유 상상!)';
      const entry: GarticStepEntry = { ...baseEntry, text };
      book.entries.push(entry);
    }
  }
}

function advanceGarticStep(room: InternalRoom, g: CatchMindState, now: number) {
  const extras = room.garticExtras;
  if (!extras) return;

  finalizeGarticDraftsForStep(room, g, now);
  extras.drafts = {};
  g.submittedPlayerIds = [];

  if (g.step + 1 >= g.totalSteps) {
    g.phase = 'ALBUM';
    g.phaseEndsAt = now;
    g.albumBookIdx = 0;
    g.albumStepIdx = 0;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '갈틱폰 릴레이',
      content: '📖 모든 릴레이가 완료되었습니다! 결과 앨범을 감상해보세요.',
    });
  } else {
    g.step += 1;
    const nextPhase = getGarticPhaseForStep(g.step);
    g.phase = nextPhase;
    g.phaseEndsAt = now + getGarticStepDuration(nextPhase);
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '갈틱폰 릴레이',
      content:
        nextPhase === 'DRAW'
          ? `🎨 ${g.step + 1}/${g.totalSteps}단계: 받은 문장을 보고 그림을 그려주세요! (60초)`
          : `🔍 ${g.step + 1}/${g.totalSteps}단계: 받은 그림을 보고 무슨 문장인지 추측해보세요! (30초)`,
    });
  }
}

function initCatchMind(room: InternalRoom) {
  const participants = room.players.slice(0, 12);
  const playerOrder = participants.map((p) => p.id);
  const totalSteps = Math.max(3, Math.min(5, playerOrder.length));
  const now = Date.now();

  const books: GarticBook[] = participants.map((p) => ({
    ownerId: p.id,
    ownerName: p.nickname,
    ownerEmoji: p.avatarEmoji,
    ownerColor: p.avatarColor,
    entries: [],
  }));

  const state: CatchMindState = {
    type: 'catchmind',
    phase: 'PROMPT',
    step: 0,
    totalSteps,
    phaseEndsAt: now + 30_000,
    playerOrder,
    submittedPlayerIds: [],
    albumBookIdx: 0,
    albumStepIdx: 0,
  };

  room.activeGame = state;
  room.garticExtras = {
    books,
    drafts: {},
  };
}

function initBomb(room: InternalRoom) {
  const aliveIds = room.players.map((p) => p.id);
  const firstHolder = aliveIds[Math.floor(Math.random() * aliveIds.length)];
  const prompt = generateBombPrompt();
  const now = Date.now();
  // Hidden randomized fuse timer: 15s to 35s
  const fuseMs = 15_000 + Math.floor(Math.random() * 20_001);
  const holderPlayer = room.players.find((p) => p.id === firstHolder);

  const state: BombState = {
    type: 'bomb',
    round: 1,
    holderId: firstHolder,
    aliveIds,
    eliminatedIds: [],
    promptKind: prompt.kind,
    promptDisplay: prompt.display,
    promptSubtext: prompt.subtext,
    fuseEndsAt: now + fuseMs,
    roundStartedAt: now,
    lastPassText: null,
    explosionAlert: null,
    winnerId: null,
    phase: 'ACTIVE',
    nextBotAnswerAt: holderPlayer?.isBot ? now + 1800 + Math.random() * 1400 : undefined,
  };
  room.activeGame = state;
  room.bombExtras = {
    expectedTarget: prompt.expectedTarget,
    sampleAnswers: prompt.sampleAnswers,
    botWillFail: Math.random() < 0.2,
  };
}

/* ==================== GAME TICK / BOT AI ADVANCEMENT ==================== */

function applyGomokuMoveInternal(
  room: InternalRoom,
  g: GomokuState,
  playerId: string,
  r: number,
  c: number
): { ok: true } | { ok: false; error: string } {
  if (g.winnerId) return { ok: false, error: '이미 종료된 게임입니다.' };
  const expectedId = g.turn === 1 ? g.blackId : g.whiteId;
  if (playerId !== expectedId) return { ok: false, error: '상대방의 차례입니다.' };
  if (r < 0 || r >= GOMOKU_SIZE || c < 0 || c >= GOMOKU_SIZE) {
    return { ok: false, error: '바둑판 범위를 벗어났습니다.' };
  }
  if (g.board[r][c] !== 0) return { ok: false, error: '이미 돌이 놓인 자리입니다.' };
  if (g.turn === 1 && g.renju33) {
    const forbidden = getRenjuForbiddenReason(g.board, r, c);
    if (forbidden === '3-3') return { ok: false, error: '렌주 룰 쌍삼(3·3) 금수 자리입니다.' };
    if (forbidden === '4-4') return { ok: false, error: '렌주 룰 쌍사(4·4) 금수 자리입니다.' };
    if (forbidden === 'overline') return { ok: false, error: '렌주 룰 장목(6목 이상) 금수 자리입니다.' };
  }

  g.board[r][c] = g.turn;
  g.lastMove = { r, c };
  g.moveCount += 1;

  const winLine = checkGomokuWin(g.board, r, c, g.turn, g.renju33);
  if (winLine) {
    g.winnerId = playerId;
    g.winLine = winLine;
    const winnerName = room.players.find((p) => p.id === playerId)?.nickname ?? '승자';
    g.winReason = `${g.turn === 1 ? '흑돌' : '백돌'} (${winnerName}) 5목 완성!`;
    g.nextBotMoveAt = undefined;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '오목',
      content: `🏆 ${g.winReason}`,
    });
    return { ok: true };
  }

  if (g.moveCount >= GOMOKU_SIZE * GOMOKU_SIZE) {
    g.winnerId = 'draw';
    g.winReason = '무승부 (바둑판이 가득 찼습니다)';
    g.nextBotMoveAt = undefined;
    return { ok: true };
  }

  g.turn = g.turn === 1 ? 2 : 1;
  const now = Date.now();
  const nextId = g.turn === 1 ? g.blackId : g.whiteId;
  const nextPlayer = room.players.find((p) => p.id === nextId);
  g.nextBotMoveAt = nextPlayer?.isBot ? now + 650 : undefined;
  return { ok: true };
}

function submitWordChainInternal(
  room: InternalRoom,
  w: WordChainState,
  playerId: string,
  playerName: string,
  rawWord: string,
  now: number,
  skipDictCheck = false
): { ok: true } | { ok: false; error: string } {
  const word = rawWord.trim();
  if (!/^[가-힣]{2,12}$/.test(word)) {
    return { ok: false, error: '한글 2~12글자의 단어를 입력해주세요.' };
  }

  const extras = room.wordChainExtras ?? { usedWords: [w.currentWord] };
  if (extras.usedWords.includes(word)) {
    return { ok: false, error: `"${word}"는 이미 사용된 단어입니다!` };
  }

  const firstChar = word[0];
  if (!w.requiredChars.includes(firstChar)) {
    return {
      ok: false,
      error: `"${w.requiredChars.join(' 또는 ')}"(으)로 시작하는 단어를 입력해주세요.`,
    };
  }

  const directLast = w.currentWord[w.currentWord.length - 1];
  const usedDueum = firstChar !== directLast;
  const nextLast = word[word.length - 1];

  if (w.mannerMode && isMannerDeadEndChar(nextLast)) {
    return {
      ok: false,
      error: `🛡️ 매너 모드: "${nextLast}"(으)로 끝나는 한방 단어("${word}")는 사용할 수 없습니다! 다른 단어를 입력해주세요.`,
    };
  }

  if (!skipDictCheck && !isWordInLocalDictionary(word)) {
    return {
      ok: false,
      error: '❌ 국어사전에 등재되지 않은 단어입니다!',
    };
  }

  extras.usedWords.push(word);
  room.wordChainExtras = extras;

  const points = getWordChainPoints(word.length);
  w.scores = w.scores ?? {};
  w.scores[playerId] = (w.scores[playerId] ?? 0) + points;
  const isLongCombo = word.length >= 6;

  w.streak += 1;
  w.currentWord = word;
  w.requiredChars = getAllowedWordChainStarts(nextLast);
  w.history.push({
    word,
    playerId,
    playerName,
    usedDueum,
    points,
    isLongCombo,
    timestamp: now,
  });
  if (w.history.length > 30) w.history = w.history.slice(-30);

  if (isLongCombo) {
    w.alertText = `🔥 ${word.length}글자 장문 콤보! (+${points}점)`;
  } else if (w.streak === 5) {
    w.alertText = `🔥 5연속 콤보! (+${points}점)`;
  } else if (w.streak === 10) {
    w.alertText = `⚡ 10연속 콤보! (+${points}점)`;
  } else if (w.streak > 10 && w.streak % 5 === 0) {
    w.alertText = `🔥 ${w.streak}연속 콤보! (+${points}점)`;
  } else if (usedDueum) {
    w.alertText = `두음법칙 적용 (${directLast} → ${firstChar}) · +${points}점`;
  } else {
    w.alertText = `+${points}점`;
  }

  const idx = w.aliveIds.indexOf(w.currentTurnId);
  const nextId = w.aliveIds[(idx + 1) % w.aliveIds.length];
  const nextPlayer = room.players.find((p) => p.id === nextId);
  const duration = getWordChainTurnDuration(w.streak);

  w.currentTurnId = nextId;
  w.turnStartedAt = now;
  w.turnEndsAt = now + duration;
  w.turnDurationMs = duration;
  w.timeoutExample = null;
  w.nextBotMoveAt = nextPlayer?.isBot ? now + 1300 + Math.random() * 1100 : undefined;
  extras.botWillFail = w.streak >= 6 && Math.random() < 0.16;
  return { ok: true };
}

function advanceLiarExplain(room: InternalRoom, l: LiarState, now: number) {
  if (l.currentSpeakerIdx + 1 >= l.speakerOrder.length) {
    l.phase = 'DEBATE';
    l.phaseEndsAt = now + 35_000;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '라이어 게임',
      content: '💬 모든 설명이 끝났습니다! 35초 동안 채팅으로 라이어를 추리해보세요.',
    });
  } else {
    l.currentSpeakerIdx += 1;
    l.phaseEndsAt = now + 22_000;
  }
}

function buildLiarNoCatchReason(room: InternalRoom, l: LiarState): string {
  const counts = l.voteCounts ?? {};
  let topCandidates: string[] = [];
  let topCount = 0;
  for (const [id, c] of Object.entries(counts)) {
    if (c > topCount) {
      topCount = c;
      topCandidates = [id];
    } else if (c === topCount) {
      topCandidates.push(id);
    }
  }
  const accusedName = room.players.find((p) => p.id === l.accusedId)?.nickname ?? '없음';
  const liarName = room.players.find((p) => p.id === l.liarId)?.nickname ?? '라이어';
  return topCandidates.length > 1
    ? `투표가 동률로 갈려 라이어(${liarName})가 정체를 숨기고 승리했습니다!`
    : l.accusedId
    ? `시민들이 ${accusedName}님을 오인 지목하여 라이어(${liarName})가 승리했습니다!`
    : `투표가 성립되지 않아 라이어(${liarName})가 승리했습니다!`;
}

function finalizeLiarRound(
  room: InternalRoom,
  l: LiarState,
  winnerTeam: 'citizen' | 'liar',
  winReason: string,
  now: number
) {
  const delta: Record<string, number> = {};
  for (const pid of l.speakerOrder) {
    if (winnerTeam === 'citizen') {
      if (pid !== l.liarId) {
        const bonus = l.votes[pid] === l.liarId ? 50 : 0;
        delta[pid] = 100 + bonus;
      } else {
        delta[pid] = 0;
      }
    } else {
      delta[pid] = pid === l.liarId ? (l.liarCaught ? 150 : 200) : 0;
    }
    l.scores[pid] = (l.scores[pid] ?? 0) + (delta[pid] ?? 0);
  }

  l.roundPointsDelta = delta;
  l.roundWinnerTeam = winnerTeam;
  l.winnerTeam = winnerTeam;
  l.winReason = winReason;

  if (l.currentRound < l.totalRounds) {
    l.phase = 'ROUND_END';
    l.phaseEndsAt = now + 6_500;
  } else {
    l.phase = 'ENDED';
    l.phaseEndsAt = now;
  }
}

function startNextLiarRound(room: InternalRoom, l: LiarState, now: number) {
  const currentParticipants = room.players
    .filter((p) => l.speakerOrder.includes(p.id) || !p.isBot)
    .slice(0, 12);
  const participantIds =
    currentParticipants.length >= 3
      ? currentParticipants.map((p) => p.id)
      : l.speakerOrder.filter((id) => room.players.some((p) => p.id === id));

  const speakerOrder = [...participantIds].sort(() => Math.random() - 0.5);
  for (const pid of speakerOrder) {
    if (l.scores[pid] === undefined) l.scores[pid] = 0;
  }

  const candidateLiars =
    speakerOrder.length >= 2
      ? speakerOrder.filter((id) => id !== l.liarId)
      : speakerOrder;
  const liarId = candidateLiars[Math.floor(Math.random() * candidateLiars.length)] ?? speakerOrder[0];

  const usedWords = room.liarExtras?.usedWords ?? [];
  const { category, secretWord } = pickLiarPrompt(usedWords);
  usedWords.push(secretWord);

  l.currentRound += 1;
  l.category = category;
  l.secretWord = secretWord;
  l.liarId = liarId;
  l.phase = 'ROLE_REVEAL';
  l.phaseEndsAt = now + 5_000;
  l.speakerOrder = speakerOrder;
  l.currentSpeakerIdx = 0;
  l.explanations = [];
  l.votes = {};
  l.voteCounts = undefined;
  l.accusedId = null;
  l.liarCaught = false;
  l.liarGuessText = null;
  l.roundWinnerTeam = null;
  l.roundPointsDelta = undefined;
  l.winnerTeam = null;
  l.winReason = null;

  room.liarExtras = { botDebated: {}, usedWords };

  pushMessage(room, {
    type: 'system',
    senderId: 'system',
    senderName: '라이어 게임',
    content: `🎭 라운드 ${l.currentRound} / ${l.totalRounds} 시작! (주제: ${category})`,
  });
}

function advanceLiarVoteResult(room: InternalRoom, l: LiarState, now: number) {
  if (l.liarCaught) {
    l.phase = 'LIAR_GUESS';
    l.phaseEndsAt = now + 20_000;
    const accusedName = room.players.find((p) => p.id === l.accusedId)?.nickname ?? '라이어';
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '라이어 검거!',
      content: `🎯 ${accusedName}님이 라이어로 지목되었습니다! 라이어에게 최후의 역전 찬스가 주어집니다.`,
    });
  } else {
    const winReason = buildLiarNoCatchReason(room, l);
    finalizeLiarRound(room, l, 'liar', winReason, now);
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '라이어 승리',
      content: `🎭 [라운드 ${l.currentRound}/${l.totalRounds}] ${winReason} (제시어: ${l.secretWord})`,
    });
  }
}

function resolveLiarVote(room: InternalRoom, l: LiarState, now: number) {
  const counts: Record<string, number> = {};
  for (const pid of l.speakerOrder) counts[pid] = 0;
  for (const target of Object.values(l.votes)) {
    counts[target] = (counts[target] ?? 0) + 1;
  }

  let topCandidates: string[] = [];
  let topCount = 0;
  for (const [id, c] of Object.entries(counts)) {
    if (c > topCount) {
      topCount = c;
      topCandidates = [id];
    } else if (c === topCount && c > 0) {
      topCandidates.push(id);
    }
  }

  const accusedId = topCandidates.length === 1 ? topCandidates[0] : null;
  l.voteCounts = counts;
  l.accusedId = accusedId;
  l.liarCaught = Boolean(accusedId && accusedId === l.liarId);

  const summary = l.speakerOrder
    .map((pid) => {
      const name = room.players.find((p) => p.id === pid)?.nickname ?? '참여자';
      return `${name}(${counts[pid] ?? 0}표)`;
    })
    .join(' · ');

  pushMessage(room, {
    type: 'system',
    senderId: 'system',
    senderName: '투표 집계',
    content: `🗳️ [라운드 ${l.currentRound}/${l.totalRounds}] 개표 결과: ${summary}`,
  });

  // Reveal per-player vote counts clearly before moving to Liar's guess / round end
  l.phase = 'VOTE_RESULT';
  l.phaseEndsAt = now + 4_000;
}

function resolveLiarGuess(room: InternalRoom, l: LiarState, guessRaw: string) {
  const now = Date.now();
  const guess = guessRaw.trim();
  l.liarGuessText = guess || '(입력 없음)';
  const normGuess = guess.replace(/\s+/g, '').toLowerCase();
  const normSecret = (l.secretWord ?? '').replace(/\s+/g, '').toLowerCase();
  const liarName = room.players.find((p) => p.id === l.liarId)?.nickname ?? '라이어';

  let winnerTeam: 'citizen' | 'liar';
  let winReason: string;
  if (normGuess && normGuess === normSecret) {
    winnerTeam = 'liar';
    winReason = `정체는 들켰지만 라이어(${liarName})가 제시어 "${l.secretWord}"를 맞혀 역전 승리했습니다!`;
  } else {
    winnerTeam = 'citizen';
    winReason = `라이어(${liarName})를 검거하고 제시어 역전도 막아 시민 팀이 승리했습니다!`;
  }

  finalizeLiarRound(room, l, winnerTeam, winReason, now);
  pushMessage(room, {
    type: 'system',
    senderId: 'system',
    senderName: '라이어 게임',
    content: `🏆 [라운드 ${l.currentRound}/${l.totalRounds}] ${winReason}`,
  });
}

function checkMafiaWin(room: InternalRoom, m: MafiaState): boolean {
  const alive = Object.values(m.players).filter((p) => p.alive);
  const aliveMafia = alive.filter((p) => p.role === 'mafia').length;
  const aliveCitizens = alive.length - aliveMafia;

  if (aliveMafia === 0) {
    m.phase = 'ENDED';
    m.winnerTeam = 'citizen';
    m.winReason = '모든 마피아가 검거되어 시민 팀이 승리했습니다!';
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '밤의 마피아',
      content: `🏆 ${m.winReason}`,
    });
    return true;
  }
  if (aliveMafia >= aliveCitizens) {
    m.phase = 'ENDED';
    m.winnerTeam = 'mafia';
    m.winReason = '마피아 세력이 마을을 장악하여 마피아 팀이 승리했습니다!';
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '밤의 마피아',
      content: `🕵️ ${m.winReason}`,
    });
    return true;
  }
  return false;
}

function resolveMafiaNight(room: InternalRoom, m: MafiaState, now: number) {
  const targetId = m.nightActions.mafiaTarget;
  const doctorTarget = m.nightActions.doctorTarget;
  const policeTarget = m.nightActions.policeTarget;

  // Record police investigation log
  if (policeTarget && room.mafiaExtras) {
    const policePlayer = Object.values(m.players).find((p) => p.alive && p.role === 'police');
    if (policePlayer) {
      const targetP = m.players[policeTarget];
      const targetName = room.players.find((p) => p.id === policeTarget)?.nickname ?? '주민';
      const logs = room.mafiaExtras.policeLogs[policePlayer.id] ?? [];
      logs.push({
        targetId: policeTarget,
        targetName,
        isMafia: targetP?.role === 'mafia',
        day: m.dayNumber,
      });
      room.mafiaExtras.policeLogs[policePlayer.id] = logs;
    }
  }

  let announcement = '지난 밤은 평화로웠습니다. 아무도 희생되지 않았습니다.';
  if (targetId && m.players[targetId]?.alive) {
    const targetName = room.players.find((p) => p.id === targetId)?.nickname ?? '주민';
    if (doctorTarget === targetId) {
      announcement = `의사의 기적적인 치료로 ${targetName}님이 마피아의 습격에서 살아남았습니다!`;
    } else {
      m.players[targetId].alive = false;
      announcement = `어젯밤, ${targetName}님이 마피아의 습격으로 사망했습니다.`;
    }
  }

  m.morningAnnouncement = announcement;
  pushMessage(room, {
    type: 'system',
    senderId: 'system',
    senderName: '아침 뉴스',
    content: `🌅 ${announcement}`,
  });

  if (room.mafiaExtras) {
    room.mafiaExtras.lastDoctorTarget = doctorTarget;
  }

  if (checkMafiaWin(room, m)) return;

  m.dayNumber += 1;
  m.phase = 'MORNING';
  m.phaseEndsAt = now + 4_500;
  m.nightActions = {};
  if (room.mafiaExtras) {
    room.mafiaExtras.submittedRoles = {};
    room.mafiaExtras.dayChattedBots = {};
  }
}

function resolveMafiaVote(room: InternalRoom, m: MafiaState, now: number) {
  const counts: Record<string, number> = {};
  for (const t of Object.values(m.votes)) {
    counts[t] = (counts[t] ?? 0) + 1;
  }

  const aliveCount = Object.values(m.players).filter((p) => p.alive).length;
  const requiredMajority = Math.floor(aliveCount / 2) + 1;

  let topId = 'skip';
  let topCount = 0;
  let tied = false;
  for (const [id, c] of Object.entries(counts)) {
    if (c > topCount) {
      topCount = c;
      topId = id;
      tied = false;
    } else if (c === topCount) {
      tied = true;
    }
  }

  if (!tied && topId !== 'skip' && topCount >= requiredMajority && m.players[topId]?.alive) {
    m.players[topId].alive = false;
    const pName = room.players.find((p) => p.id === topId)?.nickname ?? '주민';
    const roleLabel = m.players[topId].role === 'mafia' ? '마피아' : '선량한 시민';
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '투표 결과',
      content: `⚖️ 과반수 찬성(${topCount}/${aliveCount}표)으로 ${pName}님이 처형되었습니다. (정체: ${roleLabel})`,
    });
  } else {
    const reason = tied
      ? '동률로 인해'
      : topId === 'skip'
      ? '기권이 많아'
      : `과반수(${requiredMajority}표) 미달로`;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '투표 결과',
      content: `⚖️ ${reason} 아무도 처형되지 않았습니다.`,
    });
  }

  m.votes = {};
  if (checkMafiaWin(room, m)) return;

  m.phase = 'NIGHT';
  m.phaseEndsAt = now + 30_000;
  m.morningAnnouncement = null;
}

function passBombToNext(room: InternalRoom, b: BombState, passerName: string, answerText: string, now: number) {
  const idx = b.aliveIds.indexOf(b.holderId);
  const nextId = b.aliveIds[(idx + 1) % b.aliveIds.length];
  const prompt = generateBombPrompt();
  const nextPlayer = room.players.find((p) => p.id === nextId);

  b.round += 1;
  b.holderId = nextId;
  b.promptKind = prompt.kind;
  b.promptDisplay = prompt.display;
  b.promptSubtext = prompt.subtext;
  // Standard Hot-Potato: keep the secret randomized fuse burning without resetting!
  b.lastPassText = `${passerName}: "${answerText}" → 패스!`;
  b.explosionAlert = null;
  b.nextBotAnswerAt = nextPlayer?.isBot
    ? now + 1500 + Math.random() * 1900
    : undefined;

  room.bombExtras = {
    expectedTarget: prompt.expectedTarget,
    sampleAnswers: prompt.sampleAnswers,
    botWillFail: Math.random() < 0.22,
  };
}

function tickRoomGame(room: InternalRoom, now: number) {
  const g = room.activeGame;
  if (!g) return;

  if (g.type === 'gomoku') {
    if (g.winnerId) return;
    const currentId = g.turn === 1 ? g.blackId : g.whiteId;
    const currentPlayer = room.players.find((p) => p.id === currentId);
    if (currentPlayer?.isBot && g.nextBotMoveAt && now >= g.nextBotMoveAt) {
      const mv = pickBestGomokuBotMove(g.board, g.turn, g.renju33);
      applyGomokuMoveInternal(room, g, currentId, mv.r, mv.c);
    }
  } else if (g.type === 'chess') {
    if (g.winnerId) return;
    const currentId = g.turn === 'w' ? g.whiteId : g.blackId;
    const currentPlayer = room.players.find((p) => p.id === currentId);
    if (currentPlayer?.isBot && g.nextBotMoveAt && now >= g.nextBotMoveAt) {
      const mv = pickBestChessBotMove(g);
      if (mv) {
        const snapshot = cloneChessSnapshot(g);
        const res = executeChessMove(g, mv.from, mv.to, mv.promotion ?? 'q');
        if (res.ok) {
          room.chessSnapshots = [...(room.chessSnapshots ?? []), snapshot];
          const nextId = res.nextState.turn === 'w' ? res.nextState.whiteId : res.nextState.blackId;
          const nextP = room.players.find((p) => p.id === nextId);
          res.nextState.nextBotMoveAt = !res.nextState.winnerId && nextP?.isBot ? now + 750 : undefined;
          room.activeGame = res.nextState;
          if (res.nextState.winnerId) {
            pushMessage(room, {
              type: 'system',
              senderId: 'system',
              senderName: '정통 체스',
              content: `♟️ 게임 종료: ${res.nextState.winReason}`,
            });
          }
        }
      }
    }
  } else if (g.type === 'wordchain') {
    if (g.phase === 'GAME_END') return;
    if (g.phase === 'ACTIVE') {
      if (now >= g.turnEndsAt) {
        const victimId = g.currentTurnId;
        const victimName = room.players.find((p) => p.id === victimId)?.nickname ?? '플레이어';
        g.eliminatedIds.push(victimId);
        const usedSet = new Set(room.wordChainExtras?.usedWords ?? [g.currentWord]);
        const example = findWordChainExampleWord(g.requiredChars, usedSet, g.mannerMode);
        g.timeoutExample = example
          ? { char: example.char, word: example.word, victimName }
          : null;
        g.alertText = example
          ? `💥 시간 초과! 💡 '${example.char}'(으)로 시작하는 예시 단어: [${example.word}]`
          : `💥 시간 초과! ${victimName}님이 ${g.round}라운드에서 폭탄을 맞았습니다.`;
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '끝말잇기',
          content: example
            ? `💥 ${victimName}님 시간 초과! 💡 '${example.char}'(으)로 시작하는 예시 단어: [${example.word}]`
            : g.alertText,
        });

        g.phase = 'ROUND_END';
        g.turnEndsAt = now + 2_500;
        return;
      }

      const holder = room.players.find((p) => p.id === g.currentTurnId);
      if (
        holder?.isBot &&
        g.nextBotMoveAt &&
        now >= g.nextBotMoveAt &&
        !room.wordChainExtras?.botWillFail
      ) {
        const usedSet = new Set(room.wordChainExtras?.usedWords ?? [g.currentWord]);
        const botWord = pickWordChainBotWord(g.requiredChars, usedSet, g.mannerMode);
        if (botWord) {
          submitWordChainInternal(room, g, holder.id, holder.nickname, botWord, now);
        }
      }
    } else if (g.phase === 'ROUND_END' && now >= g.turnEndsAt) {
      if (g.round >= g.maxRounds) {
        g.phase = 'GAME_END';
        const lastVictimId = g.eliminatedIds[g.eliminatedIds.length - 1];
        const ranked = [...room.players].sort((a, b) => {
          const diff = (g.scores?.[b.id] ?? 0) - (g.scores?.[a.id] ?? 0);
          if (diff !== 0) return diff;
          if (a.id === lastVictimId) return 1;
          if (b.id === lastVictimId) return -1;
          return 0;
        });
        g.winnerId = ranked[0]?.id ?? null;
        const champName = ranked[0]?.nickname ?? '우승자';
        const topScore = g.scores?.[ranked[0]?.id ?? ''] ?? 0;
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '끝말잇기',
          content: `👑 ${champName}님이 ${g.maxRounds}라운드 합산 ${topScore}점으로 우승했습니다!`,
        });
        return;
      }

      const allPlayerIds = room.players.map((p) => p.id);
      const nextTurnId = allPlayerIds[(g.round) % allPlayerIds.length] ?? allPlayerIds[0];
      const nextP = room.players.find((p) => p.id === nextTurnId);
      const freshStarter =
        WORDCHAIN_STARTERS[Math.floor(Math.random() * WORDCHAIN_STARTERS.length)];
      // Reset duplicate word tracking for the new round
      room.wordChainExtras = {
        usedWords: [freshStarter],
        botWillFail: false,
      };

      g.round += 1;
      g.phase = 'ACTIVE';
      g.aliveIds = allPlayerIds;
      g.eliminatedIds = [];
      g.currentTurnId = nextTurnId;
      g.currentWord = freshStarter;
      g.requiredChars = getAllowedWordChainStarts(freshStarter[freshStarter.length - 1]);
      g.streak = 0;
      g.alertText = null;
      g.timeoutExample = null;
      g.turnStartedAt = now;
      g.turnEndsAt = now + 12_000;
      g.turnDurationMs = 12_000;
      g.nextBotMoveAt = nextP?.isBot ? now + 1400 + Math.random() * 1000 : undefined;
    }
  } else if (g.type === 'liar') {
    if (g.phase === 'ENDED') return;
    if (g.phase === 'ROLE_REVEAL') {
      if (now >= g.phaseEndsAt) {
        g.phase = 'EXPLAIN';
        g.phaseEndsAt = now + 22_000;
      }
    } else if (g.phase === 'EXPLAIN') {
      const speakerId = g.speakerOrder[g.currentSpeakerIdx];
      const speakerMeta = room.players.find((p) => p.id === speakerId);
      if (speakerMeta?.isBot && now >= g.phaseEndsAt - 19_500) {
        const hint = pickLiarBotHint(
          g.category,
          g.secretWord ?? '',
          speakerId === g.liarId
        );
        g.explanations.push({
          playerId: speakerMeta.id,
          playerName: speakerMeta.nickname,
          text: hint,
          timestamp: now,
        });
        advanceLiarExplain(room, g, now);
        return;
      }
      if (now >= g.phaseEndsAt) {
        g.explanations.push({
          playerId: speakerId,
          playerName: speakerMeta?.nickname ?? '참여자',
          text: '(시간 초과 — 설명 패스)',
          timestamp: now,
        });
        advanceLiarExplain(room, g, now);
      }
    } else if (g.phase === 'DEBATE') {
      if (room.liarExtras && now >= g.phaseEndsAt - 31_000) {
        for (const pid of g.speakerOrder) {
          const meta = room.players.find((p) => p.id === pid);
          if (meta?.isBot && !room.liarExtras.botDebated?.[pid] && Math.random() < 0.25) {
            room.liarExtras.botDebated = room.liarExtras.botDebated ?? {};
            room.liarExtras.botDebated[pid] = true;
            const others = g.speakerOrder.filter((id) => id !== pid);
            const pickId = others[Math.floor(Math.random() * others.length)];
            const pickName = room.players.find((p) => p.id === pickId)?.nickname ?? '누군가';
            const lines = [
              `${pickName}님 설명이 조금 두루뭉술한 것 같지 않나요?`,
              '다들 서로 설명한 내용을 다시 한번 비교해봐요!',
              `저는 확실히 제시어를 알고 있어요. ${pickName}님이 수상해요.`,
            ];
            pushMessage(room, {
              type: 'chat',
              senderId: meta.id,
              senderName: meta.nickname,
              avatarColor: meta.avatarColor,
              avatarEmoji: meta.avatarEmoji,
              content: lines[Math.floor(Math.random() * lines.length)],
            });
            break;
          }
        }
      }
      if (now >= g.phaseEndsAt) {
        g.phase = 'VOTE';
        g.phaseEndsAt = now + 20_000;
        g.votes = {};
      }
    } else if (g.phase === 'VOTE') {
      if (now >= g.phaseEndsAt - 17_500) {
        for (const pid of g.speakerOrder) {
          const meta = room.players.find((p) => p.id === pid);
          if (meta?.isBot && !g.votes[pid]) {
            const suspects = g.speakerOrder.filter((id) => id !== pid);
            g.votes[pid] = suspects[Math.floor(Math.random() * suspects.length)] ?? pid;
          }
        }
      }
      const allVoted = g.speakerOrder.every((id) => Boolean(g.votes[id]));
      if (allVoted || now >= g.phaseEndsAt) {
        resolveLiarVote(room, g, now);
      }
    } else if (g.phase === 'VOTE_RESULT') {
      if (now >= g.phaseEndsAt) {
        advanceLiarVoteResult(room, g, now);
      }
    } else if (g.phase === 'LIAR_GUESS') {
      const liarMeta = room.players.find((p) => p.id === g.liarId);
      if (liarMeta?.isBot && now >= g.phaseEndsAt - 16_500) {
        // Bot liar guesses randomly among category options (~10-20% chance to hit)
        resolveLiarGuess(room, g, '글쎄요');
        return;
      }
      if (now >= g.phaseEndsAt) {
        resolveLiarGuess(room, g, '');
      }
    } else if (g.phase === 'ROUND_END') {
      if (now >= g.phaseEndsAt) {
        startNextLiarRound(room, g, now);
      }
    }
  } else if (g.type === 'mafia') {
    if (g.phase === 'ENDED') return;
    const extras = room.mafiaExtras;
    const alivePlayers = Object.values(g.players).filter((p) => p.alive);

    if (g.phase === 'NIGHT') {
      // Auto-submit bot night actions after 3s (Night = 30s)
      if (now >= g.phaseEndsAt - 27_000 && extras) {
        for (const mp of alivePlayers) {
          const meta = room.players.find((p) => p.id === mp.id);
          if (!meta?.isBot || extras.submittedRoles[mp.id]) continue;
          if (mp.role === 'mafia' && !g.nightActions.mafiaTarget) {
            const nonMafia = alivePlayers.filter((x) => x.role !== 'mafia');
            if (nonMafia.length > 0) {
              g.nightActions.mafiaTarget = nonMafia[Math.floor(Math.random() * nonMafia.length)].id;
            }
          } else if (mp.role === 'doctor' && !g.nightActions.doctorTarget) {
            const eligible = alivePlayers.filter((x) => x.id !== extras.lastDoctorTarget);
            const pool = eligible.length > 0 ? eligible : alivePlayers;
            g.nightActions.doctorTarget = pool[Math.floor(Math.random() * pool.length)].id;
          } else if (mp.role === 'police' && !g.nightActions.policeTarget) {
            const others = alivePlayers.filter((x) => x.id !== mp.id);
            if (others.length > 0) {
              g.nightActions.policeTarget = others[Math.floor(Math.random() * others.length)].id;
            }
          }
          extras.submittedRoles[mp.id] = true;
        }
      }

      const specialAlive = alivePlayers.filter((p) => p.role !== 'citizen');
      const allSubmitted =
        extras && specialAlive.every((p) => extras.submittedRoles[p.id]);
      if (allSubmitted || now >= g.phaseEndsAt) {
        resolveMafiaNight(room, g, now);
      }
    } else if (g.phase === 'MORNING') {
      if (now >= g.phaseEndsAt) {
        g.phase = 'DAY';
        g.phaseEndsAt = now + 60_000;
      }
    } else if (g.phase === 'DAY') {
      // Bots send 1 brief discussion remark (Day = 60s)
      if (extras && now >= g.phaseEndsAt - 56_000) {
        for (const mp of alivePlayers) {
          const meta = room.players.find((p) => p.id === mp.id);
          if (meta?.isBot && !extras.dayChattedBots?.[mp.id] && Math.random() < 0.25) {
            extras.dayChattedBots = extras.dayChattedBots ?? {};
            extras.dayChattedBots[mp.id] = true;
            const others = alivePlayers.filter((x) => x.id !== mp.id);
            const target = others[Math.floor(Math.random() * others.length)];
            const targetName = room.players.find((p) => p.id === target?.id)?.nickname ?? '누군가';
            const lines = [
              `조용히 있는 ${targetName}님이 조금 수상해 보여요.`,
              '저는 확실히 시민입니다! 다들 서로의 알리바이를 들어보죠.',
              '경찰 분 계시면 조사 결과를 공유해주세요!',
              `이번엔 신중하게 ${targetName}님 이야기를 들어봅시다.`,
            ];
            pushMessage(room, {
              type: 'chat',
              senderId: meta.id,
              senderName: meta.nickname,
              avatarColor: meta.avatarColor,
              avatarEmoji: meta.avatarEmoji,
              content: lines[Math.floor(Math.random() * lines.length)],
            });
            break;
          }
        }
      }
      if (now >= g.phaseEndsAt) {
        g.phase = 'VOTE';
        g.phaseEndsAt = now + 20_000;
        g.votes = {};
      }
    } else if (g.phase === 'VOTE') {
      if (now >= g.phaseEndsAt - 17_500) {
        for (const mp of alivePlayers) {
          const meta = room.players.find((p) => p.id === mp.id);
          if (meta?.isBot && !g.votes[mp.id]) {
            if (Math.random() < 0.3) {
              g.votes[mp.id] = 'skip';
            } else {
              const suspects = alivePlayers.filter(
                (x) => x.id !== mp.id && (mp.role !== 'mafia' || x.role !== 'mafia')
              );
              g.votes[mp.id] = suspects[Math.floor(Math.random() * suspects.length)]?.id ?? 'skip';
            }
          }
        }
      }
      const allVoted = alivePlayers.every((p) => Boolean(g.votes[p.id]));
      if (allVoted || now >= g.phaseEndsAt) {
        resolveMafiaVote(room, g, now);
      }
    }
  } else if (g.type === 'catchmind') {
    if (g.phase === 'ALBUM') return;
    const extras = room.garticExtras;
    if (!extras) return;

    const stepDuration = getGarticStepDuration(g.phase);
    if (now >= g.phaseEndsAt - (stepDuration - 2_000)) {
      for (const pid of g.playerOrder) {
        const meta = room.players.find((p) => p.id === pid);
        if (!meta?.isBot || extras.drafts[pid]?.submitted) continue;

        if (g.phase === 'PROMPT') {
          const promptText =
            GARTIC_FALLBACK_PROMPTS[Math.floor(Math.random() * GARTIC_FALLBACK_PROMPTS.length)];
          extras.drafts[pid] = { text: promptText, submitted: true };
        } else if (g.phase === 'DRAW') {
          const tpl = CATCHMIND_WORDS[Math.floor(Math.random() * CATCHMIND_WORDS.length)];
          extras.drafts[pid] = {
            strokes: buildBotDrawingStrokes(tpl.templateId),
            submitted: true,
          };
        } else {
          const guessText =
            GARTIC_BOT_GUESSES[Math.floor(Math.random() * GARTIC_BOT_GUESSES.length)];
          extras.drafts[pid] = { text: guessText, submitted: true };
        }
        if (!g.submittedPlayerIds.includes(pid)) {
          g.submittedPlayerIds.push(pid);
        }
      }
    }

    const allSubmitted = g.playerOrder.every((pid) => Boolean(extras.drafts[pid]?.submitted));
    if (allSubmitted || now >= g.phaseEndsAt) {
      advanceGarticStep(room, g, now);
    }
  } else if (g.type === 'bomb') {
    if (g.phase === 'GAME_END') return;
    if (g.phase === 'ACTIVE') {
      if (now >= (g.fuseEndsAt ?? 0)) {
        // BOOM! Holder is eliminated
        const victimId = bVictimId(g);
        const victimName = room.players.find((p) => p.id === victimId)?.nickname ?? '플레이어';
        g.aliveIds = g.aliveIds.filter((id) => id !== victimId);
        g.eliminatedIds.push(victimId);
        g.explosionAlert = `💥 펑! ${victimName}님이 폭탄을 들고 있다가 탈락했습니다!`;
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '폭탄 돌리기',
          content: g.explosionAlert,
        });

        if (g.aliveIds.length <= 1) {
          g.phase = 'GAME_END';
          g.winnerId = g.aliveIds[0] ?? null;
          const champName = room.players.find((p) => p.id === g.winnerId)?.nickname ?? '우승자';
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '폭탄 돌리기',
            content: `👑 ${champName}님이 최후의 생존자로 우승했습니다!`,
          });
        } else {
          g.phase = 'EXPLODED';
          g.fuseEndsAt = now + 2_600;
        }
        return;
      }

      const holder = room.players.find((p) => p.id === g.holderId);
      if (
        holder?.isBot &&
        g.nextBotAnswerAt &&
        now >= g.nextBotAnswerAt &&
        room.bombExtras &&
        !room.bombExtras.botWillFail
      ) {
        const samples = room.bombExtras.sampleAnswers;
        const ans = samples[Math.floor(Math.random() * samples.length)] ?? '정답';
        passBombToNext(room, g, holder.nickname, ans, now);
      }
    } else if (g.phase === 'EXPLODED' && now >= (g.fuseEndsAt ?? 0)) {
      const nextHolder = g.aliveIds[0];
      const nextP = room.players.find((p) => p.id === nextHolder);
      const prompt = generateBombPrompt();
      const fuseMs = 15_000 + Math.floor(Math.random() * 20_001);
      g.phase = 'ACTIVE';
      g.holderId = nextHolder;
      g.round += 1;
      g.promptKind = prompt.kind;
      g.promptDisplay = prompt.display;
      g.promptSubtext = prompt.subtext;
      g.fuseEndsAt = now + fuseMs;
      g.roundStartedAt = now;
      g.explosionAlert = null;
      g.nextBotAnswerAt = nextP?.isBot ? now + 1500 + Math.random() * 1800 : undefined;
      room.bombExtras = {
        expectedTarget: prompt.expectedTarget,
        sampleAnswers: prompt.sampleAnswers,
        botWillFail: Math.random() < 0.25,
      };
    }
  }
}

function bVictimId(b: BombState): string {
  return b.holderId;
}

/* ==================== SANITIZE PER PLAYER ==================== */

function sanitizeRoomForPlayer(room: InternalRoom, requesterId: string): RoomClientState {
  let sanitizedGame: ActiveGameState | null = null;
  if (room.activeGame) {
    const g = room.activeGame;
    if (g.type === 'liar') {
      const isLiar = requesterId === g.liarId;
      const isEnded = g.phase === 'ENDED' || g.phase === 'ROUND_END';
      const showLiarId =
        isEnded ||
        g.phase === 'LIAR_GUESS' ||
        isLiar ||
        (g.phase === 'VOTE_RESULT' && g.liarCaught);
      const maskedVotes: Record<string, string> = {};
      if (g.phase === 'VOTE') {
        for (const [voterId, targetId] of Object.entries(g.votes)) {
          maskedVotes[voterId] = voterId === requesterId ? targetId : '__voted__';
        }
      } else {
        Object.assign(maskedVotes, g.votes);
      }
      sanitizedGame = {
        ...g,
        votes: maskedVotes,
        secretWord: isEnded || !isLiar ? g.secretWord : undefined,
        liarId: showLiarId ? g.liarId : undefined,
        isLiar,
      };
    } else if (g.type === 'mafia') {
      const myState = g.players[requesterId];
      const isEnded = g.phase === 'ENDED';
      const isMafia = myState?.role === 'mafia';
      const sanitizedPlayers: Record<string, MafiaPlayerState> = {};
      for (const [pid, mp] of Object.entries(g.players)) {
        const canSee =
          isEnded ||
          pid === requesterId ||
          (isMafia && mp.role === 'mafia');
        sanitizedPlayers[pid] = {
          id: mp.id,
          alive: mp.alive,
          role: canSee ? mp.role : undefined,
        };
      }
      sanitizedGame = {
        ...g,
        players: sanitizedPlayers,
        nightActions: {}, // never leak others' night choices
        myRole: myState?.role,
        mafiaPeerIds: isMafia
          ? Object.values(g.players)
              .filter((p) => p.role === 'mafia')
              .map((p) => p.id)
          : undefined,
        myNightSubmitted: Boolean(room.mafiaExtras?.submittedRoles[requesterId]),
        lastDoctorTarget:
          myState?.role === 'doctor' ? room.mafiaExtras?.lastDoctorTarget : undefined,
        policeResults:
          myState?.role === 'police'
            ? room.mafiaExtras?.policeLogs[requesterId] ?? []
            : undefined,
      };
    } else if (g.type === 'catchmind') {
      const extras = room.garticExtras;
      if (g.phase === 'ALBUM') {
        sanitizedGame = {
          ...g,
          myTask: undefined,
          books: extras?.books ?? [],
        };
      } else {
        let myTask: GarticPlayerTask | undefined;
        if (extras && g.playerOrder.includes(requesterId)) {
          const bookIdx = getGarticBookIdxForPlayer(g.playerOrder, requesterId, g.step);
          const book = extras.books[bookIdx];
          const prevEntry = g.step > 0 && book ? book.entries[g.step - 1] : undefined;
          const draft = extras.drafts[requesterId];
          myTask = {
            bookIdx,
            step: g.step,
            kind: getGarticStepKind(g.step),
            submitted: Boolean(draft?.submitted),
            sourcePrompt: prevEntry?.text,
            sourceStrokes: prevEntry?.strokes,
            myText: draft?.text,
            myStrokes: draft?.strokes,
          };
        }
        sanitizedGame = {
          ...g,
          books: undefined,
          myTask,
        };
      }
    } else if (g.type === 'bomb') {
      if (g.phase === 'ACTIVE' && g.fuseEndsAt) {
        const now = Date.now();
        const total = Math.max(15_000, g.fuseEndsAt - g.roundStartedAt);
        const rem = Math.max(0, g.fuseEndsAt - now);
        const ratio = rem / total;
        const fuseUrgency = ratio <= 0.25 ? 'critical' : ratio <= 0.6 ? 'fast' : 'normal';
        sanitizedGame = {
          ...g,
          fuseEndsAt: undefined,
          fuseUrgency,
        };
      } else {
        sanitizedGame = g;
      }
    } else {
      sanitizedGame = g;
    }
  }

  return {
    id: room.id,
    name: room.name,
    inviteCode: room.inviteCode,
    isPublic: room.isPublic,
    hasPassword: Boolean(room.passwordHash),
    maxPlayers: room.maxPlayers,
    hostId: room.hostId,
    players: room.players,
    messages: room.messages,
    activeGame: sanitizedGame,
    createdAt: room.createdAt,
    serverNow: Date.now(),
  };
}

/* ==================== PUBLIC API OPERATIONS ==================== */

export function listPublicRooms(): RoomPublicSummary[] {
  const store = getStore();
  const now = Date.now();
  cleanupRooms(store, now);

  const list: RoomPublicSummary[] = [];
  for (const room of store.values()) {
    if (!room.isPublic) continue;
    const host = room.players.find((p) => p.id === room.hostId);
    const hasPassword = Boolean(room.passwordHash);
    const recentMessages = room.messages
      .filter((m) => m.type !== 'system')
      .slice(-10)
      .map((m) => ({
        id: m.id,
        type: m.type,
        senderId: m.senderId,
        senderName: hasPassword ? '비공개 참여자' : m.senderName,
        avatarColor: m.avatarColor,
        avatarEmoji: m.avatarEmoji,
        content: hasPassword
          ? '🔒 새 메시지가 도착했습니다.'
          : m.content.startsWith('data:image/gif;base64,')
          ? '🎞️ GIF 이미지'
          : m.content,
        timestamp: m.timestamp,
      }));
    list.push({
      id: room.id,
      name: room.name,
      inviteCode: room.inviteCode,
      isPublic: room.isPublic,
      hasPassword,
      maxPlayers: room.maxPlayers,
      playerCount: room.players.length,
      hostName: host?.nickname ?? '대기 중',
      statusText: room.activeGame
        ? `🎮 게임 진행 중 (${getGameLabel(room.activeGame.type)})`
        : '💬 대기실 채팅 중',
      activeGameType: room.activeGame?.type ?? null,
      recentMessages,
    });
  }
  persistSnapshot();
  return list;
}

export function pollRoomState(
  roomId: string,
  playerId: string
): { ok: true; room: RoomClientState } | { ok: false; error: string; status: number } {
  const store = getStore();
  const now = Date.now();
  const room = store.get(roomId);
  if (!room) return { ok: false, error: '존재하지 않거나 종료된 방입니다.', status: 404 };

  const player = room.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: '방에서 퇴장되었거나 참여 중이 아닙니다.', status: 403 };
  }
  player.lastSeen = now;
  const humanCount = pruneInactivePlayers(room, now);
  if (humanCount === 0) {
    store.delete(room.id);
    persistSnapshot(true);
    return { ok: false, error: '존재하지 않거나 종료된 방입니다.', status: 404 };
  }
  tickRoomGame(room, now);
  persistSnapshot();

  return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
}

export function createRoom(
  profile: UserProfile,
  opts: {
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    password?: string;
  }
): { ok: true; room: RoomClientState } | { ok: false; error: string } {
  const store = getStore();
  const now = Date.now();
  cleanupRooms(store, now);

  const cleanName = String(opts.name ?? '').trim().slice(0, 32);
  if (!cleanName) return { ok: false, error: '방 이름을 입력해주세요.' };

  const maxPlayers = Math.max(2, Math.min(12, Number(opts.maxPlayers) || 8));
  const password = String(opts.password ?? '').trim();
  const passData = password ? hashRoomPassword(password) : null;

  const room: InternalRoom = {
    id: makeId('room'),
    name: cleanName,
    inviteCode: generateInviteCode(store),
    isPublic: Boolean(opts.isPublic),
    passwordSalt: passData?.salt,
    passwordHash: passData?.hash,
    maxPlayers,
    hostId: profile.id,
    players: [
      {
        id: profile.id,
        nickname: profile.nickname.slice(0, 20),
        avatarColor: profile.avatarColor,
        avatarEmoji: profile.avatarEmoji,
        isBot: false,
        isReady: true,
        joinedAt: now,
        lastSeen: now,
        score: 0,
      },
    ],
    messages: [],
    activeGame: null,
    createdAt: now,
  };

  pushMessage(room, {
    type: 'system',
    senderId: 'system',
    senderName: 'Diskord',
    content: `${profile.nickname}님이 "${cleanName}" 방을 개설했습니다. 초대코드: ${room.inviteCode}`,
  });

  store.set(room.id, room);
  persistSnapshot(true);
  return { ok: true, room: sanitizeRoomForPlayer(room, profile.id) };
}

export function joinRoom(
  profile: UserProfile,
  opts: { roomId?: string; inviteCode?: string; password?: string }
): { ok: true; room: RoomClientState } | { ok: false; error: string; needsPassword?: boolean } {
  const store = getStore();
  const now = Date.now();
  cleanupRooms(store, now);

  let target: InternalRoom | undefined;
  if (opts.roomId) {
    target = store.get(opts.roomId);
  } else if (opts.inviteCode) {
    const code = opts.inviteCode.trim().toUpperCase();
    target = Array.from(store.values()).find((r) => r.inviteCode === code);
  }
  if (!target) {
    return { ok: false, error: '방을 찾을 수 없습니다. 초대 코드를 확인해주세요.' };
  }

  const existing = target.players.find((p) => p.id === profile.id);
  if (!existing) {
    if (target.passwordHash) {
      const pwd = String(opts.password ?? '');
      if (!pwd) {
        return { ok: false, error: '비밀번호가 필요한 방입니다.', needsPassword: true };
      }
      if (!verifyRoomPassword(target, pwd)) {
        return { ok: false, error: '비밀번호가 올바르지 않습니다.', needsPassword: true };
      }
    }

    if (target.players.length >= target.maxPlayers) {
      // If bots are taking space and a human joins, kick 1 bot if room has bots
      const botIdx = target.players.findIndex((p) => p.isBot);
      if (botIdx !== -1 && !target.activeGame) {
        target.players.splice(botIdx, 1);
      } else {
        return { ok: false, error: '방 인원이 가득 찼습니다.' };
      }
    }

    target.players.push({
      id: profile.id,
      nickname: profile.nickname.slice(0, 20),
      avatarColor: profile.avatarColor,
      avatarEmoji: profile.avatarEmoji,
      isBot: false,
      isReady: false,
      joinedAt: now,
      lastSeen: now,
      score: 0,
    });

    // Ensure a real human host exists
    const currentHost = target.players.find((p) => p.id === target.hostId);
    if (!currentHost || currentHost.isBot) {
      target.hostId = profile.id;
      const newP = target.players.find((p) => p.id === profile.id);
      if (newP) newP.isReady = true;
    }

    pushMessage(target, {
      type: 'system',
      senderId: 'system',
      senderName: '입장',
      content: `${profile.nickname}님이 라운지에 입장했습니다.`,
    });
  } else {
    existing.nickname = profile.nickname.slice(0, 20);
    existing.avatarColor = profile.avatarColor;
    existing.avatarEmoji = profile.avatarEmoji;
    existing.lastSeen = now;
  }

  persistSnapshot(true);
  return { ok: true, room: sanitizeRoomForPlayer(target, profile.id) };
}

export function leaveRoom(roomId: string, playerId: string): { ok: true } {
  const store = getStore();
  const room = store.get(roomId);
  if (!room) return { ok: true };

  const leaving = room.players.find((p) => p.id === playerId);
  room.players = room.players.filter((p) => p.id !== playerId);
  if (leaving) {
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '퇴장',
      content: `${leaving.nickname}님이 방을 나갔습니다.`,
    });
  }

  const humans = room.players.filter((p) => !p.isBot);
  if (humans.length === 0) {
    // Immediately delete room when 0 real human players remain
    store.delete(roomId);
  } else if (room.hostId === playerId) {
    room.hostId = humans[0].id;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '방장 위임',
      content: `👑 ${humans[0].nickname}님이 새로운 방장이 되었습니다.`,
    });
  }
  persistSnapshot(true);
  return { ok: true };
}

export async function performRoomAction(
  body: Record<string, any>
): Promise<{ ok: true; room?: RoomClientState; rooms?: RoomPublicSummary[] } | { ok: false; error: string; status?: number; needsPassword?: boolean }> {
  const action = String(body.action ?? '');
  const store = getStore();
  const now = Date.now();

  if (action === 'list') {
    return { ok: true, rooms: listPublicRooms() };
  }

  if (action === 'create') {
    const res = createRoom(body.profile, body.options ?? {});
    if (res.ok === false) return { ok: false, error: res.error, status: 400 };
    return { ok: true, room: res.room };
  }

  if (action === 'join') {
    const res = joinRoom(body.profile, body.options ?? {});
    if (res.ok === false) {
      return { ok: false, error: res.error, status: 400, needsPassword: res.needsPassword };
    }
    return { ok: true, room: res.room };
  }

  if (action === 'leave') {
    return leaveRoom(String(body.roomId ?? ''), String(body.playerId ?? ''));
  }

  const roomId = String(body.roomId ?? '');
  const playerId = String(body.playerId ?? '');
  const room = store.get(roomId);
  if (!room) return { ok: false, error: '방을 찾을 수 없습니다.', status: 404 };

  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: '방 참여자가 아닙니다.', status: 403 };
  player.lastSeen = now;
  const humanCount = pruneInactivePlayers(room, now);
  if (humanCount === 0) {
    store.delete(room.id);
    persistSnapshot(true);
    return { ok: false, error: '방을 찾을 수 없습니다.', status: 404 };
  }
  tickRoomGame(room, now);

  if (action === 'toggleReady') {
    if (room.hostId !== playerId) {
      player.isReady = !player.isReady;
    }
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'chat') {
    const rawContent = String(body.content ?? '').trim();
    const isGifData = rawContent.startsWith('data:image/gif;base64,');
    if (isGifData) {
      if (!/^data:image\/gif;base64,[A-Za-z0-9+/=]+$/i.test(rawContent)) {
        return { ok: false, error: '올바른 GIF 이미지 형식이 아닙니다.', status: 400 };
      }
      if (rawContent.length > 2_250_000) {
        return { ok: false, error: '🚫 GIF는 1.5MB 이하만 붙여넣을 수 있습니다!', status: 400 };
      }
    }
    const content = isGifData ? rawContent : rawContent.slice(0, 1000);
    if (!content) {
      return { ok: false, error: '메시지를 입력해주세요.', status: 400 };
    }

    pushMessage(room, {
      type: 'chat',
      senderId: player.id,
      senderName: player.nickname,
      avatarColor: player.avatarColor,
      avatarEmoji: player.avatarEmoji,
      content,
    });
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'deleteMessage') {
    const msgId = String(body.messageId ?? '');
    const msg = room.messages.find((m) => m.id === msgId);
    if (!msg) {
      return { ok: false, error: '삭제할 메시지를 찾을 수 없습니다.', status: 404 };
    }
    if (msg.type === 'system') {
      return { ok: false, error: '시스템 메시지는 삭제할 수 없습니다.', status: 400 };
    }
    if (msg.senderId !== playerId && room.hostId !== playerId) {
      return { ok: false, error: '메시지를 삭제할 권한이 없습니다.', status: 403 };
    }
    room.messages = room.messages.filter((m) => m.id !== msgId);
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'react') {
    const msgId = String(body.messageId ?? '');
    const emoji = String(body.emoji ?? '').slice(0, 8);
    const msg = room.messages.find((m) => m.id === msgId);
    if (msg && emoji) {
      const list = msg.reactions[emoji] ?? [];
      if (list.includes(playerId)) {
        msg.reactions[emoji] = list.filter((id) => id !== playerId);
        if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
      } else {
        msg.reactions[emoji] = [...list, playerId];
      }
    }
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'createPoll') {
    const question = String(body.question ?? '').trim().slice(0, 100);
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    const options = rawOptions
      .map((o) => String(o).trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 5);
    if (!question || options.length < 2) {
      return { ok: false, error: '투표 질문과 최소 2개의 선택지를 입력해주세요.', status: 400 };
    }
    pushMessage(room, {
      type: 'poll',
      senderId: player.id,
      senderName: player.nickname,
      avatarColor: player.avatarColor,
      avatarEmoji: player.avatarEmoji,
      content: question,
      poll: {
        question,
        options: options.map((text, idx) => ({ id: `opt_${idx}`, text, voterIds: [] })),
      },
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'votePoll') {
    const msgId = String(body.messageId ?? '');
    const optionId = String(body.optionId ?? '');
    const msg = room.messages.find((m) => m.id === msgId);
    if (msg?.poll) {
      for (const opt of msg.poll.options) {
        opt.voterIds = opt.voterIds.filter((id) => id !== playerId);
        if (opt.id === optionId) opt.voterIds.push(playerId);
      }
    }
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  /* ---- HOST CONTROLS ---- */
  if (action === 'toggleTestBots' || action === 'fillBots' || action === 'removeBots') {
    if (room.hostId !== playerId || player.isBot) {
      return { ok: false, error: '방장만 테스트 봇을 관리할 수 있습니다.', status: 403 };
    }
    if (room.activeGame) {
      return { ok: false, error: '게임 진행 중에는 테스트 봇을 변경할 수 없습니다.', status: 400 };
    }

    const hasBots = room.players.some((p) => p.isBot);
    const shouldRemove =
      action === 'removeBots' || (action === 'toggleTestBots' && hasBots);

    if (shouldRemove) {
      room.players = room.players.filter((p) => !p.isBot);
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '테스트 봇',
        content: '🤖 테스트 봇이 모두 제거되었습니다.',
      });
    } else {
      const targetTotal = Math.min(room.maxPlayers, 5);
      let added = 0;
      while (room.players.length < targetTotal) {
        const usedNames = new Set(room.players.map((p) => p.nickname));
        const tpl =
          BOT_PROFILES.find((b) => !usedNames.has(b.nickname)) ??
          BOT_PROFILES[room.players.length % BOT_PROFILES.length];
        room.players.push({
          id: makeId('bot'),
          nickname: usedNames.has(tpl.nickname) ? `${tpl.nickname} ${room.players.length}` : tpl.nickname,
          avatarColor: tpl.avatarColor,
          avatarEmoji: tpl.avatarEmoji,
          isBot: true,
          isReady: true,
          joinedAt: now,
          lastSeen: now,
          score: 0,
        });
        added++;
      }
      if (added > 0) {
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '테스트 봇',
          content: `🤖 테스트용 AI 봇 ${added}명이 대기실에 합류했습니다.`,
        });
      }
    }
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'kick') {
    if (room.hostId !== playerId) return { ok: false, error: '방장만 강퇴할 수 있습니다.', status: 403 };
    const targetId = String(body.targetId ?? '');
    if (targetId === playerId) return { ok: false, error: '자기 자신은 강퇴할 수 없습니다.', status: 400 };
    const targetP = room.players.find((p) => p.id === targetId);
    if (targetP) {
      room.players = room.players.filter((p) => p.id !== targetId);
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '관리',
        content: `${targetP.nickname}님이 방장에 의해 퇴장되었습니다.`,
      });
    }
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'transferHost') {
    if (room.hostId !== playerId) return { ok: false, error: '방장만 권한을 위임할 수 있습니다.', status: 403 };
    const targetId = String(body.targetId ?? '');
    const targetP = room.players.find((p) => p.id === targetId && !p.isBot);
    if (!targetP) return { ok: false, error: '위임할 실제 플레이어를 찾을 수 없습니다.', status: 400 };
    room.hostId = targetP.id;
    targetP.isReady = true;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '방장 위임',
      content: `👑 ${targetP.nickname}님에게 방장 권한이 위임되었습니다.`,
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'startGame') {
    if (room.hostId !== playerId) return { ok: false, error: '방장만 게임을 시작할 수 있습니다.', status: 403 };
    const gameType = body.gameType as GameType;
    const minPlayers: Record<GameType, number> = {
      gomoku: 2,
      chess: 2,
      wordchain: 2,
      liar: 3,
      mafia: 4,
      catchmind: 2,
      bomb: 2,
      pico: 2,
      farm: 1,
      badminton: 2,
      brawl: 2,
    };
    if (!minPlayers[gameType]) return { ok: false, error: '지원하지 않는 게임입니다.', status: 400 };
    if (room.players.length < minPlayers[gameType]) {
      return {
        ok: false,
        error:
          gameType === 'pico'
            ? '👥 피코 파크는 2명 이상부터 시작할 수 있습니다!'
            : `${getGameLabel(gameType)} 시작을 위해 최소 ${minPlayers[gameType]}명이 필요합니다. (좌측의 '테스트 봇 추가 / 제거'를 눌러보세요!)`,
        status: 400,
      };
    }

    if (gameType === 'gomoku') initGomoku(room, { ...(body.options ?? {}), requesterId: playerId });
    else if (gameType === 'chess') initChess(room, { ...(body.options ?? {}), requesterId: playerId });
    else if (gameType === 'wordchain') initWordChain(room, body.options);
    else if (gameType === 'liar') initLiar(room, body.options);
    else if (gameType === 'mafia') initMafia(room);
    else if (gameType === 'catchmind') initCatchMind(room);
    else if (gameType === 'bomb') initBomb(room);

    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '게임 시작',
      content: `🎮 ${getGameLabel(gameType)} 게임이 시작되었습니다!`,
    });
    const startedGame = room.activeGame;
    if (startedGame?.type === 'gomoku') {
      const bName = room.players.find((p) => p.id === startedGame.blackId)?.nickname ?? '흑돌';
      const wName = room.players.find((p) => p.id === startedGame.whiteId)?.nickname ?? '백돌';
      const prefix = startedGame.assignmentMode === 'manual' ? '🎯 진영 배정 완료!' : '🎲 랜덤 진영 배정 완료!';
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '오목',
        content: `${prefix} ⚫ 흑돌(선공): ${bName} · ⚪ 백돌(후공): ${wName}`,
      });
    } else if (startedGame?.type === 'chess') {
      const wName = room.players.find((p) => p.id === startedGame.whiteId)?.nickname ?? '백';
      const bName = room.players.find((p) => p.id === startedGame.blackId)?.nickname ?? '흑';
      const prefix = startedGame.assignmentMode === 'manual' ? '🎯 진영 배정 완료!' : '🎲 랜덤 진영 배정 완료!';
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '정통 체스',
        content: `${prefix} ⚪ 백(선공): ${wName} · ⚫ 흑(후공): ${bName}`,
      });
    }
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'endGame') {
    if (room.hostId !== playerId) return { ok: false, error: '방장만 게임을 종료할 수 있습니다.', status: 403 };
    room.activeGame = null;
    room.chessSnapshots = undefined;
    room.bombExtras = undefined;
    room.mafiaExtras = undefined;
    room.wordChainExtras = undefined;
    room.liarExtras = undefined;
    room.garticExtras = undefined;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '대기실 복귀',
      content: '방장이 게임을 종료하고 대기실로 돌아왔습니다.',
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  if (action === 'rematch') {
    if (!room.activeGame) return { ok: false, error: '진행 중인 게임이 없습니다.', status: 400 };
    const g = room.activeGame;
    const rematchColor =
      room.hostId === playerId ? (body.options?.colorChoice ?? body.colorChoice) : 'random';
    if (g.type === 'gomoku') {
      initGomoku(room, {
        playerIds: [g.blackId, g.whiteId],
        renju33: g.renju33,
        colorChoice: rematchColor,
        requesterId: playerId,
      });
    } else if (g.type === 'chess') {
      initChess(room, {
        playerIds: [g.whiteId, g.blackId],
        colorChoice: rematchColor,
        requesterId: playerId,
      });
    } else if (g.type === 'wordchain') {
      initWordChain(room, { maxRounds: g.maxRounds, mannerMode: g.mannerMode });
    } else if (g.type === 'liar') {
      initLiar(room, { totalRounds: g.totalRounds });
    } else if (g.type === 'mafia') {
      initMafia(room);
    } else if (g.type === 'catchmind') {
      initCatchMind(room);
    } else if (g.type === 'bomb') {
      initBomb(room);
    }
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '재대결',
      content: '🔄 새로운 라운드로 재시작되었습니다!',
    });
    const rematchGame = room.activeGame;
    if (rematchGame?.type === 'gomoku') {
      const bName = room.players.find((p) => p.id === rematchGame.blackId)?.nickname ?? '흑돌';
      const wName = room.players.find((p) => p.id === rematchGame.whiteId)?.nickname ?? '백돌';
      const prefix = rematchGame.assignmentMode === 'manual' ? '🎯 진영 배정 완료!' : '🎲 랜덤 진영 배정 완료!';
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '오목',
        content: `${prefix} ⚫ 흑돌(선공): ${bName} · ⚪ 백돌(후공): ${wName}`,
      });
    } else if (rematchGame?.type === 'chess') {
      const wName = room.players.find((p) => p.id === rematchGame.whiteId)?.nickname ?? '백';
      const bName = room.players.find((p) => p.id === rematchGame.blackId)?.nickname ?? '흑';
      const prefix = rematchGame.assignmentMode === 'manual' ? '🎯 진영 배정 완료!' : '🎲 랜덤 진영 배정 완료!';
      pushMessage(room, {
        type: 'system',
        senderId: 'system',
        senderName: '정통 체스',
        content: `${prefix} ⚪ 백(선공): ${wName} · ⚫ 흑(후공): ${bName}`,
      });
    }
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }

  /* ---- IN-GAME ACTIONS ---- */
  if (action === 'gameAction') {
    const g = room.activeGame;
    if (!g) return { ok: false, error: '활성화된 게임이 없습니다.', status: 400 };
    const sub = String(body.subAction ?? '');

    if (g.type === 'gomoku') {
      if (sub === 'placeStone') {
        const res = applyGomokuMoveInternal(room, g, playerId, Number(body.r), Number(body.c));
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'toggleRenju' && room.hostId === playerId && g.moveCount === 0) {
        g.renju33 = !g.renju33;
        persistSnapshot();
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'chess') {
      if (sub === 'move') {
        if (g.winnerId) return { ok: false, error: '이미 종료된 대국입니다.', status: 400 };
        const expectedId = g.turn === 'w' ? g.whiteId : g.blackId;
        if (playerId !== expectedId) return { ok: false, error: '상대방의 차례입니다.', status: 403 };
        const from = body.from as [number, number];
        const to = body.to as [number, number];
        const promotion = body.promotion as ChessPieceType | undefined;
        const snapshot = cloneChessSnapshot(g);
        const res = executeChessMove(g, from, to, promotion);
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        room.chessSnapshots = [...(room.chessSnapshots ?? []), snapshot];
        const nextId = res.nextState.turn === 'w' ? res.nextState.whiteId : res.nextState.blackId;
        const nextP = room.players.find((p) => p.id === nextId);
        res.nextState.nextBotMoveAt = !res.nextState.winnerId && nextP?.isBot ? now + 750 : undefined;
        room.activeGame = res.nextState;
        if (res.nextState.winnerId) {
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '정통 체스',
            content: `♟️ 게임 종료: ${res.nextState.winReason}`,
          });
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'requestTakeback') {
        if (g.winnerId) return { ok: false, error: '종료된 대국에서는 무르기를 요청할 수 없습니다.', status: 400 };
        if (playerId !== g.whiteId && playerId !== g.blackId) {
          return { ok: false, error: '대국 참여자만 무르기를 요청할 수 있습니다.', status: 403 };
        }
        if (g.history.length === 0) {
          return { ok: false, error: '아직 둔 수가 없습니다.', status: 400 };
        }
        if (g.takebackRequest) {
          return { ok: false, error: '이미 무르기 요청이 진행 중입니다.', status: 400 };
        }
        const myColor = playerId === g.whiteId ? 'w' : 'b';
        let targetIdx = -1;
        for (let i = g.history.length - 1; i >= 0; i--) {
          if (g.history[i].color === myColor) {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx === -1) {
          return { ok: false, error: '본인의 수를 둔 이후에만 무르기를 요청할 수 있습니다.', status: 400 };
        }

        const snapshots = room.chessSnapshots ?? [];
        const oppId = playerId === g.whiteId ? g.blackId : g.whiteId;
        const oppPlayer = room.players.find((p) => p.id === oppId);

        if (oppPlayer?.isBot) {
          const restored = snapshots[targetIdx] ? cloneChessSnapshot(snapshots[targetIdx]) : null;
          if (!restored) {
            return { ok: false, error: '이전 수 스냅샷을 찾을 수 없습니다.', status: 400 };
          }
          room.chessSnapshots = snapshots.slice(0, targetIdx);
          room.activeGame = restored;
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '정통 체스',
            content: `↩️ ${player.nickname}님의 무르기 요청이 자동 수락되어 이전 차례로 되돌렸습니다.`,
          });
        } else {
          g.takebackRequest = {
            requesterId: playerId,
            requesterName: player.nickname,
            requestedAt: now,
          };
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '정통 체스',
            content: `↩️ ${player.nickname}님이 무르기를 요청했습니다.`,
          });
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'respondTakeback') {
        if (!g.takebackRequest) {
          return { ok: false, error: '진행 중인 무르기 요청이 없습니다.', status: 400 };
        }
        if (playerId !== g.whiteId && playerId !== g.blackId) {
          return { ok: false, error: '대국 참여자만 응답할 수 있습니다.', status: 403 };
        }
        if (playerId === g.takebackRequest.requesterId) {
          return { ok: false, error: '본인이 보낸 요청은 수락/거절할 수 없습니다.', status: 403 };
        }

        const accept = Boolean(body.accept);
        if (accept) {
          const reqId = g.takebackRequest.requesterId;
          const reqColor = reqId === g.whiteId ? 'w' : 'b';
          let targetIdx = -1;
          for (let i = g.history.length - 1; i >= 0; i--) {
            if (g.history[i].color === reqColor) {
              targetIdx = i;
              break;
            }
          }
          const snapshots = room.chessSnapshots ?? [];
          const restored = targetIdx >= 0 && snapshots[targetIdx]
            ? cloneChessSnapshot(snapshots[targetIdx])
            : null;
          if (!restored) {
            g.takebackRequest = null;
            return { ok: false, error: '되돌릴 수 있는 스냅샷이 없습니다.', status: 400 };
          }
          room.chessSnapshots = snapshots.slice(0, targetIdx);
          room.activeGame = restored;
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '정통 체스',
            content: `✅ ${player.nickname}님이 무르기 요청을 수락하여 이전 차례로 되돌렸습니다.`,
          });
        } else {
          g.takebackRequest = null;
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '정통 체스',
            content: `❌ ${player.nickname}님이 무르기 요청을 거절했습니다.`,
          });
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'wordchain') {
      if (sub === 'toggleMannerMode' && room.hostId === playerId && g.phase !== 'GAME_END') {
        g.mannerMode = !g.mannerMode;
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '끝말잇기',
          content: g.mannerMode
            ? '🛡️ 방장이 매너 모드를 켰습니다 (한방 단어 금지).'
            : '⚔️ 방장이 매너 모드를 껐습니다 (모든 단어 허용).',
        });
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'submitWord' && g.phase === 'ACTIVE') {
        if (g.currentTurnId !== playerId) {
          return { ok: false, error: '현재 본인의 차례가 아닙니다.', status: 403 };
        }
        const word = String(body.word ?? '').trim();
        if (!/^[가-힣]{2,12}$/.test(word)) {
          return { ok: false, error: '한글 2~12글자의 단어를 입력해주세요.', status: 400 };
        }
        const extras = room.wordChainExtras ?? { usedWords: [g.currentWord] };
        if (extras.usedWords.includes(word)) {
          return { ok: false, error: `"${word}"는 이미 사용된 단어입니다!`, status: 400 };
        }
        if (!g.requiredChars.includes(word[0])) {
          return {
            ok: false,
            error: `"${g.requiredChars.join(' 또는 ')}"(으)로 시작하는 단어를 입력해주세요.`,
            status: 400,
          };
        }
        const nextLast = word[word.length - 1];
        if (g.mannerMode && isMannerDeadEndChar(nextLast)) {
          return {
            ok: false,
            error: `🛡️ 매너 모드: "${nextLast}"(으)로 끝나는 한방 단어("${word}")는 사용할 수 없습니다! 다른 단어를 입력해주세요.`,
            status: 400,
          };
        }

        const dictCheck = await validateKoreanWord(word);
        if (!dictCheck.valid) {
          return {
            ok: false,
            error: '❌ 국어사전에 등재되지 않은 단어입니다!',
            status: 400,
          };
        }

        const res = submitWordChainInternal(
          room,
          g,
          playerId,
          player.nickname,
          word,
          Date.now(),
          true
        );
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'liar') {
      if (!g.speakerOrder.includes(playerId)) {
        return { ok: false, error: '현재 라운드 참여자가 아닙니다.', status: 403 };
      }
      if (sub === 'skipReveal' && g.phase === 'ROLE_REVEAL' && room.hostId === playerId) {
        g.phase = 'EXPLAIN';
        g.phaseEndsAt = now + 22_000;
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'submitExplanation' && g.phase === 'EXPLAIN') {
        const expectedId = g.speakerOrder[g.currentSpeakerIdx];
        if (expectedId !== playerId) {
          return { ok: false, error: '본인의 설명 차례가 아닙니다.', status: 403 };
        }
        const text = String(body.text ?? '').trim().slice(0, 80);
        if (!text) return { ok: false, error: '한 줄 설명을 입력해주세요.', status: 400 };
        g.explanations.push({
          playerId,
          playerName: player.nickname,
          text,
          timestamp: now,
        });
        advanceLiarExplain(room, g, now);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'skipToVote' && g.phase === 'DEBATE' && room.hostId === playerId) {
        g.phase = 'VOTE';
        g.phaseEndsAt = now + 20_000;
        g.votes = {};
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'vote' && g.phase === 'VOTE') {
        const targetId = String(body.targetId ?? '');
        if (!g.speakerOrder.includes(targetId)) {
          return { ok: false, error: '유효하지 않은 투표 대상입니다.', status: 400 };
        }
        g.votes[playerId] = targetId;
        if (g.speakerOrder.every((id) => Boolean(g.votes[id]))) {
          resolveLiarVote(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'skipVoteResult' && g.phase === 'VOTE_RESULT' && room.hostId === playerId) {
        advanceLiarVoteResult(room, g, now);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'submitLiarGuess' && g.phase === 'LIAR_GUESS') {
        if (playerId !== g.liarId) {
          return { ok: false, error: '라이어만 최종 정답을 입력할 수 있습니다.', status: 403 };
        }
        const guess = String(body.guess ?? '').trim().slice(0, 40);
        if (!guess) return { ok: false, error: '제시어 정답을 입력해주세요.', status: 400 };
        resolveLiarGuess(room, g, guess);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'nextRound' && g.phase === 'ROUND_END' && room.hostId === playerId) {
        startNextLiarRound(room, g, now);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'mafia') {
      const me = g.players[playerId];
      if (!me || !me.alive) return { ok: false, error: '생존한 참여자만 행동할 수 있습니다.', status: 403 };

      if (sub === 'nightAction' && g.phase === 'NIGHT') {
        const targetId = String(body.targetId ?? '');
        if (!g.players[targetId]?.alive) return { ok: false, error: '유효하지 않은 대상입니다.', status: 400 };
        if (me.role === 'mafia') {
          g.nightActions.mafiaTarget = targetId;
        } else if (me.role === 'doctor') {
          const aliveCount = Object.values(g.players).filter((p) => p.alive).length;
          if (aliveCount > 1 && room.mafiaExtras?.lastDoctorTarget === targetId) {
            return { ok: false, error: '의사는 연속으로 같은 대상을 보호할 수 없습니다.', status: 400 };
          }
          g.nightActions.doctorTarget = targetId;
        } else if (me.role === 'police') {
          g.nightActions.policeTarget = targetId;
        } else {
          return { ok: false, error: '시민은 밤 행동이 없습니다.', status: 400 };
        }

        if (room.mafiaExtras) {
          room.mafiaExtras.submittedRoles[playerId] = true;
        }
        const aliveSpecial = Object.values(g.players).filter((p) => p.alive && p.role !== 'citizen');
        if (room.mafiaExtras && aliveSpecial.every((p) => room.mafiaExtras!.submittedRoles[p.id])) {
          resolveMafiaNight(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'skipToVote' && g.phase === 'DAY' && room.hostId === playerId) {
        g.phase = 'VOTE';
        g.phaseEndsAt = now + 20_000;
        g.votes = {};
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'vote' && g.phase === 'VOTE') {
        const targetId = String(body.targetId ?? 'skip');
        g.votes[playerId] = targetId;
        const alive = Object.values(g.players).filter((p) => p.alive);
        if (alive.every((p) => Boolean(g.votes[p.id]))) {
          resolveMafiaVote(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'catchmind') {
      const extras = room.garticExtras;
      if (!extras) return { ok: false, error: '게임 데이터를 찾을 수 없습니다.', status: 400 };

      if (g.phase === 'ALBUM') {
        if (!g.playerOrder.includes(playerId) && room.hostId !== playerId) {
          return { ok: false, error: '참여자만 앨범을 넘길 수 있습니다.', status: 403 };
        }
        if (sub === 'albumNext') {
          const curBook = extras.books[g.albumBookIdx];
          if (curBook && g.albumStepIdx + 1 < curBook.entries.length) {
            g.albumStepIdx += 1;
          } else if (g.albumBookIdx + 1 < extras.books.length) {
            g.albumBookIdx += 1;
            g.albumStepIdx = 0;
          }
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (sub === 'albumPrev') {
          if (g.albumStepIdx > 0) {
            g.albumStepIdx -= 1;
          } else if (g.albumBookIdx > 0) {
            g.albumBookIdx -= 1;
            const prevBook = extras.books[g.albumBookIdx];
            g.albumStepIdx = Math.max(0, (prevBook?.entries.length ?? 1) - 1);
          }
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (sub === 'albumSelectBook') {
          const idx = Math.max(0, Math.min(extras.books.length - 1, Number(body.bookIdx) || 0));
          g.albumBookIdx = idx;
          g.albumStepIdx = 0;
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
      }

      if (!g.playerOrder.includes(playerId)) {
        return { ok: false, error: '현재 라운드 참여자가 아닙니다.', status: 403 };
      }

      if (sub === 'submitPrompt' && g.phase === 'PROMPT') {
        const text = String(body.text ?? '').trim().slice(0, 60);
        if (!text) return { ok: false, error: '제시어 문장을 입력해주세요.', status: 400 };
        extras.drafts[playerId] = { text, submitted: true };
        if (!g.submittedPlayerIds.includes(playerId)) {
          g.submittedPlayerIds.push(playerId);
        }
        if (g.playerOrder.every((pid) => Boolean(extras.drafts[pid]?.submitted))) {
          advanceGarticStep(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'saveStrokes' && g.phase === 'DRAW') {
        if (!extras.drafts[playerId]?.submitted) {
          extras.drafts[playerId] = {
            strokes: sanitizeGarticStrokes(body.strokes),
            submitted: false,
          };
          persistSnapshot();
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'submitDraw' && g.phase === 'DRAW') {
        const incomingStrokes = Array.isArray(body.strokes)
          ? sanitizeGarticStrokes(body.strokes)
          : extras.drafts[playerId]?.strokes ?? [];
        extras.drafts[playerId] = { strokes: incomingStrokes, submitted: true };
        if (!g.submittedPlayerIds.includes(playerId)) {
          g.submittedPlayerIds.push(playerId);
        }
        if (g.playerOrder.every((pid) => Boolean(extras.drafts[pid]?.submitted))) {
          advanceGarticStep(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'submitGuess' && g.phase === 'GUESS') {
        const text = String(body.text ?? '').trim().slice(0, 60);
        if (!text) return { ok: false, error: '그림을 보고 추측한 문장을 입력해주세요.', status: 400 };
        extras.drafts[playerId] = { text, submitted: true };
        if (!g.submittedPlayerIds.includes(playerId)) {
          g.submittedPlayerIds.push(playerId);
        }
        if (g.playerOrder.every((pid) => Boolean(extras.drafts[pid]?.submitted))) {
          advanceGarticStep(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'bomb') {
      if (sub === 'answer' && g.phase === 'ACTIVE') {
        if (g.holderId !== playerId) {
          return { ok: false, error: '현재 폭탄을 들고 있지 않습니다.', status: 403 };
        }
        const answer = String(body.answer ?? '').trim().slice(0, 30);
        if (!room.bombExtras || !validateBombAnswer(room.bombExtras.expectedTarget, answer)) {
          return { ok: false, error: '정답이 아닙니다! 다시 입력해보세요.', status: 400 };
        }
        passBombToNext(room, g, player.nickname, answer, now);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
  }

  return { ok: false, error: '알 수 없는 요청입니다.', status: 400 };
}

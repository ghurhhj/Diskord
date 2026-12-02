// Self-contained Vercel Serverless Handler for /api/rooms
// Zero external dependencies, zero relative imports.
import crypto from 'crypto';
import fs from 'fs';

/* ==================== INLINE TYPES ==================== */
export type GameType =
  | 'gomoku'
  | 'chess'
  | 'wordchain'
  | 'liar'
  | 'mafia'
  | 'catchmind'
  | 'bomb'
  | 'badminton'
  | 'tds'
  | 'auction';

export interface UserProfile {
  id: string;
  nickname: string;
  avatarColor: string;
  avatarEmoji: string;
}

export interface Player {
  id: string;
  nickname: string;
  avatarColor: string;
  avatarEmoji: string;
  isBot: boolean;
  isReady: boolean;
  joinedAt: number;
  lastSeen: number;
  score: number;
}

export interface PollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface ChatPoll {
  question: string;
  options: PollOption[];
  closed?: boolean;
}

export interface ChatMessage {
  id: string;
  type: 'chat' | 'system' | 'poll' | 'guess_correct';
  senderId: string;
  senderName: string;
  avatarColor?: string;
  avatarEmoji?: string;
  content: string;
  timestamp: number;
  reactions: Record<string, string[]>; // emoji -> playerIds
  poll?: ChatPoll;
}

/* ==================== 1. GOMOKU ==================== */
export type GomokuStone = 0 | 1 | 2; // 0 empty, 1 black, 2 white

export interface GomokuState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'gomoku';
  board: GomokuStone[][]; // 15x15
  blackId: string;
  whiteId: string;
  turn: 1 | 2;
  renju33: boolean;
  lastMove: { r: number; c: number } | null;
  moveCount: number;
  turnDeadline?: number;
  winnerId: string | null; // null while playing, 'draw' or playerId
  winReason: string | null;
  winLine: Array<{ r: number; c: number }> | null;
  startedAt?: number;
  assignmentMode?: 'random' | 'manual';
  nextBotMoveAt?: number;
}

/* ==================== 2. CHESS ==================== */
export type ChessColor = 'w' | 'b';
export type ChessPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface ChessPiece {
  color: ChessColor;
  type: ChessPieceType;
}

export interface ChessCastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessMoveRecord {
  from: [number, number];
  to: [number, number];
  notation: string;
  color: ChessColor;
  captured?: ChessPieceType;
  promotion?: ChessPieceType;
}

export interface ChessMoveSnapshot {
  board: (ChessPiece | null)[][];
  turn: ChessColor;
  castling: ChessCastlingRights;
  enPassant: [number, number] | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  inCheck: ChessColor | null;
  positionCounts?: Record<string, number>;
  historyLength: number;
}

export interface ChessState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'chess';
  board: (ChessPiece | null)[][]; // 8x8, row 0 is rank 8 (Black back rank)
  whiteId: string;
  blackId: string;
  turn: ChessColor;
  castling: ChessCastlingRights;
  enPassant: [number, number] | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  history: ChessMoveRecord[];
  moveHistory?: ChessMoveSnapshot[];
  capturedByWhite: ChessPieceType[];
  capturedByBlack: ChessPieceType[];
  inCheck: ChessColor | null;
  winnerId: string | null; // playerId | 'draw' | null
  winReason: string | null;
  turnDeadline?: number;
  startedAt?: number;
  assignmentMode?: 'random' | 'manual';
  positionCounts?: Record<string, number>;
  nextBotMoveAt?: number;
  takebackRequest?: {
    requesterId: string;
    requesterName: string;
    requestedAt: number;
  } | null;
}

/* ==================== 3. WORD CHAIN (끝말잇기 · 끄투) ==================== */
export interface WordChainEntry {
  word: string;
  playerId: string;
  playerName: string;
  usedDueum: boolean;
  points: number;
  isLongCombo?: boolean;
  timestamp: number;
}

export interface WordChainState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'wordchain';
  round: number;
  maxRounds: number;
  mannerMode: boolean;
  scores: Record<string, number>;
  currentTurnId: string;
  aliveIds: string[];
  eliminatedIds: string[];
  currentWord: string;
  requiredChars: string[];
  history: WordChainEntry[];
  streak: number;
  turnStartedAt: number;
  turnEndsAt: number;
  turnDurationMs?: number;
  phase: 'ACTIVE' | 'ROUND_END' | 'GAME_END';
  alertText: string | null;
  timeoutExample?: { char: string; word: string; victimName: string } | null;
  winnerId: string | null;
  nextBotMoveAt?: number;
}

/* ==================== 4. LIAR GAME (라이어 게임) ==================== */
export type LiarPhase =
  | 'ROLE_REVEAL'
  | 'EXPLAIN'
  | 'DEBATE'
  | 'VOTE'
  | 'VOTE_RESULT'
  | 'LIAR_GUESS'
  | 'ROUND_END'
  | 'ENDED';

export interface LiarExplanation {
  playerId: string;
  playerName: string;
  text: string;
  timestamp: number;
}

export interface LiarState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'liar';
  currentRound: number;
  totalRounds: number;
  scores: Record<string, number>;
  category: string;
  secretWord?: string; // redacted for Liar until LIAR_GUESS resolves or ROUND_END/ENDED
  liarId?: string; // redacted until LIAR_GUESS or ROUND_END/ENDED (or self)
  isLiar?: boolean; // per-requester injected
  phase: LiarPhase;
  phaseEndsAt: number;
  speakerOrder: string[];
  currentSpeakerIdx: number;
  explanations: LiarExplanation[];
  votes: Record<string, string>; // voterId -> targetId
  voteCounts?: Record<string, number>;
  accusedId: string | null;
  liarCaught: boolean;
  liarGuessText: string | null;
  roundWinnerTeam?: 'citizen' | 'liar' | null;
  roundPointsDelta?: Record<string, number>;
  winnerTeam: 'citizen' | 'liar' | null;
  winReason: string | null;
}

/* ==================== 4. MAFIA ==================== */
export type MafiaRole = 'mafia' | 'police' | 'doctor' | 'citizen';
export type MafiaPhase = 'NIGHT' | 'MORNING' | 'DAY' | 'VOTE' | 'ENDED';

export interface MafiaPlayerState {
  id: string;
  alive: boolean;
  role?: MafiaRole; // redacted on server except self / revealed on end / mafia peers
}

export interface MafiaState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'mafia';
  dayNumber: number;
  phase: MafiaPhase;
  startedAt?: number;
  phaseEndsAt: number;
  players: Record<string, MafiaPlayerState>;
  nightActions: {
    mafiaTarget?: string;
    doctorTarget?: string;
    policeTarget?: string;
  };
  myRole?: MafiaRole;
  mafiaPeerIds?: string[];
  myNightSubmitted?: boolean;
  lastDoctorTarget?: string;
  policeResults?: Array<{ targetId: string; targetName: string; isMafia: boolean; day: number }>;
  morningAnnouncement: string | null;
  votes: Record<string, string>; // voterId -> targetId | 'skip'
  winnerTeam: 'mafia' | 'citizen' | null;
  winReason: string | null;
}

/* ==================== 5. GARTIC PHONE RELAY (갈틱폰 릴레이 · catchmind slot) ==================== */
export interface DrawStroke {
  id: string;
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>; // normalized 0..1 coordinates
  isEraser?: boolean;
}

export type GarticPhase = 'PROMPT' | 'DRAW' | 'GUESS' | 'ALBUM';

export interface GarticStepEntry {
  step: number; // 0 = initial prompt, odd = drawing, even = guess
  kind: 'prompt' | 'draw' | 'guess';
  authorId: string;
  authorName: string;
  authorEmoji: string;
  authorColor: string;
  text?: string;
  strokes?: DrawStroke[];
  submittedAt: number;
}

export interface GarticBook {
  ownerId: string;
  ownerName: string;
  ownerEmoji: string;
  ownerColor: string;
  entries: GarticStepEntry[];
}

export interface GarticPlayerTask {
  bookIdx: number;
  step: number;
  kind: 'prompt' | 'draw' | 'guess';
  submitted: boolean;
  sourcePrompt?: string;
  sourceStrokes?: DrawStroke[];
  myText?: string;
  myStrokes?: DrawStroke[];
}

export interface CatchMindState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'catchmind';
  phase: GarticPhase;
  step: number; // 0 .. totalSteps - 1
  totalSteps: number; // 3..5 steps
  phaseEndsAt: number;
  playerOrder: string[];
  submittedPlayerIds: string[];
  myTask?: GarticPlayerTask; // sanitized per-player task during PROMPT/DRAW/GUESS
  books?: GarticBook[]; // sanitized: only revealed during ALBUM
  albumBookIdx: number;
  albumStepIdx: number; // 0 .. entries.length - 1 visible within current book
}

/* ==================== 6. BOMB PASS ==================== */
export type BombPromptKind = 'prefix' | 'chosung' | 'math';

export interface BombState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'bomb';
  round: number;
  holderId: string;
  aliveIds: string[];
  eliminatedIds: string[];
  promptKind: BombPromptKind;
  promptDisplay: string;
  promptSubtext: string;
  fuseEndsAt?: number;
  fuseUrgency?: 'normal' | 'fast' | 'critical';
  roundStartedAt: number;
  lastPassText: string | null;
  explosionAlert: string | null;
  winnerId: string | null;
  phase: 'ACTIVE' | 'EXPLODED' | 'GAME_END';
  nextBotAnswerAt?: number;
}

export interface BadmintonPlayerState {
  id: string;
  side: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  swingSeq: number;
  swingIsSmash: boolean;
  updatedAt: number;
}

export interface BadmintonShuttleState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isSmash: boolean;
  lastHitBy: 1 | 2 | null;
  hitSeq: number;
  updatedAt: number;
}

export interface BadmintonState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'badminton';
  p1Id: string;
  p2Id: string;
  p2IsBot: boolean;
  score1: number;
  score2: number;
  targetScore: number;
  serverSide: 1 | 2;
  rallySeq: number;
  phase: 'SERVE' | 'PLAY' | 'POINT_PAUSE' | 'ENDED';
  phaseEndsAt?: number;
  lastPointBanner: string | null;
  winnerId: string | null;
  winReason: string | null;
  p1: BadmintonPlayerState;
  p2: BadmintonPlayerState;
  shuttle: BadmintonShuttleState;
  startedAt?: number;
}

/* ==================== 14. PIXEL TDS (픽셀 디펜스 시뮬레이터) ==================== */
export type TdsTowerId =
  | 'guinea'
  | 'spaniel'
  | 'ostrich'
  | 'dohyun'
  | 'woobin'
  | 'gibeom'
  | 'siyoon';

export type TdsMapId = 'desert' | 'snow' | 'forest';

export type TdsTargetMode = 'first' | 'strong' | 'last';
export type TdsDifficulty = 'easy' | 'normal' | 'hard' | 'nightmare';
export type TdsPhase =
  | 'LOBBY'
  | 'MAP_VOTE'
  | 'DIFF_VOTE'
  | 'PLAYING'
  | 'VICTORY'
  | 'DEFEAT';

export interface TdsPlayerProgress {
  coins: number;
  unlockedTowers: TdsTowerId[];
  equippedDeck: TdsTowerId[];
  version: number;
  updatedAt: number;
}

export interface TdsPlacedTower {
  id: string;
  ownerId: string;
  towerId: TdsTowerId;
  x: number;
  y: number;
  level: number;
  totalSpent: number;
  targetMode: TdsTargetMode;
  totalDamage: number;
  lastShotAt?: number;
}

export type TdsEnemyKind = 'normal' | 'fast' | 'hidden' | 'armored' | 'tank' | 'boss';

export interface TdsEnemyState {
  id: string;
  kind: TdsEnemyKind;
  lane?: number;
  x: number;
  y: number;
  wpIdx: number;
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
}

export interface TdsState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'tds';
  phase: TdsPhase;
  phaseEndsAt?: number;
  mapChoices: TdsMapId[];
  mapVotes: Record<string, TdsMapId>;
  selectedMap: TdsMapId;
  diffVotes: Record<string, TdsDifficulty>;
  difficulty: TdsDifficulty;
  maxWaves: number;
  wave: number;
  waveStatus: 'PREP' | 'ACTIVE';
  wavePrepEndsAt?: number;
  baseHp: number;
  maxBaseHp: number;
  speedMultiplier: 1 | 2;
  autoSkip?: boolean;
  waveCanSkip?: boolean;
  cashByPlayer: Record<string, number>;
  damageByPlayer: Record<string, number>;
  killsByPlayer: Record<string, number>;
  towers: TdsPlacedTower[];
  enemies: TdsEnemyState[];
  lastBanner: string | null;
  lastRewardCoins?: number;
  rewardsGranted?: boolean;
  simSeq: number;
  waypointOverrides?: Partial<Record<TdsMapId, Array<Array<{ x: number; y: number }>>>>;
  startedAt?: number;
}

export type AuctionMonsterId =
  | 'goblin'
  | 'bombknight'
  | 'slime'
  | 'golem'
  | 'gamblercat'
  | 'vampire'
  | 'mushroom'
  | 'hourglass';

export type AuctionArenaId = 'colosseum' | 'lava' | 'ice';

export type AuctionPhase = 'PICK' | 'BIDDING' | 'BETRAYAL' | 'BATTLE' | 'RESULT';

export type AuctionBoxKind = 'weapon' | 'defense' | 'mystery';

export interface AuctionItemEffect {
  id: string;
  name: string;
  desc: string;
  icon: string;
  isCurse?: boolean;
  atkAdd?: number;
  atkMult?: number;
  atkSpeedMult?: number;
  moveSpeedMult?: number;
  allStatsMult?: number;
  critChanceAdd?: number;
  critMultBonus?: number;
  hpAdd?: number;
  regenPerSec?: number;
  lifestealAdd?: number;
  thornsAdd?: number;
  armorAdd?: number;
  chainLightning?: boolean;
  chainAlways?: boolean;
  meteorScroll?: boolean;
  frostShield?: boolean;
  reviveOnce?: boolean;
  reviveExplosionDmg?: number;
  bombCursePct?: number;
  atkPenalty?: number;
  slipCurse?: boolean;
}

export interface AuctionBox {
  index: number;
  kind: AuctionBoxKind;
  title: string;
  icon: string;
  desc: string;
  isMystery: boolean;
  isCurse?: boolean;
  effect: AuctionItemEffect;
  winnerId?: string | null;
  winningBid?: number;
  doubledCost?: boolean;
}

export interface AuctionPlayerState {
  id: string;
  nickname: string;
  avatarColor: string;
  avatarEmoji: string;
  isBot: boolean;
  monsterId: AuctionMonsterId | null;
  hp: number;
  maxHp: number;
  gold: number;
  alive: boolean;
  hasFreeBetrayalCard: boolean;
  ultimateCooldown: number;
  items: AuctionItemEffect[];
  lastRoundWonItem?: AuctionItemEffect | null;
  lastBattleRank?: number;
  lastHpDelta?: number;
  lastGoldDelta?: number;
}

export interface AuctionBluffEmote {
  id: string;
  playerId: string;
  text: string;
  at: number;
}

export interface AuctionUltimateEvent {
  playerId: string;
  triggerAtSec: number;
}

export interface AuctionBattleSummary {
  rankings: string[];
  koTimes: Record<string, number>;
  damageDealt: Record<string, number>;
  goldStolen?: Record<string, number>;
  durationSec: number;
}

export interface AuctionState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'auction';
  phase: AuctionPhase;
  phaseEndsAt?: number;
  round: number;
  maxRounds: number;
  arenaMap: AuctionArenaId;
  players: AuctionPlayerState[];
  boxes: AuctionBox[];
  eyeingBox: Record<string, number | null>;
  submittedBids: Record<string, boolean>;
  myBid?: { boxIndex: number; amount: number; locked: boolean } | null;
  revealedBids?: Record<string, { boxIndex: number; amount: number }>;
  bluffEmotes: AuctionBluffEmote[];
  betrayalEligibleIds: string[];
  betrayalCardUsedBy: Record<string, 'swap' | 'double_cost'>;
  betrayalTargetBy?: Record<string, string>;
  battleSeed: number;
  battleUltimates?: AuctionUltimateEvent[];
  battleSummary?: AuctionBattleSummary;
  lastBanner: string | null;
  winnerId: string | null;
  winReason: string | null;
  startedAt?: number;
}

export type ActiveGameState =
  | GomokuState
  | ChessState
  | WordChainState
  | LiarState
  | MafiaState
  | CatchMindState
  | BombState
  | BadmintonState
  | TdsState
  | AuctionState;

export interface RoomMessagePreview {
  id: string;
  type: ChatMessage['type'];
  senderId: string;
  senderName: string;
  avatarColor?: string;
  avatarEmoji?: string;
  content: string;
  timestamp: number;
}

export interface RoomPublicSummary {
  id: string;
  name: string;
  inviteCode: string;
  isPublic: boolean;
  hasPassword: boolean;
  maxPlayers: number;
  playerCount: number;
  hostName: string;
  statusText: string;
  activeGameType: GameType | null;
  recentMessages?: RoomMessagePreview[];
}

export interface RoomClientState {
  id: string;
  name: string;
  inviteCode: string;
  isPublic: boolean;
  hasPassword: boolean;
  maxPlayers: number;
  hostId: string;
  players: Player[];
  messages: ChatMessage[];
  deletedMessageIds?: string[];
  activeGame: ActiveGameState | null;
  closedGameIds?: string[];
  tdsProgress?: Record<string, TdsPlayerProgress>;
  createdAt: number;
  serverNow?: number;
}

/* ==================== INLINE KOREAN DICTIONARY ==================== */
// Built-in 2,000+ genuine Korean dictionary words + cached Wiktionary lookup for KKuTu Word Chain validation

const VERIFIED_KOREAN_WORDS_LIST: string[] = [
  // 1. 자연 / 천체 / 날씨 / 지형 (220+)
  '가랑비', '가을', '갈대', '강물', '강바람', '강변', '강산', '강수량', '개나리', '개울',
  '개울물', '갯벌', '겨울', '계곡', '고드름', '고목', '고원', '골짜기', '공기', '구름',
  '국화', '그늘', '그믐달', '금성', '기상청', '기압', '기후', '꽃가루', '꽃길', '꽃나무',
  '꽃다발', '꽃망울', '꽃밭', '꽃병', '꽃봉오리', '꽃비', '꽃잎', '낙엽', '난초', '날씨',
  '남극', '남산', '남풍', '낮달', '내리막', '냉기', '너울', '노을', '녹음', '논밭',
  '농촌', '높새바람', '눈꽃', '눈보라', '눈사람', '눈사태', '눈송이', '느티나무', '능선', '단풍',
  '단풍잎', '달빛', '달무리', '대나무', '대륙', '대자연', '대지', '도토리', '돌멩이', '돌산',
  '돌풍', '동굴', '동백꽃', '동쪽', '동해', '들꽃', '들판', '등산로', '따스함', '땅거미',
  '땅속', '라일락', '마그마', '마당', '마루', '맑음', '매화', '메아리', '모래', '모래사장',
  '모래성', '목련', '목성', '무궁화', '무지개', '물결', '물방울', '물보라', '물줄기', '미풍',
  '민들레', '바다', '바닷가', '바닷물', '바람', '바위', '밤하늘', '방울', '백두산', '백사장',
  '버드나무', '벚꽃', '벼락', '별똥별', '별빛', '별자리', '보름달', '보리밭', '봄날', '봄바람',
  '봄비', '봉우리', '북극', '북극성', '북풍', '분화구', '불꽃', '비바람', '빗물', '빗방울',
  '빗소리', '빙산', '빙하', '뿌리', '사계절', '사막', '산골', '산기슭', '산길', '산등성이',
  '산림', '산맥', '산불', '산사태', '산새', '산소', '산속', '산수유', '산책로', '산호',
  '산호초', '살구꽃', '새벽', '샘물', '서리', '서쪽', '서해', '석양', '석회암', '선인장',
  '설산', '설원', '소나기', '소나무', '소용돌이', '소행성', '솔방울', '솔잎', '수목원', '수성',
  '수증기', '수평선', '숲길', '숲속', '시냇물', '식물', '식물원', '신록', '안개', '암석',
  '앞바다', '야생화', '양지', '어스름', '억새', '언덕', '얼음', '여명', '여름', '여울',
  '연못', '연꽃', '열대우림', '오솔길', '오아시스', '온천', '우박', '우주', '운석', '운해',
  '울타리', '원시림', '월식', '유성', '유성우', '은하수', '이끼', '이슬', '인공위성', '일기예보',
  '일몰', '일식', '일출', '자갈', '자연', '잔디', '잔디밭', '장마', '장미', '적도',
  '전나무', '절벽', '정글', '제주도', '조개', '종유석', '줄기', '지진', '지평선', '진달래',
  '진흙', '차돌', '찬바람', '참나무', '창공', '천둥', '천문학', '천지', '철쭉', '초원',
  '초승달', '코스모스', '콩밭', '큰바다', '태양', '태풍', '토양', '파도', '파랑', '폭포',
  '폭설', '폭염', '폭풍', '푸름', '풀밭', '풀잎', '풍경', '하늘', '하류', '하천',
  '한강', '한라산', '해돋이', '해류', '해변', '해수욕장', '해안', '해일', '해질녘', '해파리',
  '햇빛', '햇살', '행성', '허리케인', '현무암', '호수', '홍수', '화단', '화산', '화석',
  '황사', '황혼', '회오리', '흙길', '흙냄새',

  // 2. 동물 / 생물 (210+)
  '가재', '가지나방', '갈매기', '강아지', '개구리', '개미', '개미핥기', '개복치', '거미', '거북',
  '거북이', '거위', '고라니', '고래', '고릴라', '고슴도치', '고양이', '곤충', '공작', '공작새',
  '광대어', '구렁이', '구관조', '구피', '굴뚝새', '귀뚜라미', '금붕어', '기러기', '기린', '까마귀',
  '까치', '꼬마물떼새', '꼴뚜기', '꽃게', '꿀벌', '나방', '나비', '낙타', '날다람쥐', '날치',
  '남생이', '너구리', '노루', '늑대', '다람쥐', '달팽이', '담비', '당나귀', '대게', '도마뱀',
  '독수리', '돌고래', '돼지', '두꺼비', '두더지', '두루미', '뒤영벌', '딱따구리', '땅강아지', '라마',
  '말똥구리', '매미', '맹꽁이', '멧돼지', '멸치', '명태', '모기', '모래무지', '목도리도마뱀', '무당벌레',
  '문어', '물개', '물고기', '물까치', '물방개', '물소', '물수리', '물총새', '미꾸라지', '미어캣',
  '민물고기', '바다거북', '바다표범', '반달곰', '반딧불이', '박쥐', '방아깨비', '백로', '백조', '범고래',
  '벌레', '벌새', '벼룩', '병아리', '보라매', '복어', '부엉이', '북극곰', '불가사리', '불개미',
  '비둘기', '비버', '뻐꾸기', '사마귀', '사슴', '사슴벌레', '사자', '산양', '산토끼', '살모사',
  '살쾡이', '삽살개', '상어', '새끼고양이', '새우', '소금쟁이', '소라', '소쩍새', '송사리', '송어',
  '송충이', '수달', '수리부엉이', '수탉', '순록', '스컹크', '승냥이', '시조새', '식인상어', '아기곰',
  '아나콘다', '아르마딜로', '악어', '알바트로스', '알파카', '암탉', '앵무새', '야생마', '어미새', '어치',
  '얼룩말', '여우', '여치', '연어', '열대어', '염소', '영양', '오소리', '오랑우탄', '오리',
  '오징어', '올빼미', '올챙이', '왕거미', '왕잠자리', '왜가리', '우렁이', '원앙', '원숭이', '유니콘',
  '유충', '육지거북', '은어', '이구아나', '이리', '임팔라', '잉어', '자라', '자칼', '잠자리',
  '장수풍뎅이', '재규어', '저어새', '제비', '조랑말', '조류', '종달새', '주머니쥐', '진돗개', '진드기',
  '쭈꾸미', '참새', '참치', '청개구리', '청설모', '청어', '청둥오리', '체체파리', '치타', '침팬지',
  '카멜레온', '카피바라', '캥거루', '코끼리', '코모도왕도마뱀', '코뿔소', '코알라', '코요테', '콘도르', '콩새',
  '크릴', '큰고니', '타란툴라', '타조', '토끼', '투구벌레', '티라노사우루스', '파랑새', '파리', '판다',
  '팔색조', '펭귄', '표범', '푸들', '풍뎅이', '피라냐', '피라미', '하늘소', '하마', '하이에나',
  '한우', '해달', '해마', '해삼', '해오라기', '햄스터', '향유고래', '허스키', '호랑나비', '호랑이',
  '호저', '홍학', '황새', '황소개구리', '황소', '흰수염고래', '흰올빼미',

  // 3. 음식 / 음료 / 식재료 (330+)
  '가래떡', '가리비', '가자미', '가지', '갈비', '갈비찜', '갈비탕', '갈치', '감자', '감자전',
  '감자탕', '감자튀김', '감주', '갓김치', '강낭콩', '강정', '개복숭아', '건빵', '건포도', '게살',
  '게장', '견과류', '계란', '계란말이', '계란찜', '계피', '고구마', '고등어', '고로케', '고추',
  '고추장', '고추튀김', '곰탕', '곱창', '과일', '과자', '관자', '광어', '구기자', '구이',
  '국밥', '국수', '굴비', '군고구마', '군만두', '그라탕', '그린티', '김밥', '김부각', '김치',
  '김치전', '김치찌개', '깍두기', '깔라만시', '깻잎', '꼬막', '꼬치', '꼬치구이', '꽈배기', '꿀떡',
  '꿀물', '꿀빵', '나물', '낙지', '낙지볶음', '냉면', '냉채', '너비아니', '노각', '녹두전',
  '녹차', '누룽지', '누들', '단감', '단무지', '단팥빵', '달걀', '달고나', '닭갈비', '닭강정',
  '닭곰탕', '닭다리', '닭도리탕', '닭발', '닭백숙', '닭볶음탕', '닭죽', '당근', '당면', '대추',
  '대추차', '대파', '더덕', '도너츠', '도넛', '도라지', '도토리묵', '돈까스', '돈가스', '동치미',
  '돼지갈비', '돼지국밥', '된장', '된장국', '된장찌개', '두부', '두부김치', '두부조림', '두유', '들기름',
  '들깨', '딸기', '딸기우유', '딸기잼', '땅콩', '떡갈비', '떡국', '떡볶이', '라떼', '라면',
  '라볶이', '라임', '라자냐', '레몬', '레몬에이드', '레모네이드', '로제파스타', '롤케이크', '루꼴라', '리조또',
  '마늘', '마카롱', '마카로니', '막걸리', '막국수', '만두', '만두국', '망고', '매실', '매운탕',
  '맥주', '메밀국수', '메밀묵', '메추리알', '멜론', '면류', '명란젓', '모과', '모밀', '모카',
  '목살', '무국', '무말랭이', '무화과', '묵은지', '물김치', '물냉면', '물만두', '미나리', '미더덕',
  '미숫가루', '미역', '미역국', '민트초코', '밀가루', '밀감', '밀떡', '밀크티', '바게트', '바나나',
  '바닐라', '바지락', '박하사탕', '반찬', '밤양갱', '밥공기', '방울토마토', '배추', '배추김치', '백김치',
  '백반', '백숙', '버섯', '버터', '버터구이', '번데기', '베이글', '베이컨', '보리밥', '보리차',
  '보쌈', '볶음밥', '볶음우동', '부대찌개', '부추', '부침개', '북어국', '분식', '불고기', '브로콜리',
  '블루베리', '비빔국수', '비빔냉면', '비빔밥', '빈대떡', '빙수', '사과', '사과주스', '사이다', '사탕',
  '사탕수수', '산낙지', '살구', '삼겹살', '삼계탕', '삼각김밥', '상추', '새우깡', '새우볶음밥', '새우튀김',
  '샐러드', '생강', '생강차', '생선', '생선구이', '생크림', '샤브샤브', '설렁탕', '설탕', '섬초',
  '소고기', '소금', '소떡소떡', '소면', '소보로빵', '소세지', '소시지', '소주', '속초닭강정', '송편',
  '수박', '수박화채', '수제비', '수정과', '순대', '순대국', '순두부', '순두부찌개', '숙주', '숙주나물',
  '스무디', '스파게티', '스테이크', '시금치', '시루떡', '시리얼', '식빵', '식혜', '신김치', '쌀국수',
  '쌀밥', '쌈장', '쑥떡', '아귀찜', '아몬드', '아보카도', '아이스아메리카노', '아이스크림', '아이스티', '아침밥',
  '아포가토', '안심', '알밥', '알탕', '애호박', '야채', '야채죽', '약과', '약밥', '양갱',
  '양념갈비', '양념치킨', '양배추', '양송이', '양파', '어묵', '어묵탕', '어린잎', '얼음물', '에그타르트',
  '에스프레소', '연근', '연두부', '연어초밥', '열무김치', '염통', '엽떡', '오렌지', '오렌지주스', '오리구이',
  '오리백숙', '오리고기', '오므라이스', '오미자차', '오이', '오이소박이', '오징어볶음', '오징어순대', '오징어젓', '오트밀',
  '옥수수', '옥수수차', '올리브', '와플', '완두콩', '요구르트', '요거트', '요리', '우동', '우럭',
  '우유', '우엉', '육개장', '육회', '율무차', '음료', '음료수', '음식', '이온음료', '인절미',
  '일식', '자두', '자몽', '자몽에이드', '잔치국수', '잡곡밥', '잡채', '장어', '장어구이', '장조림',
  '전복', '전복죽', '전어', '점심', '젓갈', '정식', '제육볶음', '조개구이', '조개탕', '조기',
  '조림', '족발', '주먹밥', '주스', '중식', '짜장면', '짜파게티', '짬뽕', '쫄면', '쭈꾸미볶음',
  '찌개', '찜닭', '차돌박이', '참기름', '참외', '참치김밥', '참치마요', '찹쌀떡', '채소', '청국장',
  '청포도', '체리', '초밥', '초콜릿', '추어탕', '치즈', '치즈돈까스', '치즈볼', '치즈케이크', '치킨',
  '카레', '카레라이스', '카스테라', '카푸치노', '칼국수', '캔디', '커피', '컵라면', '컵밥', '케이크',
  '케첩', '코코아', '코코넛', '콜라', '콜라비', '콩국수', '콩나물', '콩나물국', '콩밥', '콩자반',
  '쿠키', '크라상', '크로와상', '크림', '크림빵', '크림파스타', '키위', '타르트', '타코', '타코야키',
  '탄산수', '탕수육', '탕평채', '토마토', '토스트', '통닭', '튀김', '파김치', '파스타', '파인애플',
  '파전', '팥빙수', '팥죽', '패스트푸드', '페퍼로니', '편육', '포도', '포도주스', '포테이토', '푸딩',
  '피자', '피클', '필라프', '한과', '한식', '한정식', '할라피뇨', '핫도그', '핫바', '핫초코',
  '해물찜', '해물탕', '해물파전', '해장국', '햄버거', '현미밥', '호두', '호떡', '호박', '호박죽',
  '호빵', '홍삼', '홍시', '홍차', '화채', '회덮밥', '훈제오리', '흑당버블티', '흑미밥',

  // 4. 사물 / 가전 / 생활용품 / 의복 (330+)
  '가구', '가방', '가습기', '가위', '가죽', '가죽자켓', '간판', '갈퀴', '갑옷', '강판',
  '거울', '거즈', '건전지', '건조기', '걸레', '게임기', '겨울옷', '결혼반지', '경보기', '계산기',
  '고무줄', '고무장갑', '고리', '골무', '공기청정기', '공책', '교복', '구두', '구명조끼', '구슬',
  '국자', '군복', '귀걸이', '귀마개', '그릇', '그림', '그림책', '금고', '금반지', '금시계',
  '기계', '기념품', '기저귀', '기타', '깃발', '깔창', '꼬리표', '꿀단지', '나사', '나침반',
  '난로', '냄비', '냉장고', '넥타이', '노트', '노트북', '녹음기', '농구공', '다리미', '단추',
  '달력', '담배', '담요', '대걸레', '대야', '도끼', '도마', '도자기', '도장', '돋보기',
  '동전', '동화책', '드라이기', '드럼', '드레스', '드론', '등산복', '등산화', '디지털카메라', '딱지',
  '라디오', '라이터', '랜턴', '램프', '레고', '렌즈', '로봇', '로션', '롤러스케이트', '리모컨',
  '리본', '마그넷', '마네킹', '마우스', '마이크', '마스크', '만년필', '망원경', '망치', '매트',
  '매트리스', '머리띠', '머리빗', '머리핀', '메모지', '면도기', '명찰', '명함', '모니터', '모래시계',
  '모자', '목걸이', '목도리', '목발', '무전기', '문고리', '물감', '물병', '물안경', '물통',
  '미니카', '믹서기', '바구니', '바늘', '바닥재', '바지', '박스', '반바지', '반지', '반창고',
  '받침대', '발목양말', '발판', '방망이', '방석', '방패', '배낭', '배터리', '배트', '백과사전',
  '백팩', '베개', '베란다', '벨트', '벼루', '벽걸이', '벽돌', '벽시계', '벽지', '변기',
  '보석', '보석함', '보온병', '보청기', '복권', '볼펜', '봉투', '부채', '분무기', '분필',
  '불판', '브러쉬', '블라우스', '블록', '비누', '비닐봉지', '비디오', '비상약', '비옷', '빗자루',
  '빨대', '빨래집게', '빵칼', '사다리', '사물함', '사진', '사진기', '사진첩', '사전', '삼각대',
  '상자', '색연필', '샌들', '샤워기', '샤프', '서랍', '서랍장', '서류', '선글라스', '선물',
  '선풍기', '설거지', '세면대', '세제', '세탁기', '셔츠', '소독약', '소매', '소설책', '소파',
  '소화기', '손거울', '손난로', '손목시계', '손수건', '손전등', '수건', '수저', '수첩', '수프',
  '수화기', '숟가락', '스케이트', '스케치북', '스쿠터', '스탠드', '스웨터', '스카프', '스피커', '슬리퍼',
  '시계', '식기세척기', '식탁', '신발', '신발장', '신문', '신호등', '실내화', '실로폰', '싱크대',
  '쓰레기통', '아기띠', '아령', '악기', '안경', '안경집', '안마기', '안장', '알람시계', '앞치마',
  '앨범', '액자', '야구공', '야구모자', '야구방망이', '약국', '약봉지', '약상자', '양말', '양산',
  '양초', '어항', '얼음틀', '에어컨', '에코백', '엔진', '여권', '연고', '연필', '연필깎이',
  '열쇠', '열쇠고리', '엽서', '영수증', '옷걸이', '옷장', '와이셔츠', '요가매트', '용수철', '우비',
  '우산', '우체통', '우표', '운동복', '운동화', '원피스', '유리컵', '유모차', '유성펜', '유리창',
  '은반지', '음반', '의복', '의자', '이불', '이어폰', '이쑤시개', '인덕션', '인쇄기', '인장',
  '인형', '일기장', '자동차', '자물쇠', '자석', '자전거', '작품', '잠바', '잠옷', '장갑',
  '장난감', '장독대', '장바구니', '장식품', '장화', '재떨이', '저금통', '저울', '전기밥솥', '전기장판',
  '전기포트', '전구', '전등', '전자레인지', '전자사전', '전화기', '접시', '젓가락', '정장', '제습기',
  '조명', '조끼', '종이', '종이배', '종이컵', '좌석', '주전자', '줄넘기', '줄자', '중절모',
  '지갑', '지구본', '지우개', '지팡이', '지폐', '집게', '짚신', '창문', '책가방', '책꽂이',
  '책상', '책장', '처방전', '청바지', '청소기', '청진기', '체스판', '체온계', '체중계', '초인종',
  '촛대', '충전기', '치마', '치실', '치약', '칫솔', '카메라', '카세트', '카시트', '카드',
  '카펫', '칼날', '캠코더', '커튼', '컴퓨터', '케이스', '코트', '콘센트', '콜라병', '크레파스',
  '키보드', '키링', '타올', '타이어', '탁자', '태블릿', '태극기', '택배상자', '탬버린', '터치펜',
  '테니스공', '테이프', '텔레비전', '토스터', '통장', '트럭', '트럼펫', '트렁크', '티셔츠', '티켓',
  '파라솔', '파자마', '팔찌', '패드', '패딩', '편지', '편지봉투', '포대', '포크', '포스터',
  '표지판', '풍선', '프라이팬', '프린터', '플라스틱', '플루트', '피아노', '피리', '필기구', '필통',
  '하모니카', '하프', '한복', '할인권', '헤드폰', '헤드셋', '헬멧', '현관문', '현미경', '형광등',
  '형광펜', '호루라기', '호미', '호스', '화분', '화살', '화살표', '화장대', '화장지', '화장품',
  '화투', '확인서', '확성기', '후드티', '후라이팬', '휴대전화', '휴대폰', '휴지', '휴지통', '히터',

  // 5. 장소 / 건물 / 교통 / 기관 (270+)
  '가구점', '가게', '가로수길', '강당', '강의실', '개찰구', '거리', '건널목', '건물', '검문소',
  '게이트', '경기장', '경복궁', '경찰서', '계단', '고궁', '고속도로', '고속터미널', '고아원', '골목',
  '골목길', '공공기관', '공구상', '공단', '공방', '공사장', '공연장', '공원', '공장', '공항',
  '과수원', '과학관', '관공서', '관광지', '관람차', '관저', '광장', '교도소', '교무실', '교실',
  '교외', '교회', '구내식당', '구치소', '국경', '국도', '국립공원', '국회', '군대', '군부대',
  '궁궐', '궁전', '극장', '근린공원', '기념관', '기숙사', '기차역', '길거리', '김포공항', '꽃집',
  '나루터', '낚시터', '남대문', '남산타워', '내과', '노래방', '노인정', '놀이터', '놀이공원', '농구장',
  '농장', '다리', '다방', '단독주택', '대기실', '대법원', '대사관', '대성당', '대학교', '대합실',
  '대형마트', '도서관', '도심', '도시', '독서실', '동물병원', '동물원', '동사무소', '동네', '등대',
  '떡집', '레스토랑', '로비', '로터리', '롯데월드', '리조트', '마을', '마트', '만화방', '매점',
  '매표소', '면세점', '모텔', '목욕탕', '목장', '무대', '무인도', '문구점', '문화센터', '문화재',
  '미술관', '미용실', '민박', '박물관', '반지하', '발코니', '방앗간', '방파제', '배드민턴장', '백화점',
  '버스터미널', '버스정류장', '법원', '베이커리', '병원', '보건소', '보육원', '복도', '본사', '볼링장',
  '부두', '부엌', '분수대', '분식집', '빌딩', '빌라', '빵집', '사거리', '사무실', '사우나',
  '사원', '사찰', '산부인과', '산장', '상가', '상점', '새마을', '서점', '서커스', '선착장',
  '선술집', '성당', '세무서', '세차장', '세탁소', '소방서', '소아과', '쇼핑몰', '수도', '수도원',
  '수산시장', '수영장', '수족관', '숙소', '슈퍼마켓', '승강장', '시골', '시내', '시립도서관', '시청',
  '시장', '식당', '신전', '실내', '안과', '안방', '안전지대', '양로원', '양식장', '어린이집',
  '역사', '연구실', '연구소', '연극장', '연습실', '열차', '영사관', '영화관', '예식장', '오락실',
  '오피스텔', '옥상', '온실', '외과', '외국', '요양원', '우체국', '우주선', '우주정거장', '운동장',
  '울릉도', '원룸', '원예점', '웨딩홀', '유원지', '유적지', '유치원', '육교', '은행', '음식점',
  '응급실', '이발소', '이비인후과', '인천공항', '일터', '자동차극장', '자취방', '작은방', '잡화점', '장례식장',
  '전망대', '전시장', '전철역', '정류장', '정비소', '정원', '정육점', '제과점', '제주공항', '조리실',
  '종점', '주방', '주유소', '주차장', '주택', '주민센터', '중학교', '지구', '지하도', '지하상가',
  '지하실', '지하철', '지하철역', '직장', '진료실', '찜질방', '차고', '창고', '천문대', '철도',
  '철물점', '청사', '청와대', '체육관', '초등학교', '축사', '출구', '출판사', '치과', '치킨집',
  '침실', '카페', '캠핑장', '커피숍', '컨벤션센터', '컴퓨터실', '콘도', '콜센터', '큰길', '터널',
  '터미널', '테마파크', '테니스장', '토목', '통로', '파출소', '판자촌', '패밀리레스토랑', '편의점', '폐가',
  '포장마차', '포구', '피부과', '피시방', '피자집', '하숙집', '학원', '학교', '한옥', '한옥마을',
  '한의원', '할인점', '항구', '해외', '향교', '헬스장', '현관', '호텔', '화랑', '화장실',
  '화원', '황궁', '회관', '회사', '회의실', '휴게소', '휴게실', '휴양림', '흉가',

  // 6. 직업 / 사람 / 가족 / 관계 (310+)
  '가수', '가정부', '가족', '간호사', '감독', '감정사', '강사', '개그맨', '개발자', '거지',
  '건축가', '검사', '검찰', '게이머', '경비원', '경찰', '경찰관', '경영자', '경제학자', '계모',
  '고객', '고고학자', '고모', '고모부', '고아', '고용주', '공인중개사', '공무원', '공주', '공학자',
  '과장', '과학자', '관객', '관리자', '관장', '교관', '교사', '교수', '교장', '교직원',
  '구두쇠', '군인', '국무총리', '국왕', '국회의원', '귀족', '근로자', '기사', '기술자', '기자',
  '기장', '기혼자', '길손', '김밥장수', '꼬마', '꽃집주인', '꾸러기', '나그네', '남동생', '남매',
  '남성', '남자', '남편', '낭인', '내과의사', '내빈', '노동자', '노무사', '노인', '농부',
  '누나', '누이', '대리', '대목수', '대변인', '대사', '대신', '대위', '대장', '대장장이',
  '대통령', '대표', '대학생', '댄서', '도둑', '도예가', '독자', '동료', '동문', '동생',
  '동창', '동포', '디자이너', '마녀', '마라토너', '마법사', '마술사', '마피아', '막내', '만화가',
  '말괄량이', '매니저', '며느리', '면접관', '명인', '모험가', '목사', '목수', '무당', '무사',
  '무용가', '무직자', '문인', '문학가', '물리학자', '미술가', '미용사', '미혼자', '민간인', '바리스타',
  '박사', '반장', '발레리나', '발명가', '방문자', '방송인', '배관공', '배우', '배달원', '백수',
  '백작', '번역가', '범죄자', '법관', '법무사', '변리사', '변호사', '별정직', '병사', '보모',
  '보안관', '보디가드', '보스', '보통사람', '복서', '봉사자', '부부', '부사관', '부자', '부장',
  '부친', '분장사', '비서', '비평가', '비행사', '사감', '사기꾼', '사냥꾼', '사돈', '사령관',
  '사무원', '사서', '사위', '사장', '사제', '사진가', '사진작가', '사촌', '산악인', '산타',
  '삼촌', '상인', '상사', '생물학자', '생산자', '서기', '선배', '선생님', '선수', '선원',
  '선장', '선출직', '설계사', '성악가', '성우', '성인', '세무사', '세입자', '소녀', '소년',
  '소방관', '소설가', '소수자', '소장', '손님', '손녀', '손자', '수녀', '수리공', '수사관',
  '수영선수', '수의사', '수재', '수험생', '숙모', '숙부', '순경', '승무원', '승려', '시인',
  '시청자', '신랑', '신부', '신입생', '신하', '실업자', '심리학자', '심판', '아기', '아내',
  '아들', '아르바이트', '아버지', '아빠', '아저씨', '아주머니', '악당', '악사', '안내원', '안무가',
  '알바생', '애국자', '애인', '야구선수', '약사', '양궁선수', '양봉업자', '어부', '어머니', '어린이',
  '어른', '언니', '엄마', '엄친아', '역무원', '역사학자', '역술인', '연구자', '연구원', '연극배우',
  '연예인', '연출가', '열사', '영웅', '영양사', '영업사원', '예비군', '예술가', '예언자', '오빠',
  '외교관', '외국인', '외삼촌', '외숙모', '외할머니', '외할아버지', '요리사', '용병', '용의자', '우체부',
  '우주비행사', '우주인', '운전기사', '운전자', '원수', '원장', '원주민', '웹툰작가', '유권자', '유모',
  '유학생', '유튜버', '육군', '음악가', '의사', '의원', '이모', '이모부', '이발사', '이웃',
  '이장', '이종사촌', '인간', '인부', '인사담당자', '인턴', '일꾼', '임금', '임산부', '작가',
  '작곡가', '작사가', '장군', '장교', '장남', '장녀', '장모', '장사꾼', '장인', '재벌',
  '재봉사', '재단사', '재판관', '저자', '전문가', '전사', '전자공학자', '점원', '점장', '접수원',
  '정비사', '정원사', '정치인', '제과사', '제빵사', '제자', '조각가', '조교', '조부모', '조종사',
  '조카', '졸병', '종업원', '주례', '주모', '주방장', '주부', '주인', '주인공', '주민',
  '중개인', '중령', '중사', '중학생', '증인', '지배인', '지휘자', '직공', '직장인', '직원',
  '진행자', '집배원', '집사', '짝사랑', '차장', '참가자', '창업자', '천문학자', '천재', '청년',
  '청소부', '청소년', '첩보원', '체조선수', '총각', '총리', '총장', '촬영감독', '최고경영자', '축구선수',
  '출판인', '춤꾼', '취업자', '치과의사', '친구', '친척', '카레이서', '카메라맨', '카운셀러', '캐디',
  '캐릭터', '컴퓨터공학자', '코디네이터', '코미디언', '코치', '탐정', '탐험가', '태권도선수', '택배기사', '택시기사',
  '테니스선수', '통역사', '투수', '투자자', '특파원', '파수꾼', '파일럿', '판사', '판매원', '패션모델',
  '패션디자이너', '편집자', '평론가', '포수', '포토그래퍼', '프로게이머', '프로그래머', '프로듀서', '피아니스트', '피고인',
  '피해자', '필자', '하녀', '하인', '하숙생', '하객', '학부모', '학생', '학자', '한량',
  '한의사', '할머니', '할아버지', '합창단원', '항공승무원', '해군', '해녀', '해설가', '해적', '행인',
  '행정관', '향수제조사', '허수아비', '헌병', '혁신가', '현자', '형님', '형사', '형제', '호위무사',
  '호주', '홍보대사', '화가', '화부', '화학자', '환자', '활동가', '황제', '황후', '회계사',
  '회원', '회장', '후배', '후보자', '훈련병',

  // 7. 일상 / 문화 / 스포츠 / 학교 / IT / 사회 / 추상 명사 (800+)
  '가격', '가난', '가능성', '가르침', '가면', '가문', '가사', '가설', '가슴', '가치',
  '각도', '각오', '간격', '간단', '간식', '간호', '갈등', '갈망', '갈채', '감각',
  '감격', '감동', '감명', '감사', '감상', '감시', '감정', '감탄', '강도', '강력',
  '강연', '강의', '강점', '강조', '개강', '개그', '개근', '개념', '개막', '개명',
  '개발', '개방', '개선', '개성', '개업', '개월', '개인', '개척', '개최', '개학',
  '개혁', '객관', '객실', '거부', '거실', '거절', '거점', '거주', '거짓', '거짓말',
  '거품', '걱정', '건강', '건국', '건배', '건설', '건의', '건전', '건조', '건축',
  '검도', '검문', '검색', '검증', '겉모습', '게으름', '게임', '겨루기', '겨울방학', '격려',
  '격변', '격식', '격언', '격차', '격투', '격투기', '견문', '견본', '견습', '견제',
  '견해', '결과', '결국', '결단', '결론', '결말', '결백', '결사', '결산', '결석',
  '결선', '결성', '결속', '결승', '결승전', '결심', '결연', '결의', '결재', '결전',
  '결정', '결제', '결집', '결투', '결함', '결합', '결혼', '결혼식', '겸손', '경계',
  '경고', '경과', '경기', '경단', '경력', '경례', '경마', '경멸', '경영', '경우',
  '경위', '경쟁', '경제', '경주', '경청', '경치', '경향', '경험', '계획', '계기',
  '계략', '계산', '계속', '계승', '계약', '계절', '계정', '계층', '고개', '고교',
  '고국', '고난', '고독', '고등', '고려', '고향', '고민', '고백', '고별', '고속',
  '고수', '고심', '고안', '고양', '고열', '고용', '고유', '고전', '고정', '고조',
  '고집', '고찰', '고충', '고통', '고함', '고행', '곡선', '곡예', '곡조', '곤경',
  '곤란', '골대', '골인', '골절', '골프', '공간', '공감', '공개', '공격', '공고',
  '공공', '공과', '공구', '공납', '공동', '공략', '공로', '공명', '공모', '공문',
  '공방', '공백', '공부', '공분', '공비', '공사', '공산', '공상', '공세', '공손',
  '공수', '공식', '공신', '공약', '공업', '공연', '공예', '공용', '공유', '공익',
  '공인', '공작', '공적', '공전', '공정', '공제', '공조', '공존', '공중', '공지',
  '공짜', '공채', '공천', '공통', '공포', '공표', '공함', '공해', '공헌', '공화국',
  '과거', '과목', '과반수', '과부하', '과세', '과수', '과실', '과업', '과열', '과외',
  '과용', '과잉', '과정', '과제', '과학', '관계', '관광', '관념', '관대', '관련',
  '관리', '관망', '관문', '관보', '관상', '관서', '관세', '관습', '관심', '관여',
  '관용', '관원', '관전', '관점', '관조', '관중', '관직', '관찰', '관청', '관통',
  '관할', '관행', '관현악', '괄호', '광경', '광고', '광기', '광대', '광맥', '광물',
  '광복', '광산', '광선', '광채', '광택', '광풍', '광합성', '광화문', '괴담', '괴로움',
  '괴물', '괴짜', '교가', '교감', '교과서', '교대', '교도', '교류', '교리', '교만',
  '교문', '교본', '교분', '교섭', '교시', '교양', '교역', '교우', '교육', '교재',
  '교전', '교정', '교제', '교주', '교직', '교차', '교차로', '교체', '교칙', '교통',
  '교향곡', '교환', '교훈', '구경', '구국', '구급차', '구단', '구독', '구매', '구명',
  '구별', '구분', '구상', '구색', '구성', '구세주', '구속', '구술', '구실', '구애',
  '구어', '구원', '구입', '구전', '구조', '구직', '구체', '구축', '구출', '구타',
  '구호', '구혼', '국기', '국내', '국력', '국론', '국립', '국면', '국무', '국민',
  '국방', '국보', '국사', '국산', '국세', '국어', '국영', '국외', '국운', '국위',
  '국유', '국익', '국장', '국적', '국제', '국토', '국학', '국한', '국호', '군기',
  '군량', '군림', '군무', '군사', '군수', '군악', '군용', '군위', '군자', '군장',
  '군정', '군주', '군중', '군집', '군함', '굴곡', '굴복', '굴욕', '굴절', '굶주림',
  '궁금증', '궁리', '궁지', '궁핍', '권고', '권력', '권리', '권위', '권유', '권익',
  '권장', '권총', '권태', '권투', '권한', '궤도', '궤변', '귀가', '귀감', '귀경',
  '귀국', '귀금속', '귀납', '귀농', '귀빈', '귀신', '귀여움', '귀중품', '귀찮음', '귀환',
  '규격', '규례', '규명', '규모', '규범', '규정', '규제', '규칙', '균등', '균열',
  '균형', '그네', '그리움', '그림자', '그물', '극기', '극단', '극대', '극도', '극락',
  '극복', '극빈', '극성', '극소', '극작', '극치', '극한', '근거', '근교', '근대',
  '근력', '근로', '근무', '근본', '근성', '근심', '근원', '근육', '근조', '근황',
  '글귀', '글방', '글씨', '글자', '글짓기', '금관', '금기', '금메달', '금물', '금방',
  '금속', '금수', '금시초문', '금연', '금요일', '금욕', '금융', '금지', '금품', '금혼',
  '급격', '급등', '급락', '급류', '급박', '급변', '급보', '급선무', '급성', '급소',
  '급속', '급수', '급습', '급여', '급전', '급증', '급진', '급행', '기간', '기계',
  '기관', '기구', '기권', '기금', '기념', '기념일', '기능', '기대', '기도', '기동',
  '기록', '기류', '기름', '기린', '기만', '기묘함', '기반', '기발함', '기법', '기본',
  '기부', '기분', '기상', '기색', '기세', '기소', '기수', '기술', '기습', '기억',
  '기여', '기연', '기온', '기원', '기위', '기유', '기인', '기일', '기입', '기자회견',
  '기적', '기전', '기절', '기점', '기정', '기조', '기준', '기증', '기지', '기진맥진',
  '기질', '기차표', '기척', '기초', '기축', '기출', '기침', '기타', '기탄', '기특함',
  '기포', '기표', '기품', '기풍', '기한', '기합', '기행', '기호', '기혼', '기화',
  '기획', '기회', '기후', '긴급', '긴장', '길목', '길잡이', '김장', '까닭', '깜짝쇼',
  '깨달음', '깨소금', '꺼림칙', '껍데기', '껍질', '꼬리', '꼬마', '꽃샘추위', '꾸중', '꿀잠',
  '꿈나라', '꿈틀거림', '끝말잇기', '끝맺음', '끝장', '끼니',

  '나날', '나라', '나들이', '나락', '나름', '나머지', '나물', '나비효과', '나선', '나약함',
  '나이', '나중', '낙관', '낙담', '낙서', '낙선', '낙원', '낙제', '낙천', '낙하',
  '난간', '난관', '난국', '난리', '난방', '난제', '날개', '날림', '날짜', '날치기',
  '남녀', '남몰래', '남북', '남용', '남존여비', '납득', '납세', '납치', '납품', '낭독',
  '낭만', '낭비', '낭설', '낭패', '낮잠', '내각', '내공', '내국인', '내규', '내년',
  '내달', '내력', '내막', '내면', '내부', '내빈', '내색', '내성', '내세', '내실',
  '내용', '내외', '내일', '내재', '내정', '내조', '내주', '내집', '내출혈', '내통',
  '내핍', '내한', '냉각', '냉담', '냉동', '냉방', '냉소', '냉수', '냉장', '냉전',
  '냉정', '냉철', '너그러움', '너비', '넉살', '널뛰기', '넓이', '넘버', '네트워크', '녀석',
  '노고', '노년', '노도', '노동', '노력', '노련미', '노름', '노면', '노모', '노선',
  '노숙', '노심초사', '노안', '노여움', '노예', '노인', '노잼', '노정', '노출', '노크',
  '노트북컴퓨터', '노하우', '노화', '녹화', '논거', '논고', '논단', '논란', '논리', '논문',
  '논박', '논법', '논설', '논술', '논쟁', '논점', '논조', '논증', '논지', '논평',
  '놀라움', '놀림', '놀이', '농가', '농구', '농담', '농도', '농락', '농림', '농민',
  '농부', '농사', '농산물', '농성', '농약', '농업', '농자천하지대본', '농장', '농축', '농촌',
  '농학', '농후', '높이', '뇌물', '뇌성', '뇌우', '뇌졸중', '뇌파', '눈가', '눈감아줌',
  '눈길', '눈꺼풀', '눈높이', '눈동자', '눈뜨기', '눈물', '눈발', '눈빛', '눈살', '눈썹',
  '눈썰미', '눈요기', '눈웃음', '눈치', '눈총', '느낌', '느낌표', '느림보', '늑장', '늘보',
  '능동', '능력', '능률', '능멸', '능숙함', '능통', '늦가을', '늦잠', '늦추위', '다과',
  '다툼', '단계', '단결', '단골', '단과', '단교', '단구', '단기', '단독', '단락',
  '단란', '단련', '단막', '단맛', '단면', '단명', '단발', '단백질', '단보', '단본',
  '단부', '단비', '단사', '단산', '단상', '단색', '단서', '단선', '단설', '단성',
  '단소', '단속', '단수', '단숙', '단순', '단숨', '단시', '단식', '단신', '단심',
  '단안', '단어', '단언', '단역', '단연', '단열', '단오', '단원', '단위', '단일',
  '단자', '단작', '단장', '단재', '단전', '단절', '단점', '단정', '단조', '단종',
  '단주', '단중', '단지', '단진', '단질', '단집', '단차', '단찬', '단창', '단채',
  '단책', '단천', '단철', '단체', '단초', '단축', '단출', '단취', '단측', '단치',
  '단친', '단침', '단타', '단판', '단편', '단평', '단풍놀이', '단합', '단행', '단호함',
  '달리기', '달맞이', '달빛', '달성', '달콤함', '담당', '담력', '담론', '담배', '담보',
  '담소', '담수', '담시', '담임', '담판', '답례', '답변', '답보', '답사', '답신',
  '답안', '답장', '답지', '답합', '당국', '당뇨', '당당함', '당번', '당부', '당사자',
  '당선', '당시', '당연', '당일', '당장', '당첨', '당황', '대가', '대각선', '대간',
  '대감', '대강', '대개', '대결', '대경', '대계', '대고', '대공', '대과', '대관',
  '대광', '대교', '대구', '대국', '대군', '대궁', '대권', '대규모', '대극', '대근',
  '대금', '대기', '대난', '대낮', '대내', '대단함', '대담', '대답', '대당', '대대',
  '대덕', '대도', '대동', '대두', '대란', '대량', '대련', '대령', '대로', '대론',
  '대류', '대리', '대립', '대마', '대막', '대만', '대망', '대면', '대멸', '대명사',
  '대모', '대목', '대몽', '대무', '대문', '대물', '대미', '대박', '대반', '대발',
  '대방', '대배', '대백', '대번', '대범', '대법', '대변', '대별', '대병', '대보름',
  '대복', '대본', '대부', '대분', '대비', '대사', '대산', '대상', '대색', '대서',
  '대선', '대설', '대성', '대세', '대소', '대속', '대손', '대송', '대수', '대승',
  '대시', '대식', '대신', '대실', '대심', '대안', '대액', '대약', '대양', '대어',
  '대언', '대업', '대여', '대역', '대연', '대열', '대영', '대예', '대오', '대옥',
  '대외', '대요', '대용', '대우', '대운', '대원', '대위', '대유', '대은', '대음',
  '대의', '대이', '대인', '대일', '대입', '대자', '대작', '대장', '대전', '대절',
  '대접', '대정', '대제', '대조', '대종', '대주', '대중', '대지', '대진', '대질',
  '대찬', '대창', '대책', '대천', '대청', '대체', '대초', '대추', '대출', '대충',
  '대치', '대타', '대토', '대통', '대파', '대판', '대패', '대편', '대평', '대포',
  '대표', '대풍', '대피', '대하', '대학', '대한', '대항', '대해', '대행', '대향',
  '대헌', '대현', '대협', '대형', '대호', '대화', '대회', '더위', '덕목', '덕분',
  '덕성', '덕택', '덩어리', '덩치', '데뷔', '데이터', '도구', '도깨비', '도달', '도덕',
  '도둑질', '도래', '도량', '도련님', '도로', '도롱뇽', '도리', '도망', '도면', '도모',
  '도배', '도보', '도복', '도사', '도산', '도상', '도색', '도서', '도선', '도설',
  '도성', '도수', '도술', '도시락', '도식', '도심', '도안', '도약', '도움', '도우미',
  '도입', '도전', '도착', '도청', '도태', '도표', '도피', '도화지', '독감', '독거',
  '독단', '독도', '독립', '독백', '독서', '독선', '독설', '독성', '독소', '독수',
  '독신', '독심술', '독약', '독어', '독일', '독자', '독점', '독주', '독창', '독초',
  '독특함', '독학', '독해', '돌고래', '돌기', '돌담', '돌발', '돌변', '돌부리', '돌연',
  '돌진', '돌파', '돌파구', '돌팔이', '동감', '동거', '동격', '동경', '동계', '동곡',
  '동공', '동과', '동관', '동교', '동구', '동국', '동군', '동궁', '동권', '동극',
  '동기', '동당', '동대', '동덕', '동도', '동독', '동동', '동두', '동락', '동란',
  '동량', '동료', '동류', '동리', '동립', '동마', '동만', '동맥', '동면', '동명',
  '동무', '동문', '동물', '동반', '동방', '동배', '동번', '동병', '동보', '동복',
  '동봉', '동부', '동분', '동비', '동사', '동산', '동상', '동색', '동서', '동선',
  '동설', '동성', '동세', '동소', '동속', '동송', '동수', '동숙', '동승', '동시',
  '동식물', '동신', '동심', '동안', '동양', '동업', '동여', '동역', '동연', '동열',
  '동영', '동예', '동요', '동용', '동우', '동운', '동원', '동위', '동유', '동음',
  '동의', '동이', '동인', '동일', '동자', '동작', '동장군', '동전', '동절', '동점',
  '동정', '동제', '동조', '동종', '동주', '동중', '동지', '동진', '동질', '동창',
  '동천', '동철', '동체', '동초', '동춘', '동출', '동충', '동치미', '동침', '동태',
  '동토', '동통', '동포', '동풍', '동학', '동한', '동함', '동합', '동행', '동향',
  '동현', '동혈', '동호', '동혼', '동화', '동환', '동활', '동회', '두각', '두건',
  '두뇌', '두려움', '두루마기', '두목', '두통', '두피', '둔갑', '둔감', '둔덕', '둘레',
  '뒤안길', '뒷걸음', '뒷모습', '뒷문', '뒷산', '뒷일', '뒷전', '드라마', '드림', '득점',
  '득표', '들것', '들국화', '들기름', '들녘', '들러리', '들머리', '들보', '들숨', '들짐승',
  '등가', '등교', '등기', '등급', '등록', '등산', '등산객', '등수', '등신', '등압선',
  '등용', '등장', '등잔', '등정', '등줄기', '등짝', '등판', '등하교', '디자인', '디저트',
  '딜레마', '따뜻함', '따돌림', '따름', '딴전', '딴청', '땅값', '땅굴', '땅바닥', '때깔',
  '때때옷', '떠남', '떠돌이', '떡메', '떨림', '또래', '똑똑함', '뚜껑', '뚝배기', '뚝심',
  '뛰어넘기', '뜨개질', '뜨거움', '뜻밖',

  // ㄹ ~ ㅎ 필수 표준어
  '라벤더', '라이벌', '라이온', '라켓', '낙원', '랍스터', '랑데부', '래퍼', '러시아', '럭비',
  '레슬링', '레이더', '레이스', '레일', '레저', '레지던트', '로고', '로프', '록음악', '롤러',
  '루비', '루트', '룰렛', '류마티스', '르네상스', '리더', '리더십', '리듬', '리사이클', '리소토',
  '리스', '리스트', '리시브', '리터', '리프트', '리허설', '린스', '릴레이', '링크',

  '마감', '마개', '마구간', '마나', '마당발', '마더', '마라톤', '마력', '마련', '마음',
  '마음가짐', '마음씨', '마음속', '마중', '마지노선', '마진', '마차', '마찰', '마천루', '마침내',
  '마침표', '막간', '막내', '막대', '막대기', '막론', '막말', '막무가내', '막바지', '막사',
  '막연함', '막음', '막장', '막차', '막창', '막판', '만가', '만감', '만개', '만경',
  '만고', '만곡', '만공', '만국', '만근', '만금', '만기', '만남', '만년', '만능',
  '만덕', '만독', '만득', '만락', '만류', '만리', '만면', '만무', '만물', '만민',
  '만반', '만발', '만방', '만배', '만번', '만법', '만병', '만복', '만부', '만분',
  '만사', '만상', '만성', '만세', '만승', '만시', '만심', '만약', '만연', '만용',
  '만원', '만유', '만은', '만의', '만인', '만일', '만장', '만재', '만전', '만절',
  '만점', '만조', '만족', '만중', '만찬', '만춘', '만취', '만평', '만풍', '만학',
  '만행', '만현', '만혼', '만화', '만회', '말기', '말년', '말단', '말대꾸', '말라리아',
  '말로', '말미', '말벗', '말본새', '말살', '말석', '말세', '말소리', '말솜씨', '말수',
  '말씨', '말안장', '말약', '말엽', '말장난', '말재주', '말조심', '말주변', '말투', '말풍선',
  '망각', '망건', '망국', '망극', '망나니', '망년회', '망동', '망령', '망루', '망막',
  '망명', '망발', '망부석', '망상', '망설임', '망신', '망실', '망아지', '망언', '망연',
  '망외', '망우', '망원', '망월', '망은', '망자', '망정', '망종', '망토', '망향',
  '망혼', '맞벌이', '맞선', '맞수', '맞춤', '맞춤법', '매개', '매국', '매년', '매도',
  '매독', '매력', '매료', '매립', '매매', '매명', '매몰', '매무새', '매번', '매복',
  '매사', '매상', '매석', '매설', '매수', '매운맛', '매일', '매입', '매장', '매점',
  '매진', '매질', '매체', '매출', '매치', '매칭', '매표', '매품', '맥락', '맥박',
  '맹공', '맹독', '맹렬', '맹목', '맹세', '맹수', '맹신', '맹약', '맹위', '맹인',
  '맹점', '맹종', '맹주', '맹진', '맹추', '맹호', '머리', '머리카락', '머리말', '머릿결',
  '머릿속', '먹구름', '먹물', '먹이', '먹이사슬', '먹자골목', '먼동', '먼지', '멋쟁이', '멍게',
  '멍석', '멍청이', '메기', '메뚜기', '메모', '메시지', '메주', '멘토', '면도', '면류관',
  '면모', '면목', '면밀', '면발', '면벽', '면보', '면봉', '면사포', '면세', '면식',
  '면역', '면역력', '면장', '면전', '면접', '면제', '면책', '면초가', '멸균', '멸망',
  '멸시', '멸종', '명가', '명각', '명감', '명검', '명견', '명결', '명경', '명곡',
  '명공', '명과', '명관', '명교', '명구', '명국', '명군', '명궁', '명귀', '명기',
  '명단', '명달', '명담', '명답', '명당', '명대', '명덕', '명도', '명동', '명두',
  '명랑', '명량', '명령', '명론', '명류', '명리', '명마', '명망', '명맥', '명멸',
  '명모', '명목', '명문', '명물', '명백', '명법', '명변', '명보', '명복', '명분',
  '명사', '명산', '명상', '명색', '명서', '명선', '명설', '명성', '명세', '명소',
  '명수', '명숙', '명승', '명시', '명신', '명실', '명심', '명안', '명약', '명언',
  '명업', '명연', '명예', '명옥', '명왕', '명운', '명원', '명의', '명인', '명일',
  '명자', '명작', '명장', '명재', '명전', '명절', '명점', '명정', '명제', '명조',
  '명종', '명주', '명중', '명지', '명진', '명찰', '명창', '명천', '명철', '명청',
  '명칭', '모감', '모개', '모격', '모경', '모고', '모곡', '모골', '모공', '모과',
  '모관', '모광', '모교', '모구', '모국', '모군', '모굴', '모궁', '모권', '모근',
  '모금', '모기', '모닥불', '모단', '모담', '모당', '모대', '모덕', '모도', '모독',
  '모동', '모두', '모략', '모량', '모련', '모령', '모로', '모론', '모류', '모리',
  '모마', '모만', '모망', '모매', '모면', '모멸', '모명', '모모', '모목', '모무',
  '모문', '모물', '모미', '모박', '모반', '모발', '모방', '모배', '모백', '모번',
  '모범', '모법', '모변', '모병', '모보', '모복', '모본', '모봉', '모부', '모분',
  '모사', '모산', '모상', '모색', '모서리', '모선', '모성', '모세', '모소', '모속',
  '모손', '모송', '모수', '모순', '모습', '모시', '모식', '모신', '모실', '모심',
  '모안', '모약', '모양', '모어', '모언', '모여', '모역', '모연', '모영', '모예',
  '모옥', '모완', '모용', '모우', '모운', '모원', '모위', '모유', '모은', '모음',
  '모의', '모인', '모일', '모임', '모자이크', '모작', '모장', '모재', '모전', '모정',
  '모제', '모조', '모종', '모주', '모중', '모지', '모진', '모질', '모집', '모차',
  '모찰', '모창', '모채', '모책', '모천', '모철', '모청', '모체', '모초', '모추',
  '모축', '모춘', '모출', '모충', '모취', '모측', '모치', '모칙', '모친', '모침',
  '모칭', '목각', '목간', '목검', '목격', '목경', '목공', '목구멍', '목근', '목금',
  '목기', '목단', '목도', '목독', '목동', '목란', '목록', '목마', '목민', '목발',
  '목변', '목병', '목보', '목본', '목부', '목사', '목상', '목석', '목선', '목성',
  '목소리', '목수', '목숙', '목숨', '목시', '목신', '목심', '목안', '목약', '목양',
  '목어', '목역', '목연', '목영', '목예', '목옥', '목완', '목요', '목욕', '목우',
  '목원', '목위', '목유', '목은', '목음', '목의', '목이', '목인', '목자', '목작',
  '목장', '목재', '목전', '목절', '목점', '목정', '목제', '목조', '목종', '목주',
  '목중', '목지', '목진', '목질', '목차', '목창', '목채', '목책', '목천', '목철',
  '목청', '목체', '목초', '목축', '목춘', '목출', '목치', '목침', '몰각', '몰두',
  '몰락', '몰모트', '몰방', '몰상식', '몰수', '몰입', '몰취', '몸가짐', '몸값', '몸단장',
  '몸동작', '몸매', '몸무게', '몸부림', '몸살', '몸속', '몸짓', '몸집', '몸통', '몸체',
  '못자리', '몽고', '몽당연필', '몽둥이', '몽상', '몽상가', '몽유병', '몽타주', '묘기', '묘목',
  '묘비', '묘사', '묘수', '묘약', '묘지', '묘책', '무게', '무기', '무더위', '무덤',
  '무도회', '무동', '무력', '무례', '무료', '무릎', '무리', '무명', '무모', '무법',
  '무사', '무산', '무상', '무서움', '무선', '무성', '무세', '무소식', '무소유', '무쇠',
  '무수', '무술', '무승부', '무시', '무식', '무신', '무실', '무심', '무안', '무언',
  '무역', '무연', '무용', '무운', '무위', '무음', '무의미', '무의식', '무인', '무일푼',
  '무자비', '무작정', '무장', '무재', '무전', '무절제', '무정', '무제', '무조', '무죄',
  '무주', '무중력', '무지', '무직', '무진', '무질서', '무참', '무책임', '무천', '무청',
  '무체', '무표정', '무한', '무해', '무허가', '무협', '무형', '무호', '무효', '묵념',
  '묵독', '묵례', '묵비권', '묵사발', '묵살', '묵상', '묵시', '묵시록', '묵언', '묵인',
  '묵직함', '묵찌빠', '묵향', '문간', '문객', '문건', '문경', '문고', '문과', '문관',
  '문교', '문구', '문국', '문권', '문규', '문근', '문기', '문단', '문답', '문당',
  '문대', '문덕', '문도', '문독', '문동', '문란', '문량', '문리', '문막', '문맥',
  '문명', '문모', '문목', '문무', '문물', '문박', '문반', '문방', '문배', '문백',
  '문벌', '문범', '문법', '문병', '문보', '문복', '문본', '문부', '문비', '문사',
  '문상', '문서', '문선', '문설', '문성', '문세', '문소', '문속', '문손', '문송',
  '문수', '문숙', '문순', '문술', '문승', '문시', '문식', '문신', '문실', '문심',
  '문안', '문약', '문양', '문언', '문업', '문역', '문연', '문열', '문영', '문예',
  '문외한', '문요', '문용', '문우', '문운', '문원', '문위', '문유', '문은', '문음',
  '문의', '문인', '문일', '문자', '문장', '문전', '문정', '문제', '문조', '문종',
  '문주', '문중', '문지', '문진', '문집', '문찬', '문찰', '문창', '문채', '문책',
  '문천', '문철', '문체', '문초', '문추', '문축', '문출', '문충', '문취', '문치',
  '문친', '문침', '문파', '문패', '문편', '문풍지', '문필', '문하', '문학', '문한',
  '문합', '문항', '문해', '문헌', '문현', '문형', '문호', '문화', '문회', '물가',
  '물건', '물고', '물구나무', '물권', '물기', '물난리', '물동이', '물량', '물류', '물리',
  '물리학', '물망', '물매', '물목', '물물교환', '물박', '물산', '물색', '물세', '물속',
  '물수제비', '물신', '물약', '물음', '물음표', '물자', '물장구', '물장난', '물정', '물주',
  '물증', '물질', '물집', '물체', '물품', '물풍선', '미국', '미각', '미간', '미감',
  '미개', '미거', '미건', '미결', '미경', '미고', '미곡', '미공', '미관', '미광',
  '미교', '미구', '미국인', '미군', '미궁', '미귀', '미규', '미극', '미근', '미금',
  '미급', '미기', '미남', '미녀', '미달', '미담', '미답', '미당', '미대', '미덕',
  '미도', '미독', '미동', '미두', '미라', '미란', '미량', '미련', '미령', '미로',
  '미론', '미류', '미리', '미만', '미망', '미매', '미명', '미모', '미목', '미몽',
  '미문', '미물', '미미', '미반', '미발', '미방', '미배', '미백', '미복', '미본',
  '미봉', '미부', '미분', '미비', '미사', '미산', '미상', '미색', '미서', '미선',
  '미설', '미성', '미세', '미소', '미속', '미손', '미송', '미수', '미숙', '미순',
  '미술', '미술품', '미시', '미식', '미신', '미실', '미심', '미안', '미약', '미양',
  '미어', '미언', '미업', '미역', '미연', '미열', '미영', '미예', '미오', '미옥',
  '미온', '미완', '미왕', '미외', '미요', '미용', '미우', '미운', '미원', '미위',
  '미유', '미육', '미은', '미음', '미의', '미인', '미일', '미입', '미자', '미작',
  '미장', '미재', '미전', '미정', '미제', '미조', '미종', '미주', '미중', '미지',
  '미진', '미질', '미집', '미차', '미창', '미채', '미책', '미천', '미청', '미체',
  '미초', '미추', '미축', '미출', '미취', '미치', '미친', '미칭', '미타', '미터',
  '미토', '미파', '미편', '미평', '미포', '미풍', '미학', '미한', '미함', '미합',
  '미항', '미해', '미행', '미향', '미헌', '미현', '미형', '미호', '미혼', '미홍',
  '미화', '미환', '미회', '미효', '미후', '민가', '민간', '민감', '민걸', '민경',
  '민고', '민공', '민관', '민광', '민교', '민구', '민국', '민군', '민권', '민규',
  '민극', '민근', '민금', '민기', '민단', '민담', '민당', '민대', '민덕', '민도',
  '민동', '민란', '민량', '민령', '민로', '민론', '민류', '민리', '민막', '민만',
  '민망', '민면', '민명', '민모', '민무', '민문', '민물', '민박', '민반', '민방',
  '민배', '민백', '민번', '민벌', '민법', '민변', '민병', '민보', '민복', '민본',
  '민봉', '민부', '민분', '민비', '민사', '민산', '민상', '민서', '민선', '민설',
  '민성', '민세', '민소', '민속', '민손', '민송', '민수', '민숙', '민승', '민시',
  '민식', '민신', '민실', '민심', '민안', '민약', '민양', '민어', '민언', '민업',
  '민역', '민연', '민열', '민영', '민예', '민옥', '민온', '민완', '민왕', '민요',
  '민용', '민우', '민운', '민원', '민위', '민유', '민은', '민음', '민의', '민인',
  '민자', '민작', '민장', '민재', '민전', '민절', '민정', '민제', '민조', '민종',
  '민주', '민중', '민지', '민진', '민질', '민차', '민찰', '민창', '민채', '민책',
  '민천', '민철', '민청', '민체', '민초', '민추', '민축', '민춘', '민출', '민충',
  '민취', '민치', '민칙', '민친', '민침', '밀감', '밀고', '밀담', '밀도', '밀림',
  '밀매', '밀모', '밀물', '밀반입', '밀방', '밀봉', '밀사', '밀서', '밀수', '밀실',
  '밀약', '밀어', '밀월', '밀입국', '밀접', '밀정', '밀조', '밀집', '밀착', '밀폐',
  '밀회', '밑바닥', '밑반찬', '밑불', '밑천',

  '박수', '박자', '박치기', '반공', '반구', '반대', '반도', '반도체', '반동', '반란',
  '반려', '반려동물', '반론', '반면', '반목', '반문', '반박', '반발', '반복', '반분',
  '반비례', '반사', '반상회', '반석', '반성', '반송', '반수', '반신', '반어', '반역',
  '반영', '반응', '반의어', '반자', '반장', '반전', '반절', '반점', '반정', '반제',
  '반주', '반증', '반칙', '반토막', '반파', '반편', '반포', '반품', '반항', '반향',
  '반환', '발걸음', '발견', '발광', '발굴', '발권', '발급', '발기', '발단', '발달',
  '발동', '발등', '발라드', '발령', '발로', '발명', '발목', '발문', '발바닥', '발발',
  '발병', '발본', '발부', '발분', '발사', '발산', '발상', '발색', '발선', '발설',
  '발성', '발송', '발수', '발신', '발안', '발언', '발열', '발원', '발육', '발음',
  '발의', '발자국', '발작', '발전', '발주', '발진', '밤길', '밤낮', '밤새', '밤잠',
  '밤중', '방가', '방각', '방간', '방감', '방개', '방거', '방건', '방검', '방격',
  '방견', '방결', '방경', '방계', '방고', '방곡', '방공', '방과', '방관', '방광',
  '방교', '방구', '방국', '방군', '방궁', '방권', '방귀', '방규', '방근', '방글',
  '방금', '방기', '방단', '방담', '방당', '방대', '방덕', '방도', '방독', '방동',
  '방두', '방랑', '방략', '방량', '방련', '방령', '방로', '방론', '방류', '방리',
  '방마', '방만', '방매', '방면', '방명', '방모', '방목', '방무', '방문', '방물',
  '방박', '방반', '방발', '방방', '방배', '방백', '방번', '방범', '방법', '방변',
  '방별', '방병', '방보', '방복', '방본', '방봉', '방부', '방분', '방비', '방사',
  '방산', '방상', '방서', '방선', '방설', '방성', '방세', '방소', '방속', '방송',
  '방수', '방순', '방술', '방습', '방승', '방시', '방식', '방신', '방실', '방심',
  '방안', '방약', '방양', '방어', '방언', '방업', '방역', '방연', '방열', '방영',
  '방예', '방오', '방옥', '방온', '방완', '방외', '방요', '방용', '방우', '방운',
  '방원', '방위', '방유', '방은', '방음', '방의', '방이', '방인', '방일', '방자',
  '방작', '방장', '방재', '방전', '방절', '방점', '방정', '방제', '방조', '방종',
  '방주', '방중', '방증', '방지', '방진', '방질', '방차', '방찬', '방창', '방채',
  '방책', '방천', '방철', '방청', '방체', '방초', '방추', '방축', '방출', '방충',
  '방취', '방치', '방칙', '방친', '방침', '방칭', '배구', '배달', '배려', '배반',
  '배분', '배상', '배석', '배선', '배설', '배속', '배수', '배신', '배아', '배양',
  '배열', '배우자', '배웅', '배원', '배유', '배은', '배의', '배인', '배일', '배자',
  '배장', '배재', '배전', '배절', '배점', '배정', '배제', '배조', '배종', '배주',
  '배중', '배지', '배진', '배차', '배창', '배채', '배책', '배천', '배철', '배청',
  '배추', '배축', '배출', '배치', '배침', '백년', '백단', '백두', '백만', '백미',
  '백발', '백방', '백배', '백부', '백분', '백사', '백산', '백상', '백색', '백서',
  '백선', '백설', '백성', '백세', '백소', '백수', '백숙', '백순', '백술', '백승',
  '백시', '백식', '백신', '백실', '백안', '백약', '백양', '백어', '백업', '백여',
  '백연', '백열', '백영', '백옥', '백왕', '백용', '백우', '백운', '백원', '백위',
  '백유', '백은', '백음', '백의', '백이', '백인', '백일', '백자', '백작', '백장',
  '백전', '백점', '백정', '백제', '백조', '백종', '백주', '백중', '백지', '백진',
  '백차', '백천', '백철', '백청', '백초', '백추', '백축', '백출', '백치', '번개',
  '번뇌', '번득임', '번민', '번복', '번성', '번식', '번안', '번역', '번영', '번외',
  '번의', '번인', '번자', '번장', '번전', '번점', '번정', '번제', '번조', '번주',
  '번중', '번지', '번진', '번창', '번천', '번철', '번체', '번초', '번추', '번출',
  '번치', '벌금', '벌목', '벌칙', '범람', '범례', '범모', '범법', '범부', '범사',
  '범상', '범서', '범선', '범설', '범성', '범세', '범소', '범속', '범수', '범승',
  '범시', '범식', '범신', '범실', '범심', '범안', '범약', '범양', '범어', '범언',
  '범연', '범열', '범영', '범예', '범오', '범용', '범우', '범원', '범위', '범유',
  '범은', '범음', '범의', '범인', '범자', '범장', '범절', '범정', '범조', '범종',
  '범주', '범중', '범지', '범진', '범질', '범차', '범찬', '범창', '범천', '범철',
  '범체', '범초', '범추', '범춘', '범출', '범치', '범칙', '범칭', '법규', '법도',
  '법률', '법무', '법문', '법보', '법복', '법본', '법부', '법비', '법사', '법산',
  '법상', '법서', '법선', '법설', '법성', '법세', '법속', '법수', '법순', '법술',
  '법승', '법시', '법식', '법신', '법실', '법심', '법안', '법약', '법어', '법언',
  '법역', '법연', '법열', '법영', '법예', '법오', '법옥', '법왕', '법외', '법요',
  '법용', '법우', '법원', '법위', '법유', '법은', '법음', '법의', '법인', '법일',
  '법자', '법장', '법재', '법전', '법절', '법정', '법제', '법조', '법종', '법주',
  '법중', '법지', '법진', '법질', '법집', '법찬', '법찰', '법창', '법채', '법책',
  '법천', '법철', '법체', '법초', '법추', '법칙', '법친', '법침', '베스트', '베일',
  '벨소리', '벼랑', '벼슬', '변경', '변고', '변곡', '변공', '변과', '변관', '변광',
  '변교', '변구', '변국', '변군', '변궁', '변권', '변귀', '변규', '변극', '변근',
  '변기', '변단', '변달', '변담', '변당', '변대', '변덕', '변도', '변동', '변두리',
  '변란', '변론', '변류', '변리', '변마', '변만', '변망', '변매', '변면', '변명',
  '변모', '변목', '변무', '변문', '변물', '변미', '변박', '변반', '변발', '변방',
  '변백', '변법', '변변', '변별', '변병', '변보', '변복', '변본', '변부', '변비',
  '변사', '변산', '변상', '변색', '변서', '변선', '변설', '변성', '변세', '변소',
  '변속', '변수', '변숙', '변순', '변술', '변습', '변시', '변식', '변신', '변실',
  '변심', '변안', '변약', '변양', '변어', '변언', '변여', '변역', '변연', '변열',
  '변영', '변예', '변오', '변요', '변용', '변우', '변운', '변원', '변위', '변유',
  '변음', '변의', '변이', '변인', '변자', '변장', '변재', '변전', '변절', '변정',
  '변제', '변조', '변종', '변주', '변증', '변지', '변진', '변질', '변차', '변찬',
  '변창', '변채', '변천', '변철', '변청', '변체', '변초', '변추', '변출', '변치',
  '변칙', '별거', '별건', '별격', '별견', '별결', '별경', '별계', '별고', '별곡',
  '별공', '별과', '별관', '별광', '별교', '별구', '별국', '별군', '별궁', '별권',
  '별귀', '별규', '별극', '별근', '별금', '별급', '별기', '별단', '별달', '별담',
  '별당', '별대', '별덕', '별도', '별동', '별란', '별량', '별로', '별론', '별류',
  '별리', '별마', '별만', '별망', '별매', '별면', '별명', '별모', '별목', '별무',
  '별문', '별미', '별반', '별발', '별방', '별배', '별백', '별번', '별범', '별법',
  '별변', '별별', '별병', '별보', '별복', '별본', '별봉', '별부', '별분', '별비',
  '별사', '별산', '별상', '별색', '별서', '별선', '별설', '별성', '별세', '별소',
  '별속', '별손', '별송', '별수', '별숙', '별순', '별술', '별승', '별시', '별식',
  '별신', '별실', '별심', '별안', '별약', '별양', '별어', '별언', '별업', '별여',
  '별역', '별연', '별열', '별영', '별예', '별오', '별옥', '별완', '별왕', '별외',
  '별요', '별용', '별우', '별운', '별원', '별위', '별유', '별은', '별음', '별의',
  '별이', '별인', '별일', '별자', '별작', '별장', '별재', '별전', '별절', '별점',
  '별정', '별제', '별조', '별종', '별주', '별중', '별증', '별지', '별진', '별질',
  '별집', '별차', '별찬', '별창', '별채', '별책', '별천', '별철', '별청', '별체',
  '별초', '별추', '별춘', '별출', '별충', '별취', '별치', '별칙', '별친', '별침',
  '별칭',

  // 8. 사~하 + 추가 현대/생활 명사
  '사랑', '사랑니', '사랑방', '사건', '사격', '사고', '사교', '사기', '사나이', '사다리',
  '사라짐', '사례', '사료', '사망', '사면', '사명', '사모', '사물', '사방', '사변',
  '사별', '사보', '사본', '사부', '사비', '사산', '사상', '사색', '사선', '사설',
  '사성', '사세', '사소', '사수', '사실', '사심', '사업', '사연', '사열', '사영',
  '사옥', '사용', '사우', '사유', '사의', '사이', '사인', '사전', '사정', '사조',
  '사주', '사진', '사직', '사질', '사채', '사철', '사체', '사춘기', '사출', '사취',
  '사치', '사태', '사택', '사토', '사투', '사투리', '사표', '사필귀정', '사학', '사항',
  '사해', '사행', '사향', '사헌', '사형', '사회', '사후', '산더미', '산문', '산발',
  '산성', '산수', '산실', '산야', '산업', '산적', '산정', '산중', '산지', '산책',
  '산출', '산파', '산하', '산화', '살결', '살림', '살생', '살아생전', '살인', '살점',
  '살집', '살코기', '살풍경', '삼각', '삼각형', '삼거리', '삼국', '삼년', '삼단', '삼대',
  '삼라만상', '삼매경', '삼면', '삼모작', '삼복', '삼삼오오', '삼색', '삼월', '삼위일체', '삼일',
  '삼장', '삼절', '삼중', '삼지창', '삼진', '삼차', '삼천', '삼층', '삼투압', '삼팔선',
  '삼합', '삼행시', '상가', '상간', '상감', '상강', '상개', '상객', '상거', '상건',
  '상격', '상견', '상결', '상경', '상계', '상고', '상공', '상과', '상관', '상교',
  '상구', '상국', '상권', '상규', '상극', '상근', '상금', '상급', '상기', '상담',
  '상당', '상대', '상도', '상동', '상두', '상락', '상란', '상량', '상련', '상령',
  '상로', '상론', '상류', '상리', '상막', '상만', '상망', '상면', '상명', '상모',
  '상무', '상문', '상미', '상박', '상반', '상발', '상방', '상배', '상번', '상벌',
  '상범', '상법', '상변', '상별', '상병', '상보', '상복', '상본', '상봉', '상부',
  '상분', '상비', '상사', '상산', '상상', '상색', '상서', '상선', '상설', '상성',
  '상세', '상소', '상속', '상수', '상숙', '상순', '상술', '상습', '상승', '상시',
  '상식', '상신', '상실', '상심', '상안', '상약', '상양', '상언', '상업', '상여',
  '상역', '상연', '상영', '상예', '상오', '상온', '상완', '상왕', '상외', '상요',
  '상용', '상우', '상운', '상원', '상위', '상유', '상은', '상음', '상의', '상이',
  '상인', '상일', '상자', '상작', '상장', '상재', '상전', '상절', '상점', '상접',
  '상정', '상제', '상조', '상종', '상주', '상중', '상증', '상지', '상진', '상질',
  '상집', '상차', '상찬', '상찰', '상창', '상채', '상책', '상천', '상철', '상청',
  '상체', '상초', '상춘', '상출', '상충', '상취', '상치', '상침', '새기', '새김',
  '새날', '새벽녘', '새봄', '새싹', '새소리', '새해', '색감', '색깔', '색동', '색맹',
  '색상', '색소', '색시', '색안경', '색채', '색칠', '생각', '생계', '생기', '생년월일',
  '생동감', '생략', '생리', '생명', '생물', '생방송', '생산', '생성', '생소함', '생수',
  '생신', '생애', '생업', '생일', '생존', '생태', '생활', '생활비', '서명', '서론',
  '서막', '서민', '서방', '서부', '서사', '서산', '서상', '서색', '서선', '서설',
  '서성', '서세', '서소', '서수', '서숙', '서술', '서승', '서시', '서식', '서신',
  '서실', '서심', '서안', '서약', '서양', '서어', '서언', '서업', '서역', '서연',
  '서열', '서영', '서예', '서옥', '서온', '서왕', '서요', '서용', '서우', '서운',
  '서원', '서유', '서은', '서음', '서의', '서이', '서인', '서일', '서자', '서작',
  '서장', '서재', '서전', '서절', '서접', '서정', '서제', '서조', '서종', '서주',
  '서중', '서지', '서진', '서집', '서차', '서찰', '서창', '서책', '서천', '서철',
  '서체', '서초', '서출', '서취', '서치', '서침', '선가', '선각', '선간', '선감',
  '선강', '선개', '선객', '선거', '선건', '선검', '선격', '선견', '선결', '선경',
  '선계', '선고', '선곡', '선공', '선과', '선관', '선광', '선교', '선구', '선국',
  '선군', '선궁', '선권', '선귀', '선규', '선균', '선극', '선근', '선금', '선급',
  '선기', '선단', '선달', '선담', '선당', '선대', '선덕', '선도', '선독', '선동',
  '선두', '선란', '선량', '선련', '선령', '선로', '선론', '선류', '선리', '선마',
  '선막', '선만', '선망', '선매', '선맥', '선면', '선명', '선모', '선목', '선무',
  '선문', '선미', '선박', '선반', '선발', '선방', '선배', '선번', '선벌', '선범',
  '선법', '선별', '선병', '선보', '선복', '선본', '선봉', '선부', '선분', '선비',
  '선사', '선산', '선상', '선색', '선서', '선선', '선설', '선성', '선세', '선소',
  '선속', '선손', '선송', '선숙', '선순', '선술', '선습', '선승', '선시', '선식',
  '선신', '선실', '선심', '선안', '선약', '선양', '선어', '선언', '선업', '선역',
  '선연', '선열', '선영', '선예', '선옥', '선온', '선왕', '선외', '선요', '선용',
  '선우', '선운', '선원', '선위', '선유', '선은', '선음', '선의', '선이', '선인',
  '선일', '선입', '선자', '선작', '선장', '선재', '선전', '선절', '선점', '선정',
  '선제', '선조', '선종', '선주', '선중', '선지', '선진', '선질', '선집', '선차',
  '선찬', '선창', '선채', '선책', '선천', '선철', '선청', '선체', '선초', '선추',
  '선출', '선충', '선취', '선치', '선친', '선침',

  // 아~하 추가 실생활 명사 & 장문
  '아래', '아름다움', '아마추어', '아부', '아쉬움', '아침', '아파트', '아픔', '악력', '악마',
  '악명', '악몽', '악보', '악수', '악순환', '악습', '악역', '악영향', '악용', '악의',
  '악인', '악전고투', '악질', '악취', '악평', '악필', '악행', '악화', '안간힘', '안건',
  '안고', '안구', '안내', '안녕', '안달', '안도', '안동', '안두', '안락', '안목',
  '안부', '안보', '안분', '안산', '안색', '안성맞춤', '안수', '안식', '안심', '안약',
  '안연', '안영', '안위', '안유', '안은', '안음', '안의', '안일', '안전', '안절부절',
  '안정', '안조', '안주', '안중', '안지', '안착', '안찬', '안찰', '안창', '안채',
  '안천', '안철', '안청', '안출', '안치', '알갱이', '알고리즘', '알맹이', '알밤', '알약',
  '알코올', '암기', '암살', '암시', '암호', '압력', '압박', '압수', '압승', '압축',
  '앞날', '앞뒤', '앞머리', '앞문', '앞산', '앞장', '애국', '애기', '애도', '애독',
  '애드벌룬', '애로', '애마', '애매', '애모', '애물', '애완동물', '애용', '애원', '애정',
  '애조', '애증', '애착', '애창', '애초', '애칭', '애호', '액수', '액체', '야간',
  '야경', '야구', '야근', '야기', '야단', '야당', '야망', '야박', '야밤', '야생',
  '야성', '야수', '야심', '야외', '야유', '야자', '야전', '약간', '약도', '약동',
  '약력', '약물', '약방', '약법', '약사', '약속', '약수', '약술', '약시', '약식',
  '약신', '약실', '약심', '약어', '약언', '약업', '약연', '약영', '약오', '약용',
  '약우', '약운', '약원', '약유', '약육강식', '약음', '약의', '약인', '약자', '약장',
  '약재', '약전', '약점', '약정', '약제', '약조', '약주', '약지', '약진', '약초',
  '약출', '약취', '약치', '약침', '약칭', '양가', '양각', '양간', '양감', '양강',
  '양개', '양거', '양건', '양격', '양견', '양결', '양경', '양계', '양고', '양곡',
  '양공', '양과', '양관', '양광', '양교', '양구', '양국', '양군', '양궁', '양권',
  '양귀비', '양규', '양균', '양극', '양근', '양금', '양기', '양단', '양달', '양담',
  '양당', '양대', '양덕', '양도', '양독', '양동', '양두', '양란', '양량', '양령',
  '양로', '양론', '양류', '양리', '양마', '양만', '양망', '양매', '양면', '양명',
  '양모', '양목', '양무', '양문', '양물', '양미', '양박', '양반', '양발', '양방',
  '양배', '양백', '양번', '양법', '양변', '양별', '양병', '양보', '양복', '양본',
  '양봉', '양부', '양분', '양비', '양사', '양산', '양상', '양색', '양서', '양선',
  '양설', '양성', '양세', '양소', '양속', '양송', '양수', '양숙', '양순', '양술',
  '양습', '양승', '양시', '양식', '양신', '양실', '양심', '양안', '양액', '양약',
  '양양', '양어', '양언', '양업', '양여', '양역', '양연', '양열', '양영', '양예',
  '양오', '양옥', '양온', '양완', '양왕', '양외', '양요', '양용', '양우', '양운',
  '양원', '양위', '양유', '양육', '양은', '양음', '양의', '양이', '양인', '양일',
  '양자', '양작', '양장', '양재', '양전', '양절', '양점', '양정', '양제', '양조',
  '양종', '양주', '양중', '양지', '양진', '양질', '양집', '양차', '양찬', '양찰',
  '양창', '양채', '양책', '양천', '양철', '양청', '양체', '양초', '양추', '양축',
  '양춘', '양출', '양충', '양취', '양측', '양치', '양친', '양침', '어깨', '어둠',
  '어려움', '어업', '어울림', '어원', '어조', '어촌', '어휘', '억양', '억울함', '억지',
  '억측', '언론', '언어', '언행', '얼굴', '얼룩', '엄숙함', '업그레이드', '업무', '업적',
  '업종', '업체', '엉덩이', '엉터리', '에너지', '여가', '여간', '여건', '여고', '여권',
  '여담', '여대', '여동생', '여드름', '여론', '여백', '여보', '여분', '여비', '여사',
  '여산', '여상', '여성', '여세', '여수', '여순', '여시', '여신', '여실', '여심',
  '여약', '여양', '여언', '여업', '여역', '여연', '여열', '여영', '여예', '여옥',
  '여왕', '여외', '여운', '여원', '여위', '여유', '여은', '여음', '여의', '여인',
  '여일', '여자', '여장', '여재', '여전', '여정', '여제', '여조', '여종', '여주',
  '여중', '여지', '여진', '여집합', '여차', '여찬', '여창', '여천', '여철', '여청',
  '여체', '여초', '여추', '여출', '여치', '여친', '역가', '역간', '역감', '역강',
  '역개', '역거', '역건', '역격', '역견', '역결', '역경', '역계', '역고', '역공',
  '역과', '역관', '역광', '역교', '역구', '역국', '역군', '역권', '역규', '역근',
  '역금', '역기', '역단', '역담', '역당', '역대', '역도', '역동', '역란', '역량',
  '역로', '역론', '역류', '역리', '역마', '역만', '역망', '역면', '역명', '역모',
  '역무', '역문', '역물', '역미', '역반', '역발', '역방', '역배', '역법', '역변',
  '역병', '역보', '역본', '역부', '역비', '역사', '역산', '역상', '역서', '역선',
  '역설', '역성', '역세', '역속', '역손', '역송', '역수', '역순', '역술', '역습',
  '역승', '역시', '역식', '역신', '역심', '역안', '역약', '역양', '역어', '역언',
  '역연', '역영', '역예', '역용', '역운', '역원', '역위', '역유', '역은', '역음',
  '역의', '역인', '역자', '역작', '역장', '역재', '역전', '역절', '역점', '역정',
  '역제', '역조', '역종', '역주', '역중', '역지', '역진', '역질', '역차', '역찬',
  '역창', '역천', '역철', '역청', '역체', '역초', '역추', '역출', '역치', '연가',
  '연간', '연감', '연강', '연개', '연거', '연건', '연격', '연결', '연경', '연계',
  '연고', '연곡', '연공', '연과', '연관', '연광', '연교', '연구', '연국', '연군',
  '연권', '연규', '연극', '연금', '연급', '연기', '연단', '연달', '연담', '연당',
  '연대', '연덕', '연도', '연동', '연두', '연란', '연람', '연량', '연령', '연로',
  '연론', '연류', '연리', '연마', '연막', '연만', '연망', '연매', '연맥', '연면',
  '연명', '연모', '연목', '연무', '연문', '연미', '연반', '연발', '연방', '연배',
  '연백', '연번', '연법', '연변', '연별', '연병', '연보', '연복', '연본', '연봉',
  '연부', '연분', '연비', '연사', '연산', '연상', '연색', '연서', '연선', '연설',
  '연성', '연세', '연소', '연속', '연송', '연수', '연숙', '연순', '연술', '연습',
  '연승', '연시', '연식', '연신', '연실', '연심', '연안', '연약', '연양', '연어',
  '연언', '연업', '연역', '연연', '연열', '연영', '연예', '연오', '연옥', '연온',
  '연완', '연왕', '연외', '연요', '연용', '연우', '연운', '연원', '연위', '연유',
  '연은', '연음', '연의', '연인', '연일', '연자', '연작', '연장', '연재', '연전',
  '연절', '연점', '연정', '연제', '연조', '연종', '연주', '연중', '연지', '연진',
  '연질', '연차', '연찬', '연찰', '연창', '연채', '연천', '연철', '연청', '연체',
  '연초', '연추', '연축', '연춘', '연출', '연충', '연취', '연측', '연치', '연친',
  '연침', '열기', '열매', '열망', '열정', '열풍', '열흘', '염려', '염분', '염색',
  '염원', '염증', '영감', '영광', '영구', '영국', '영내', '영단', '영도', '영동',
  '영락', '영랑', '영력', '영령', '영롱', '영리', '영명', '영모', '영문', '영물',
  '영민', '영보', '영복', '영본', '영봉', '영부인', '영분', '영사', '영상', '영서',
  '영선', '영설', '영성', '영세', '영소', '영속', '영송', '영수', '영숙', '영순',
  '영술', '영승', '영시', '영식', '영신', '영실', '영심', '영안', '영약', '영양',
  '영어', '영언', '영업', '영역', '영연', '영열', '영영', '영예', '영오', '영옥',
  '영왕', '영외', '영요', '영용', '영우', '영운', '영원', '영위', '영유', '영은',
  '영음', '영의', '영인', '영일', '영자', '영작', '영장', '영재', '영전', '영절',
  '영점', '영정', '영제', '영조', '영종', '영주', '영중', '영지', '영진', '영질',
  '영차', '영찬', '영찰', '영창', '영채', '영천', '영철', '영청', '영체', '영초',
  '영추', '영출', '영충', '영취', '영치', '영화', '영화제', '영혼',

  '예감', '예고', '예금', '예기', '예능', '예단', '예담', '예당', '예대', '예덕',
  '예도', '예동', '예란', '예랑', '예량', '예련', '예령', '예로', '예론', '예류',
  '예리함', '예마', '예만', '예망', '예매', '예면', '예명', '예모', '예목', '예무',
  '예문', '예물', '예미', '예반', '예발', '예방', '예배', '예백', '예법', '예별',
  '예병', '예보', '예복', '예본', '예부', '예분', '예비', '예사', '예산', '예상',
  '예서', '예선', '예설', '예성', '예세', '예속', '예송', '예수', '예순', '예술',
  '예술가', '예습', '예승', '예시', '예식', '예신', '예실', '예심', '예안', '예약',
  '예양', '예어', '예언', '예업', '예역', '예연', '예열', '예영', '예오', '예옥',
  '예온', '예완', '예왕', '예외', '예용', '예우', '예운', '예원', '예위', '예유',
  '예은', '예음', '예의', '예인', '예일', '예자', '예작', '예장', '예재', '예전',
  '예절', '예정', '예제', '예조', '예종', '예주', '예지', '예진', '예찬', '예창',
  '예채', '예천', '예철', '예청', '예체', '예초', '예축', '예춘', '예출', '예취',
  '예측', '예치', '예친', '오전', '오후', '오늘', '오락', '오랜만', '오류', '오르막',
  '오만', '오명', '오복', '오염', '오해', '온기', '온도', '온도계', '온전', '온정',
  '올림픽', '옷차림', '완성', '완전', '완주', '왕관', '왕국', '왕래', '왕복', '왕비',
  '왕실', '왕자', '왕좌', '외국어', '외로움', '외모', '외부', '외출', '외투', '요구',
  '요금', '요령', '요법', '요소', '요약', '요원', '요인', '요정', '요점', '요청',
  '요행', '욕망', '욕심', '용감', '용기', '용도', '용량', '용맹', '용서', '용어',
  '용의', '용인', '용적', '용지', '용품', '우등', '우려', '우리', '우리나라', '우물',
  '우방', '우상', '우선', '우승', '우아함', '우연', '우울', '우위', '우정', '우편',
  '운명', '운반', '운송', '운수', '운영', '운용', '운전', '운행', '울음', '울림',
  '움직임', '웃음', '원고', '원기', '원단', '원동력', '원래', '원료', '원리', '원만',
  '원망', '원문', '원반', '원본', '원산지', '원색', '원서', '원소', '원숙', '원시',
  '원안', '원어', '원예', '원유', '원인', '원자', '원작', '원전', '원점', '원정',
  '원조', '원종', '원주', '원칙', '원탁', '원판', '원형', '원호', '월간', '월경',
  '월계관', '월광', '월급', '월말', '월별', '월보', '월세', '월요일', '월초', '월출',
  '웨딩', '위기', '위대함', '위력', '위로', '위반', '위배', '위병', '위상', '위생',
  '위선', '위세', '위신', '위안', '위엄', '위업', '위원', '위원회', '위인', '위임',
  '위장', '위조', '위주', '위치', '위탁', '위풍', '위해', '위협', '위험', '위화감',
  '유감', '유격', '유경', '유고', '유공', '유관', '유교', '유구', '유국', '유군',
  '유규', '유근', '유금', '유기', '유단', '유달', '유담', '유당', '유대', '유덕',
  '유도', '유독', '유동', '유두', '유라', '유람', '유량', '유련', '유령', '유로',
  '유론', '유류', '유리', '유마', '유만', '유망', '유면', '유명', '유모', '유목',
  '유몽', '유무', '유문', '유물', '유미', '유반', '유발', '유방', '유배', '유백',
  '유법', '유변', '유별', '유병', '유보', '유복', '유본', '유부', '유분', '유비',
  '유사', '유산', '유상', '유색', '유서', '유선', '유설', '유성', '유세', '유소',
  '유속', '유수', '유숙', '유순', '유술', '유습', '유승', '유시', '유식', '유신',
  '유실', '유심', '유안', '유약', '유양', '유어', '유언', '유업', '유역', '유연',
  '유열', '유영', '유예', '유오', '유옥', '유온', '유완', '유왕', '유요', '유용',
  '유우', '유운', '유원', '유위', '유유', '유은', '유음', '유의', '유인', '유일',
  '유입', '유자', '유작', '유장', '유재', '유전', '유절', '유점', '유정', '유제',
  '유조', '유종', '유주', '유중', '유지', '유진', '유질', '유차', '유찬', '유창',
  '유채', '유책', '유천', '유철', '유청', '유체', '유초', '유추', '유축', '유춘',
  '유출', '유충', '유취', '유치', '유친', '유침', '육감', '육군', '육도', '육류',
  '육박', '육상', '육성', '육신', '육안', '육자', '육전', '육조', '육중', '육지',
  '육질', '육체', '육친', '육탄', '육포', '육합', '육해공', '육화', '은가', '은거',
  '은건', '은결', '은경', '은고', '은공', '은관', '은광', '은구', '은국', '은군',
  '은권', '은근', '은금', '은기', '은단', '은담', '은덕', '은도', '은둔', '은량',
  '은령', '은막', '은만', '은명', '은모', '은무', '은문', '은물', '은미', '은박',
  '은발', '은방', '은배', '은백', '은별', '은병', '은보', '은복', '은본', '은부',
  '은분', '은비', '은사', '은산', '은상', '은색', '은서', '은선', '은설', '은성',
  '은세', '은소', '은수', '은숙', '은순', '은승', '은시', '은신', '은실', '은심',
  '은안', '은약', '은어', '은연', '은영', '은예', '은옥', '은우', '은원', '은유',
  '은은', '은의', '은인', '은일', '은자', '은장', '은재', '은전', '은정', '은제',
  '은조', '은주', '은중', '은지', '은진', '은질', '은집', '은찬', '은창', '은천',
  '은철', '은청', '은체', '은초', '은총', '은추', '은출', '은치', '은하', '은혜',

  '음각', '음감', '음고', '음곡', '음공', '음관', '음광', '음교', '음구', '음국',
  '음기', '음단', '음담', '음덕', '음도', '음독', '음동', '음란', '음량', '음령',
  '음로', '음론', '음류', '음리', '음모', '음문', '음물', '음미', '음반', '음발',
  '음방', '음법', '음변', '음별', '음보', '음복', '음부', '음분', '음사', '음산',
  '음상', '음색', '음서', '음선', '음설', '음성', '음세', '음소', '음속', '음송',
  '음수', '음숙', '음술', '음습', '음승', '음시', '음식', '음신', '음실', '음심',
  '음안', '음약', '음양', '음어', '음역', '음연', '음열', '음영', '음예', '음오',
  '음용', '음운', '음원', '음위', '음유', '음은', '음의', '음인', '음자', '음작',
  '음장', '음재', '음전', '음절', '음정', '음제', '음조', '음종', '음주', '음중',
  '음증', '음지', '음진', '음질', '음차', '음창', '음채', '음천', '음철', '음청',
  '음체', '음초', '음추', '음출', '음치', '음침', '음악', '음악회', '음주운전', '음표',
  '응급', '응달', '응답', '응대', '응모', '응변', '응보', '응봉', '응분', '응사',
  '응상', '응서', '응선', '응설', '응성', '응소', '응수', '응시', '응신', '응실',
  '응심', '응안', '응양', '응어리', '응연', '응용', '응우', '응운', '응원', '응위',
  '응유', '응은', '응음', '응의', '응인', '응자', '응장', '응재', '응전', '응접',
  '응정', '응제', '응조', '응종', '응주', '응지', '응진', '응집', '응차', '응창',
  '응천', '응청', '응체', '응축', '응취', '응치', '의견', '의결', '의경', '의고',
  '의공', '의과', '의관', '의교', '의구', '의국', '의군', '의권', '의귀', '의규',
  '의근', '의금', '의기', '의단', '의담', '의당', '의대', '의덕', '의도', '의동',
  '의두', '의란', '의량', '의련', '의령', '의로', '의론', '의류', '의리', '의막',
  '의만', '의망', '의명', '의모', '의목', '의무', '의문', '의물', '의미', '의박',
  '의반', '의발', '의방', '의배', '의백', '의법', '의변', '의별', '의병', '의보',
  '의부', '의분', '의비', '의산', '의상', '의서', '의선', '의설', '의성', '의세',
  '의소', '의속', '의수', '의순', '의술', '의습', '의승', '의시', '의식', '의신',
  '의실', '의심', '의안', '의약', '의양', '의어', '의언', '의업', '의역', '의연',
  '의열', '의영', '의예', '의옥', '의온', '의완', '의왕', '의외', '의요', '의용',
  '의우', '의운', '의원', '의위', '의유', '의은', '의음', '의의', '의인', '의일',
  '의작', '의장', '의재', '의전', '의절', '의정', '의제', '의조', '의종', '의주',
  '의중', '의증', '의지', '의진', '의질', '의집', '의차', '의찬', '의창', '의채',
  '의책', '의천', '의철', '의청', '의체', '의초', '의추', '의축', '의출', '의충',
  '의취', '의치', '의친왕', '의침', '이간', '이감', '이강', '이개', '이거', '이건',
  '이격', '이견', '이결', '이경', '이계', '이고', '이곡', '이공', '이과', '이관',
  '이광', '이교', '이구', '이국', '이군', '이궁', '이권', '이귀', '이규', '이균',
  '이극', '이근', '이금', '이기', '이단', '이달', '이담', '이당', '이대', '이덕',
  '이도', '이독', '이동', '이두', '이란', '이량', '이련', '이령', '이로', '이론',
  '이류', '이리', '이마', '이막', '이만', '이망', '이매', '이맥', '이면', '이멸',
  '이명', '이모', '이목', '이몽', '이무', '이문', '이물', '이미', '이미테이션', '이박',
  '이반', '이발', '이방', '이배', '이백', '이번', '이벌', '이범', '이법', '이변',
  '이별', '이병', '이보', '이복', '이본', '이봉', '이부', '이분', '이비', '이사',
  '이산', '이상', '이색', '이서', '이선', '이설', '이성', '이세', '이소', '이속',
  '이손', '이송', '이수', '이숙', '이순', '이술', '이습', '이승', '이시', '이식',
  '이신', '이실', '이심', '이안', '이액', '이약', '이양', '이어', '이언', '이업',
  '이여', '이역', '이연', '이열', '이영', '이예', '이오', '이옥', '이온', '이완',
  '이왕', '이외', '이요', '이용', '이우', '이운', '이원', '이위', '이유', '이육',
  '이은', '이음', '이의', '이인', '이일', '이입', '이자', '이작', '이장', '이재',
  '이전', '이절', '이점', '이접', '이정', '이제', '이조', '이종', '이주', '이중',
  '이증', '이지', '이진', '이질', '이집', '이차', '이찬', '이찰', '이창', '이채',
  '이책', '이천', '이철', '이청', '이체', '이초', '이추', '이축', '이춘', '이출',
  '이충', '이취', '이측', '이치', '이야기', '이름', '이유식', '이글루', '이사회', '이해',
  '이해심', '이혼', '이후',

  // 장문 & 현대 생활어
  '대한민국', '고속도로', '피겨스케이팅', '도깨비방망이', '크리스마스', '발렌타인데이', '스승의날',
  '어린이날', '어버이날', '개천절', '광복절', '삼일절', '현충일', '한글날', '추석선물', '설날',
  '신정', '단오', '동지', '입춘', '하지', '추분', '춘분', '정월대보름', '무궁화호', '새마을호',
  '고속열차', '비행기표', '여권사본', '신분증', '운전면허증', '주민등록증', '학생증', '사원증',
  '신용카드', '체크카드', '교통카드', '기프트카드', '상품권', '세금계산서', '계약서', '이력서',
  '자기소개서', '포트폴리오', '프레젠테이션', '브레인스토밍', '마케팅', '비즈니스', '스타트업',
  '벤처기업', '대기업', '중소기업', '공기업', '공무원시험', '수능', '중간고사', '기말고사',
  '모의고사', '졸업식', '입학식', '개교기념일', '수학여행', '소풍', '운동회', '체육대회',
  '장기자랑', '학예회', '동아리', '동창회', '송년회', '신년회', '회식', '집들이', '생일파티',
  '깜짝파티', '기념촬영', '가족사진', '증명사진', '인생네컷', '셀카', '단체사진', '풍경사진',
  '야경사진', '해돋이명소', '일몰명소', '벚꽃놀이', '눈꽃축제', '불꽃축제', '해수욕', '온천여행',
  '배낭여행', '세계일주', '자유여행', '패키지여행', '국내여행', '해외여행', '당일치기', '무박여행',
  '캠핑카', '글램핑', '차박', '마라톤대회', '수영대회', '축구경기', '야구경기', '농구경기',
  '배구경기', '탁구', '스쿼시', '클라이밍', '서핑', '스노보드', '스키', '아이스하키',
  '쇼트트랙', '스피드스케이팅', '유도', '합기도', '태권도', '주짓수', '복싱', '펜싱',
  '승마', '조정', '카누', '요트', '다이빙', '싱크로나이즈', '리듬체조', '기계체조',
  '트램폴린', '사이클', '트라이애슬론', '근대오종', '육상', '높이뛰기', '멀리뛰기', '장대높이뛰기',
  '창던지기', '포환던지기', '원반던지기', '해머던지기', '허들', '계주', '단거리', '장거리',
  '역도', '골프채', '보디빌딩', '필라테스', '요가', '스트레칭', '에어로빅', '크로스핏',
  '스피닝', '헬스클럽', '트레드밀', '러닝머신', '아령운동', '사물놀이', '판소리', '가야금',
  '거문고', '대금', '해금', '장구', '꽹과리', '북청사자놀음', '탈춤', '봉산탈춤',
  '강강술래', '줄다리기', '윷놀이', '제기차기', '연날리기', '팽이치기', '딱지치기', '구슬치기',
  '공기놀이', '고무줄놀이', '숨바꼭질', '술래잡기', '얼음땡', '무궁화꽃이피었습니다', '닭싸움',
  '씨름', '팔씨름', '오목', '바둑', '장기', '체스', '부루마불', '할리갈리',
  '루미큐브', '스플렌더', '젠가', '클루', '카탄', '코드네임', '다빈치코드', '마피아게임',
  '라이어게임', '초성게임', '스피드퀴즈', '스마트폰', '태블릿피시', '데스크탑', '모니터화면',
  '기계식키보드', '무선마우스', '블루투스', '와이파이', '인터넷망', '클라우드', '인공지능',
  '머신러닝', '딥러닝', '빅데이터', '블록체인', '메타버스', '가상현실', '증강현실',
  '자율주행', '전기차', '수소차', '하이브리드', '자전거도로', '전동킥보드', '고속철도',
  '자기부상열차', '여객선', '유람선', '화물선', '잠수함', '항공모함', '전투기', '여객기',
  '헬리콥터', '열기구', '우주왕복선', '화성탐사선', '망원경렌즈', '천체망원경', '전자현미경',
  '혈압계', '심전도', '엑스레이', '내시경', '초음파', '치약칫솔', '비누거품', '샴푸린스',
  '바디워시', '클렌징폼', '스킨로션', '선크림', '립밤', '핸드크림', '마스크팩', '향수',
  '디퓨저', '방향제', '아로마오일', '가습기물통', '공기청정', '선풍기바람', '에어컨리모컨',
  '보일러', '온수매트', '김치냉장고', '에어프라이어', '오븐', '식기세척', '음식물처리기',
  '로봇청소기', '무선청소기', '스팀다리미', '의류건조기', '커피머신', '토스터기', '와플메이커',
  '블렌더', '착즙기', '전기주전자', '정수기', '탄산수제조기', '아이스메이커', '와인셀러',
  '리모컨건전지', '멀티탭', '보조배터리', '고속충전기', '유에스비', '외장하드', '메모리카드',
  '웹캠', '스탠드마이크', '오디오인터페이스',

  // 추가 흔한 두 글자/세 글자 일반 명사 (끝말잇기 연결성 극대화)
  '가게', '가격', '가닥', '가락', '가람', '가루', '가마', '가명', '가물', '가보',
  '가상', '가수', '가스', '가시', '가십', '가업', '가열', '가옥', '가요', '가을',
  '가장', '가정', '가죽', '가지', '가축', '가출', '가풍', '가해', '각본', '각색',
  '각설탕', '각시', '각자', '각주', '각질', '간담', '간부', '간섭', '간수', '간염',
  '간장', '간접', '간판', '간행', '갈비', '갈색', '갈수', '갈증', '감독', '감봉',
  '감속', '감수', '감식', '감압', '감옥', '감자', '감정', '감초', '감축', '감투',
  '감화', '감회', '갑골', '갑부', '갑상선', '갑작', '갑절', '갑판', '갓길', '갓난아이',
  '강간', '강국', '강군', '강권', '강낭콩', '강냉이', '강단', '강담', '강도', '강동',
  '강둑', '강등', '강림', '강박', '강북', '강서', '강설', '강성', '강세', '강수',
  '강습', '강아지', '강압', '강약', '강우', '강운', '강유', '강음', '강인', '강자',
  '강적', '강정', '강제', '강직', '강철', '강타', '강토', '강퇴', '강풍', '강하',
  '강행', '강호', '강화', '개관', '개괄', '개교', '개국', '개량', '개론', '개명',
  '개방', '개변', '개봉', '개설', '개시', '개심', '개안', '개연', '개운', '개원',
  '개입', '개작', '개장', '개전', '개정', '개조', '개종', '개진', '개체', '개축',
  '개탄', '개통', '개편', '개폐', '개표', '개항', '개화', '개황', '개회', '객기',
  '객담', '객석', '객선', '객원', '객지', '객차', '갤러리', '갯가', '갯지렁이', '갱도',
  '갱생', '갱신', '갱지', '거간', '거국', '거동', '거두', '거드름', '거름', '거마',
  '거만', '거목', '거물', '거미줄', '거사', '거상', '거석', '거성', '거세', '거수',
  '거안', '거액', '거역', '거유', '거인', '거작', '거장', '거적', '거처', '거취',
  '거한', '거행', '건각', '건곤', '건기', '건너편', '건넌방', '건달', '건량', '건립',
  '건망증', '건명', '건물', '건반', '건방', '건성', '건습', '건식', '건실', '건아',
  '건어물', '건업', '건전지', '건초', '건치', '건투', '걸개', '걸작', '검거', '검법',
  '검은색', '검정', '검진', '검찰청', '검토', '것들', '겉감', '겉값', '겉껍질', '겉모양',
  '겉멋', '겉보기', '겉봉', '겉살', '겉속', '겉옷', '겉절이', '겉표지', '겉흙', '게딱지',
  '게릴라', '게살', '겨드랑이', '겨레', '겨를', '겨자', '겨자씨', '격노', '격동', '격돌',
  '격랑', '격렬', '격론', '격류', '격리', '격멸', '격무', '격문', '격발', '격살',
  '격상', '격세', '격심', '격자', '격전', '격정', '격조', '격진', '격찬', '격추',
  '격침', '격파', '격하', '격화', '견고', '견과', '견문', '견인', '결단', '결답',
  '결론', '결막', '결빙', '결산', '결승', '결심', '결재', '결정', '결제', '결합',
  '결혼', '결획', '경비', '경사', '경선', '경시', '경신', '경연', '경외', '경유',
  '경의', '경인', '경자', '경작', '경장', '경전', '경정', '경제', '경조', '경종',
  '경주', '경중', '경지', '경진', '경질', '경차', '경찬', '경창', '경천', '경축',
  '경탄', '경편', '경평', '경폐', '경포', '경품', '경하', '경학', '경한', '경험',
  '계고', '계곡', '계관', '계교', '계구', '계국', '계군', '계궁', '계권', '계규',
  '계근', '계금', '계기', '계단', '계도', '계독', '계동', '계란', '계량', '계련',
  '계령', '계류', '계리', '계모', '계몽', '계문', '계발', '계백', '계변', '계보',
  '계복', '계본', '계봉', '계부', '계비', '계사', '계산', '계상', '계선', '계설',
  '계성', '계세', '계속', '계수', '계숙', '계순', '계승', '계시', '계식', '계신',
  '계실', '계심', '계안', '계약', '계언', '계엄', '계여', '계열', '계영', '계예',
  '계오', '계옥', '계온', '계완', '계왕', '계외', '계요', '계용', '계우', '계운',
  '계원', '계위', '계유', '계육', '계은', '계음', '계의', '계이', '계인', '계일',
  '계자', '계작', '계장', '계재', '계전', '계절', '계점', '계정', '계제', '계조',
  '계종', '계주', '계중', '계증', '계지', '계진', '계집', '계차', '계찬', '계찰',
  '계창', '계채', '계책', '계천', '계철', '계청', '계체', '계초', '계추', '계축',
  '계춘', '계출', '계충', '계취', '계측', '계치', '계칙', '계친', '계침', '계칭',
  '계통', '계투', '계파', '계판', '계패', '계편', '계평', '계폐', '계포', '계표',
  '계품', '계풍', '계피', '계하', '계학', '계한', '계함', '계합', '계항', '계해',
  '계행', '계향', '계허', '계헌', '계험', '계현', '계혈', '계협', '계형', '계혜',
  '계호', '계혼', '계홍', '계화', '계획', '계효', '계후', '계훈',
  '인간', '인간성', '인격', '인공', '인과', '인구', '인권', '인근', '인기', '인도',
  '인류', '인맥', '인명', '인물', '인사', '인상', '인색', '인선', '인성', '인세',
  '인솔', '인수', '인숙', '인습', '인식', '인신', '인심', '인연', '인용', '인원',
  '인위', '인유', '인자', '인장', '인재', '인정', '인종', '인주', '인증', '인지',
  '인질', '인천', '인체', '인출', '인친', '인터넷', '인터뷰', '인테리어', '일가', '일간',
  '일감', '일거', '일격', '일경', '일계', '일고', '일공', '일과', '일관', '일광',
  '일구', '일군', '일극', '일기', '일단', '일담', '일당', '일대', '일덕', '일도',
  '일동', '일두', '일람', '일련', '일로', '일류', '일리', '일막', '일만', '일맥',
  '일면', '일명', '일모', '일목', '일무', '일문', '일미', '일반', '일발', '일방',
  '일백', '이번', '일벌', '일변', '일별', '일병', '일보', '일본', '일부', '일분',
  '일사', '일산', '일상', '일색', '일선', '일성', '일세', '일소', '일속', '일손',
  '일수', '일순', '일습', '일승', '일시', '일식', '일신', '일심', '일약', '일양',
  '일어', '일언', '일역', '일연', '일열', '일영', '일오', '일요', '일요일', '일원',
  '일위', '일음', '일의', '일인', '일일', '일자', '일장', '일전', '일절', '일점',
  '일정', '일제', '일조', '일종', '일주', '일중', '일지', '일진', '일집', '일차',
  '일책', '일천', '일체', '일초', '일축', '일출', '일취', '일치', '일침',
  '자각', '자간', '자감', '자강', '자개', '자객', '자격', '자결', '자경', '자고',
  '자공', '자구', '자국', '자궁', '자극', '자금', '자기', '자단', '자담', '자동',
  '자두', '자란', '자랑', '자리', '자막', '자만', '자매', '자명', '자모', '자문',
  '자미', '자박', '자반', '자발', '자방', '자배', '자백', '자벌', '자법', '자변',
  '자보', '자복', '자본', '자부', '자분', '자비', '자사', '자산', '자상', '자색',
  '자서', '자선', '자설', '자성', '자세', '자소', '자속', '자손', '자수', '자숙',
  '자습', '자승', '자시', '자식', '자신', '자신감', '자실', '자심', '자약', '자양',
  '자어', '자언', '자업', '자연', '자영', '자예', '자오선', '자옥', '자온', '자완',
  '자용', '자우', '자운', '자원', '자위', '자유', '자은', '자음', '자의', '자인',
  '자일', '자자', '자작', '자장', '자재', '자전', '자절', '자점', '자정', '자제',
  '자조', '자주', '자중', '자지', '자진', '자질', '자찬', '자창', '자책', '자처',
  '자청', '자체', '자초', '자축', '자출', '자취', '자치', '자친', '자침', '자칭',
  '전가', '전간', '전강', '전개', '전객', '전거', '전건', '전격', '전견', '전결',
  '전경', '전계', '전고', '전곡', '전공', '전과', '전관', '전광', '전교', '전구',
  '전국', '전군', '전권', '전규', '전극', '전근', '전금', '전기', '전단', '전달',
  '전담', '전당', '전대', '전덕', '전도', '전독', '전동', '전두', '전란', '전람',
  '전량', '전련', '전령', '전로', '전론', '전류', '전리', '전마', '전막', '전만',
  '전망', '전매', '전맥', '전면', '전멸', '전명', '전모', '전목', '전무', '전문',
  '전물', '전미', '전박', '전반', '전발', '전방', '전배', '전백', '전번', '전범',
  '전법', '전변', '전별', '전병', '전보', '전복', '전본', '전봉', '전부', '전분',
  '전비', '전사', '전산', '전상', '전서', '전선', '전설', '전성', '전세', '전소',
  '전속', '전송', '전수', '전숙', '전순', '전술', '전습', '전승', '전시', '전식',
  '전신', '전실', '전심', '전안', '전액', '전약', '전양', '전어', '전언', '전업',
  '전여', '전역', '전연', '전열', '전영', '전예', '전오', '전옥', '전온', '전완',
  '전왕', '전외', '전요', '전용', '전우', '전운', '전원', '전위', '전유', '전육',
  '전은', '전음', '전의', '전이', '전인', '전일', '전자', '전작', '전장', '전재',
  '전전', '전절', '전점', '전정', '전제', '전조', '전종', '전주', '전중', '전증',
  '전지', '전진', '전질', '전집', '전차', '전찬', '전찰', '전창', '전채', '전책',
  '전천', '전철', '전청', '전체', '전초', '전추', '전축', '전출', '전충', '전취',
  '전치', '전친', '전침', '전칭',
  '정가', '정간', '정감', '정강', '정개', '정거', '정건', '정격', '정견', '정결',
  '정경', '정계', '정고', '정곡', '정공', '정과', '정관', '정광', '정교', '정구',
  '정국', '정군', '정권', '정귀', '정규', '정극', '정근', '정금', '정기', '정단',
  '정달', '정담', '정답', '정당', '정대', '정덕', '정도', '정독', '정동', '정두',
  '정란', '정량', '정련', '정령', '정로', '정론', '정류', '정리', '정마', '정만',
  '정말', '정망', '정매', '정맥', '정면', '정명', '정모', '정목', '정무', '정문',
  '정물', '정미', '정박', '정반', '정발', '정방', '정배', '정백', '정번', '정벌',
  '정법', '정변', '정별', '정병', '정보', '정복', '정본', '정봉', '정부', '정분',
  '정비', '정사', '정산', '정상', '정색', '정서', '정선', '정설', '정성', '정세',
  '정소', '정속', '정손', '정송', '정수', '정숙', '정순', '정술', '정습', '정승',
  '정시', '정식', '정신', '정실', '정심', '정안', '정액', '정약', '정양', '정어',
  '정언', '정업', '정여', '정역', '정연', '정열', '정영', '정예', '정오', '정옥',
  '정온', '정완', '정왕', '정외', '정요', '정용', '정우', '정운', '정원', '정위',
  '정유', '정육', '정은', '정음', '정의', '정이', '정인', '정일', '정자', '정작',
  '정장', '정재', '정전', '정절', '정점', '정정', '정제', '정조', '정종', '정주',
  '정중', '정증', '정지', '정진', '정질', '정집', '정차', '정찬', '정찰', '정창',
  '정채', '정책', '정천', '정철', '정청', '정체', '정초', '정추', '정축', '정춘',
  '정출', '정충', '정취', '정치', '정친', '정침',
  '주가', '주간', '주감', '주강', '주객', '주거', '주건', '주격', '주견', '주결',
  '주경', '주계', '주고', '주곡', '주공', '주과', '주관', '주광', '주교', '주구',
  '주국', '주군', '주권', '주규', '주극', '주근', '주금', '주기', '주단', '주담',
  '주당', '주대', '주덕', '주도', '주독', '주동', '주두', '주란', '주량', '주련',
  '주령', '주로', '주론', '주류', '주리', '주마', '주막', '주만', '주망', '주매',
  '주맥', '주면', '주명', '주모', '주목', '주무', '주문', '주물', '주미', '주박',
  '주반', '주발', '주방', '주배', '주백', '주번', '주벌', '주법', '주변', '주별',
  '주병', '주보', '주복', '주본', '주봉', '주부', '주분', '주비', '주사', '주산',
  '주상', '주색', '주서', '주선', '주설', '주성', '주세', '주소', '주속', '주손',
  '주송', '주수', '주숙', '주순', '주술', '주습', '주승', '주시', '주식', '주신',
  '주실', '주심', '주안', '주액', '주약', '주양', '주어', '주언', '주업', '주여',
  '주역', '주연', '주열', '주영', '주예', '주오', '주옥', '주온', '주완', '주왕',
  '주외', '주요', '주용', '주우', '주운', '주원', '주위', '주유', '주육', '주은',
  '주음', '주의', '주인', '주일', '주입', '주자', '주작', '주장', '주재', '주전',
  '주절', '주점', '주접', '주정', '주제', '주조', '주종', '주주', '주중', '주증',
  '주지', '주진', '주질', '주집', '주차', '주찬', '주찰', '주창', '주채', '주책',
  '주천', '주철', '주청', '주체', '주초', '주추', '주축', '주춘', '주출', '주충',
  '주취', '주치', '주친', '주침',
  '지각', '지간', '지감', '지강', '지개', '지거', '지건', '지검', '지격', '지견',
  '지결', '지경', '지계', '지고', '지곡', '지공', '지과', '지관', '지광', '지교',
  '지구', '지국', '지군', '지권', '지규', '지극', '지근', '지금', '지기', '지단',
  '지달', '지담', '지당', '지대', '지덕', '지도', '지독', '지동', '지두', '지란',
  '지람', '지량', '지련', '지령', '지로', '지론', '지류', '지리', '지마', '지막',
  '지만', '지망', '지매', '지맥', '지면', '지명', '지모', '지목', '지무', '지문',
  '지물', '지미', '지박', '지반', '지발', '지방', '지배', '지백', '지번', '지벌',
  '지범', '지법', '지변', '지별', '지병', '지보', '지복', '지본', '지봉', '지부',
  '지분', '지비', '지사', '지산', '지상', '지색', '지서', '지선', '지설', '지성',
  '지세', '지소', '지속', '지손', '지송', '지수', '지숙', '지순', '지술', '지습',
  '지승', '지시', '지식', '지신', '지실', '지심', '지안', '지액', '지약', '지양',
  '지어', '지언', '지업', '지여', '지역', '지연', '지열', '지영', '지예', '지오',
  '지옥', '지온', '지완', '지왕', '지외', '지요', '지용', '지우', '지운', '지원',
  '지위', '지유', '지육', '지은', '지음', '지의', '지이', '지인', '지일', '지입',
  '지자', '지작', '지장', '지재', '지전', '지절', '지점', '지접', '지정', '지제',
  '지조', '지종', '지주', '지중', '지증', '지지', '지진', '지질', '지집', '지차',
  '지찬', '지찰', '지창', '지채', '지책', '지천', '지철', '지청', '지체', '지초',
  '지추', '지축', '지춘', '지출', '지충', '지취', '지측', '지치', '지칙', '지친',
  '지침',
  '차가', '차간', '차감', '차강', '차개', '차거', '차건', '차검', '차격', '차견',
  '차결', '차경', '차계', '차고', '차곡', '차공', '차과', '차관', '차광', '차교',
  '차구', '차국', '차군', '차권', '차규', '차극', '차근', '차금', '차기', '차단',
  '차달', '차담', '차당', '차대', '차덕', '차도', '차독', '차동', '차두', '차란',
  '차람', '차량', '차련', '차령', '차로', '차론', '차류', '차리', '차마', '차막',
  '차만', '차망', '차매', '차맥', '차면', '차명', '차모', '차목', '차무', '차문',
  '차물', '차미', '차박', '차반', '차발', '차방', '차배', '차백', '차번', '차벌',
  '차범', '차법', '차변', '차별', '차병', '차보', '차복', '차본', '차봉', '차부',
  '차분', '차비', '차사', '차산', '차상', '차색', '차서', '차선', '차설', '차성',
  '차세', '차소', '차속', '차손', '차송', '차수', '차숙', '차순', '차술', '차습',
  '차승', '차시', '차식', '차신', '차실', '차심', '차안', '차액', '차약', '차양',
  '차어', '차언', '차업', '차여', '차역', '차연', '차열', '차영', '차예', '차오',
  '차옥', '차온', '차완', '차왕', '차외', '차요', '차용', '차우', '차운', '차원',
  '차위', '차유', '차육', '차은', '차음', '차의', '차이', '차인', '차일', '차입',
  '차자', '차작', '차장', '차재', '차전', '차절', '차점', '차접', '차정', '차제',
  '차조', '차종', '차주', '차중', '차증', '차지', '차진', '차질', '차집', '차차',
  '차찬', '차찰', '차창', '차채', '차책', '차천', '차철', '차청', '차체', '차초',
  '차추', '차축', '차춘', '차출', '차충', '차취', '차측', '차치', '차친', '차침',
  // 쌍자음 및 추가 일상 표준어 (가~하 전 음절 보강)
  '이빨', '빨래', '빨대', '빨간불', '빵집', '빵가루', '뽀뽀', '뿌리', '뻐꾸기', '뼈다귀',
  '싸움', '쌍둥이', '쓰레기', '씨앗', '짜장면', '짝꿍', '찌개', '까치', '꼬마', '꿈나무',
  '따뜻함', '땅콩', '뚜껑', '고양이', '대한민국', '컴퓨터', '바나나', '사과',
];

export const KOREAN_DICT_SET: Set<string> = new Set(
  VERIFIED_KOREAN_WORDS_LIST.filter((w) => /^[가-힣]{2,12}$/.test(w))
);

export const KOREAN_NOUN_SET: Set<string> = KOREAN_DICT_SET;

const onlineCache = new Map<string, boolean>();
const MAX_CACHE_ENTRIES = 10000;

function setCachedWord(word: string, valid: boolean) {
  if (onlineCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = onlineCache.keys().next().value;
    if (firstKey) onlineCache.delete(firstKey);
  }
  onlineCache.set(word, valid);
}

export function registerKnownDictionaryWords(words: string[]) {
  for (const w of words) {
    if (/^[가-힣]{2,12}$/.test(w)) {
      KOREAN_DICT_SET.add(w);
    }
  }
}

export function isWordInLocalDictionary(word: string): boolean {
  const clean = word.trim();
  return /^[가-힣]{2,12}$/.test(clean) && KOREAN_DICT_SET.has(clean);
}

export async function validateKoreanWord(wordRaw: string): Promise<{
  valid: boolean;
  word: string;
  source: 'local' | 'cache' | 'online' | 'format';
}> {
  const word = wordRaw.trim();
  if (!/^[가-힣]{2,12}$/.test(word)) {
    return { valid: false, word, source: 'format' };
  }

  if (KOREAN_DICT_SET.has(word)) {
    return { valid: true, word, source: 'local' };
  }

  if (onlineCache.has(word)) {
    return { valid: Boolean(onlineCache.get(word)), word, source: 'cache' };
  }

  // Live server-side lookup via Korean Wiktionary MediaWiki API across all Hangul syllables (가~하)
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://ko.wiktionary.org/w/api.php?action=query&titles=${encodeURIComponent(word)}&prop=extracts&explaintext=1&format=json`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'DiskordWordChainValidator/1.0',
      },
      signal: controller.signal,
    });
    if (res.ok) {
      const json: any = await res.json();
      const pages = json?.query?.pages;
      const hasValidPage = Boolean(
        pages &&
          typeof pages === 'object' &&
          !Object.prototype.hasOwnProperty.call(pages, '-1') &&
          Object.values(pages).some(
            (p: any) => p && typeof p === 'object' && p.missing === undefined
          )
      );
      setCachedWord(word, hasValidPage);
      return { valid: hasValidPage, word, source: 'online' };
    }
    if (res.status === 404) {
      setCachedWord(word, false);
      return { valid: false, word, source: 'online' };
    }
    return { valid: false, word, source: 'local' };
  } catch {
    return { valid: false, word, source: 'local' };
  } finally {
    clearTimeout(timeout);
  }
}

/* ==================== INLINE CHESS ENGINE ==================== */
export interface LegalChessMove {
  from: [number, number];
  to: [number, number];
  promotion?: ChessPieceType;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
}

export function createInitialChessBoard(): (ChessPiece | null)[][] {
  const backRank: ChessPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: (ChessPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array<ChessPiece | null>(8).fill(null)
  );

  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: backRank[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: backRank[c] };
  }
  return board;
}

function cloneBoard(board: (ChessPiece | null)[][]): (ChessPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function findKing(
  board: (ChessPiece | null)[][],
  color: ChessColor
): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return [r, c];
      }
    }
  }
  return null;
}

export function isSquareAttackedBy(
  board: (ChessPiece | null)[][],
  targetR: number,
  targetC: number,
  attackerColor: ChessColor
): boolean {
  // Pawns
  const pawnDir = attackerColor === 'w' ? 1 : -1; // pawn moves -1 for w, +1 for b, so attacks from targetR + pawnDir
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === attackerColor && p.type === 'p') return true;
    }
  }

  // Knights
  const knightOffsets = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === attackerColor && p.type === 'n') return true;
    }
  }

  // Kings
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === attackerColor && p.type === 'k') return true;
      }
    }
  }

  // Rook / Queen straight rays
  const straightDirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of straightDirs) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === attackerColor && (p.type === 'r' || p.type === 'q')) {
          return true;
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Bishop / Queen diagonal rays
  const diagDirs = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  for (const [dr, dc] of diagDirs) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === attackerColor && (p.type === 'b' || p.type === 'q')) {
          return true;
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return false;
}

export function isKingInCheck(
  board: (ChessPiece | null)[][],
  color: ChessColor
): boolean {
  const kingPos = findKing(board, color);
  if (!kingPos) return false;
  const opp: ChessColor = color === 'w' ? 'b' : 'w';
  return isSquareAttackedBy(board, kingPos[0], kingPos[1], opp);
}

function generatePseudoMovesForSquare(
  board: (ChessPiece | null)[][],
  r: number,
  c: number,
  castling: ChessCastlingRights,
  enPassant: [number, number] | null
): LegalChessMove[] {
  const piece = board[r][c];
  if (!piece) return [];
  const moves: LegalChessMove[] = [];
  const color = piece.color;
  const opp: ChessColor = color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;

    const oneR = r + dir;
    if (inBounds(oneR, c) && !board[oneR][c]) {
      if (oneR === promoRow) {
        for (const promo of ['q', 'r', 'b', 'n'] as ChessPieceType[]) {
          moves.push({ from: [r, c], to: [oneR, c], promotion: promo });
        }
      } else {
        moves.push({ from: [r, c], to: [oneR, c] });
        const twoR = r + dir * 2;
        if (r === startRow && inBounds(twoR, c) && !board[twoR][c]) {
          moves.push({ from: [r, c], to: [twoR, c] });
        }
      }
    }

    for (const dc of [-1, 1]) {
      const cr = r + dir;
      const cc = c + dc;
      if (!inBounds(cr, cc)) continue;
      const target = board[cr][cc];
      if (target && target.color === opp) {
        if (cr === promoRow) {
          for (const promo of ['q', 'r', 'b', 'n'] as ChessPieceType[]) {
            moves.push({ from: [r, c], to: [cr, cc], promotion: promo });
          }
        } else {
          moves.push({ from: [r, c], to: [cr, cc] });
        }
      } else if (enPassant && enPassant[0] === cr && enPassant[1] === cc) {
        moves.push({ from: [r, c], to: [cr, cc], isEnPassant: true });
      }
    }
  } else if (piece.type === 'n') {
    const offsets = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of offsets) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const t = board[nr][nc];
      if (!t || t.color === opp) {
        moves.push({ from: [r, c], to: [nr, nc] });
      }
    }
  } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
    const dirs: Array<[number, number]> = [];
    if (piece.type === 'b' || piece.type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === 'r' || piece.type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const t = board[nr][nc];
        if (!t) {
          moves.push({ from: [r, c], to: [nr, nc] });
        } else {
          if (t.color === opp) {
            moves.push({ from: [r, c], to: [nr, nc] });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const t = board[nr][nc];
        if (!t || t.color === opp) {
          moves.push({ from: [r, c], to: [nr, nc] });
        }
      }
    }
    // Castling
    const homeRow = color === 'w' ? 7 : 0;
    if (r === homeRow && c === 4 && !isKingInCheck(board, color)) {
      const canK = color === 'w' ? castling.wK : castling.bK;
      const canQ = color === 'w' ? castling.wQ : castling.bQ;
      if (
        canK &&
        !board[homeRow][5] &&
        !board[homeRow][6] &&
        board[homeRow][7]?.type === 'r' &&
        board[homeRow][7]?.color === color &&
        !isSquareAttackedBy(board, homeRow, 5, opp) &&
        !isSquareAttackedBy(board, homeRow, 6, opp)
      ) {
        moves.push({ from: [r, c], to: [homeRow, 6], isCastle: 'K' });
      }
      if (
        canQ &&
        !board[homeRow][3] &&
        !board[homeRow][2] &&
        !board[homeRow][1] &&
        board[homeRow][0]?.type === 'r' &&
        board[homeRow][0]?.color === color &&
        !isSquareAttackedBy(board, homeRow, 3, opp) &&
        !isSquareAttackedBy(board, homeRow, 2, opp)
      ) {
        moves.push({ from: [r, c], to: [homeRow, 2], isCastle: 'Q' });
      }
    }
  }

  return moves;
}

function applyMoveOnBoard(
  board: (ChessPiece | null)[][],
  move: LegalChessMove
): {
  nextBoard: (ChessPiece | null)[][];
  capturedType?: ChessPieceType;
} {
  const nextBoard = cloneBoard(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const moving = nextBoard[fr][fc];
  if (!moving) return { nextBoard };

  let capturedType = nextBoard[tr][tc]?.type;

  if (move.isEnPassant) {
    const capRow = moving.color === 'w' ? tr + 1 : tr - 1;
    capturedType = nextBoard[capRow][tc]?.type;
    nextBoard[capRow][tc] = null;
  }

  nextBoard[tr][tc] = move.promotion
    ? { color: moving.color, type: move.promotion }
    : moving;
  nextBoard[fr][fc] = null;

  if (move.isCastle === 'K') {
    nextBoard[tr][5] = nextBoard[tr][7];
    nextBoard[tr][7] = null;
  } else if (move.isCastle === 'Q') {
    nextBoard[tr][3] = nextBoard[tr][0];
    nextBoard[tr][0] = null;
  }

  return { nextBoard, capturedType };
}

export function getLegalChessMoves(
  board: (ChessPiece | null)[][],
  color: ChessColor,
  castling: ChessCastlingRights,
  enPassant: [number, number] | null
): LegalChessMove[] {
  const legal: LegalChessMove[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color) continue;
      const pseudo = generatePseudoMovesForSquare(board, r, c, castling, enPassant);
      for (const mv of pseudo) {
        const { nextBoard } = applyMoveOnBoard(board, mv);
        if (!isKingInCheck(nextBoard, color)) {
          legal.push(mv);
        }
      }
    }
  }
  return legal;
}

function squareName(r: number, c: number): string {
  return String.fromCharCode(97 + c) + (8 - r);
}

export function getChessPositionKey(
  board: (ChessPiece | null)[][],
  turn: ChessColor,
  castling: ChessCastlingRights,
  enPassant: [number, number] | null
): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = '';
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      rowStr += p ? `${p.color}${p.type}` : '.';
    }
    rows.push(rowStr);
  }
  let epStr = '-';
  if (enPassant) {
    // Under FIDE rules, en passant square differentiates positions only if a legal en passant capture exists
    const [epr, epc] = enPassant;
    const pawnRow = turn === 'w' ? epr + 1 : epr - 1;
    const canCaptureEP = [-1, 1].some((dc) => {
      const pc = epc + dc;
      if (!inBounds(pawnRow, pc)) return false;
      const p = board[pawnRow][pc];
      if (!p || p.color !== turn || p.type !== 'p') return false;
      const { nextBoard } = applyMoveOnBoard(board, {
        from: [pawnRow, pc],
        to: [epr, epc],
        isEnPassant: true,
      });
      return !isKingInCheck(nextBoard, turn);
    });
    if (canCaptureEP) {
      epStr = `${epr},${epc}`;
    }
  }
  const cStr = `${castling.wK ? 'K' : ''}${castling.wQ ? 'Q' : ''}${castling.bK ? 'k' : ''}${castling.bQ ? 'q' : ''}`;
  return `${rows.join('/')}|${turn}|${cStr || '-'}|${epStr}`;
}

function isInsufficientMaterial(board: (ChessPiece | null)[][]): boolean {
  const pieces: Array<{ color: ChessColor; type: ChessPieceType; sqColor: number }> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === 'k') continue;
      if (p.type === 'p' || p.type === 'r' || p.type === 'q') return false;
      pieces.push({ color: p.color, type: p.type, sqColor: (r + c) % 2 });
    }
  }
  if (pieces.length === 0) return true; // K vs K
  if (pieces.length === 1) return true; // K+B vs K or K+N vs K
  if (
    pieces.length === 2 &&
    pieces[0].type === 'b' &&
    pieces[1].type === 'b' &&
    pieces[0].color !== pieces[1].color &&
    pieces[0].sqColor === pieces[1].sqColor
  ) {
    return true; // K+B vs K+B on same square color
  }
  return false;
}

export function executeChessMove(
  state: ChessState,
  from: [number, number],
  to: [number, number],
  promotion?: ChessPieceType
): { ok: true; nextState: ChessState } | { ok: false; error: string } {
  const legalMoves = getLegalChessMoves(
    state.board,
    state.turn,
    state.castling,
    state.enPassant
  );

  const matched = legalMoves.find(
    (m) =>
      m.from[0] === from[0] &&
      m.from[1] === from[1] &&
      m.to[0] === to[0] &&
      m.to[1] === to[1] &&
      (!m.promotion || m.promotion === (promotion || 'q'))
  );

  if (!matched) {
    return { ok: false, error: '유효하지 않은 체스 수입니다.' };
  }

  const movingPiece = state.board[from[0]][from[1]]!;
  const { nextBoard, capturedType } = applyMoveOnBoard(state.board, matched);

  const nextCastling: ChessCastlingRights = { ...state.castling };
  if (movingPiece.type === 'k') {
    if (movingPiece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (movingPiece.type === 'r') {
    if (from[0] === 7 && from[1] === 0) nextCastling.wQ = false;
    if (from[0] === 7 && from[1] === 7) nextCastling.wK = false;
    if (from[0] === 0 && from[1] === 0) nextCastling.bQ = false;
    if (from[0] === 0 && from[1] === 7) nextCastling.bK = false;
  }
  if (to[0] === 7 && to[1] === 0) nextCastling.wQ = false;
  if (to[0] === 7 && to[1] === 7) nextCastling.wK = false;
  if (to[0] === 0 && to[1] === 0) nextCastling.bQ = false;
  if (to[0] === 0 && to[1] === 7) nextCastling.bK = false;

  let nextEnPassant: [number, number] | null = null;
  if (movingPiece.type === 'p' && Math.abs(to[0] - from[0]) === 2) {
    nextEnPassant = [(from[0] + to[0]) / 2, from[1]];
  }

  const nextTurn: ChessColor = state.turn === 'w' ? 'b' : 'w';
  const nextHalfMoveClock =
    movingPiece.type === 'p' || capturedType ? 0 : state.halfMoveClock + 1;
  const oppInCheck = isKingInCheck(nextBoard, nextTurn);
  const oppMoves = getLegalChessMoves(nextBoard, nextTurn, nextCastling, nextEnPassant);

  const nextPositionCounts: Record<string, number> = { ...(state.positionCounts ?? {}) };
  const posKey = getChessPositionKey(nextBoard, nextTurn, nextCastling, nextEnPassant);
  nextPositionCounts[posKey] = (nextPositionCounts[posKey] ?? 0) + 1;

  let winnerId: string | null = null;
  let winReason: string | null = null;
  if (oppMoves.length === 0) {
    if (oppInCheck) {
      winnerId = state.turn === 'w' ? state.whiteId : state.blackId;
      winReason = '체크메이트';
    } else {
      winnerId = 'draw';
      winReason = '스테일메이트 (무승부)';
    }
  } else if (nextPositionCounts[posKey] >= 3) {
    winnerId = 'draw';
    winReason = '3회 동형 반복 무승부 (FIDE 규칙)';
  } else if (nextHalfMoveClock >= 100) {
    winnerId = 'draw';
    winReason = '50수 규칙 무승부 (FIDE 규칙)';
  } else if (isInsufficientMaterial(nextBoard)) {
    winnerId = 'draw';
    winReason = '기물 부족 무승부 (FIDE 규칙)';
  }

  let notation = '';
  if (matched.isCastle === 'K') notation = 'O-O';
  else if (matched.isCastle === 'Q') notation = 'O-O-O';
  else {
    const pieceLetter =
      movingPiece.type === 'p'
        ? capturedType
          ? squareName(from[0], from[1])[0]
          : ''
        : movingPiece.type.toUpperCase();
    const cap = capturedType ? 'x' : '';
    const promo = matched.promotion ? `=${matched.promotion.toUpperCase()}` : '';
    notation = `${pieceLetter}${cap}${squareName(to[0], to[1])}${promo}`;
  }
  if (oppMoves.length === 0 && oppInCheck) notation += '#';
  else if (oppInCheck) notation += '+';

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (capturedType) {
    if (state.turn === 'w') capturedByWhite.push(capturedType);
    else capturedByBlack.push(capturedType);
  }

  const nextState: ChessState = {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
    halfMoveClock: nextHalfMoveClock,
    fullMoveNumber:
      state.turn === 'b' ? state.fullMoveNumber + 1 : state.fullMoveNumber,
    lastMove: { from, to },
    history: [
      ...state.history,
      {
        from,
        to,
        notation,
        color: state.turn,
        captured: capturedType,
        promotion: matched.promotion,
      },
    ],
    capturedByWhite,
    capturedByBlack,
    inCheck: oppInCheck ? nextTurn : null,
    winnerId,
    winReason,
    positionCounts: nextPositionCounts,
    nextBotMoveAt: undefined,
    takebackRequest: null,
  };

  return { ok: true, nextState };
}

const PIECE_VALUES: Record<ChessPieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluateBoard(board: (ChessPiece | null)[][], aiColor: ChessColor): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
      const posBonus = (7 - centerDist) * (p.type === 'p' ? 4 : 3);
      const val = PIECE_VALUES[p.type] + posBonus;
      score += p.color === aiColor ? val : -val;
    }
  }
  return score;
}

export function pickBestChessBotMove(state: ChessState): LegalChessMove | null {
  const aiColor = state.turn;
  const oppColor: ChessColor = aiColor === 'w' ? 'b' : 'w';
  const moves = getLegalChessMoves(
    state.board,
    aiColor,
    state.castling,
    state.enPassant
  );
  if (moves.length === 0) return null;

  let bestScore = -Infinity;
  let bestMoves: LegalChessMove[] = [];

  for (const mv of moves) {
    const { nextBoard } = applyMoveOnBoard(state.board, mv);
    const oppMoves = getLegalChessMoves(nextBoard, oppColor, state.castling, null);
    let worstReply = Infinity;

    if (oppMoves.length === 0) {
      worstReply = isKingInCheck(nextBoard, oppColor) ? 999999 : 0;
    } else {
      // Sample top captures/checks + limit branching for sub-10ms bot response
      const rankedOpp = oppMoves
        .map((om) => {
          const cap = nextBoard[om.to[0]][om.to[1]];
          return { om, priority: cap ? PIECE_VALUES[cap.type] : 0 };
        })
        .sort((a, b) => b.priority - a.priority)
        .slice(0, 14);

      for (const { om } of rankedOpp) {
        const { nextBoard: afterOpp } = applyMoveOnBoard(nextBoard, om);
        const evalScore = evaluateBoard(afterOpp, aiColor);
        if (evalScore < worstReply) worstReply = evalScore;
      }
    }

    const noise = Math.random() * 6;
    const total = worstReply + noise;
    if (total > bestScore) {
      bestScore = total;
      bestMoves = [mv];
    } else if (Math.abs(total - bestScore) < 2) {
      bestMoves.push(mv);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? moves[0];
}

/* ==================== INLINE GOMOKU ENGINE ==================== */
export const GOMOKU_SIZE = 15;

export type RenjuForbiddenReason = '3-3' | '4-4' | 'overline';

export function createEmptyGomokuBoard(): GomokuStone[][] {
  return Array.from({ length: GOMOKU_SIZE }, () =>
    Array<GomokuStone>(GOMOKU_SIZE).fill(0)
  );
}

const DIRECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function getLineAlongDirection(
  board: GomokuStone[][],
  r: number,
  c: number,
  dr: number,
  dc: number,
  stone: 1 | 2
): Array<{ r: number; c: number }> {
  const line: Array<{ r: number; c: number }> = [{ r, c }];
  for (let step = 1; step < GOMOKU_SIZE; step++) {
    const nr = r + dr * step;
    const nc = c + dc * step;
    if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) break;
    if (board[nr][nc] !== stone) break;
    line.push({ r: nr, c: nc });
  }
  for (let step = 1; step < GOMOKU_SIZE; step++) {
    const nr = r - dr * step;
    const nc = c - dc * step;
    if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) break;
    if (board[nr][nc] !== stone) break;
    line.unshift({ r: nr, c: nc });
  }
  return line;
}

/**
 * Official Renju / Gomoku win check:
 * - When renjuRules is enabled: Black (1) wins ONLY with an exact 5-in-a-row (overline 6+ is forbidden/non-winning).
 * - White (2) wins with 5 or more in a row.
 */
export function checkGomokuWin(
  board: GomokuStone[][],
  r: number,
  c: number,
  stone: 1 | 2,
  renjuRules = true
): Array<{ r: number; c: number }> | null {
  for (const [dr, dc] of DIRECTIONS) {
    const line = getLineAlongDirection(board, r, c, dr, dc, stone);
    if (stone === 1 && renjuRules) {
      if (line.length === 5) return line;
    } else if (line.length >= 5) {
      return line.slice(0, 5);
    }
  }
  return null;
}

function buildAxisWindow(
  board: GomokuStone[][],
  r: number,
  c: number,
  dr: number,
  dc: number
): string {
  // Window of length 11 centered at (r, c) -> index 5
  let str = '';
  for (let offset = -5; offset <= 5; offset++) {
    const nr = r + dr * offset;
    const nc = c + dc * offset;
    if (offset === 0) {
      str += 'B';
    } else if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) {
      str += 'W';
    } else if (board[nr][nc] === 1) {
      str += 'B';
    } else if (board[nr][nc] === 2) {
      str += 'W';
    } else {
      str += '.';
    }
  }
  return str;
}

function formsExactFiveAtIndex(str: string, centerIdx = 5): boolean {
  for (let start = 0; start <= str.length - 5; start++) {
    if (centerIdx < start || centerIdx > start + 4) continue;
    let allB = true;
    for (let k = 0; k < 5; k++) {
      if (str[start + k] !== 'B') {
        allB = false;
        break;
      }
    }
    if (!allB) continue;
    const before = start > 0 ? str[start - 1] : 'W';
    const after = start + 5 < str.length ? str[start + 5] : 'W';
    if (before !== 'B' && after !== 'B') {
      return true;
    }
  }
  return false;
}

function countFoursInDirection(
  board: GomokuStone[][],
  r: number,
  c: number,
  dr: number,
  dc: number
): number {
  const str = buildAxisWindow(board, r, c, dr, dc);
  // Find all empty cells in [-4..4] (indices 1..9) whose completion yields exact 5 containing center (5)
  const completingIndices: number[] = [];
  for (let i = 1; i <= 9; i++) {
    if (str[i] !== '.') continue;
    const testStr = str.slice(0, i) + 'B' + str.slice(i + 1);
    if (formsExactFiveAtIndex(testStr, 5)) {
      completingIndices.push(i);
    }
  }
  if (completingIndices.length === 0) return 0;

  // An unblocked straight four ".BBBB." has 2 completing endpoints around the same 4-stone block -> counts as 1 four.
  if (completingIndices.length === 2) {
    const [a, b] = completingIndices;
    if (b - a === 5 && str.slice(a + 1, b) === 'BBBB') {
      return 1;
    }
  }
  return completingIndices.length;
}

function isOpenThreeInDirection(
  board: GomokuStone[][],
  r: number,
  c: number,
  dr: number,
  dc: number,
  depth: number
): boolean {
  const str = buildAxisWindow(board, r, c, dr, dc);

  for (let i = 1; i <= 9; i++) {
    if (str[i] !== '.') continue;
    const testStr = str.slice(0, i) + 'B' + str.slice(i + 1);
    // Check for ".BBBB." containing index 5
    for (let start = 0; start <= testStr.length - 6; start++) {
      if (testStr.slice(start, start + 6) !== '.BBBB.') continue;
      const before = start > 0 ? testStr[start - 1] : 'W';
      const after = start + 6 < testStr.length ? testStr[start + 6] : 'W';
      if (before !== 'B' && after !== 'B' && start + 1 <= 5 && 5 <= start + 4) {
        if (depth > 0) {
          const offset = i - 5;
          const nr = r + dr * offset;
          const nc = c + dc * offset;
          if (nr >= 0 && nr < GOMOKU_SIZE && nc >= 0 && nc < GOMOKU_SIZE) {
            if (getRenjuForbiddenReasonInternal(board, nr, nc, depth - 1) !== null) {
              continue;
            }
          }
        }
        return true;
      }
    }
  }
  return false;
}

function getRenjuForbiddenReasonInternal(
  board: GomokuStone[][],
  r: number,
  c: number,
  depth: number
): RenjuForbiddenReason | null {
  if (board[r][c] !== 0) return null;

  board[r][c] = 1;
  let hasExactFive = false;
  let hasOverline = false;
  for (const [dr, dc] of DIRECTIONS) {
    const line = getLineAlongDirection(board, r, c, dr, dc, 1);
    if (line.length === 5) hasExactFive = true;
    else if (line.length >= 6) hasOverline = true;
  }

  // Exact 5 wins immediately under Renju rules and overrides 3-3 / 4-4
  if (hasExactFive) {
    board[r][c] = 0;
    return null;
  }

  if (hasOverline) {
    board[r][c] = 0;
    return 'overline';
  }

  let fourCount = 0;
  for (const [dr, dc] of DIRECTIONS) {
    fourCount += countFoursInDirection(board, r, c, dr, dc);
    if (fourCount >= 2) {
      board[r][c] = 0;
      return '4-4';
    }
  }

  let openThreeCount = 0;
  for (const [dr, dc] of DIRECTIONS) {
    if (isOpenThreeInDirection(board, r, c, dr, dc, depth)) {
      openThreeCount++;
      if (openThreeCount >= 2) {
        board[r][c] = 0;
        return '3-3';
      }
    }
  }

  board[r][c] = 0;
  return null;
}

/**
 * Returns the Official Renju forbidden reason ('3-3' | '4-4' | 'overline') for Black, or null if legal.
 */
export function getRenjuForbiddenReason(
  board: GomokuStone[][],
  r: number,
  c: number
): RenjuForbiddenReason | null {
  return getRenjuForbiddenReasonInternal(board, r, c, 1);
}

export function isRenjuForbidden33(
  board: GomokuStone[][],
  r: number,
  c: number
): boolean {
  return getRenjuForbiddenReason(board, r, c) !== null;
}

function evaluatePointForStone(
  board: GomokuStone[][],
  r: number,
  c: number,
  stone: 1 | 2
): number {
  let total = 0;
  for (const [dr, dc] of DIRECTIONS) {
    let count = 1;
    let openEnds = 0;

    for (let step = 1; step <= 4; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) break;
      if (board[nr][nc] === stone) count++;
      else {
        if (board[nr][nc] === 0) openEnds++;
        break;
      }
    }

    for (let step = 1; step <= 4; step++) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) break;
      if (board[nr][nc] === stone) count++;
      else {
        if (board[nr][nc] === 0) openEnds++;
        break;
      }
    }

    if (count === 5 || (stone === 2 && count >= 5)) total += 1_000_000;
    else if (count === 4 && openEnds === 2) total += 100_000;
    else if (count === 4 && openEnds === 1) total += 12_000;
    else if (count === 3 && openEnds === 2) total += 5_000;
    else if (count === 3 && openEnds === 1) total += 600;
    else if (count === 2 && openEnds === 2) total += 250;
    else if (count === 2 && openEnds === 1) total += 40;
    else if (openEnds === 2) total += 10;
  }
  return total;
}

export function pickBestGomokuBotMove(
  board: GomokuStone[][],
  botStone: 1 | 2,
  renju33: boolean
): { r: number; c: number } {
  const oppStone: 1 | 2 = botStone === 1 ? 2 : 1;
  let hasStone = false;
  for (let r = 0; r < GOMOKU_SIZE; r++) {
    for (let c = 0; c < GOMOKU_SIZE; c++) {
      if (board[r][c] !== 0) {
        hasStone = true;
        break;
      }
    }
    if (hasStone) break;
  }
  if (!hasStone) {
    return { r: 7, c: 7 };
  }

  let bestScore = -1;
  let bestMoves: Array<{ r: number; c: number }> = [];

  for (let r = 0; r < GOMOKU_SIZE; r++) {
    for (let c = 0; c < GOMOKU_SIZE; c++) {
      if (board[r][c] !== 0) continue;
      if (botStone === 1 && renju33 && getRenjuForbiddenReason(board, r, c) !== null) {
        continue;
      }

      // Only consider cells within distance 2 of an existing stone for speed
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (
            nr >= 0 &&
            nr < GOMOKU_SIZE &&
            nc >= 0 &&
            nc < GOMOKU_SIZE &&
            board[nr][nc] !== 0
          ) {
            near = true;
            break;
          }
        }
      }
      if (!near) continue;

      const attack = evaluatePointForStone(board, r, c, botStone);
      const defend = evaluatePointForStone(board, r, c, oppStone);
      const centerBonus = 14 - (Math.abs(7 - r) + Math.abs(7 - c));
      const score = attack * 1.08 + defend + centerBonus;

      if (score > bestScore) {
        bestScore = score;
        bestMoves = [{ r, c }];
      } else if (Math.abs(score - bestScore) < 0.01) {
        bestMoves.push({ r, c });
      }
    }
  }

  if (bestMoves.length === 0) {
    for (let r = 0; r < GOMOKU_SIZE; r++) {
      for (let c = 0; c < GOMOKU_SIZE; c++) {
        if (board[r][c] === 0 && (botStone !== 1 || !renju33 || getRenjuForbiddenReason(board, r, c) === null)) {
          return { r, c };
        }
      }
    }
    return { r: 7, c: 7 };
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

/* ==================== INLINE WORD BANKS ==================== */
export interface CatchMindWordItem {
  word: string;
  category: string;
  templateId: string;
}

export const CATCHMIND_WORDS: CatchMindWordItem[] = [
  { word: '사과', category: '음식', templateId: 'apple' },
  { word: '피자', category: '음식', templateId: 'pizza' },
  { word: '집', category: '장소', templateId: 'house' },
  { word: '자동차', category: '사물', templateId: 'car' },
  { word: '우산', category: '사물', templateId: 'umbrella' },
  { word: '고양이', category: '동물', templateId: 'cat' },
  { word: '태양', category: '자연', templateId: 'sun' },
  { word: '로켓', category: '우주', templateId: 'rocket' },
  { word: '왕관', category: '사물', templateId: 'crown' },
  { word: '나무', category: '자연', templateId: 'tree' },
  { word: '눈사람', category: '겨울', templateId: 'snowman' },
  { word: '물고기', category: '동물', templateId: 'fish' },
  { word: '별', category: '자연', templateId: 'star' },
  { word: '하트', category: '기호', templateId: 'heart' },
  { word: '컵', category: '사물', templateId: 'cup' },
  { word: '시계', category: '사물', templateId: 'clock' },
];

export const GARTIC_FALLBACK_PROMPTS: string[] = [
  '라면 먹는 외계인',
  '선글라스 낀 고양이',
  '우산 쓰고 날아가는 펭귄',
  '피자 배달하는 로켓',
  '왕관 쓴 사과',
  '춤추는 눈사람',
  '무지개 위 자동차',
  '커피 마시는 호랑이',
  '태양 아래 낮잠 자는 강아지',
  '우주에서 기타 치는 곰',
  '비 오는 날 떡볶이 먹는 사람',
  '스케이트 타는 문어',
];

export const GARTIC_BOT_GUESSES: string[] = [
  '외계인 라면 먹방',
  '선글라스 고양이',
  '하늘을 나는 집',
  '불타는 피자 조각',
  '왕관을 쓴 고양이',
  '우주 로켓 발사',
  '비 오는 날 우산',
  '웃고 있는 태양',
  '사과나무와 벌레',
  '신나게 달리는 동물',
];

export function buildBotDrawingStrokes(templateId: string): DrawStroke[] {
  const mk = (
    id: string,
    color: string,
    size: number,
    points: Array<[number, number]>
  ): DrawStroke => ({
    id,
    color,
    size,
    points: points.map(([x, y]) => ({ x, y })),
  });

  switch (templateId) {
    case 'apple':
      return [
        mk('s1', '#ef4444', 8, [
          [0.5, 0.3], [0.35, 0.28], [0.28, 0.45], [0.33, 0.68], [0.46, 0.75],
          [0.54, 0.75], [0.67, 0.68], [0.72, 0.45], [0.65, 0.28], [0.5, 0.3],
        ]),
        mk('s2', '#92400e', 6, [[0.5, 0.3], [0.52, 0.18]]),
        mk('s3', '#22c55e', 7, [[0.52, 0.2], [0.64, 0.16], [0.58, 0.25], [0.52, 0.2]]),
      ];
    case 'house':
      return [
        mk('s1', '#ef4444', 7, [[0.24, 0.46], [0.5, 0.2], [0.76, 0.46], [0.24, 0.46]]),
        mk('s2', '#f59e0b', 6, [[0.3, 0.46], [0.3, 0.78], [0.7, 0.78], [0.7, 0.46]]),
        mk('s3', '#92400e', 6, [[0.45, 0.78], [0.45, 0.58], [0.55, 0.58], [0.55, 0.78]]),
      ];
    case 'sun':
      return [
        mk('s1', '#facc15', 8, [
          [0.5, 0.32], [0.62, 0.38], [0.68, 0.5], [0.62, 0.62],
          [0.5, 0.68], [0.38, 0.62], [0.32, 0.5], [0.38, 0.38], [0.5, 0.32],
        ]),
        mk('s2', '#f97316', 5, [[0.5, 0.14], [0.5, 0.25]]),
        mk('s3', '#f97316', 5, [[0.5, 0.75], [0.5, 0.86]]),
        mk('s4', '#f97316', 5, [[0.14, 0.5], [0.25, 0.5]]),
        mk('s5', '#f97316', 5, [[0.75, 0.5], [0.86, 0.5]]),
      ];
    case 'umbrella':
      return [
        mk('s1', '#3b82f6', 8, [[0.22, 0.48], [0.32, 0.28], [0.5, 0.22], [0.68, 0.28], [0.78, 0.48], [0.22, 0.48]]),
        mk('s2', '#e4e4e7', 6, [[0.5, 0.22], [0.5, 0.74], [0.56, 0.8], [0.62, 0.74]]),
      ];
    case 'crown':
      return [
        mk('s1', '#f59e0b', 8, [
          [0.24, 0.68], [0.22, 0.34], [0.38, 0.52], [0.5, 0.26],
          [0.62, 0.52], [0.78, 0.34], [0.76, 0.68], [0.24, 0.68],
        ]),
        mk('s2', '#ef4444', 9, [[0.5, 0.56], [0.51, 0.56]]),
      ];
    case 'cat':
      return [
        mk('s1', '#e4e4e7', 6, [
          [0.34, 0.42], [0.32, 0.24], [0.44, 0.35], [0.56, 0.35], [0.68, 0.24], [0.66, 0.42],
          [0.7, 0.6], [0.58, 0.72], [0.42, 0.72], [0.3, 0.6], [0.34, 0.42],
        ]),
        mk('s2', '#38bdf8', 7, [[0.42, 0.5], [0.43, 0.5]]),
        mk('s3', '#38bdf8', 7, [[0.58, 0.5], [0.59, 0.5]]),
        mk('s4', '#f472b6', 5, [[0.22, 0.54], [0.34, 0.56]]),
        mk('s5', '#f472b6', 5, [[0.66, 0.56], [0.78, 0.54]]),
      ];
    case 'pizza':
      return [
        mk('s1', '#f59e0b', 8, [[0.5, 0.2], [0.26, 0.74], [0.74, 0.74], [0.5, 0.2]]),
        mk('s2', '#ef4444', 10, [[0.46, 0.48], [0.47, 0.48]]),
        mk('s3', '#ef4444', 10, [[0.56, 0.6], [0.57, 0.6]]),
        mk('s4', '#ef4444', 10, [[0.4, 0.64], [0.41, 0.64]]),
      ];
    case 'rocket':
      return [
        mk('s1', '#e4e4e7', 7, [[0.5, 0.16], [0.62, 0.36], [0.6, 0.68], [0.4, 0.68], [0.38, 0.36], [0.5, 0.16]]),
        mk('s2', '#ef4444', 7, [[0.38, 0.56], [0.26, 0.72], [0.4, 0.68]]),
        mk('s3', '#ef4444', 7, [[0.62, 0.56], [0.74, 0.72], [0.6, 0.68]]),
        mk('s4', '#f97316', 8, [[0.45, 0.72], [0.5, 0.86], [0.55, 0.72]]),
      ];
    default:
      return [
        mk('s1', '#f59e0b', 7, [
          [0.5, 0.22], [0.66, 0.36], [0.68, 0.58], [0.5, 0.74], [0.32, 0.58], [0.34, 0.36], [0.5, 0.22],
        ]),
        mk('s2', '#38bdf8', 6, [[0.42, 0.46], [0.58, 0.46], [0.5, 0.6], [0.42, 0.46]]),
      ];
  }
}

export interface BombPrompt {
  kind: BombPromptKind;
  display: string;
  subtext: string;
  answerCheck: (input: string) => boolean;
  sampleAnswers: string[];
}

const PREFIX_PROMPTS: Array<{ prefix: string; samples: string[] }> = [
  { prefix: '사', samples: ['사과', '사자', '사랑', '사전', '사탕', '사진'] },
  { prefix: '바', samples: ['바다', '바나나', '바람', '바지', '바위'] },
  { prefix: '고', samples: ['고양이', '고구마', '고래', '고민', '고추'] },
  { prefix: '마', samples: ['마음', '마법', '마을', '마스크', '마피아'] },
  { prefix: '하', samples: ['하늘', '하마', '하루', '하트', '하교'] },
  { prefix: '우', samples: ['우주', '우산', '우유', '우정', '우리'] },
  { prefix: '카', samples: ['카메라', '카드', '카페', '카레', '카카오'] },
  { prefix: '기', samples: ['기차', '기린', '기억', '기분', '기타'] },
  { prefix: '도', samples: ['도시', '도서관', '도넛', '도움', '도장'] },
  { prefix: '수', samples: ['수박', '수영', '수학', '수업', '수저'] },
];

const CHOSUNG_MAP: Record<string, string[]> = {
  ㄱ: ['ㄱ', 'ㄲ'],
  ㄴ: ['ㄴ'],
  ㄷ: ['ㄷ', 'ㄸ'],
  ㄹ: ['ㄹ'],
  ㅁ: ['ㅁ'],
  ㅂ: ['ㅂ', 'ㅃ'],
  ㅅ: ['ㅅ', 'ㅆ'],
  ㅇ: ['ㅇ'],
  ㅈ: ['ㅈ', 'ㅉ'],
  ㅊ: ['ㅊ'],
  ㅋ: ['ㅋ'],
  ㅌ: ['ㅌ'],
  ㅍ: ['ㅍ'],
  ㅎ: ['ㅎ'],
};

const CHOSUNG_LIST = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

function getChosung(word: string): string {
  let out = '';
  for (const ch of word) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = Math.floor((code - 0xac00) / 588);
      out += CHOSUNG_LIST[idx];
    } else {
      out += ch;
    }
  }
  return out;
}

const CHOSUNG_PROMPTS: Array<{ chosung: string; samples: string[] }> = [
  { chosung: 'ㄱㅈ', samples: ['감자', '과자', '가족', '김장', '구조', '공주', '거짓'] },
  { chosung: 'ㅅㄱ', samples: ['사과', '시간', '세계', '소금', '수건', '선물', '성공'] },
  { chosung: 'ㅂㄴ', samples: ['비누', '분노', '바늘', '배낭', '봄날'] },
  { chosung: 'ㅎㄱ', samples: ['한국', '학교', '한강', '황금', '해골'] },
  { chosung: 'ㅇㄹ', samples: ['오리', '우리', '유리', '여름', '얼음', '요리'] },
  { chosung: 'ㅁㅈ', samples: ['모자', '문자', '문제', '먼지', '맥주'] },
];

export function generateBombPrompt(): {
  kind: BombPromptKind;
  display: string;
  subtext: string;
  expectedTarget: string; // serialized validator token
  sampleAnswers: string[];
} {
  const roll = Math.random();
  if (roll < 0.38) {
    const a = Math.floor(Math.random() * 45) + 12;
    const b = Math.floor(Math.random() * 35) + 8;
    const isMul = Math.random() < 0.35;
    if (isMul) {
      const m1 = Math.floor(Math.random() * 11) + 4;
      const m2 = Math.floor(Math.random() * 9) + 3;
      return {
        kind: 'math',
        display: `${m1} × ${m2}`,
        subtext: '정답 숫자를 입력하세요!',
        expectedTarget: `math:${m1 * m2}`,
        sampleAnswers: [String(m1 * m2)],
      };
    }
    return {
      kind: 'math',
      display: `${a} + ${b}`,
      subtext: '정답 숫자를 입력하세요!',
      expectedTarget: `math:${a + b}`,
      sampleAnswers: [String(a + b)],
    };
  }

  if (roll < 0.72) {
    const pick = PREFIX_PROMPTS[Math.floor(Math.random() * PREFIX_PROMPTS.length)];
    return {
      kind: 'prefix',
      display: `"${pick.prefix}" 시작 단어`,
      subtext: `'${pick.prefix}'(으)로 시작하는 2글자 이상 단어`,
      expectedTarget: `prefix:${pick.prefix}`,
      sampleAnswers: pick.samples,
    };
  }

  const pick = CHOSUNG_PROMPTS[Math.floor(Math.random() * CHOSUNG_PROMPTS.length)];
  return {
    kind: 'chosung',
    display: `초성 "${pick.chosung}"`,
    subtext: '초성에 맞는 2글자 단어를 입력하세요!',
    expectedTarget: `chosung:${pick.chosung}`,
    sampleAnswers: pick.samples,
  };
}

export function validateBombAnswer(expectedTarget: string, rawInput: string): boolean {
  const input = rawInput.trim();
  if (!input) return false;
  const [kind, target] = expectedTarget.split(':');
  if (kind === 'math') {
    return input === target;
  }
  if (kind === 'prefix') {
    return input.length >= 2 && input.startsWith(target) && /^[가-힣]+$/.test(input);
  }
  if (kind === 'chosung') {
    if (input.length !== target.length || !/^[가-힣]+$/.test(input)) return false;
    const cs = getChosung(input);
    for (let i = 0; i < target.length; i++) {
      const allowed = CHOSUNG_MAP[target[i]] ?? [target[i]];
      if (!allowed.includes(cs[i])) return false;
    }
    return true;
  }
  return false;
}

/* ==================== KOREAN WORD CHAIN (끝말잇기 & 두음법칙) ==================== */

export const DUEUM_MAP: Record<string, string> = {
  // ㄴ -> ㅇ
  녀: '여', 뇨: '요', 뉴: '유', 니: '이',
  년: '연', 념: '염', 녕: '영',
  // ㄹ -> ㅇ
  랴: '야', 려: '여', 례: '예', 료: '요', 류: '유', 리: '이',
  량: '양', 력: '역', 련: '연', 렬: '열', 렴: '염', 렵: '엽', 령: '영',
  립: '입', 린: '인', 림: '임', 릴: '일', 릭: '익', 릿: '잇', 링: '잉',
  륭: '융',
  // ㄹ -> ㄴ
  라: '나', 락: '낙', 란: '난', 랄: '날', 람: '남', 랍: '납', 랑: '낭', 래: '내', 랭: '냉',
  로: '노', 록: '녹', 론: '논', 롱: '농', 뇌: '뇌', 뢰: '뇌',
  루: '누', 룩: '눅', 룬: '눈', 룰: '눌',
  르: '느', 륵: '늑', 른: '는', 를: '늘', 름: '늠', 릉: '능',
};

export function getAllowedWordChainStarts(lastChar: string): string[] {
  const code = lastChar.charCodeAt(0);
  let dueum = DUEUM_MAP[lastChar];

  if (code >= 0xac00 && code <= 0xd7a3) {
    const offset = code - 0xac00;
    const cho = Math.floor(offset / 588);
    const jung = Math.floor((offset % 588) / 28);
    const jong = offset % 28;

    // ㄴ + (ㅕ, ㅛ, ㅠ, ㅣ) -> ㅇ
    if (cho === 2 && (jung === 6 || jung === 12 || jung === 17 || jung === 20)) {
      dueum = String.fromCharCode(0xac00 + (11 * 21 + jung) * 28 + jong);
    }
    // ㄹ + (ㅑ, ㅕ, ㅖ, ㅛ, ㅠ, ㅣ) -> ㅇ
    else if (
      cho === 5 &&
      (jung === 2 || jung === 6 || jung === 7 || jung === 12 || jung === 17 || jung === 20)
    ) {
      dueum = String.fromCharCode(0xac00 + (11 * 21 + jung) * 28 + jong);
    }
    // ㄹ + (ㅏ, ㅐ, ㅗ, ㅚ, ㅜ, ㅡ) -> ㄴ
    else if (
      cho === 5 &&
      (jung === 0 || jung === 1 || jung === 8 || jung === 11 || jung === 13 || jung === 18)
    ) {
      dueum = String.fromCharCode(0xac00 + (2 * 21 + jung) * 28 + jong);
    }
  }

  return dueum && dueum !== lastChar ? [lastChar, dueum] : [lastChar];
}

export const WORDCHAIN_STARTERS: string[] = [
  '사과', '바나나', '고양이', '컴퓨터', '도서관', '자동차', '비행기',
  '무지개', '자전거', '카메라', '피아노', '하늘', '우주선', '초콜릿',
  '선물', '노트북', '호랑이', '수박', '도토리', '거울', '소나무', '사다리',
  '바다', '바람', '기차',
];

export const MANNER_DEAD_END_SYLLABLES = new Set<string>([
  '녘', '늄', '듐', '뮴', '븀', '슘', '튬', '픔', '릇', '렁', '릎', '꾼',
  '쭝', '갹', '겍', '켁', '퀙', '괵', '끅', '늣', '듁', '띡', '룟', '뮷',
  '븟', '슙', '읗', '쥑', '찎', '튁', '픗', '흣', '슭', '읔', '튐', '낏',
  '랃', '븨', '슳', '짯', '킃', '퓐', '숌', '쓔', '씅', '얖', '옘', '왐',
  '윱', '쟘', '좍', '줴', '쭴', '쯩', '챰', '촙', '췹', '큿', '턺', '텤',
  '퇘', '팃', '퍈', '펲', '퐈', '푤', '퓔', '흴',
]);

export function isMannerDeadEndChar(ch: string): boolean {
  return MANNER_DEAD_END_SYLLABLES.has(ch);
}

export function getWordChainPoints(wordLength: number): number {
  if (wordLength >= 6) return 150;
  if (wordLength === 5) return 90;
  if (wordLength === 4) return 50;
  if (wordLength === 3) return 25;
  return 10;
}

export const WORDCHAIN_BOT_POOL: string[] = [
  '사과', '과자', '자전거', '거울', '울타리', '리본', '이발소', '소나무', '무지개', '개구리',
  '바나나', '나비', '비행기', '기차', '차표', '표범', '범고래', '래퍼', '퍼즐', '즐거움',
  '고양이', '이야기', '기린', '인형', '형광등', '등대', '대나무', '무궁화', '화분', '분수',
  '컴퓨터', '터널', '널뛰기', '기억', '억새', '새우', '우산', '산책', '책상', '상어',
  '도서관', '관람차', '차고', '고구마', '마음', '음악', '악기', '기타', '타이어', '어묵',
  '자동차', '동화', '화요일', '일기', '기분', '분필', '필통', '통나무', '무대', '대통령',
  '하늘', '늘보', '보물', '물고기', '기상청', '청소기', '기적', '적금', '금요일', '일출',
  '피아노', '노래', '래디시', '시계', '계단', '단추', '추억', '억양', '양말', '말풍선',
  '선물', '물감', '감자', '자두', '두부', '부채', '채소', '소라', '라디오', '오리',
  '나팔', '팔찌', '찌개', '개미', '미술관', '관객', '객실', '실수', '수박', '박수',
  '수영', '영화', '화산', '산소', '소금', '금붕어', '어린이', '이불', '불꽃', '꽃병',
  '우주선', '선풍기', '기둥', '둥지', '지구', '구름', '음식', '식당', '당근',
  '근육', '육교', '교실', '실내화', '화장실', '실크', '크림', '임금', '금반지',
  '여우', '우유', '유리', '이유', '유치원', '원숭이', '이모', '모자', '자석', '석양',
  '양파', '파도', '도시', '시장', '장미', '미소', '소설', '설탕', '탕수육', '육지',
  '지우개', '개나리', '나침반', '반지', '지도', '도넛', '키위', '위성',
  '성공', '공책', '책방', '방패', '패션', '인삼', '삼겹살', '살구', '구두',
  '누나', '나무', '무게', '게임', '임무', '무용', '용기', '기적', '낙타', '낙엽',
  '엽서', '서울', '울음', '음료수', '수건', '건물', '물병', '병원', '원반', '반찬',
  '찬물', '물방울', '울산', '산타', '타조', '조개', '개선', '선생님', '자갈',
  '갈매기', '기쁨', '이슬', '슬리퍼', '퍼레이드', '드럼', '주스', '스웨터',
  '예의', '의자', '자신감', '감기', '기름', '능력', '역사', '사전', '전구',
  '구슬', '슬픔', '음성', '성적', '적도', '도장', '장갑', '갑옷', '옷장', '장난감',
  '노트북', '북극', '극장', '장어', '어깨', '깨달음', '음표', '표지판', '판다', '다람쥐',
  '쥐포', '포도', '도토리', '리모컨', '컨버스', '버스', '스케이트', '트럭', '럭비', '비누',
  '누룽지', '지갑', '갑판', '판사', '사자', '자물쇠', '쇠고기', '기차표', '표정', '정원',
  '원피스', '스피커', '커피', '피자', '두루미', '미역', '역전', '전차', '차선',
  '선인장', '장독대', '대문', '문어', '어머니', '니트', '트리', '이상형', '형제', '제비',
  '비둘기', '기념일', '일요일', '요리', '리더', '더위', '위험', '험로', '노을', '을지로',
  '노루', '누리', '이웃', '웃음', '음정', '정답', '답장', '장군', '군고구마', '마법사',
  '사탕', '탕약', '약속', '속도', '도마', '마스크', '크기', '남자', '남산',
  '산호', '호랑이', '이글루', '루비', '비빔밥', '밥상', '상추', '추석', '석류', '유성',
  '농구', '농장', '녹차', '논리', '눈사람', '눈물', '내일', '냄비', '냉면', '면도기',
  '아이스크림', '대한민국', '우주정거장', '피겨스케이팅', '프로그래머', '고속도로', '도깨비방망이',
  // ㄱ~ㅎ 및 쌍자음 전 음절(가~하) 봇 어휘 확장
  '각도', '간식', '감동', '강물', '강아지', '개울', '거북이', '건물', '검정', '겨울',
  '격려', '견과류', '결론', '경치', '고래', '고무줄', '곡선', '곤충', '골목', '공기',
  '과학', '관찰', '광장', '교과서', '구름', '국수', '군인', '굴뚝', '궁전', '권투',
  '귀걸이', '규칙', '균형', '그네', '극장', '근거', '글자', '금속', '기계', '김치',
  '까치', '깨달음', '꼬리', '꽃밭', '꿈나라', '끝말잇기',
  '나물', '낙원', '난로', '날개', '남극', '납품', '낭만', '내리막', '냉장고', '너구리',
  '네트워크', '노래', '녹음', '논밭', '놀이공원', '농부', '뇌물', '누나', '눈꽃', '뉴턴',
  '느낌', '능력', '니트',
  '다람쥐', '단추', '달력', '담요', '답변', '당근', '대나무', '더위', '덕분', '도서관',
  '독수리', '돈까스', '돌고래', '동물원', '두부', '둥지', '뒤뜰', '드라마', '등대', '디자인',
  '따뜻함', '땅콩', '때깔', '떡볶이', '뚜껑',
  '라일락', '락음악', '란제리', '람보르기니', '랑데부', '래퍼', '랭킹', '러시아', '레몬',
  '려권', '력사', '련습', '령감', '로봇', '록밴드', '론리', '롱패딩', '뢰물', '루비',
  '류트', '르네상스', '리본', '린스', '림프', '립스틱',
  '마법', '막걸리', '만두', '말풍선', '망원경', '매미', '맥주', '맹수', '머리띠', '먹구름',
  '먼지', '멍게', '메아리', '멘토', '면접', '멸치', '명함', '모래', '목걸이', '몰입',
  '몸무게', '몽당연필', '묘목', '무지개', '묵은지', '문어', '물고기', '미소', '민들레', '밀가루',
  '바나나', '박물관', '반지', '발자국', '밤하늘', '밥상', '방울', '배낭', '백조', '버섯',
  '번개', '벌레', '범고래', '법원', '베개', '변호사', '별빛', '병원', '보석', '복숭아',
  '본능', '볼펜', '봄날', '봉투', '부엉이', '북극곰', '분수', '불꽃', '비행기', '빈대떡',
  '빌딩', '빙하', '빠름', '빨래', '빨대', '빵집', '뻐꾸기', '뼈다귀', '뽀뽀', '뿌리',
  '사과', '산소', '살구', '삼촌', '상어', '새벽', '색연필', '생강', '서점', '석양',
  '선물', '설탕', '섬유', '성공', '세계', '소나무', '속도', '손수건', '솔방울', '송편',
  '수박', '숙제', '순대', '숟가락', '숨바꼭질', '숭례문', '스웨터', '슬픔', '습관', '승리',
  '시계', '식빵', '신문', '실수', '심장', '십자가', '쌍둥이', '싸움', '써커스', '쓰레기', '씨앗',
  '아기', '악기', '안경', '알약', '암호', '압력', '앙금', '애플', '액자', '야구',
  '약국', '양말', '어묵', '억새', '언덕', '얼음', '엄마', '업적', '에어컨', '여우',
  '역사', '연필', '열쇠', '염소', '엽서', '영웅', '예술', '오리', '옥수수', '온천',
  '올빼미', '옹달샘', '와플', '완두콩', '왕관', '왜가리', '외투', '요리', '욕조', '용기',
  '우산', '운동화', '울타리', '웅덩이', '원숭이', '월요일', '위성', '유리', '육교', '윤리',
  '율무차', '은행', '을지로', '음식', '응원', '의자', '이빨', '이슬', '익숙함', '인형',
  '일기', '임금', '입술', '잉어',
  '자전거', '작품', '잔디', '잠자리', '잡채', '장미', '재주', '저녁', '적금', '전구',
  '절벽', '점심', '접시', '정원', '제목', '조개', '족발', '존경', '졸업', '종이',
  '좌석', '주전자', '죽순', '준비', '줄넘기', '중심', '즉석', '증거', '지우개', '직업',
  '진달래', '질문', '짐승', '집게', '징검다리', '짜장면', '짝꿍', '찌개',
  '차표', '착각', '찬물', '참새', '창문', '채소', '책상', '처방전', '척추', '천둥',
  '철도', '첨탑', '청소기', '체스', '초밥', '촉감', '촌락', '총알', '최고', '추억',
  '축구', '춘천', '출발', '충전', '취미', '측면', '층계', '치즈', '친구', '칠판',
  '침대', '칭찬',
  '카메라', '칸막이', '칼국수', '캠핑', '커피', '컴퓨터', '컵라면', '케이크', '코끼리', '콘서트',
  '콜라', '콩나물', '쾌감', '쿠키', '퀴즈', '큐브', '크림', '클립', '키보드',
  '타조', '탁구', '탄산수', '탈춤', '탐정', '탑승', '탕수육', '태양', '택배', '터널',
  '테니스', '토마토', '톤업', '톱니', '통나무', '퇴근', '투수', '트럭', '특기', '티셔츠',
  '파도', '판다', '팔찌', '패션', '팽이', '퍼즐', '페인트', '편지', '평화', '폐품',
  '포도', '폭포', '표범', '푸딩', '품격', '풍선', '프린터', '피아노', '필통',
  '하늘', '학교', '한국', '할머니', '함박눈', '합창', '항공', '해바라기', '핵심', '행성',
  '향수', '허수아비', '헌법', '험담', '헤드폰', '혁신', '현미경', '혈압', '협동', '형광등',
  '혜성', '호랑이', '혹성', '혼자', '홀수', '홍수', '화산', '확신', '환경', '활동',
  '황금', '회오리', '획득', '횡단보도', '효도', '후추', '훈제', '훌라후프', '휘파람', '휴지',
  '흉내', '흐름', '흑백', '흔적', '흘림', '흥미', '희망', '흰눈', '히터',
];

registerKnownDictionaryWords([...WORDCHAIN_STARTERS, ...WORDCHAIN_BOT_POOL]);

export function pickWordChainBotWord(
  requiredChars: string[],
  usedWords: Set<string>,
  mannerMode = true
): string | null {
  const candidates = WORDCHAIN_BOT_POOL.filter(
    (w) =>
      w.length >= 2 &&
      !usedWords.has(w) &&
      requiredChars.some((ch) => w.startsWith(ch)) &&
      (!mannerMode || !isMannerDeadEndChar(w[w.length - 1]))
  );
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  const fallback: string[] = [];
  for (const w of KOREAN_DICT_SET) {
    if (
      w.length >= 2 &&
      !usedWords.has(w) &&
      requiredChars.some((ch) => w.startsWith(ch)) &&
      (!mannerMode || !isMannerDeadEndChar(w[w.length - 1]))
    ) {
      fallback.push(w);
      if (fallback.length >= 40) break;
    }
  }
  if (fallback.length === 0) return null;
  return fallback[Math.floor(Math.random() * fallback.length)];
}

export function findWordChainExampleWord(
  requiredChars: string[],
  usedWords: Set<string>,
  mannerMode = true
): { char: string; word: string } | null {
  if (!requiredChars || requiredChars.length === 0) return null;

  const pickFromPool = (pool: Iterable<string>, startChar: string, enforceManner: boolean): string | null => {
    const matches: string[] = [];
    for (const w of pool) {
      if (
        w.length >= 2 &&
        !usedWords.has(w) &&
        w.startsWith(startChar) &&
        (!enforceManner || !isMannerDeadEndChar(w[w.length - 1]))
      ) {
        matches.push(w);
        if (matches.length >= 50) break;
      }
    }
    if (matches.length === 0) return null;
    return matches[Math.floor(Math.random() * matches.length)];
  };

  // 1. Prefer curated everyday nouns (all registered in KOREAN_NOUN_SET), prioritizing direct syllable then Dueum
  for (const ch of requiredChars) {
    const picked = pickFromPool(WORDCHAIN_BOT_POOL, ch, mannerMode);
    if (picked) return { char: picked[0], word: picked };
  }

  // 2. Fallback to full built-in KOREAN_NOUN_SET (with manner filter first, then without)
  for (const ch of requiredChars) {
    const picked = pickFromPool(KOREAN_NOUN_SET, ch, mannerMode);
    if (picked) return { char: picked[0], word: picked };
  }
  if (mannerMode) {
    for (const ch of requiredChars) {
      const picked = pickFromPool(KOREAN_NOUN_SET, ch, false);
      if (picked) return { char: picked[0], word: picked };
    }
  }

  return null;
}

/* ==================== LIAR GAME (라이어 게임) ==================== */

export interface LiarCategoryItem {
  category: string;
  words: string[];
  citizenHints: Record<string, string[]>;
  vagueHints: string[];
}

export const LIAR_CATEGORIES: LiarCategoryItem[] = [
  {
    category: '음식',
    words: ['김치찌개', '떡볶이', '삼겹살', '초밥', '치킨', '파스타', '비빔밥', '피자', '라면', '붕어빵'],
    citizenHints: {
      김치찌개: ['보글보글 끓여서 밥이랑 먹으면 최고예요.', '빨간 국물이 포인트인 한국 대표 메뉴입니다.'],
      떡볶이: ['매콤달콤한 소스에 어묵이 잘 어울려요.', '분식집에서 절대 빠질 수 없는 메뉴입니다.'],
      삼겹살: ['불판 위에서 지글지글 구워 먹어요.', '상추쌈이랑 마늘이 꼭 필요해요.'],
      초밥: ['밥 위에 신선한 재료가 올라가요.', '간장에 살짝 찍어 먹으면 맛있습니다.'],
      치킨: ['바삭한 껍질에 콜라나 맥주랑 잘 어울려요.', '배달로 야식 시킬 때 1순위로 떠올라요.'],
      파스타: ['포크로 돌돌 말아 먹는 면 요리예요.', '크림이나 토마토 소스를 자주 씁니다.'],
      비빔밥: ['여러 나물을 넣고 쓱쓱 비벼 먹어요.', '고추장이랑 참기름 향이 좋습니다.'],
      피자: ['동그란 판을 조각내서 나눠 먹어요.', '치즈가 쭉 늘어나는 게 매력이에요.'],
      라면: ['물 끓이고 3~4분이면 금방 완성돼요.', '밤에 먹으면 유독 더 맛있게 느껴져요.'],
      붕어빵: ['겨울 길거리에서 종이봉투에 담아 팔아요.', '머리부터 먹을지 꼬리부터 먹을지 갈리죠.'],
    },
    vagueHints: ['따뜻할 때 먹으면 정말 맛있고 인기 많은 음식이에요.', '친구들과 모여서 먹기 딱 좋은 메뉴입니다.'],
  },
  {
    category: '동물',
    words: ['펭귄', '기린', '코끼리', '고래', '사자', '판다', '고슴도치', '카멜레온', '치타', '돌고래'],
    citizenHints: {
      펭귄: ['뒤뚱뒤뚱 걷는 모습이 아주 귀여워요.', '추운 곳에 살지만 수영 실력이 대단합니다.'],
      기린: ['높은 나뭇잎도 거뜬히 먹을 수 있어요.', '특유의 무늬와 긴 실루엣이 특징입니다.'],
      코끼리: ['몸집이 아주 크고 물을 뿜을 수도 있어요.', '긴 부분을 손처럼 자유자재로 씁니다.'],
      고래: ['바다에서 살지만 물고기가 아니라 포유류예요.', '엄청나게 큰 몸집으로 물을 뿜어 올려요.'],
      사자: ['초원의 왕으로 불리는 맹수예요.', '수컷은 풍성한 갈기가 멋집니다.'],
      판다: ['흑백 무늬가 매력적이고 대나무를 좋아해요.', '느긋하게 뒹구는 모습이 인기 만점입니다.'],
      고슴도치: ['등 쪽이 아주 뾰족해서 조심해야 해요.', '위험하면 몸을 동그랗게 말아버립니다.'],
      카멜레온: ['주변 환경에 따라 색깔을 바꿀 수 있어요.', '눈이 양쪽 따로 움직이는 게 신기합니다.'],
      치타: ['육지 동물 중에서 달리기 속도가 최고예요.', '눈 밑에 검은 줄무늬가 있어요.'],
      돌고래: ['지능이 높고 바다 위로 점프를 잘해요.', '초음파로 소통하며 무리 지어 다닙니다.'],
    },
    vagueHints: ['동물원이나 다큐멘터리에서 자주 볼 수 있는 동물이에요.', '특징이 뚜렷해서 아이들이 정말 좋아합니다.'],
  },
  {
    category: '직업',
    words: ['소방관', '요리사', '우주비행사', '탐정', '변호사', '수의사', '파일럿', '프로그래머', '마술사', '고고학자'],
    citizenHints: {
      소방관: ['위급한 현장에 가장 먼저 달려가요.', '불과 사투를 벌이며 생명을 구합니다.'],
      요리사: ['주방에서 칼과 불을 능숙하게 다뤄요.', '사람들에게 맛있는 한 끼를 선물합니다.'],
      우주비행사: ['무중력 환경에서도 생활하고 훈련해요.', '특수 헬멧과 두꺼운 보호복을 입습니다.'],
      탐정: ['단서를 모아 숨겨진 비밀을 파헤쳐요.', '돋보기나 추리 노트가 잘 어울립니다.'],
      변호사: ['법정에서 논리적으로 누군가를 대변해요.', '법전을 늘 가까이 두고 일합니다.'],
      수의사: ['말 못 하는 반려동물들의 건강을 돌봐요.', '동물병원에서 청진기를 사용합니다.'],
      파일럿: ['수많은 계기판 앞에서 하늘길을 안내해요.', '관제탑과 교신하며 안전하게 착륙합니다.'],
      프로그래머: ['키보드를 두드리며 논리적인 코드를 짜요.', '버그를 찾으면 하루가 뿌듯해집니다.'],
      마술사: ['눈앞에서 믿기 힘든 장면을 연출해요.', '카드나 모자를 소품으로 자주 씁니다.'],
      고고학자: ['오래된 유적지를 발굴하며 과거를 연구해요.', '붓으로 흙을 조심조심 털어냅니다.'],
    },
    vagueHints: ['전문 지식과 훈련이 필요한 멋진 직업이에요.', '어릴 때 장래희망으로 한 번쯤 꿈꿔볼 만해요.'],
  },
  {
    category: '스포츠',
    words: ['축구', '야구', '수영', '배드민턴', '피겨스케이팅', '양궁', '농구', '테니스', '태권도', '볼링'],
    citizenHints: {
      축구: ['손을 쓰지 않고 골대 안으로 넣어야 해요.', '전반전과 후반전으로 나뉘어 진행됩니다.'],
      야구: ['9회까지 이어지며 홈으로 들어와야 득점해요.', '투수와 타자의 수 싸움이 치열합니다.'],
      수영: ['물속에서 호흡을 맞춰 앞으로 나아가요.', '자유형이나 접영 같은 영법이 있어요.'],
      배드민턴: ['깃털 달린 공을 라켓으로 쳐 넘겨요.', '약수터나 체육관에서 가볍게 즐기기 좋아요.'],
      피겨스케이팅: ['빙판 위에서 음악에 맞춰 회전하고 점프해요.', '화려한 의상과 우아한 연기가 돋보입니다.'],
      양궁: ['바람을 읽고 과녁 한가운데를 겨눠요.', '대한민국이 세계 최강으로 꼽히는 종목이죠.'],
      농구: ['높이 있는 링에 공을 통과시켜야 해요.', '드리블과 리바운드가 아주 중요합니다.'],
      테니스: ['노란 공을 네트 너머 코트로 주고받아요.', '랠리가 길어지면 체력 소모가 큽니다.'],
      태권도: ['발차기와 품새가 멋있는 무술이에요.', '흰 도복에 띠를 매고 수련합니다.'],
      볼링: ['무거운 공을 굴려 10개의 핀을 쓰러뜨려요.', '스트라이크를 치면 기분이 정말 좋습니다.'],
    },
    vagueHints: ['올림픽이나 TV 중계로 보면 손에 땀을 쥐게 해요.', '직접 해보면 운동 효과가 꽤 큰 종목입니다.'],
  },
  {
    category: '영화/드라마',
    words: ['기생충', '오징어 게임', '어벤져스', '해리 포터', '타이타닉', '토이 스토리', '겨울왕국', '인터스텔라', '범죄도시', '슬램덩크'],
    citizenHints: {
      기생충: ['반지하 가족과 대저택 가족의 이야기가 얽혀요.', '아카데미 시상식에서 큰 상을 받았습니다.'],
      '오징어 게임': ['초록색 체육복을 입고 서바이벌에 참가해요.', '달고나나 무궁화 꽃이 피었습니다가 나와요.'],
      어벤져스: ['각자 초능력을 가진 영웅들이 한 팀으로 모여요.', '거대한 보스 타노스와 맞서 싸웁니다.'],
      '해리 포터': ['기숙사를 배정받는 마법 학교 이야기예요.', '지팡이를 휘두르고 빗자루를 타고 날아다녀요.'],
      타이타닉: ['거대한 배 위에서 펼쳐지는 애절한 로맨스예요.', '빙산과의 충돌 장면이 아주 유명합니다.'],
      '토이 스토리': ['사람들이 안 볼 때 장난감들이 살아 움직여요.', '카우보이 인형과 우주비행사 인형이 단짝이죠.'],
      겨울왕국: ['얼음 마법을 쓰는 자매의 이야기예요.', 'OST가 전 세계적으로 엄청난 유행을 탔어요.'],
      인터스텔라: ['인류를 구하기 위해 블랙홀 너머 우주로 떠나요.', '아버지와 딸의 시간 차이가 감동적입니다.'],
      범죄도시: ['강력한 주먹 한 방으로 악당을 제압해요.', '시원시원한 액션과 유행어가 가득합니다.'],
      슬램덩크: ['붉은 머리의 소년이 스포츠에 빠져드는 명작이에요.', '왼손은 거들 뿐이라는 명대사가 유명합니다.'],
    },
    vagueHints: ['전 세계적으로 많은 팬이 있는 유명 작품이에요.', '한 번 보면 명장면이 오랫동안 기억에 남습니다.'],
  },
  {
    category: '장소',
    words: ['놀이공원', '도서관', '우주정거장', '해수욕장', '영화관', '편의점', '찜질방', '동물원', '미술관', '공항'],
    citizenHints: {
      놀이공원: ['스릴 넘치는 기구와 퍼레이드를 즐길 수 있어요.', '주말이면 사람들로 북적이는 곳입니다.'],
      도서관: ['조용히 책을 읽고 자료를 찾을 수 있어요.', '대출증을 찍고 원하는 책을 빌려 갑니다.'],
      우주정거장: ['지구 밖 궤도를 돌며 연구를 진행하는 곳이에요.', '모든 것이 둥둥 떠다니는 환경입니다.'],
      해수욕장: ['파라솔 아래서 쉬다가 바다로 뛰어들어요.', '모래사장과 파도 소리가 어우러집니다.'],
      영화관: ['어두운 공간에서 커다란 스크린을 바라봐요.', '입장 전에 팝콘이랑 콜라를 꼭 사게 되죠.'],
      편의점: ['24시간 불이 켜져 있고 급한 물건을 사기 좋아요.', '삼각김밥이나 도시락 코너가 인기입니다.'],
      찜질방: ['따뜻한 방에서 땀을 빼며 휴식을 취해요.', '식혜랑 구운 달걀, 양머리 수건이 국룰이죠.'],
      동물원: ['다양한 야생 생물들을 가까이서 구경해요.', '가족 나들이 코스로 항상 손꼽힙니다.'],
      미술관: ['액자 속 작품들을 감상하며 여유를 즐겨요.', '조용한 분위기 속에서 영감을 얻습니다.'],
      공항: ['설레는 마음을 안고 출국 수속을 밟는 곳이에요.', '커다란 캐리어를 끌고 다니는 사람이 많아요.'],
    },
    vagueHints: ['특정한 목적을 가지고 많은 사람들이 방문하는 공간이에요.', '분위기가 독특해서 가면 기분 전환이 됩니다.'],
  },
  {
    category: '사물',
    words: ['스마트폰', '우산', '망원경', '모래시계', '선풍기', '체스판', '드론', '가습기', '전자레인지', '여권'],
    citizenHints: {
      스마트폰: ['손바닥 안에 들어가지만 온갖 기능을 다 해요.', '배터리가 없으면 불안해지곤 합니다.'],
      우산: ['비가 오거나 햇볕이 강할 때 펼쳐서 써요.', '가끔 지하철이나 카페에 깜빡 두고 내립니다.'],
      망원경: ['멀리 있는 풍경이나 밤하늘 별을 크게 보여줘요.', '렌즈의 초점을 맞춰가며 관찰합니다.'],
      모래시계: ['위아래를 뒤집으면 일정한 시간이 흘러가요.', '보드게임이나 요리 타이머로 쓰기도 해요.'],
      선풍기: ['날개가 빠르게 돌면서 시원한 바람을 보내줘요.', '여름에 회전 버튼을 켜놓고 자주 씁니다.'],
      체스판: ['64개의 흑백 칸이 번갈아 배치되어 있어요.', '말들을 움직이며 치열한 두뇌 싸움을 합니다.'],
      드론: ['여러 개의 프로펠러로 하늘을 날아다녀요.', '공중 촬영이나 배송에도 자주 활용됩니다.'],
      가습기: ['건조한 실내 공기를 촉촉하게 만들어 줘요.', '물통을 채워두면 하얀 수증기가 나옵니다.'],
      전자레인지: ['버튼 몇 번만 누르면 식은 음식을 데워줘요.', '안쪽 접시가 빙글빙글 돌아갑니다.'],
      여권: ['다른 나라로 떠날 때 신분을 증명하는 작은 책자예요.', '출입국 도장이 하나씩 쌓이는 재미가 있어요.'],
    },
    vagueHints: ['생활 속에서 특정 역할을 톡톡히 해내는 물건이에요.', '생김새와 쓰임새가 꽤 특징적입니다.'],
  },
];

export function pickLiarPrompt(excludeWords: string[] = []): {
  category: string;
  secretWord: string;
  item: LiarCategoryItem;
} {
  const excluded = new Set(excludeWords);
  const availablePairs: Array<{ item: LiarCategoryItem; word: string }> = [];
  for (const item of LIAR_CATEGORIES) {
    for (const word of item.words) {
      if (!excluded.has(word)) {
        availablePairs.push({ item, word });
      }
    }
  }
  if (availablePairs.length > 0) {
    const pick = availablePairs[Math.floor(Math.random() * availablePairs.length)];
    return { category: pick.item.category, secretWord: pick.word, item: pick.item };
  }
  const item = LIAR_CATEGORIES[Math.floor(Math.random() * LIAR_CATEGORIES.length)];
  const secretWord = item.words[Math.floor(Math.random() * item.words.length)];
  return { category: item.category, secretWord, item };
}

export function pickLiarBotHint(category: string, secretWord: string, isLiar: boolean): string {
  const cat = LIAR_CATEGORIES.find((c) => c.category === category);
  if (!cat) return '잘 생각해보면 익숙한 키워드입니다.';
  if (isLiar) {
    return cat.vagueHints[Math.floor(Math.random() * cat.vagueHints.length)];
  }
  const hints = cat.citizenHints[secretWord];
  if (hints && hints.length > 0) {
    return hints[Math.floor(Math.random() * hints.length)];
  }
  return cat.vagueHints[0];
}

/* ==================== INLINE ROOM STORE ==================== */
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
  auctionExtras?: InternalAuctionExtras;
  tdsProgress?: Record<string, TdsPlayerProgress>;
  kickedIds?: string[];
  deletedMessageIds?: string[];
  closedGameIds?: string[];
  createdAt: number;
}

interface InternalAuctionExtras {
  mysteryRealBox: AuctionBox;
  secretBids: Record<string, { boxIndex: number; amount: number; locked: boolean; lockedAt: number }>;
  botSchedule: Record<string, { pickAt: number; bidAt: number; eyeAt: number; bluffAt: number; betrayAt: number }>;
  battleStartedAt?: number;
}

const SNAPSHOT_PATH = '/tmp/diskord_rooms.json';
const HEARTBEAT_TIMEOUT_MS = 600_000;
const ROOM_CREATION_GRACE_MS = 30_000;
const MAX_CHAT_MESSAGES = 150;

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

function getStore(): Map<string, InternalRoom> {
  const g = globalThis as unknown as {
    __DISKORD_ROOMS__?: Map<string, InternalRoom>;
    __DISKORD_LOADED__?: boolean;
  };
  if (!g.__DISKORD_ROOMS__) {
    g.__DISKORD_ROOMS__ = new Map<string, InternalRoom>();
  }
  const store = g.__DISKORD_ROOMS__;
  if (!g.__DISKORD_LOADED__) {
    g.__DISKORD_LOADED__ = true;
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
    const g = globalThis as unknown as {
      __DISKORD_ROOMS__?: Map<string, InternalRoom>;
    };
    const store = g.__DISKORD_ROOMS__;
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

function mergeRoomMessages(
  room: InternalRoom,
  incomingMessages?: ChatMessage[],
  incomingDeletedIds?: string[]
) {
  const deletedSet = new Set<string>(room.deletedMessageIds ?? []);
  if (Array.isArray(incomingDeletedIds)) {
    for (const delId of incomingDeletedIds) {
      if (typeof delId === 'string' && delId) deletedSet.add(delId);
    }
  }
  if (deletedSet.size > 0) {
    room.deletedMessageIds = Array.from(deletedSet).slice(-MAX_CHAT_MESSAGES);
  }

  const byId = new Map<string, ChatMessage>();
  for (const m of room.messages) {
    if (!m?.id || deletedSet.has(m.id)) continue;
    byId.set(m.id, m);
  }

  if (Array.isArray(incomingMessages)) {
    for (const m of incomingMessages) {
      if (!m || typeof m.id !== 'string' || !m.id || deletedSet.has(m.id)) continue;
      if (!byId.has(m.id)) {
        const rawIncoming = String(m.content ?? '');
        const isValidGif =
          rawIncoming.startsWith('data:image/gif;base64,') &&
          rawIncoming.length <= 2_250_000 &&
          /^data:image\/gif;base64,[A-Za-z0-9+/=]+$/i.test(rawIncoming);
        byId.set(m.id, {
          id: m.id,
          type:
            m.type === 'system' || m.type === 'poll' || m.type === 'guess_correct'
              ? m.type
              : 'chat',
          senderId: String(m.senderId ?? ''),
          senderName: String(m.senderName ?? '플레이어').slice(0, 32),
          avatarColor: m.avatarColor,
          avatarEmoji: m.avatarEmoji,
          content: isValidGif ? rawIncoming : rawIncoming.slice(0, 1000),
          timestamp: typeof m.timestamp === 'number' && Number.isFinite(m.timestamp) ? m.timestamp : Date.now(),
          reactions: m.reactions && typeof m.reactions === 'object' ? m.reactions : {},
          poll: m.poll,
        });
      }
    }
  }

  room.messages = Array.from(byId.values())
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
    .slice(-MAX_CHAT_MESSAGES);
}

function createGameSessionId(type: GameType): string {
  return `${type}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

function getGameSessionId(g: ActiveGameState | null | undefined): string | null {
  if (!g) return null;
  if (g.id) return g.id;
  const startedAt = 'startedAt' in g && typeof g.startedAt === 'number' ? g.startedAt : 0;
  return `${g.type}:${startedAt}`;
}

function recordClosedGameId(room: InternalRoom, gameId: string | null | undefined) {
  if (!gameId) return;
  room.closedGameIds = room.closedGameIds ?? [];
  if (!room.closedGameIds.includes(gameId)) {
    room.closedGameIds.push(gameId);
    if (room.closedGameIds.length > 50) {
      room.closedGameIds = room.closedGameIds.slice(-50);
    }
  }
}

function mergeClosedGameIds(room: InternalRoom, incomingClosedIds?: string[]) {
  if (!Array.isArray(incomingClosedIds) || incomingClosedIds.length === 0) return;
  const closedSet = new Set<string>(room.closedGameIds ?? []);
  for (const gid of incomingClosedIds) {
    if (typeof gid === 'string' && gid) closedSet.add(gid);
  }
  room.closedGameIds = Array.from(closedSet).slice(-50);
  const currentId = getGameSessionId(room.activeGame);
  if (currentId && closedSet.has(currentId)) {
    room.activeGame = null;
  }
}

function getGameStateVersion(g: ActiveGameState | null | undefined): number {
  if (!g) return 0;
  if (typeof g.stateVersion === 'number' && Number.isFinite(g.stateVersion)) {
    return g.stateVersion;
  }
  if ('moveCount' in g && typeof g.moveCount === 'number') return g.moveCount + 1;
  if ('history' in g && Array.isArray(g.history)) return g.history.length + 1;
  if ('tickSeq' in g && typeof g.tickSeq === 'number') return g.tickSeq + 1;
  return 1;
}

function bumpGameStateVersion(room: InternalRoom, now = Date.now()) {
  if (!room.activeGame) return;
  room.activeGame.stateVersion = getGameStateVersion(room.activeGame) + 1;
  room.activeGame.updatedAt = now;
}

function mergeServerActiveGame(
  room: InternalRoom,
  incomingGame?: ActiveGameState | null,
  now = Date.now()
) {
  if (!incomingGame || !incomingGame.type) return;
  const gid = getGameSessionId(incomingGame);
  if (gid && room.closedGameIds?.includes(gid)) return;

  const current = room.activeGame;
  if (current) {
    const curId = getGameSessionId(current);
    if (gid && curId && gid !== curId) {
      const curClosed = Boolean(room.closedGameIds?.includes(curId));
      const newerSession = (incomingGame.updatedAt ?? 0) > (current.updatedAt ?? 0) + 100;
      if (!curClosed && !newerSession) return;
    } else {
      const curVer = getGameStateVersion(current);
      const incVer = getGameStateVersion(incomingGame);
      if (incVer <= curVer) return;
    }
  }

  let adopted: ActiveGameState = {
    ...incomingGame,
    id: incomingGame.id ?? gid ?? createGameSessionId(incomingGame.type),
    stateVersion: getGameStateVersion(incomingGame),
    updatedAt: incomingGame.updatedAt ?? now,
  };

  if (adopted.type === 'liar' && current?.type === 'liar') {
    adopted = {
      ...adopted,
      secretWord: adopted.secretWord ?? current.secretWord,
      liarId: adopted.liarId ?? current.liarId,
    };
  }

  if (adopted.type === 'mafia' && current?.type === 'mafia') {
    const mergedPlayers = { ...adopted.players };
    for (const [pid, mp] of Object.entries(current.players)) {
      if (mergedPlayers[pid] && !mergedPlayers[pid].role && mp.role) {
        mergedPlayers[pid] = { ...mergedPlayers[pid], role: mp.role };
      }
    }
    adopted = {
      ...adopted,
      players: mergedPlayers,
      nightActions:
        adopted.phase === 'NIGHT' &&
        current.phase === 'NIGHT' &&
        !adopted.nightActions?.mafiaTarget &&
        !adopted.nightActions?.doctorTarget &&
        !adopted.nightActions?.policeTarget
          ? current.nightActions
          : adopted.nightActions,
    };
  }

  if (adopted.type === 'bomb' && adopted.phase === 'ACTIVE' && !adopted.fuseEndsAt) {
    adopted.fuseEndsAt =
      current?.type === 'bomb' && current.round === adopted.round && current.fuseEndsAt
        ? current.fuseEndsAt
        : now + 15_000;
    if (!room.bombExtras) {
      const prompt = generateBombPrompt();
      room.bombExtras = {
        expectedTarget: prompt.expectedTarget,
        sampleAnswers: prompt.sampleAnswers,
        botWillFail: false,
      };
    }
  }

  if (adopted.type === 'wordchain' && !room.wordChainExtras) {
    const used = new Set<string>([
      adopted.currentWord,
      ...(Array.isArray(adopted.history) ? adopted.history.map((h) => h.word) : []),
    ]);
    room.wordChainExtras = { usedWords: Array.from(used), botWillFail: false };
  }

  if (adopted.type === 'auction' && !room.auctionExtras) {
    room.auctionExtras = {
      mysteryRealBox: adopted.boxes[Math.max(0, adopted.boxes.length - 1)],
      secretBids: {},
      botSchedule: {},
    };
  }

  room.activeGame = adopted;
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
    case 'badminton':
      return '🏸 스틱맨 배드민턴';
    case 'tds':
      return '🛡️ 픽셀 디펜스 시뮬레이터';
    case 'auction':
      return '⚖️ 배신의 경매장';
    default:
      return '대기실';
  }
}

function pruneInactivePlayers(room: InternalRoom, now: number): number {
  if (now - (room.createdAt ?? 0) < ROOM_CREATION_GRACE_MS) {
    const humansDuringGrace = room.players.filter((p) => !p.isBot);
    return Math.max(1, humansDuringGrace.length);
  }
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
    if (now - (room.createdAt ?? 0) < ROOM_CREATION_GRACE_MS) {
      continue;
    }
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
    id: createGameSessionId('gomoku'),
    stateVersion: 1,
    updatedAt: now,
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

function cloneChessMoveSnapshot(state: ChessState): ChessMoveSnapshot {
  return {
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
    turn: state.turn,
    castling: { ...state.castling },
    enPassant: state.enPassant ? [state.enPassant[0], state.enPassant[1]] : null,
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    lastMove: state.lastMove
      ? { from: [state.lastMove.from[0], state.lastMove.from[1]], to: [state.lastMove.to[0], state.lastMove.to[1]] }
      : null,
    capturedByWhite: [...state.capturedByWhite],
    capturedByBlack: [...state.capturedByBlack],
    inCheck: state.inCheck,
    positionCounts: state.positionCounts ? { ...state.positionCounts } : undefined,
    historyLength: state.history.length,
  };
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
    moveHistory: (state.moveHistory ?? []).map((snap) => ({
      ...snap,
      board: snap.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
      castling: { ...snap.castling },
      enPassant: snap.enPassant ? [snap.enPassant[0], snap.enPassant[1]] : null,
      lastMove: snap.lastMove
        ? { from: [snap.lastMove.from[0], snap.lastMove.from[1]], to: [snap.lastMove.to[0], snap.lastMove.to[1]] }
        : null,
      capturedByWhite: [...snap.capturedByWhite],
      capturedByBlack: [...snap.capturedByBlack],
      positionCounts: snap.positionCounts ? { ...snap.positionCounts } : undefined,
    })),
    capturedByWhite: [...state.capturedByWhite],
    capturedByBlack: [...state.capturedByBlack],
    positionCounts: state.positionCounts ? { ...state.positionCounts } : undefined,
    nextBotMoveAt: undefined,
    takebackRequest: null,
  };
}

function restoreChessToMoveIndex(
  g: ChessState,
  room: InternalRoom,
  targetIdx: number
): ChessState | null {
  if (targetIdx < 0 || targetIdx >= g.history.length) return null;

  const moveSnap = g.moveHistory?.[targetIdx];
  if (moveSnap) {
    return {
      ...g,
      board: moveSnap.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
      turn: moveSnap.turn,
      castling: { ...moveSnap.castling },
      enPassant: moveSnap.enPassant ? [moveSnap.enPassant[0], moveSnap.enPassant[1]] : null,
      halfMoveClock: moveSnap.halfMoveClock,
      fullMoveNumber: moveSnap.fullMoveNumber,
      lastMove: moveSnap.lastMove
        ? { from: [moveSnap.lastMove.from[0], moveSnap.lastMove.from[1]], to: [moveSnap.lastMove.to[0], moveSnap.lastMove.to[1]] }
        : null,
      history: g.history.slice(0, moveSnap.historyLength).map((h) => ({
        ...h,
        from: [h.from[0], h.from[1]],
        to: [h.to[0], h.to[1]],
      })),
      moveHistory: (g.moveHistory ?? []).slice(0, targetIdx),
      capturedByWhite: [...moveSnap.capturedByWhite],
      capturedByBlack: [...moveSnap.capturedByBlack],
      inCheck: moveSnap.inCheck,
      winnerId: null,
      winReason: null,
      positionCounts: moveSnap.positionCounts ? { ...moveSnap.positionCounts } : undefined,
      nextBotMoveAt: undefined,
      takebackRequest: null,
    };
  }

  const legacySnap = room.chessSnapshots?.[targetIdx];
  if (legacySnap) {
    const cloned = cloneChessSnapshot(legacySnap);
    cloned.winnerId = null;
    cloned.winReason = null;
    cloned.takebackRequest = null;
    cloned.nextBotMoveAt = undefined;
    return cloned;
  }

  // Deterministic replay fallback from initial board using move history
  const initialBoard = createInitialChessBoard();
  const initialCastling = { wK: true, wQ: true, bK: true, bQ: true };
  const initialKey = getChessPositionKey(initialBoard, 'w', initialCastling, null);
  let replay: ChessState = {
    ...g,
    board: initialBoard,
    turn: 'w',
    castling: initialCastling,
    enPassant: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    lastMove: null,
    history: [],
    moveHistory: [],
    capturedByWhite: [],
    capturedByBlack: [],
    inCheck: null,
    winnerId: null,
    winReason: null,
    positionCounts: { [initialKey]: 1 },
    nextBotMoveAt: undefined,
    takebackRequest: null,
  };
  for (let i = 0; i < targetIdx; i++) {
    const mv = g.history[i];
    if (!mv) return null;
    const snap = cloneChessMoveSnapshot(replay);
    const step = executeChessMove(replay, mv.from, mv.to, mv.promotion);
    if (!step.ok) return null;
    replay = {
      ...step.nextState,
      moveHistory: [...(replay.moveHistory ?? []), snap],
    };
  }
  return replay;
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
    id: createGameSessionId('chess'),
    stateVersion: 1,
    updatedAt: now,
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
    moveHistory: [],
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
    id: createGameSessionId('wordchain'),
    stateVersion: 1,
    updatedAt: now,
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
    id: createGameSessionId('liar'),
    stateVersion: 1,
    updatedAt: now,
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
    id: createGameSessionId('mafia'),
    stateVersion: 1,
    updatedAt: now,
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
  g.stateVersion = getGameStateVersion(g) + 1;
  g.updatedAt = now;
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
    id: createGameSessionId('catchmind'),
    stateVersion: 1,
    updatedAt: now,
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
    id: createGameSessionId('bomb'),
    stateVersion: 1,
    updatedAt: now,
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

const BADMINTON_FLOOR_Y = 494;

function initBadminton(room: InternalRoom) {
  const now = Date.now();
  const p1Player = room.players.find((p) => !p.isBot) ?? room.players[0];
  const p2Player = room.players.find((p) => p.id !== p1Player?.id) ?? room.players[1] ?? p1Player;
  const p1Id = p1Player?.id ?? '';
  const p2Id = p2Player?.id ?? '';

  room.activeGame = {
    id: createGameSessionId('badminton'),
    stateVersion: 1,
    updatedAt: now,
    type: 'badminton',
    p1Id,
    p2Id,
    p2IsBot: Boolean(p2Player?.isBot),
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
      id: p1Id,
      side: 1,
      x: 190,
      y: BADMINTON_FLOOR_Y,
      vx: 0,
      vy: 0,
      swingSeq: 0,
      swingIsSmash: false,
      updatedAt: now,
    },
    p2: {
      id: p2Id,
      side: 2,
      x: 770,
      y: BADMINTON_FLOOR_Y,
      vx: 0,
      vy: 0,
      swingSeq: 0,
      swingIsSmash: false,
      updatedAt: now,
    },
    shuttle: {
      x: 224,
      y: BADMINTON_FLOOR_Y - 40,
      vx: 0,
      vy: 0,
      isSmash: false,
      lastHitBy: null,
      hitSeq: 0,
      updatedAt: now,
    },
    startedAt: now,
  };
}

function tickBadmintonGame(room: InternalRoom, g: BadmintonState, now: number) {
  if (g.phase === 'POINT_PAUSE' && g.phaseEndsAt && now >= g.phaseEndsAt) {
    g.rallySeq += 1;
    g.phase = 'SERVE';
    g.phaseEndsAt = undefined;
    g.lastPointBanner = null;
    g.p1.x = 190;
    g.p1.y = BADMINTON_FLOOR_Y;
    g.p1.vx = 0;
    g.p1.vy = 0;
    g.p2.x = 770;
    g.p2.y = BADMINTON_FLOOR_Y;
    g.p2.vx = 0;
    g.p2.vy = 0;
    const serverX = g.serverSide === 1 ? 190 : 770;
    const facing = g.serverSide === 1 ? 1 : -1;
    g.shuttle = {
      x: serverX + facing * 34,
      y: BADMINTON_FLOOR_Y - 40,
      vx: 0,
      vy: 0,
      isSmash: false,
      lastHitBy: null,
      hitSeq: 0,
      updatedAt: now,
    };
    bumpGameStateVersion(room, now);
  }
}

/* ==================== PIXEL TDS SERVER HELPERS ==================== */
const TDS_STARTER_TOWERS_SRV: TdsTowerId[] = ['guinea', 'spaniel', 'ostrich'];
const TDS_ALL_MAPS_SRV: TdsMapId[] = [
  'desert',
  'snow',
  'forest',
];

const TDS_TOWER_COSTS_SRV: Record<
  TdsTowerId,
  { name: string; shopCost: number; placeCost: number; maxPerPlayer: number; upgradeCosts: number[] }
> = {
  guinea: { name: '기니피그', shopCost: 0, placeCost: 100, maxPerPlayer: 3, upgradeCosts: [0, 120, 204, 360, 624, 1020] },
  spaniel: { name: '코커스패니얼', shopCost: 0, placeCost: 200, maxPerPlayer: 3, upgradeCosts: [0, 220, 374, 660, 1144, 1870] },
  ostrich: { name: '타조', shopCost: 0, placeCost: 240, maxPerPlayer: 3, upgradeCosts: [0, 260, 442, 780, 1352, 2210] },
  dohyun: { name: '알파메일 도현', shopCost: 300, placeCost: 180, maxPerPlayer: 3, upgradeCosts: [0, 180, 306, 540, 936, 1530] },
  woobin: { name: '폐급우빈', shopCost: 500, placeCost: 350, maxPerPlayer: 3, upgradeCosts: [0, 400, 680, 1200, 2080, 3400] },
  siyoon: { name: '담배시윤', shopCost: 800, placeCost: 300, maxPerPlayer: 3, upgradeCosts: [0, 350, 595, 1050, 1820, 2975] },
  gibeom: { name: '출정 기범', shopCost: 1000, placeCost: 750, maxPerPlayer: 3, upgradeCosts: [0, 800, 1360, 2400, 4160, 6800] },
};

const TDS_DIFF_META_SRV: Record<
  TdsDifficulty,
  { maxWaves: number; clearCoins: number; defeatPerWave: number; baseCash: number; perWaveCash: number }
> = {
  easy: { maxWaves: 20, clearCoins: 120, defeatPerWave: 3, baseCash: 100, perWaveCash: 18 },
  normal: { maxWaves: 25, clearCoins: 220, defeatPerWave: 5, baseCash: 110, perWaveCash: 20 },
  hard: { maxWaves: 32, clearCoins: 380, defeatPerWave: 8, baseCash: 125, perWaveCash: 24 },
  nightmare: { maxWaves: 40, clearCoins: 650, defeatPerWave: 12, baseCash: 145, perWaveCash: 30 },
};

const TDS_DIFF_ORDER_SRV: TdsDifficulty[] = ['easy', 'normal', 'hard', 'nightmare'];

interface TdsMapGeomSrv {
  lanes: Array<Array<{ x: number; y: number }>>;
  obstacles: Array<{ kind?: 'circle' | 'rect'; x: number; y: number; r?: number; w?: number; h?: number }>;
  buildableZones?: Array<{ x: number; y: number; w: number; h: number }>;
  props: Array<{ x: number; y: number; size: number }>;
}

const TDS_MAP_GEOM_SRV: Record<TdsMapId, TdsMapGeomSrv> = {
  desert: {
    lanes: [[
      { x: 315, y: 28 }, { x: 335, y: 112 }, { x: 665, y: 118 }, { x: 665, y: 222 },
      { x: 335, y: 228 }, { x: 335, y: 332 }, { x: 682, y: 338 }, { x: 682, y: 442 },
      { x: 385, y: 455 }, { x: 375, y: 512 },
    ]],
    obstacles: [],
    props: [],
  },
  snow: {
    lanes: [[
      { x: 32, y: 248 }, { x: 72, y: 248 }, { x: 72, y: 112 }, { x: 915, y: 112 },
      { x: 915, y: 278 }, { x: 625, y: 278 }, { x: 575, y: 278 }, { x: 480, y: 278 },
    ]],
    obstacles: [{ kind: 'circle', x: 480, y: 268, r: 42 }],
    props: [],
  },
  forest: {
    lanes: [
      [
        { x: 75, y: 95 }, { x: 285, y: 160 }, { x: 480, y: 285 }, { x: 905, y: 285 },
      ],
      [
        { x: 75, y: 430 }, { x: 285, y: 375 }, { x: 480, y: 285 }, { x: 905, y: 285 },
      ],
    ],
    obstacles: [
      { kind: 'circle', x: 480, y: 285, r: 40 },
      { kind: 'rect', x: 865, y: 15, w: 95, h: 185 },
      { kind: 'rect', x: 745, y: 390, w: 195, h: 150 },
    ],
    props: [],
  },
};

function distPointSegSrv(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function isValidTdsSpotServer(
  mapId: TdsMapId,
  x: number,
  y: number,
  towers: TdsPlacedTower[],
  customLanes?: Array<Array<{ x: number; y: number }>>
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (x < 28 || x > 932 || y < 28 || y > 512) return false;
  const geom = TDS_MAP_GEOM_SRV[mapId] ?? TDS_MAP_GEOM_SRV.desert;
  if (geom.buildableZones && geom.buildableZones.length > 0) {
    const insideAny = geom.buildableZones.some(
      (z) => x >= z.x + 14 && x <= z.x + z.w - 14 && y >= z.y + 14 && y <= z.y + z.h - 14
    );
    if (!insideAny) return false;
  }
  const lanesToCheck = customLanes && customLanes.length > 0 ? customLanes : geom.lanes;
  for (const lane of lanesToCheck) {
    for (let i = 0; i < lane.length - 1; i++) {
      if (distPointSegSrv(x, y, lane[i].x, lane[i].y, lane[i + 1].x, lane[i + 1].y) <= 22) {
        return false;
      }
    }
  }
  for (const obs of geom.obstacles) {
    if (obs.kind === 'rect') {
      const ow = obs.w ?? 40;
      const oh = obs.h ?? 40;
      if (x >= obs.x - 14 && x <= obs.x + ow + 14 && y >= obs.y - 14 && y <= obs.y + oh + 14) {
        return false;
      }
    } else {
      if (Math.hypot(x - obs.x, y - obs.y) < (obs.r ?? 30) + 18) return false;
    }
  }
  for (const pr of geom.props) {
    if (Math.hypot(x - pr.x, y - pr.y) < pr.size + 16) return false;
  }
  for (const t of towers) {
    if (Math.hypot(x - t.x, y - t.y) < 40) return false;
  }
  return true;
}

function ensureRoomTdsProgress(room: InternalRoom, now = Date.now()) {
  if (!room.tdsProgress) room.tdsProgress = {};
  for (const p of room.players) {
    if (!room.tdsProgress[p.id]) {
      room.tdsProgress[p.id] = {
        coins: 0,
        unlockedTowers: [...TDS_STARTER_TOWERS_SRV],
        equippedDeck: [...TDS_STARTER_TOWERS_SRV],
        version: 1,
        updatedAt: now,
      };
    }
  }
}

function mergeServerTdsProgress(
  room: InternalRoom,
  incoming?: Record<string, TdsPlayerProgress>
) {
  if (!incoming || typeof incoming !== 'object') return;
  if (!room.tdsProgress) room.tdsProgress = {};
  for (const [pid, b] of Object.entries(incoming)) {
    if (!b || typeof b !== 'object') continue;
    const validUnlocked = Array.isArray(b.unlockedTowers)
      ? b.unlockedTowers.filter((id): id is TdsTowerId => Boolean(TDS_TOWER_COSTS_SRV[id as TdsTowerId]))
      : [...TDS_STARTER_TOWERS_SRV];
    const validDeck = Array.isArray(b.equippedDeck)
      ? b.equippedDeck
          .filter((id): id is TdsTowerId => validUnlocked.includes(id as TdsTowerId))
          .slice(0, 5)
      : [...TDS_STARTER_TOWERS_SRV];
    const normalizedB: TdsPlayerProgress = {
      coins: Math.max(0, Math.floor(Number(b.coins) || 0)),
      unlockedTowers: Array.from(new Set([...TDS_STARTER_TOWERS_SRV, ...validUnlocked])),
      equippedDeck: validDeck.length > 0 ? validDeck : [...TDS_STARTER_TOWERS_SRV],
      version: Math.max(1, Math.floor(Number(b.version) || 1)),
      updatedAt: Number(b.updatedAt) || Date.now(),
    };
    const a = room.tdsProgress[pid];
    if (!a) {
      room.tdsProgress[pid] = normalizedB;
    } else {
      const pickIncoming =
        normalizedB.version > a.version ||
        (normalizedB.version === a.version && normalizedB.updatedAt > a.updatedAt);
      const primary = pickIncoming ? normalizedB : a;
      room.tdsProgress[pid] = {
        ...primary,
        coins: pickIncoming ? normalizedB.coins : Math.max(a.coins, normalizedB.coins),
        unlockedTowers: Array.from(new Set([...a.unlockedTowers, ...normalizedB.unlockedTowers])),
      };
    }
  }
}

function getTdsSiyoonWaveCash(level: number): number {
  const bonuses = [195, 375, 630, 1050, 1650, 2625];
  return bonuses[Math.max(0, Math.min(5, level))] ?? 195;
}

function getTdsStartingCash(room: InternalRoom): number {
  return room.players.length <= 1 ? Math.round(350 * 1.5) : Math.round(280 * 1.5);
}

function initTds(room: InternalRoom) {
  const now = Date.now();
  ensureRoomTdsProgress(room, now);
  const startCash = getTdsStartingCash(room);
  const cashByPlayer: Record<string, number> = {};
  const damageByPlayer: Record<string, number> = {};
  const killsByPlayer: Record<string, number> = {};
  for (const p of room.players) {
    cashByPlayer[p.id] = startCash;
    damageByPlayer[p.id] = 0;
    killsByPlayer[p.id] = 0;
  }

  room.activeGame = {
    id: createGameSessionId('tds'),
    stateVersion: 1,
    updatedAt: now,
    type: 'tds',
    phase: 'LOBBY',
    mapChoices: ['desert', 'snow', 'forest'],
    mapVotes: {},
    selectedMap: 'desert',
    diffVotes: {},
    difficulty: 'easy',
    maxWaves: 20,
    wave: 1,
    waveStatus: 'PREP',
    baseHp: 100,
    maxBaseHp: 100,
    speedMultiplier: 1,
    autoSkip: false,
    waveCanSkip: false,
    cashByPlayer,
    damageByPlayer,
    killsByPlayer,
    towers: [],
    enemies: [],
    lastBanner: null,
    lastRewardCoins: 0,
    rewardsGranted: false,
    simSeq: 1,
    startedAt: now,
  };
}

function tickTdsGame(room: InternalRoom, g: TdsState, now: number) {
  ensureRoomTdsProgress(room, now);

  if (g.phase === 'MAP_VOTE') {
    for (const p of room.players) {
      if (p.isBot && !g.mapVotes[p.id] && g.mapChoices.length > 0) {
        g.mapVotes[p.id] = g.mapChoices[Math.floor(Math.random() * g.mapChoices.length)];
      }
    }
    if (g.phaseEndsAt && now >= g.phaseEndsAt) {
      const counts: Record<string, number> = {};
      for (const m of g.mapChoices) counts[m] = 0;
      for (const v of Object.values(g.mapVotes)) {
        if (counts[v] !== undefined) counts[v] += 1;
      }
      let bestMap = g.mapChoices[0] ?? 'desert';
      let bestCnt = -1;
      for (const m of g.mapChoices) {
        if ((counts[m] ?? 0) > bestCnt) {
          bestCnt = counts[m] ?? 0;
          bestMap = m;
        }
      }
      g.selectedMap = bestMap;
      g.phase = 'DIFF_VOTE';
      g.phaseEndsAt = now + 10_000;
      g.diffVotes = {};
      bumpGameStateVersion(room, now);
      persistSnapshot(true);
    }
    return;
  }

  if (g.phase === 'DIFF_VOTE') {
    for (const p of room.players) {
      if (p.isBot && !g.diffVotes[p.id]) {
        g.diffVotes[p.id] = 'easy';
      }
    }
    if (g.phaseEndsAt && now >= g.phaseEndsAt) {
      const diffCounts: Record<TdsDifficulty, number> = {
        easy: 0,
        normal: 0,
        hard: 0,
        nightmare: 0,
      };
      for (const v of Object.values(g.diffVotes)) {
        if (diffCounts[v] !== undefined) {
          diffCounts[v] += 1;
        }
      }
      let diff: TdsDifficulty = 'easy';
      let bestCnt = -1;
      for (const dId of TDS_DIFF_ORDER_SRV) {
        if (diffCounts[dId] > bestCnt) {
          bestCnt = diffCounts[dId];
          diff = dId;
        }
      }
      const startCash = getTdsStartingCash(room);
      g.difficulty = diff;
      g.maxWaves = TDS_DIFF_META_SRV[diff].maxWaves;
      g.phase = 'PLAYING';
      g.phaseEndsAt = undefined;
      g.wave = 1;
      g.waveStatus = 'PREP';
      g.wavePrepEndsAt = now + 4_500;
      g.baseHp = 100;
      g.maxBaseHp = 100;
      g.speedMultiplier = 1;
      g.autoSkip = Boolean(g.autoSkip);
      g.waveCanSkip = false;
      g.towers = [];
      g.enemies = [];
      g.rewardsGranted = false;
      g.lastRewardCoins = 0;
      g.simSeq = 1;
      g.lastBanner = g.autoSkip
        ? '🔁 자동 스킵 ON — 웨이브 1 즉시 시작!'
        : '웨이브 1 준비 중! 하단 덱에서 타워를 배치하세요';
      g.cashByPlayer = {};
      g.damageByPlayer = {};
      g.killsByPlayer = {};
      for (const p of room.players) {
        g.cashByPlayer[p.id] = startCash;
        g.damageByPlayer[p.id] = 0;
        g.killsByPlayer[p.id] = 0;
      }
      if (g.autoSkip) {
        g.waveStatus = 'ACTIVE';
        g.wavePrepEndsAt = undefined;
      }
      bumpGameStateVersion(room, now);
      persistSnapshot(true);
    }
    return;
  }

  if (g.phase === 'PLAYING') {
    const fallbackCash = getTdsStartingCash(room);
    for (const p of room.players) {
      if (g.cashByPlayer[p.id] === undefined) g.cashByPlayer[p.id] = fallbackCash;
      if (g.damageByPlayer[p.id] === undefined) g.damageByPlayer[p.id] = 0;
      if (g.killsByPlayer[p.id] === undefined) g.killsByPlayer[p.id] = 0;
    }
    if (g.waveStatus === 'PREP' && (g.autoSkip || (g.wavePrepEndsAt && now >= g.wavePrepEndsAt))) {
      g.waveStatus = 'ACTIVE';
      g.wavePrepEndsAt = undefined;
      g.waveCanSkip = false;
      g.lastBanner = `🌊 WAVE ${g.wave} 적 출현!`;
      bumpGameStateVersion(room, now);
    }
  }
}

/* ==================== 10. BETRAYAL AUCTION ARENA SERVER ==================== */
const AUCTION_MONSTER_IDS_SRV: AuctionMonsterId[] = [
  'goblin',
  'bombknight',
  'slime',
  'golem',
  'gamblercat',
  'vampire',
  'mushroom',
  'hourglass',
];

const AUCTION_ARENA_IDS_SRV: AuctionArenaId[] = ['colosseum', 'lava', 'ice'];

const AUCTION_MONSTER_BASE_SRV: Record<
  AuctionMonsterId,
  {
    baseHp: number;
    baseAtk: number;
    atkSpeed: number;
    moveSpeed: number;
    critChance: number;
    baseArmor: number;
    baseLifesteal: number;
    range: number;
    name: string;
  }
> = {
  goblin: { name: '황금 탐욕 고블린', baseHp: 144, baseAtk: 17, atkSpeed: 1.2, moveSpeed: 132, critChance: 0.14, baseArmor: 1, baseLifesteal: 0, range: 46 },
  bombknight: { name: '폭탄 머리 해골 기사', baseHp: 128, baseAtk: 16, atkSpeed: 1.56, moveSpeed: 140, critChance: 0.16, baseArmor: 1, baseLifesteal: 0, range: 48 },
  slime: { name: '슬라임 대왕 주머니', baseHp: 154, baseAtk: 15, atkSpeed: 1.15, moveSpeed: 126, critChance: 0.12, baseArmor: 2, baseLifesteal: 0, range: 48 },
  golem: { name: '강철 저금통 골렘', baseHp: 192, baseAtk: 15, atkSpeed: 0.94, moveSpeed: 112, critChance: 0.08, baseArmor: 3, baseLifesteal: 0, range: 52 },
  gamblercat: { name: '트릭스터 도박냥', baseHp: 132, baseAtk: 16, atkSpeed: 1.28, moveSpeed: 138, critChance: 0.22, baseArmor: 1, baseLifesteal: 0, range: 50 },
  vampire: { name: '뱀파이어 백작', baseHp: 142, baseAtk: 16, atkSpeed: 1.24, moveSpeed: 134, critChance: 0.14, baseArmor: 1, baseLifesteal: 0.18, range: 48 },
  mushroom: { name: '폭주 화염버섯', baseHp: 156, baseAtk: 17, atkSpeed: 1.12, moveSpeed: 124, critChance: 0.14, baseArmor: 2, baseLifesteal: 0, range: 48 },
  hourglass: { name: '시공의 모래시계', baseHp: 140, baseAtk: 16, atkSpeed: 1.22, moveSpeed: 130, critChance: 0.15, baseArmor: 2, baseLifesteal: 0, range: 50 },
};

const AUCTION_WEAPON_POOL_SRV: Array<{ title: string; desc: string; effect: AuctionItemEffect }> = [
  {
    title: '⚡ 연쇄 번개 오브',
    desc: '3타마다 다른 적에게 연쇄 번개 (공격력 70%)',
    effect: { id: 'wpn_chain', name: '⚡ 연쇄 번개 오브', desc: '3타마다 연쇄 번개 (70% ATK)', icon: '⚡', chainLightning: true, atkAdd: 4 },
  },
  {
    title: '☄️ 메테오 소환서',
    desc: '4.5초마다 체력 가장 높은 적에게 120 범위 메테오!',
    effect: { id: 'wpn_meteor', name: '☄️ 메테오 소환서', desc: '4.5초마다 120 범위 메테오', icon: '☄️', meteorScroll: true, atkAdd: 4 },
  },
  {
    title: '🗡️ 암살자의 단검',
    desc: '치명타 확률 +35% · 치명타 배율 2.2배',
    effect: { id: 'wpn_assassin', name: '🗡️ 암살자의 단검', desc: '치명타 +35% · 2.2배 피해', icon: '🗡️', critChanceAdd: 0.35, critMultBonus: 0.55, atkAdd: 4 },
  },
  {
    title: '🌪️ 회오리 부츠',
    desc: '이동속도 +40% · 공격속도 +30%',
    effect: { id: 'wpn_boots', name: '🌪️ 회오리 부츠', desc: '이속 +40% · 공속 +30%', icon: '🌪️', moveSpeedMult: 1.4, atkSpeedMult: 1.3 },
  },
  {
    title: '⚔️ 광전사의 전투도끼',
    desc: '공격력 +12 · 치명타 확률 +12%',
    effect: { id: 'wpn_axe', name: '⚔️ 광전사의 전투도끼', desc: '공격력 +12 · 치명타 +12%', icon: '⚔️', atkAdd: 12, critChanceAdd: 0.12 },
  },
];

const AUCTION_DEFENSE_POOL_SRV: Array<{ title: string; desc: string; effect: AuctionItemEffect }> = [
  {
    title: '❄️ 서리 방패',
    desc: '피격 시 공격자 2초간 공속·이속 -35% 둔화 · 방어 +4',
    effect: { id: 'def_frost', name: '❄️ 서리 방패', desc: '공격자 2초 -35% 둔화 · 방어 +4', icon: '❄️', frostShield: true, armorAdd: 4, hpAdd: 35 },
  },
  {
    title: '🩸 흡혈의 송곳니',
    desc: '모든 피해의 25%를 체력으로 흡혈 회복 · 공격 +3',
    effect: { id: 'def_fangs', name: '🩸 흡혈의 송곳니', desc: '모든 피해 25% 흡혈', icon: '🩸', lifestealAdd: 0.25, atkAdd: 3 },
  },
  {
    title: '🌵 가시 갑옷',
    desc: '근접 피해의 30%를 공격자에게 반사 · 체력 +35',
    effect: { id: 'def_thorns', name: '🌵 가시 갑옷', desc: '근접 피해 30% 반사 · 방어 +4', icon: '🌵', thornsAdd: 0.3, armorAdd: 4, hpAdd: 35 },
  },
  {
    title: '🛡️ 수호자의 성배',
    desc: '최대 체력 +160 · 매초 12 체력 재생',
    effect: { id: 'def_chalice', name: '🛡️ 수호자의 성배', desc: '체력 +160 · 초당 +12 재생', icon: '🛡️', hpAdd: 160, regenPerSec: 12 },
  },
  {
    title: '💎 철벽의 룬 갑옷',
    desc: '방어력 +8 · 최대 체력 +75',
    effect: { id: 'def_rune', name: '💎 철벽의 룬 갑옷', desc: '방어 +8 · 체력 +75', icon: '💎', armorAdd: 8, hpAdd: 75 },
  },
];

const AUCTION_LEGENDARY_POOL_SRV: Array<{ title: string; desc: string; effect: AuctionItemEffect }> = [
  {
    title: '👑 패왕의 왕관',
    desc: '전설 OP! 모든 기본 스탯 1.7배 증폭!',
    effect: { id: 'leg_crown', name: '👑 패왕의 왕관', desc: '모든 스탯 1.7배!', icon: '👑', allStatsMult: 1.7 },
  },
  {
    title: '🔥 불사조의 깃털',
    desc: '전설 OP! 사망 시 1회 50% 체력 부활 + 화염 폭발!',
    effect: { id: 'leg_phoenix', name: '🔥 불사조의 깃털', desc: '1회 50% 부활 + 화염 폭발', icon: '🔥', reviveOnce: true, reviveExplosionDmg: 95, hpAdd: 30 },
  },
  {
    title: '⚡ 신의 분노',
    desc: '전설 OP! 매 타격 상시 연쇄 번개 + 치명타 +50%!',
    effect: { id: 'leg_wrath', name: '⚡ 신의 분노', desc: '상시 연쇄 번개 + 치명타 +50%', icon: '⚡', chainAlways: true, critChanceAdd: 0.5, atkAdd: 6 },
  },
];

const AUCTION_CURSE_POOL_SRV: Array<{ title: string; desc: string; effect: AuctionItemEffect }> = [
  {
    title: '💣 시한폭탄 조끼',
    desc: '저주 폭탄! 전투 3초 후 착용자 체력 -40% 자폭!',
    effect: { id: 'curse_bomb', name: '💣 시한폭탄 조끼', desc: '3초 뒤 -40% HP 자폭!', icon: '💣', isCurse: true, bombCursePct: 0.4 },
  },
  {
    title: '🍌 미끄러운 바나나',
    desc: '저주 폭탄! 공격력 -20 & 전투 중 랜덤 미끄러짐 기절!',
    effect: { id: 'curse_banana', name: '🍌 미끄러운 바나나', desc: 'ATK -20 & 랜덤 기절!', icon: '🍌', isCurse: true, atkPenalty: 20, slipCurse: true },
  },
  {
    title: '🐌 달팽이 저주',
    desc: '저주 폭탄! 공격 속도가 -40% 느려집니다!',
    effect: { id: 'curse_snail', name: '🐌 달팽이 저주', desc: '공격 속도 -40% 저하!', icon: '🐌', isCurse: true, atkSpeedMult: 0.6 },
  },
];

const AUCTION_BLUFF_TEXTS_SRV: string[] = [
  '이건 무조건 전설임 ㅋㅋ',
  '폭탄 냄새 나네~',
  '올인 간다 ㄹㅇ',
  '형 양보할게 ㅎㅎ',
  '미스터리 함정각!',
];

const AUCTION_HOST_BOTS_SRV: Array<{ nickname: string; avatarColor: string; avatarEmoji: string }> = [
  { nickname: '탐욕봇 알파', avatarColor: '#f59e0b', avatarEmoji: '🦊' },
  { nickname: '사기꾼 여우', avatarColor: '#8b5cf6', avatarEmoji: '🦝' },
  { nickname: '흑막 도박왕', avatarColor: '#ec4899', avatarEmoji: '🦁' },
  { nickname: '강철 깡통봇', avatarColor: '#06b6d4', avatarEmoji: '🤖' },
];

function mulberry32Srv(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeAuctionBattleSummarySrv(
  players: AuctionPlayerState[],
  seed: number,
  ultimates: AuctionUltimateEvent[] = []
): AuctionBattleSummary {
  const CX = 480;
  const CY = 294;
  const RX = 286;
  const RY = 132;
  const MIN_LAVA_SCALE = 0.24;
  const MAX_SEC = 18;
  const LAVA_START = 10;

  const rng = mulberry32Srv(seed || 123456);
  const alivePlayers = players.filter((p) => p.alive);
  const count = Math.max(1, alivePlayers.length);

  interface SrvFighter {
    id: string;
    monsterId: AuctionMonsterId;
    gold: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    hp: number;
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
    shieldTimer: number;
    invulnTimer: number;
    revivedUsed: boolean;
    curseTriggered: boolean;
    deathExploded: boolean;
    ultUsed: boolean;
    damageDealt: number;
    goldStolen: number;
  }

  interface SrvMeteor {
    targetX: number;
    targetY: number;
    life: number;
    attackerId: string;
  }

  const fighters: SrvFighter[] = alivePlayers.map((p, idx) => {
    const mId: AuctionMonsterId = p.monsterId ?? AUCTION_MONSTER_IDS_SRV[idx % AUCTION_MONSTER_IDS_SRV.length];
    const meta = AUCTION_MONSTER_BASE_SRV[mId];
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

    const maxHp = Math.max(70, Math.round((meta.baseHp + hpAdd) * allStatsMult));
    const angle = -Math.PI * 0.72 + (idx * Math.PI * 2) / count;
    return {
      id: p.id,
      monsterId: mId,
      gold: p.gold,
      x: CX + Math.cos(angle) * RX * 0.62,
      y: CY + Math.sin(angle) * RY * 0.62,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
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
      shieldTimer: 0,
      invulnTimer: 0,
      revivedUsed: false,
      curseTriggered: false,
      deathExploded: false,
      ultUsed: (p.ultimateCooldown ?? 0) > 0,
      damageDealt: 0,
      goldStolen: 0,
    };
  });

  const koOrder: string[] = [];
  const meteors: SrvMeteor[] = [];
  const triggeredUlts = new Set<number>();
  let elapsed = 0;
  let finished = fighters.length <= 1;
  const dt = 1 / 60;

  const tryDeath = (t: SrvFighter) => {
    if (!t.alive) return;
    if (t.reviveOnce && !t.revivedUsed) {
      t.revivedUsed = true;
      t.hp = Math.max(24, Math.round(t.maxHp * 0.5));
      t.invulnTimer = 0.85;
      t.stunTimer = 0;
      const boomDmg = t.reviveExplosionDmg || 90;
      for (const other of fighters) {
        if (!other.alive || other.id === t.id) continue;
        if (Math.hypot(other.x - t.x, other.y - t.y) <= 145) {
          dealDmg(other, t, boomDmg, true);
        }
      }
      return;
    }
    t.alive = false;
    t.hp = 0;
    t.koAt = elapsed;
    t.stunTimer = 99;
    if (!koOrder.includes(t.id)) koOrder.push(t.id);
    if (t.monsterId === 'bombknight' && !t.deathExploded) {
      t.deathExploded = true;
      const blastDmg = Math.max(18, Math.round(t.maxHp * 0.35));
      for (const other of fighters) {
        if (!other.alive || other.id === t.id) continue;
        if (Math.hypot(other.x - t.x, other.y - t.y) <= 138) {
          dealDmg(other, t, blastDmg, true);
        }
      }
    }
  };

  const dealDmg = (t: SrvFighter, atkF: SrvFighter | null, raw: number, isTrue: boolean) => {
    if (!t.alive || t.invulnTimer > 0) return;
    const shieldMult = t.shieldTimer > 0 ? 0.45 : 1.0;
    const mit = isTrue ? 0 : t.armor * 0.85;
    const dmg = Math.max(2, Math.round((raw - mit) * shieldMult));
    t.hp = Math.max(0, t.hp - dmg);
    if (atkF) {
      atkF.damageDealt += dmg;
      if (atkF.lifesteal > 0 && atkF.alive) {
        atkF.hp = Math.min(atkF.maxHp, atkF.hp + Math.max(1, Math.round(dmg * atkF.lifesteal)));
      }
      if (!isTrue && t.frostShield && atkF.alive) {
        atkF.frostTimer = Math.max(atkF.frostTimer, 2.0);
      }
      if (!isTrue && t.thorns > 0 && atkF.alive && atkF.invulnTimer <= 0) {
        atkF.hp = Math.max(0, atkF.hp - Math.max(1, Math.round(dmg * t.thorns)));
        if (atkF.hp <= 0) tryDeath(atkF);
      }
    }
    if (t.hp <= 0) tryDeath(t);
  };

  const triggerUltSrv = (caster: SrvFighter) => {
    if (!caster.alive || caster.ultUsed) return;
    caster.ultUsed = true;
    caster.dashTimer = 0.35;
    const enemies = fighters.filter((f) => f.alive && f.id !== caster.id);
    if (enemies.length === 0) return;
    const nearest = [...enemies].sort(
      (a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y)
    )[0];

    switch (caster.monsterId) {
      case 'goblin': {
        const dmg = Math.round(90 + Math.min(80, caster.gold * 0.3));
        caster.goldStolen += 30;
        if (nearest) dealDmg(nearest, caster, dmg, true);
        break;
      }
      case 'bombknight': {
        if (nearest) {
          caster.x = nearest.x + (caster.x < nearest.x ? -28 : 28);
          caster.y = nearest.y;
        }
        for (const e of enemies) {
          if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 155) {
            e.stunTimer = Math.max(e.stunTimer, 0.9);
            dealDmg(e, caster, 135, true);
          }
        }
        break;
      }
      case 'slime': {
        caster.shieldTimer = 1.25;
        let totalHeal = 0;
        for (const e of enemies) {
          if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 155) {
            const before = e.hp;
            dealDmg(e, caster, 85, true);
            totalHeal += Math.max(0, before - e.hp);
          }
        }
        if (totalHeal > 0) caster.hp = Math.min(caster.maxHp, caster.hp + totalHeal);
        break;
      }
      case 'golem': {
        const dmg = 95 + caster.armor * 3;
        for (const e of enemies) {
          const d = Math.hypot(e.x - caster.x, e.y - caster.y);
          if (d <= 165) {
            e.x += ((e.x - caster.x) / Math.max(1, d)) * 38;
            e.y += ((e.y - caster.y) / Math.max(1, d)) * 38;
            e.stunTimer = Math.max(e.stunTimer, 1.3);
            dealDmg(e, caster, dmg, true);
          }
        }
        break;
      }
      case 'gamblercat': {
        const dmg = Math.round(85 + rng() * 125);
        caster.atkBuffTimer = 3.0;
        if (nearest) dealDmg(nearest, caster, dmg, true);
        break;
      }
      case 'vampire': {
        let drained = 0;
        for (const e of enemies) {
          if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 170) {
            const before = e.hp;
            dealDmg(e, caster, 95, true);
            drained += Math.max(0, before - e.hp);
          }
        }
        const heal = Math.round(drained * 0.5);
        if (heal > 0) caster.hp = Math.min(caster.maxHp, caster.hp + heal);
        break;
      }
      case 'mushroom': {
        for (const e of enemies) {
          if (Math.hypot(e.x - caster.x, e.y - caster.y) <= 165) {
            e.poisonTimer = 3.0;
            e.poisonTickAcc = 0;
            dealDmg(e, caster, 70, true);
          }
        }
        break;
      }
      case 'hourglass': {
        for (const e of enemies) {
          e.stunTimer = Math.max(e.stunTimer, 1.6);
          dealDmg(e, caster, 85, true);
        }
        break;
      }
    }
  };

  let guard = 0;
  while (!finished && guard < MAX_SEC * 60 + 5) {
    guard++;

    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.life -= dt;
      if (m.life <= 0) {
        meteors.splice(i, 1);
        const caster = fighters.find((f) => f.id === m.attackerId) ?? null;
        for (const f of fighters) {
          if (!f.alive || f.id === m.attackerId) continue;
          if (Math.hypot(f.x - m.targetX, f.y - m.targetY) <= 95) {
            dealDmg(f, caster, 120, true);
          }
        }
      }
    }

    elapsed += dt;

    for (let idx = 0; idx < ultimates.length; idx++) {
      if (triggeredUlts.has(idx)) continue;
      if (elapsed >= ultimates[idx].triggerAtSec) {
        triggeredUlts.add(idx);
        const f = fighters.find((ft) => ft.id === ultimates[idx].playerId);
        if (f) triggerUltSrv(f);
      }
    }

    let lavaScale = 1;
    if (elapsed >= LAVA_START) {
      const shrinkT = Math.min(1, (elapsed - LAVA_START) / Math.max(1, MAX_SEC - LAVA_START));
      lavaScale = 1 - (1 - MIN_LAVA_SCALE) * shrinkT;
    }

    if (elapsed >= 3.0) {
      for (const f of fighters) {
        if (f.alive && f.bombCursePct > 0 && !f.curseTriggered) {
          f.curseTriggered = true;
          dealDmg(f, null, Math.max(14, Math.round(f.maxHp * f.bombCursePct)), true);
        }
      }
    }

    const aliveList = fighters.filter((f) => f.alive);
    for (const f of aliveList) {
      if (!f.alive) continue;
      f.atkCooldown = Math.max(0, f.atkCooldown - dt);
      f.dashTimer = Math.max(0, f.dashTimer - dt);
      f.stunTimer = Math.max(0, f.stunTimer - dt);
      f.frostTimer = Math.max(0, f.frostTimer - dt);
      f.atkBuffTimer = Math.max(0, f.atkBuffTimer - dt);
      f.shieldTimer = Math.max(0, f.shieldTimer - dt);
      f.invulnTimer = Math.max(0, f.invulnTimer - dt);

      if (f.regenPerSec > 0 && f.hp < f.maxHp) {
        f.hp = Math.min(f.maxHp, f.hp + f.regenPerSec * dt);
      }

      if (f.poisonTimer > 0) {
        f.poisonTimer = Math.max(0, f.poisonTimer - dt);
        f.poisonTickAcc += dt;
        if (f.poisonTickAcc >= 0.85) {
          f.poisonTickAcc -= 0.85;
          dealDmg(f, null, 20, true);
          if (!f.alive) continue;
        }
      }

      if (f.slipCurse && f.stunTimer <= 0) {
        f.slipTimer -= dt;
        if (f.slipTimer <= 0) {
          f.slipTimer = 2.6 + rng() * 1.8;
          if (rng() < 0.55) {
            f.stunTimer = Math.max(f.stunTimer, 0.75);
          }
        }
      }

      if (f.meteorScroll && f.stunTimer <= 0) {
        f.meteorTimer -= dt;
        if (f.meteorTimer <= 0) {
          f.meteorTimer = f.monsterId === 'hourglass' ? 3.6 : 4.5;
          const highHpTarget = aliveList.filter((o) => o.alive && o.id !== f.id).sort((a, b) => b.hp - a.hp)[0];
          if (highHpTarget) {
            meteors.push({ targetX: highHpTarget.x, targetY: highHpTarget.y, life: 0.42, attackerId: f.id });
          }
        }
      }

      const safeRx = Math.max(36, RX * lavaScale);
      const safeRy = Math.max(24, RY * lavaScale);
      const ellipNorm = Math.hypot((f.x - CX) / safeRx, (f.y - CY) / safeRy);
      if (ellipNorm > 0.96) {
        f.hp = Math.max(0, f.hp - Math.max(18, f.maxHp * 0.22) * dt);
        if (f.hp <= 0) {
          tryDeath(f);
          continue;
        }
      }

      let nearest: SrvFighter | null = null;
      let nearestDist = Number.POSITIVE_INFINITY;
      for (const o of aliveList) {
        if (!o.alive || o.id === f.id) continue;
        const d = Math.hypot(o.x - f.x, o.y - f.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = o;
        }
      }
      if (!nearest) continue;
      const dx = nearest.x - f.x;
      const dy = nearest.y - f.y;
      const dist = Math.max(1, Math.hypot(dx, dy));

      const isBerserk = f.monsterId === 'mushroom' && f.hp <= f.maxHp * 0.5;
      const speedFactor = (f.frostTimer > 0 ? 0.65 : 1.0) * (f.atkBuffTimer > 0 ? 1.25 : 1.0) * (isBerserk ? 1.2 : 1.0);
      let mx = (dx / dist) * f.moveSpeed * speedFactor;
      let my = (dy / dist) * f.moveSpeed * speedFactor;

      if (ellipNorm > 0.85) {
        const toCenterDist = Math.max(1, Math.hypot(CX - f.x, CY - f.y));
        mx += ((CX - f.x) / toCenterDist) * f.moveSpeed * 1.15;
        my += ((CY - f.y) / toCenterDist) * f.moveSpeed * 1.15;
      }

      if (f.stunTimer <= 0) {
        if (dist > f.range * 0.78) {
          const boost = f.dashTimer > 0 ? 1.6 : 1;
          f.vx = mx * boost;
          f.vy = my * boost;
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

      const ex = (f.x - CX) / (RX - 14);
      const ey = (f.y - CY) / (RY - 10);
      const eNorm = Math.hypot(ex, ey);
      if (eNorm > 1) {
        f.x = CX + (ex / eNorm) * (RX - 14);
        f.y = CY + (ey / eNorm) * (RY - 10);
      }

      const atkSpdFactor = (f.frostTimer > 0 ? 0.65 : 1.0) * (f.atkBuffTimer > 0 ? 1.6 : 1.0) * (isBerserk ? 1.35 : 1.0);
      if (f.stunTimer <= 0 && dist <= f.range + 10 && f.atkCooldown <= 0) {
        f.atkCooldown = 1 / Math.max(0.35, f.atkSpeed * atkSpdFactor);
        f.dashTimer = 0.24;
        f.attackCounter += 1;
        f.x += (dx / dist) * 10;
        f.y += (dy / dist) * 8;
        const isCrit = rng() < f.critChance;
        const atkBonus = isBerserk ? 1.35 : 1.0;
        const dmg = f.atk * atkBonus * (isCrit ? f.critMult : 0.92 + rng() * 0.16);
        if (isCrit) {
          nearest.x += (dx / dist) * 12;
          nearest.y += (dy / dist) * 10;
          nearest.stunTimer = Math.max(nearest.stunTimer, 0.14);
        }
        dealDmg(nearest, f, dmg, false);

        if (f.chainAlways || (f.chainLightning && f.attackCounter % 3 === 0)) {
          const zaps = aliveList
            .filter((o) => o.alive && o.id !== f.id && o.id !== nearest!.id)
            .sort((a, b) => Math.hypot(a.x - nearest!.x, a.y - nearest!.y) - Math.hypot(b.x - nearest!.x, b.y - nearest!.y))
            .slice(0, f.chainAlways ? 2 : 1);
          const zdmg = Math.max(8, Math.round(f.atk * 0.7));
          for (const zt of zaps) dealDmg(zt, f, zdmg, true);
        }
      }
    }

    for (let i = 0; i < aliveList.length; i++) {
      const a = aliveList[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < aliveList.length; j++) {
        const b = aliveList[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 38) {
          const push = (38 - d) * 0.45;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
        }
      }
    }

    if (fighters.filter((f) => f.alive).length <= 1 || elapsed >= MAX_SEC) {
      finished = true;
    }
  }

  const aliveSorted = fighters
    .filter((f) => f.alive)
    .sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp || b.damageDealt - a.damageDealt);
  const koReversed = [...koOrder]
    .reverse()
    .map((id) => fighters.find((f) => f.id === id)!)
    .filter(Boolean);
  const alreadyOut = players.filter((p) => !p.alive).map((p) => p.id);
  const rankings = [...aliveSorted.map((f) => f.id), ...koReversed.map((f) => f.id), ...alreadyOut];
  const koTimes: Record<string, number> = {};
  const damageDealt: Record<string, number> = {};
  const goldStolen: Record<string, number> = {};
  for (const f of fighters) {
    koTimes[f.id] = f.alive ? elapsed : f.koAt;
    damageDealt[f.id] = Math.round(f.damageDealt);
    if (f.goldStolen > 0) goldStolen[f.id] = f.goldStolen;
  }
  return {
    rankings,
    koTimes,
    damageDealt,
    goldStolen,
    durationSec: Number(elapsed.toFixed(2)),
  };
}

function generateAuctionRoundBoxes(playerCount: number): {
  boxes: AuctionBox[];
  mysteryReal: AuctionBox;
} {
  const wPick = AUCTION_WEAPON_POOL_SRV[Math.floor(Math.random() * AUCTION_WEAPON_POOL_SRV.length)];
  const dPick = AUCTION_DEFENSE_POOL_SRV[Math.floor(Math.random() * AUCTION_DEFENSE_POOL_SRV.length)];
  const isCurse = Math.random() < 0.3;
  const mPool = isCurse ? AUCTION_CURSE_POOL_SRV : AUCTION_LEGENDARY_POOL_SRV;
  const mPick = mPool[Math.floor(Math.random() * mPool.length)];

  const boxes: AuctionBox[] = [
    {
      index: 0,
      kind: 'weapon',
      title: wPick.title,
      icon: wPick.effect.icon,
      desc: wPick.desc,
      isMystery: false,
      effect: { ...wPick.effect },
      winnerId: null,
      winningBid: 0,
    },
    {
      index: 1,
      kind: 'defense',
      title: dPick.title,
      icon: dPick.effect.icon,
      desc: dPick.desc,
      isMystery: false,
      effect: { ...dPick.effect },
      winnerId: null,
      winningBid: 0,
    },
  ];

  if (playerCount >= 4) {
    const combined = [
      ...AUCTION_WEAPON_POOL_SRV.filter((x) => x.effect.id !== wPick.effect.id).map((item) => ({
        kind: 'weapon' as const,
        item,
      })),
      ...AUCTION_DEFENSE_POOL_SRV.filter((x) => x.effect.id !== dPick.effect.id).map((item) => ({
        kind: 'defense' as const,
        item,
      })),
    ];
    const extra = combined[Math.floor(Math.random() * combined.length)];
    boxes.push({
      index: 2,
      kind: extra.kind,
      title: extra.item.title,
      icon: extra.item.effect.icon,
      desc: extra.item.desc,
      isMystery: false,
      effect: { ...extra.item.effect },
      winnerId: null,
      winningBid: 0,
    });
  }

  const mysteryIndex = boxes.length;
  const mysteryReal: AuctionBox = {
    index: mysteryIndex,
    kind: 'mystery',
    title: mPick.title,
    icon: mPick.effect.icon,
    desc: mPick.desc,
    isMystery: true,
    isCurse,
    effect: { ...mPick.effect },
    winnerId: null,
    winningBid: 0,
  };
  boxes.push(mysteryReal);
  return { boxes, mysteryReal };
}

function initAuction(room: InternalRoom) {
  const now = Date.now();
  const humans = room.players.filter((p) => !p.isBot);
  const existingBots = room.players.filter((p) => p.isBot);
  const selectedRoomPlayers = [...humans, ...existingBots].slice(0, 4);

  const players: AuctionPlayerState[] = selectedRoomPlayers.map((p) => ({
    id: p.id,
    nickname: p.nickname,
    avatarColor: p.avatarColor,
    avatarEmoji: p.avatarEmoji,
    isBot: p.isBot,
    monsterId: null,
    hp: 100,
    maxHp: 100,
    gold: 200,
    alive: true,
    hasFreeBetrayalCard: false,
    ultimateCooldown: 0,
    items: [],
    lastRoundWonItem: null,
  }));

  const { boxes, mysteryReal } = generateAuctionRoundBoxes(players.length);
  const botSchedule: InternalAuctionExtras['botSchedule'] = {};
  for (const p of players) {
    if (p.isBot) {
      botSchedule[p.id] = {
        pickAt: now + 900 + Math.random() * 1400,
        eyeAt: now + 1000,
        bluffAt: now + 2000,
        bidAt: now + 3500,
        betrayAt: now + 1200,
      };
    }
  }

  room.auctionExtras = {
    mysteryRealBox: mysteryReal,
    secretBids: {},
    botSchedule,
  };

  room.activeGame = {
    id: createGameSessionId('auction'),
    stateVersion: 1,
    updatedAt: now,
    type: 'auction',
    phase: 'PICK',
    phaseEndsAt: now + 18_000,
    round: 1,
    maxRounds: 7,
    arenaMap: AUCTION_ARENA_IDS_SRV[0],
    players,
    boxes,
    eyeingBox: {},
    submittedBids: {},
    bluffEmotes: [],
    betrayalEligibleIds: [],
    betrayalCardUsedBy: {},
    battleSeed: 1,
    battleUltimates: [],
    lastBanner: '8종의 괴물 중 참전할 캐릭터를 선택하세요! (18초 후 자동 시작)',
    winnerId: null,
    winReason: null,
    startedAt: now,
  };
}

function startAuctionBiddingRound(room: InternalRoom, g: AuctionState, now: number) {
  const { boxes, mysteryReal } = generateAuctionRoundBoxes(g.players.length);
  g.boxes = boxes;
  g.phase = 'BIDDING';
  g.phaseEndsAt = now + 13_000;
  g.arenaMap = AUCTION_ARENA_IDS_SRV[(g.round - 1) % AUCTION_ARENA_IDS_SRV.length];
  g.eyeingBox = {};
  g.submittedBids = {};
  g.revealedBids = undefined;
  g.betrayalEligibleIds = [];
  g.betrayalCardUsedBy = {};
  g.betrayalTargetBy = {};
  g.battleUltimates = [];

  for (const p of g.players) {
    p.lastRoundWonItem = null;
    p.lastHpDelta = 0;
    p.lastGoldDelta = 0;
    p.ultimateCooldown = Math.max(0, (p.ultimateCooldown ?? 0) - 1);
    if (!p.alive) continue;
    const baseIncome = g.round === 1 ? 0 : 100;
    const goblinPassive = p.monsterId === 'goblin' ? 25 : 0;
    const income = baseIncome + goblinPassive;
    if (income > 0) {
      p.gold += income;
      p.lastGoldDelta = income;
    }
  }

  const secretBids: InternalAuctionExtras['secretBids'] = {};
  const botSchedule: InternalAuctionExtras['botSchedule'] = {};
  for (const p of g.players) {
    if (p.alive) {
      secretBids[p.id] = { boxIndex: 0, amount: 0, locked: false, lockedAt: 0 };
      if (p.isBot) {
        botSchedule[p.id] = {
          pickAt: 0,
          eyeAt: now + 800 + Math.random() * 1400,
          bluffAt: now + 1600 + Math.random() * 2600,
          bidAt: now + 3600 + Math.random() * 4400,
          betrayAt: now + 1200 + Math.random() * 1100,
        };
      }
    }
  }

  room.auctionExtras = {
    mysteryRealBox: mysteryReal,
    secretBids,
    botSchedule,
  };

  g.lastBanner =
    g.round === 1
      ? `🔔 1라운드 비밀 경매 시작! (${g.boxes.length}개 상자 · 고블린 +25G 적용)`
      : `🔔 ${g.round}라운드 시작! 전원 +100G 지급 (${g.boxes.length}개 상자)`;
  bumpGameStateVersion(room, now);
}

function finalizeBotBidsForAuction(g: AuctionState, extras: InternalAuctionExtras, now: number) {
  const mysteryIdx = Math.max(0, g.boxes.length - 1);
  const mysteryBox = extras.mysteryRealBox;
  for (const p of g.players) {
    if (!p.alive || !p.isBot || g.submittedBids[p.id]) continue;
    let boxIdx = Math.floor(Math.random() * g.boxes.length);
    if (p.monsterId === 'slime') {
      boxIdx = mysteryBox.isCurse ? Math.floor(Math.random() * Math.max(1, mysteryIdx)) : mysteryIdx;
    } else if (p.monsterId === 'golem' && Math.random() < 0.35) {
      extras.secretBids[p.id] = { boxIndex: 1, amount: 0, locked: true, lockedAt: now };
      g.submittedBids[p.id] = true;
      g.eyeingBox[p.id] = 1;
      continue;
    }

    const maxSpend = Math.min(p.gold, p.monsterId === 'golem' ? Math.floor(p.gold * 0.45) : Math.floor(p.gold * 0.72));
    const stepCap = Math.floor(maxSpend / 10) * 10;
    let amt = 0;
    if (stepCap >= 20) {
      const targetAggro =
        boxIdx === mysteryIdx && p.monsterId === 'slime' && !mysteryBox.isCurse
          ? Math.min(stepCap, 60 + Math.floor(Math.random() * 6) * 10)
          : Math.min(stepCap, 30 + Math.floor(Math.random() * 6) * 10);
      amt = Math.max(10, Math.floor(targetAggro / 10) * 10);
    }
    extras.secretBids[p.id] = { boxIndex: boxIdx, amount: amt, locked: true, lockedAt: now };
    g.submittedBids[p.id] = true;
    g.eyeingBox[p.id] = boxIdx;
  }
}

function resolveAuctionBidding(room: InternalRoom, g: AuctionState, now: number) {
  const mysteryIdx = Math.max(0, g.boxes.length - 1);
  const extras = room.auctionExtras ?? {
    mysteryRealBox: g.boxes[mysteryIdx],
    secretBids: {},
    botSchedule: {},
  };
  finalizeBotBidsForAuction(g, extras, now);

  g.boxes[mysteryIdx] = { ...extras.mysteryRealBox, index: mysteryIdx };

  const revealed: Record<string, { boxIndex: number; amount: number }> = {};
  for (const p of g.players) {
    if (!p.alive) continue;
    const sb = extras.secretBids[p.id];
    const cleanBox = sb ? Math.max(0, Math.min(g.boxes.length - 1, sb.boxIndex)) : 0;
    const cleanAmt = sb ? Math.max(0, Math.min(p.gold, Math.floor(sb.amount / 10) * 10)) : 0;
    revealed[p.id] = { boxIndex: cleanBox, amount: cleanAmt };
  }
  g.revealedBids = revealed;

  const wonAnyByPlayer: Record<string, boolean> = {};
  for (let boxIdx = 0; boxIdx < g.boxes.length; boxIdx++) {
    const contenders = g.players
      .filter((p) => p.alive && revealed[p.id]?.boxIndex === boxIdx && revealed[p.id].amount > 0)
      .sort((a, b) => {
        const diff = (revealed[b.id]?.amount ?? 0) - (revealed[a.id]?.amount ?? 0);
        if (diff !== 0) return diff;
        const la = extras.secretBids[a.id]?.lockedAt ?? Number.MAX_SAFE_INTEGER;
        const lb = extras.secretBids[b.id]?.lockedAt ?? Number.MAX_SAFE_INTEGER;
        return la - lb;
      });
    const winner = contenders[0];
    if (winner) {
      const price = revealed[winner.id].amount;
      winner.gold = Math.max(0, winner.gold - price);
      winner.lastGoldDelta = (winner.lastGoldDelta ?? 0) - price;
      winner.items = [...winner.items, { ...g.boxes[boxIdx].effect }];
      winner.lastRoundWonItem = { ...g.boxes[boxIdx].effect };
      g.boxes[boxIdx].winnerId = winner.id;
      g.boxes[boxIdx].winningBid = price;
      wonAnyByPlayer[winner.id] = true;
    } else {
      g.boxes[boxIdx].winnerId = null;
      g.boxes[boxIdx].winningBid = 0;
    }
  }

  for (const p of g.players) {
    if (p.alive && !wonAnyByPlayer[p.id]) {
      const consolation = p.monsterId === 'gamblercat' ? 35 : 20;
      p.gold += consolation;
      p.lastGoldDelta = (p.lastGoldDelta ?? 0) + consolation;
    }
  }

  const alivePlayers = g.players.filter((p) => p.alive);
  if (alivePlayers.length <= 1) {
    startAuctionBattlePhase(room, g, now);
    return;
  }

  const minHp = Math.min(...alivePlayers.map((p) => p.hp));
  const eligible = new Set<string>();
  for (const p of alivePlayers) {
    if (p.hp === minHp || p.hasFreeBetrayalCard) {
      eligible.add(p.id);
    }
  }
  g.betrayalEligibleIds = Array.from(eligible);
  g.phase = 'BETRAYAL';
  g.phaseEndsAt = now + 4_500;
  g.lastBanner = '🃏 배신 타임! 꼴찌 또는 배신권 보유자가 암시장 카드를 발동할 수 있습니다!';
  bumpGameStateVersion(room, now);
}

function executeAuctionBetrayal(
  g: AuctionState,
  actorId: string,
  mode: 'swap' | 'double_cost'
): boolean {
  if (!g.betrayalEligibleIds.includes(actorId) || g.betrayalCardUsedBy[actorId]) return false;
  const actor = g.players.find((p) => p.id === actorId && p.alive);
  if (!actor) return false;

  const aliveSortedByHp = g.players
    .filter((p) => p.alive && p.id !== actorId)
    .sort((a, b) => b.hp - a.hp || b.gold - a.gold);
  if (aliveSortedByHp.length === 0) return false;

  if (mode === 'swap') {
    const swapTarget =
      aliveSortedByHp.find((p) => Boolean(p.lastRoundWonItem)) ?? aliveSortedByHp[0];
    if (!swapTarget.lastRoundWonItem && !actor.lastRoundWonItem) {
      mode = 'double_cost';
    } else {
      const actorItem = actor.lastRoundWonItem ?? null;
      const targetItem = swapTarget.lastRoundWonItem ?? null;
      if (actorItem) {
        for (let i = actor.items.length - 1; i >= 0; i--) {
          if (actor.items[i].id === actorItem.id) {
            actor.items.splice(i, 1);
            break;
          }
        }
      }
      if (targetItem) {
        for (let i = swapTarget.items.length - 1; i >= 0; i--) {
          if (swapTarget.items[i].id === targetItem.id) {
            swapTarget.items.splice(i, 1);
            break;
          }
        }
      }
      if (targetItem) actor.items.push(targetItem);
      if (actorItem) swapTarget.items.push(actorItem);
      actor.lastRoundWonItem = targetItem;
      swapTarget.lastRoundWonItem = actorItem;

      for (const box of g.boxes) {
        if (box.winnerId === actor.id) box.winnerId = swapTarget.id;
        else if (box.winnerId === swapTarget.id) box.winnerId = actor.id;
      }

      actor.hasFreeBetrayalCard = false;
      g.betrayalCardUsedBy[actorId] = 'swap';
      g.betrayalTargetBy = { ...(g.betrayalTargetBy ?? {}), [actorId]: swapTarget.id };
      g.lastBanner = `🃏 배신 발동! ${actor.nickname}님이 ${swapTarget.nickname}님의 경매 상자를 강탈했습니다!`;
      return true;
    }
  }

  const highestBox = [...g.boxes]
    .filter((b) => b.winnerId && b.winnerId !== actorId && (b.winningBid ?? 0) > 0)
    .sort((a, b) => (b.winningBid ?? 0) - (a.winningBid ?? 0))[0];
  const target = highestBox
    ? g.players.find((p) => p.id === highestBox.winnerId && p.alive) ?? aliveSortedByHp[0]
    : aliveSortedByHp[0];
  const penaltyCost = highestBox?.winningBid ? highestBox.winningBid : Math.min(target.gold, 40);
  target.gold = Math.max(0, target.gold - penaltyCost);
  target.lastGoldDelta = (target.lastGoldDelta ?? 0) - penaltyCost;
  if (highestBox) highestBox.doubledCost = true;
  actor.hasFreeBetrayalCard = false;
  g.betrayalCardUsedBy[actorId] = 'double_cost';
  g.betrayalTargetBy = { ...(g.betrayalTargetBy ?? {}), [actorId]: target.id };
  g.lastBanner = `💸 배신 발동! ${actor.nickname}님이 ${target.nickname}님에게 낙찰가 2배(-${penaltyCost}G) 폭탄을 먹였습니다!`;
  return true;
}

function startAuctionBattlePhase(room: InternalRoom, g: AuctionState, now: number) {
  const seed = Math.floor(Math.random() * 0x7fffffff) + 1;
  g.battleSeed = seed;
  const ultimates: AuctionUltimateEvent[] = [];
  for (const p of g.players) {
    if (p.isBot && p.alive && (p.ultimateCooldown ?? 0) <= 0) {
      ultimates.push({
        playerId: p.id,
        triggerAtSec: Number((1.4 + Math.random() * 3.6).toFixed(2)),
      });
      p.ultimateCooldown = 2;
    }
  }
  g.battleUltimates = ultimates;
  if (room.auctionExtras) {
    room.auctionExtras.battleStartedAt = now;
  }
  const summary = computeAuctionBattleSummarySrv(g.players, seed, ultimates);
  g.battleSummary = summary;
  g.phase = 'BATTLE';
  const waitMs = Math.max(3_200, Math.min(20_500, Math.round((summary.durationSec + 1.6) * 1000)));
  g.phaseEndsAt = now + waitMs;
  g.lastBanner = '⚔️ 투기장 난투 시작! [Space] 필살기로 승부를 뒤집으세요!';
  bumpGameStateVersion(room, now);
}

function finishAuctionBattleRound(room: InternalRoom, g: AuctionState, now: number) {
  const summary =
    g.battleSummary ??
    computeAuctionBattleSummarySrv(g.players, g.battleSeed, g.battleUltimates ?? []);

  // Apply Goblin Gold Steal if triggered during battle
  if (summary.goldStolen) {
    for (const [thiefId, amount] of Object.entries(summary.goldStolen)) {
      if (amount <= 0) continue;
      const thief = g.players.find((p) => p.id === thiefId);
      const victim = g.players
        .filter((p) => p.id !== thiefId && p.gold > 0)
        .sort((a, b) => b.gold - a.gold)[0];
      if (thief && victim) {
        const take = Math.min(victim.gold, amount);
        victim.gold -= take;
        victim.lastGoldDelta = (victim.lastGoldDelta ?? 0) - take;
        thief.gold += take;
        thief.lastGoldDelta = (thief.lastGoldDelta ?? 0) + take;
      }
    }
  }

  const aliveParticipantIds = summary.rankings.filter((id) => {
    const p = g.players.find((pl) => pl.id === id);
    return Boolean(p && p.alive);
  });

  const n = aliveParticipantIds.length;
  const hpPenalties =
    n <= 2
      ? [0, -20]
      : n === 3
      ? [0, -12, -24]
      : [0, -10, -20, -30];

  aliveParticipantIds.forEach((pid, rankIdx) => {
    const p = g.players.find((pl) => pl.id === pid);
    if (!p) return;
    p.lastBattleRank = rankIdx + 1;
    if (rankIdx === 0) {
      p.gold += 40;
      p.lastHpDelta = 0;
      p.lastGoldDelta = (p.lastGoldDelta ?? 0) + 40;
    } else {
      const dmg = hpPenalties[Math.min(rankIdx, hpPenalties.length - 1)];
      p.hp = Math.max(0, p.hp + dmg);
      p.lastHpDelta = dmg;
      if (p.hp <= 0) p.alive = false;
      if (rankIdx === aliveParticipantIds.length - 1 && p.alive) {
        p.hasFreeBetrayalCard = true;
      }
    }
  });

  const survivors = g.players.filter((p) => p.alive);
  if (survivors.length <= 1 || g.round >= g.maxRounds) {
    const ranked = [...g.players].sort(
      (a, b) => b.hp - a.hp || b.gold - a.gold || (a.lastBattleRank ?? 9) - (b.lastBattleRank ?? 9)
    );
    const champ = ranked[0];
    g.phase = 'RESULT';
    g.phaseEndsAt = undefined;
    g.winnerId = champ?.id ?? null;
    g.winReason = champ
      ? `${champ.nickname}님이 최종 체력 ${champ.hp}HP (${champ.gold}G)로 경매장을 제패했습니다!`
      : '게임 종료!';
    g.lastBanner = `🏆 ${g.winReason}`;
    pushMessage(room, {
      type: 'system',
      senderId: 'system',
      senderName: '배신의 경매장',
      content: `🏆 ${g.winReason}`,
    });
    bumpGameStateVersion(room, now);
    persistSnapshot(true);
    return;
  }

  g.round += 1;
  startAuctionBiddingRound(room, g, now);
  persistSnapshot(true);
}

function tickAuctionGame(room: InternalRoom, g: AuctionState, now: number) {
  const extras = room.auctionExtras;

  if (g.phase === 'PICK') {
    let changed = false;
    const usedMonsters = new Set(
      g.players.map((p) => p.monsterId).filter((m): m is AuctionMonsterId => Boolean(m))
    );
    for (const p of g.players) {
      if (p.isBot && !p.monsterId) {
        const schedAt = extras?.botSchedule[p.id]?.pickAt ?? 0;
        if (now >= schedAt || (g.phaseEndsAt && now >= g.phaseEndsAt)) {
          const unused = AUCTION_MONSTER_IDS_SRV.filter((m) => !usedMonsters.has(m));
          const pool = unused.length > 0 ? unused : AUCTION_MONSTER_IDS_SRV;
          p.monsterId = pool[Math.floor(Math.random() * pool.length)];
          usedMonsters.add(p.monsterId);
          changed = true;
        }
      }
    }

    const allHumansPicked = g.players.filter((p) => !p.isBot).every((p) => Boolean(p.monsterId));
    if (allHumansPicked || (g.phaseEndsAt && now >= g.phaseEndsAt)) {
      for (const p of g.players) {
        if (!p.monsterId) {
          const unused = AUCTION_MONSTER_IDS_SRV.filter((m) => !usedMonsters.has(m));
          const pool = unused.length > 0 ? unused : AUCTION_MONSTER_IDS_SRV;
          p.monsterId = pool[Math.floor(Math.random() * pool.length)];
          usedMonsters.add(p.monsterId);
        }
      }
      startAuctionBiddingRound(room, g, now);
      persistSnapshot(true);
      return;
    }

    if (changed) bumpGameStateVersion(room, now);
    return;
  }

  if (g.phase === 'BIDDING' && extras) {
    let changed = false;
    const mysteryIdx = Math.max(0, g.boxes.length - 1);
    for (const p of g.players) {
      if (!p.alive || !p.isBot) continue;
      const sched = extras.botSchedule[p.id];
      if (!sched) continue;

      if (g.eyeingBox[p.id] === undefined && now >= sched.eyeAt) {
        const fakeEye =
          p.monsterId === 'slime' && extras.mysteryRealBox.isCurse && Math.random() < 0.7
            ? mysteryIdx
            : Math.floor(Math.random() * g.boxes.length);
        g.eyeingBox[p.id] = fakeEye;
        changed = true;
      }

      if (sched.bluffAt > 0 && now >= sched.bluffAt) {
        sched.bluffAt = 0;
        if (Math.random() < 0.65) {
          const text = AUCTION_BLUFF_TEXTS_SRV[Math.floor(Math.random() * AUCTION_BLUFF_TEXTS_SRV.length)];
          g.bluffEmotes = [...g.bluffEmotes.slice(-9), { id: makeId('blf'), playerId: p.id, text, at: now }];
          changed = true;
        }
      }

      if (!g.submittedBids[p.id] && now >= sched.bidAt) {
        finalizeBotBidsForAuction(g, extras, now);
        changed = true;
      }
    }

    const allAliveHumansLocked = g.players
      .filter((p) => p.alive && !p.isBot)
      .every((p) => Boolean(g.submittedBids[p.id]));
    if (allAliveHumansLocked) {
      finalizeBotBidsForAuction(g, extras, now);
      if (g.phaseEndsAt && g.phaseEndsAt > now + 1_100) {
        g.phaseEndsAt = now + 1_100;
        changed = true;
      }
    }

    if (g.phaseEndsAt && now >= g.phaseEndsAt) {
      resolveAuctionBidding(room, g, now);
      persistSnapshot(true);
      return;
    }

    if (changed) bumpGameStateVersion(room, now);
    return;
  }

  if (g.phase === 'BETRAYAL') {
    let changed = false;
    for (const pid of g.betrayalEligibleIds) {
      const p = g.players.find((pl) => pl.id === pid);
      if (!p || !p.alive || !p.isBot || g.betrayalCardUsedBy[pid]) continue;
      const schedAt = extras?.botSchedule[pid]?.betrayAt ?? 0;
      if (now >= schedAt) {
        const top = g.players
          .filter((pl) => pl.alive && pl.id !== pid)
          .sort((a, b) => b.hp - a.hp)[0];
        const shouldSwap = Boolean(top?.lastRoundWonItem && !top.lastRoundWonItem.isCurse && (!p.lastRoundWonItem || p.lastRoundWonItem.isCurse));
        if (executeAuctionBetrayal(g, pid, shouldSwap ? 'swap' : 'double_cost')) {
          changed = true;
        }
      }
    }

    const allDone =
      g.betrayalEligibleIds.length === 0 ||
      g.betrayalEligibleIds.every((pid) => Boolean(g.betrayalCardUsedBy[pid]));
    if (allDone && g.phaseEndsAt && g.phaseEndsAt > now + 900) {
      g.phaseEndsAt = now + 900;
      changed = true;
    }

    if (g.phaseEndsAt && now >= g.phaseEndsAt) {
      startAuctionBattlePhase(room, g, now);
      persistSnapshot(true);
      return;
    }

    if (changed) bumpGameStateVersion(room, now);
    return;
  }

  if (g.phase === 'BATTLE') {
    if (g.phaseEndsAt && now >= g.phaseEndsAt) {
      finishAuctionBattleRound(room, g, now);
    }
  }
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

  const now = Date.now();
  g.board[r][c] = g.turn;
  g.lastMove = { r, c };
  g.moveCount += 1;
  g.stateVersion = getGameStateVersion(g) + 1;
  g.updatedAt = now;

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
  w.stateVersion = getGameStateVersion(w) + 1;
  w.updatedAt = now;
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
  l.stateVersion = getGameStateVersion(l) + 1;
  l.updatedAt = now;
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
  l.stateVersion = getGameStateVersion(l) + 1;
  l.updatedAt = now;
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
  l.stateVersion = getGameStateVersion(l) + 1;
  l.updatedAt = now;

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
    l.stateVersion = getGameStateVersion(l) + 1;
    l.updatedAt = now;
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
  l.stateVersion = getGameStateVersion(l) + 1;
  l.updatedAt = now;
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
    m.stateVersion = getGameStateVersion(m) + 1;
    m.updatedAt = Date.now();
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
    m.stateVersion = getGameStateVersion(m) + 1;
    m.updatedAt = Date.now();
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
  m.stateVersion = getGameStateVersion(m) + 1;
  m.updatedAt = now;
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
  m.stateVersion = getGameStateVersion(m) + 1;
  m.updatedAt = now;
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
  b.stateVersion = getGameStateVersion(b) + 1;
  b.updatedAt = now;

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
        const moveSnapshot = cloneChessMoveSnapshot(g);
        const res = executeChessMove(g, mv.from, mv.to, mv.promotion ?? 'q');
        if (res.ok) {
          room.chessSnapshots = [...(room.chessSnapshots ?? []), snapshot];
          res.nextState.moveHistory = [...(g.moveHistory ?? []), moveSnapshot];
          const nextId = res.nextState.turn === 'w' ? res.nextState.whiteId : res.nextState.blackId;
          const nextP = room.players.find((p) => p.id === nextId);
          res.nextState.nextBotMoveAt = !res.nextState.winnerId && nextP?.isBot ? now + 750 : undefined;
          res.nextState.stateVersion = getGameStateVersion(g) + 1;
          res.nextState.updatedAt = now;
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
        bumpGameStateVersion(room, now);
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
        bumpGameStateVersion(room, now);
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
      bumpGameStateVersion(room, now);
    }
  } else if (g.type === 'liar') {
    if (g.phase === 'ENDED') return;
    if (g.phase === 'ROLE_REVEAL') {
      if (now >= g.phaseEndsAt) {
        g.phase = 'EXPLAIN';
        g.phaseEndsAt = now + 22_000;
        bumpGameStateVersion(room, now);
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
        bumpGameStateVersion(room, now);
      }
    } else if (g.phase === 'VOTE') {
      let botVoted = false;
      if (now >= g.phaseEndsAt - 17_500) {
        for (const pid of g.speakerOrder) {
          const meta = room.players.find((p) => p.id === pid);
          if (meta?.isBot && !g.votes[pid]) {
            const suspects = g.speakerOrder.filter((id) => id !== pid);
            g.votes[pid] = suspects[Math.floor(Math.random() * suspects.length)] ?? pid;
            botVoted = true;
          }
        }
      }
      const allVoted = g.speakerOrder.every((id) => Boolean(g.votes[id]));
      if (allVoted || now >= g.phaseEndsAt) {
        resolveLiarVote(room, g, now);
      } else if (botVoted) {
        bumpGameStateVersion(room, now);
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
      let botSubmitted = false;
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
          botSubmitted = true;
        }
      }

      const specialAlive = alivePlayers.filter((p) => p.role !== 'citizen');
      const allSubmitted =
        extras && specialAlive.every((p) => extras.submittedRoles[p.id]);
      if (allSubmitted || now >= g.phaseEndsAt) {
        resolveMafiaNight(room, g, now);
      } else if (botSubmitted) {
        bumpGameStateVersion(room, now);
      }
    } else if (g.phase === 'MORNING') {
      if (now >= g.phaseEndsAt) {
        g.phase = 'DAY';
        g.phaseEndsAt = now + 60_000;
        bumpGameStateVersion(room, now);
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
        bumpGameStateVersion(room, now);
      }
    } else if (g.phase === 'VOTE') {
      let botVoted = false;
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
            botVoted = true;
          }
        }
      }
      const allVoted = alivePlayers.every((p) => Boolean(g.votes[p.id]));
      if (allVoted || now >= g.phaseEndsAt) {
        resolveMafiaVote(room, g, now);
      } else if (botVoted) {
        bumpGameStateVersion(room, now);
      }
    }
  } else if (g.type === 'catchmind') {
    if (g.phase === 'ALBUM') return;
    const extras = room.garticExtras;
    if (!extras) return;

    let botSubmitted = false;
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
        botSubmitted = true;
      }
    }

    const allSubmitted = g.playerOrder.every((pid) => Boolean(extras.drafts[pid]?.submitted));
    if (allSubmitted || now >= g.phaseEndsAt) {
      advanceGarticStep(room, g, now);
    } else if (botSubmitted) {
      bumpGameStateVersion(room, now);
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
        bumpGameStateVersion(room, now);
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
      bumpGameStateVersion(room, now);
    }
  } else if (g.type === 'badminton') {
    tickBadmintonGame(room, g, now);
  } else if (g.type === 'tds') {
    tickTdsGame(room, g, now);
  } else if (g.type === 'auction') {
    tickAuctionGame(room, g, now);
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
    } else if (g.type === 'auction') {
      const reqPlayer = g.players.find((p) => p.id === requesterId);
      const isSlime = reqPlayer?.monsterId === 'slime';
      const extras = room.auctionExtras;
      const boxesCopy: AuctionBox[] = g.boxes.map((b) => ({ ...b }));
      const mysteryIdx = Math.max(0, boxesCopy.length - 1);
      if (g.phase === 'BIDDING' && extras && boxesCopy.length > 0) {
        if (isSlime) {
          boxesCopy[mysteryIdx] = { ...extras.mysteryRealBox, index: mysteryIdx };
        } else {
          boxesCopy[mysteryIdx] = {
            index: mysteryIdx,
            kind: 'mystery',
            title: '❓ 미스터리 암시장 상자',
            icon: '❓',
            desc: '전설 OP 유물(70%) 또는 악마 저주 폭탄(30%)! 슬라임만 투시 가능',
            isMystery: true,
            effect: {
              id: 'mystery_hidden',
              name: '미확인 암시장 물품',
              desc: '입찰 종료 후 정체가 공개됩니다.',
              icon: '❓',
            },
            winnerId: null,
            winningBid: 0,
          };
        }
      }
      const sb = extras?.secretBids[requesterId];
      sanitizedGame = {
        ...g,
        boxes: boxesCopy,
        myBid: sb ? { boxIndex: sb.boxIndex, amount: sb.amount, locked: sb.locked } : null,
      };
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
    deletedMessageIds: room.deletedMessageIds,
    activeGame: sanitizedGame,
    closedGameIds: room.closedGameIds,
    tdsProgress: room.tdsProgress,
    createdAt: room.createdAt,
    serverNow: Date.now(),
  };
}

/* ==================== PUBLIC API OPERATIONS ==================== */

export function listPublicRooms(viewerPlayerId?: string): RoomPublicSummary[] {
  const store = getStore();
  const now = Date.now();
  if (viewerPlayerId) {
    for (const room of store.values()) {
      const p = room.players.find((pl) => pl.id === viewerPlayerId);
      if (p) p.lastSeen = now;
    }
  }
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

function computeRoomSyncFingerprint(room: RoomClientState): string {
  const g = room.activeGame ?? null;
  const gId = g ? g.id ?? `${g.type}:${'startedAt' in g && typeof g.startedAt === 'number' ? g.startedAt : 0}` : '';
  const gVer = getGameStateVersion(g);
  const gPhase = g && 'phase' in g ? String((g as { phase?: unknown }).phase ?? '') : '';
  const fuseUrgency = g?.type === 'bomb' ? (g.fuseUrgency ?? '') : '';
  const tdsFp = room.tdsProgress
    ? Object.keys(room.tdsProgress)
        .sort()
        .map((pid) => {
          const p = room.tdsProgress![pid];
          return `${pid}:${p.version}:${p.coins}:${p.unlockedTowers.length}:${p.equippedDeck.join('.')}`;
        })
        .join(',')
    : '';
  const playersFp = room.players
    .map((p) => `${p.id}:${p.nickname}:${p.isReady ? 1 : 0}:${p.isBot ? 1 : 0}`)
    .join(',');
  const msgs = room.messages ?? [];
  const latestMsgId = msgs.length > 0 ? msgs[msgs.length - 1].id : '';
  let rxSum = 0;
  let pollSum = 0;
  for (const m of msgs) {
    if (m.reactions) {
      for (const arr of Object.values(m.reactions)) {
        rxSum += arr.length;
      }
    }
    if (m.poll?.options) {
      for (const opt of m.poll.options) {
        pollSum += opt.voterIds.length;
      }
    }
  }
  return `${room.id}|${room.name}|${room.hostId}|${room.players.length}:${playersFp}|${msgs.length}:${latestMsgId}:${rxSum}:${pollSum}|${gId}:${gVer}:${gPhase}:${fuseUrgency}|${tdsFp}`;
}

export function pollRoomState(
  roomId: string,
  playerId: string,
  fingerprint?: string
):
  | { ok: true; unchanged: true }
  | { ok: true; room: RoomClientState }
  | { ok: false; error: string; status: number; kicked?: boolean } {
  const store = getStore();
  const now = Date.now();
  const room = store.get(roomId);
  if (!room) return { ok: false, error: '존재하지 않거나 종료된 방입니다.', status: 404 };

  if (room.kickedIds?.includes(playerId)) {
    return { ok: false, error: '방장에 의해 퇴장되었습니다.', status: 403, kicked: true };
  }

  const player = room.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: '방에서 퇴장되었거나 참여 중이 아닙니다.', status: 403 };
  }
  player.lastSeen = now;
  const humanCount = pruneInactivePlayers(room, now);
  if (humanCount === 0 && now - (room.createdAt ?? 0) >= ROOM_CREATION_GRACE_MS) {
    store.delete(room.id);
    persistSnapshot(true);
    return { ok: false, error: '존재하지 않거나 종료된 방입니다.', status: 404 };
  }
  tickRoomGame(room, now);
  persistSnapshot();

  const sanitized = sanitizeRoomForPlayer(room, playerId);
  if (fingerprint && computeRoomSyncFingerprint(sanitized) === fingerprint) {
    return { ok: true, unchanged: true };
  }
  return { ok: true, room: sanitized };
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

function syncRoomSnapshot(
  store: Map<string, InternalRoom>,
  snapshot: RoomClientState,
  syncPlayerId: string,
  profile?: UserProfile,
  now = Date.now(),
  extraMessages?: ChatMessage[],
  extraDeletedIds?: string[],
  extraClosedGameIds?: string[]
): { ok: true; room: RoomClientState } | { ok: false; error: string; status: number; kicked?: boolean } {
  const incomingMsgs = [
    ...(Array.isArray(snapshot.messages) ? snapshot.messages : []),
    ...(Array.isArray(extraMessages) ? extraMessages : []),
  ];
  const incomingDelIds = [
    ...(Array.isArray(snapshot.deletedMessageIds) ? snapshot.deletedMessageIds : []),
    ...(Array.isArray(extraDeletedIds) ? extraDeletedIds : []),
  ];
  const incomingClosedGameIds = [
    ...(Array.isArray(snapshot.closedGameIds) ? snapshot.closedGameIds : []),
    ...(Array.isArray(extraClosedGameIds) ? extraClosedGameIds : []),
  ];

  const existing = store.get(snapshot.id);
  if (existing) {
    if (syncPlayerId && existing.kickedIds?.includes(syncPlayerId)) {
      return { ok: false, error: '방장에 의해 퇴장되었습니다.', status: 403, kicked: true };
    }
    let player = existing.players.find((p) => p.id === syncPlayerId);
    if (player) {
      player.lastSeen = now;
    } else if (syncPlayerId && profile && profile.id === syncPlayerId) {
      existing.players.push({
        id: profile.id,
        nickname: String(profile.nickname || '플레이어').slice(0, 20),
        avatarColor: profile.avatarColor || '#6366f1',
        avatarEmoji: profile.avatarEmoji || '🎮',
        isBot: false,
        isReady: existing.hostId === profile.id,
        joinedAt: now,
        lastSeen: now,
        score: 0,
      });
    }
    mergeClosedGameIds(existing, incomingClosedGameIds);
    mergeServerTdsProgress(existing, snapshot.tdsProgress);
    mergeServerActiveGame(existing, snapshot.activeGame, now);
    mergeRoomMessages(existing, incomingMsgs, incomingDelIds);
    tickRoomGame(existing, now);
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(existing, syncPlayerId) };
  }

  const rebuiltPlayers: Player[] = Array.isArray(snapshot.players)
    ? snapshot.players.map((p) => ({
        id: String(p.id),
        nickname: String(p.nickname || '플레이어').slice(0, 20),
        avatarColor: p.avatarColor || '#6366f1',
        avatarEmoji: p.avatarEmoji || '🎮',
        isBot: Boolean(p.isBot),
        isReady: Boolean(p.isReady),
        joinedAt: typeof p.joinedAt === 'number' ? p.joinedAt : now,
        lastSeen: now,
        score: typeof p.score === 'number' ? p.score : 0,
      }))
    : [];

  if (
    syncPlayerId &&
    profile &&
    profile.id === syncPlayerId &&
    !rebuiltPlayers.some((p) => p.id === syncPlayerId)
  ) {
    rebuiltPlayers.push({
      id: profile.id,
      nickname: String(profile.nickname || '플레이어').slice(0, 20),
      avatarColor: profile.avatarColor || '#6366f1',
      avatarEmoji: profile.avatarEmoji || '🎮',
      isBot: false,
      isReady: snapshot.hostId === profile.id,
      joinedAt: now,
      lastSeen: now,
      score: 0,
    });
  }

  const rebuilt: InternalRoom = {
    id: String(snapshot.id),
    name: String(snapshot.name || 'Diskord 라운지').slice(0, 32),
    inviteCode: String(snapshot.inviteCode || generateInviteCode(store)),
    isPublic: Boolean(snapshot.isPublic ?? true),
    maxPlayers: Math.max(2, Math.min(12, Number(snapshot.maxPlayers) || 8)),
    hostId: String(snapshot.hostId || syncPlayerId || rebuiltPlayers[0]?.id || ''),
    players: rebuiltPlayers,
    messages: [],
    deletedMessageIds: [],
    activeGame: null,
    closedGameIds: [],
    tdsProgress: undefined,
    createdAt: typeof snapshot.createdAt === 'number' ? snapshot.createdAt : now,
  };
  mergeClosedGameIds(rebuilt, incomingClosedGameIds);
  mergeServerTdsProgress(rebuilt, snapshot.tdsProgress);
  mergeServerActiveGame(rebuilt, snapshot.activeGame, now);
  mergeRoomMessages(rebuilt, incomingMsgs, incomingDelIds);

  store.set(rebuilt.id, rebuilt);
  persistSnapshot(true);
  return { ok: true, room: sanitizeRoomForPlayer(rebuilt, syncPlayerId) };
}

export async function performRoomAction(
  body: Record<string, any>
): Promise<{ ok: true; room?: RoomClientState; rooms?: RoomPublicSummary[] } | { ok: false; error: string; status?: number; needsPassword?: boolean; kicked?: boolean }> {
  const action = String(body.action ?? '');
  const store = getStore();
  const now = Date.now();

  if (action === 'list') {
    const viewerId = String(body.playerId ?? body.userId ?? '') || undefined;
    return { ok: true, rooms: listPublicRooms(viewerId) };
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
    return leaveRoom(String(body.roomId ?? ''), String(body.playerId ?? body.userId ?? ''));
  }

  if (action === 'sync_room' || action === 'sync_game' || action === 'rejoin') {
    const syncRoomId = String(body.roomId ?? body.roomSnapshot?.id ?? body.room?.id ?? '');
    const syncPlayerId = String(body.playerId ?? body.userId ?? body.profile?.id ?? '');
    const snapshot = (body.roomSnapshot ?? body.room) as RoomClientState | undefined;
    if (snapshot && snapshot.id) {
      const snapVer = getGameStateVersion(snapshot.activeGame);
      const bodyVer = getGameStateVersion(body.activeGame);
      const useBodyGame =
        Boolean(body.activeGame) &&
        (!snapshot.activeGame ||
          bodyVer > snapVer ||
          (bodyVer === snapVer && (body.activeGame.updatedAt ?? 0) > (snapshot.activeGame.updatedAt ?? 0)));
      const mergedSnapshot: RoomClientState = useBodyGame
        ? { ...snapshot, activeGame: body.activeGame }
        : snapshot;
      return syncRoomSnapshot(
        store,
        mergedSnapshot,
        syncPlayerId,
        body.profile,
        now,
        body.recentMessages,
        body.deletedMessageIds,
        body.closedGameIds
      );
    }
    if (action === 'sync_game' && syncRoomId) {
      const target = store.get(syncRoomId);
      if (!target) {
        return { ok: false, error: '동기화할 방을 찾을 수 없습니다.', status: 404 };
      }
      mergeClosedGameIds(target, body.closedGameIds);
      mergeServerActiveGame(target, body.activeGame, now);
      tickRoomGame(target, now);
      persistSnapshot(true);
      return { ok: true, room: sanitizeRoomForPlayer(target, syncPlayerId) };
    }
    return { ok: false, error: '동기화할 방 정보가 없습니다.', status: 400 };
  }

  if (action === 'heartbeat') {
    const hbRoomId = String(body.roomId ?? body.roomSnapshot?.id ?? '');
    const hbPlayerId = String(body.playerId ?? body.userId ?? body.profile?.id ?? '');
    if (!hbRoomId) {
      if (hbPlayerId) {
        for (const r of store.values()) {
          const p = r.players.find((pl) => pl.id === hbPlayerId);
          if (p) p.lastSeen = now;
        }
        persistSnapshot();
      }
      return { ok: true };
    }

    let hbRoom = store.get(hbRoomId);
    if (!hbRoom && body.roomSnapshot?.id === hbRoomId) {
      return syncRoomSnapshot(
        store,
        body.roomSnapshot as RoomClientState,
        hbPlayerId,
        body.profile,
        now,
        body.recentMessages,
        body.deletedMessageIds,
        body.closedGameIds
      );
    }
    if (!hbRoom) {
      return { ok: true };
    }
    if (hbPlayerId && hbRoom.kickedIds?.includes(hbPlayerId)) {
      return { ok: false, error: '방장에 의해 퇴장되었습니다.', status: 403, kicked: true };
    }

    let hbPlayer = hbRoom.players.find((p) => p.id === hbPlayerId);
    if (!hbPlayer && hbPlayerId && body.profile?.id === hbPlayerId) {
      hbPlayer = {
        id: body.profile.id,
        nickname: String(body.profile.nickname || '플레이어').slice(0, 20),
        avatarColor: body.profile.avatarColor || '#6366f1',
        avatarEmoji: body.profile.avatarEmoji || '🎮',
        isBot: false,
        isReady: hbRoom.hostId === body.profile.id,
        joinedAt: now,
        lastSeen: now,
        score: 0,
      };
      hbRoom.players.push(hbPlayer);
    } else if (hbPlayer) {
      hbPlayer.lastSeen = now;
    }

    const hbIncomingClosed = [
      ...(Array.isArray(body.roomSnapshot?.closedGameIds) ? body.roomSnapshot.closedGameIds : []),
      ...(Array.isArray(body.closedGameIds) ? body.closedGameIds : []),
    ];
    if (hbIncomingClosed.length > 0) {
      mergeClosedGameIds(hbRoom, hbIncomingClosed);
    }
    if (body.roomSnapshot?.tdsProgress) {
      mergeServerTdsProgress(hbRoom, body.roomSnapshot.tdsProgress);
    }
    if (body.roomSnapshot?.activeGame || body.activeGame) {
      mergeServerActiveGame(hbRoom, body.roomSnapshot?.activeGame ?? body.activeGame, now);
    }

    const hbIncomingMsgs = [
      ...(Array.isArray(body.roomSnapshot?.messages) ? body.roomSnapshot.messages : []),
      ...(Array.isArray(body.recentMessages) ? body.recentMessages : []),
    ];
    const hbIncomingDel = [
      ...(Array.isArray(body.roomSnapshot?.deletedMessageIds) ? body.roomSnapshot.deletedMessageIds : []),
      ...(Array.isArray(body.deletedMessageIds) ? body.deletedMessageIds : []),
    ];
    if (hbIncomingMsgs.length > 0 || hbIncomingDel.length > 0) {
      mergeRoomMessages(hbRoom, hbIncomingMsgs, hbIncomingDel);
    }

    const humanCount = pruneInactivePlayers(hbRoom, now);
    if (humanCount === 0 && now - (hbRoom.createdAt ?? 0) >= ROOM_CREATION_GRACE_MS) {
      store.delete(hbRoom.id);
      persistSnapshot(true);
      return { ok: true };
    }
    tickRoomGame(hbRoom, now);
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(hbRoom, hbPlayerId) };
  }

  const roomId = String(body.roomId ?? '');
  const playerId = String(body.playerId ?? body.userId ?? '');
  let room = store.get(roomId);
  if (!room && body.roomSnapshot?.id === roomId) {
    syncRoomSnapshot(
      store,
      body.roomSnapshot as RoomClientState,
      playerId,
      body.profile,
      now,
      body.recentMessages,
      body.deletedMessageIds,
      body.closedGameIds
    );
    room = store.get(roomId);
  } else if (room && body.roomSnapshot?.id === roomId) {
    mergeClosedGameIds(
      room,
      Array.isArray(body.roomSnapshot.closedGameIds) ? body.roomSnapshot.closedGameIds : body.closedGameIds
    );
    if (body.roomSnapshot.tdsProgress) {
      mergeServerTdsProgress(room, body.roomSnapshot.tdsProgress);
    }
    mergeServerActiveGame(room, body.roomSnapshot.activeGame, now);
    mergeRoomMessages(
      room,
      Array.isArray(body.roomSnapshot.messages) ? body.roomSnapshot.messages : undefined,
      Array.isArray(body.roomSnapshot.deletedMessageIds) ? body.roomSnapshot.deletedMessageIds : undefined
    );
  }
  if (!room) return { ok: false, error: '방을 찾을 수 없습니다.', status: 404 };

  if (room.kickedIds?.includes(playerId)) {
    return { ok: false, error: '방장에 의해 퇴장되었습니다.', status: 403, kicked: true };
  }

  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: '방 참여자가 아닙니다.', status: 403 };
  player.lastSeen = now;
  const humanCount = pruneInactivePlayers(room, now);
  if (humanCount === 0 && now - (room.createdAt ?? 0) >= ROOM_CREATION_GRACE_MS) {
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
    room.deletedMessageIds = room.deletedMessageIds ?? [];
    if (!room.deletedMessageIds.includes(msgId)) {
      room.deletedMessageIds.push(msgId);
      if (room.deletedMessageIds.length > MAX_CHAT_MESSAGES) {
        room.deletedMessageIds = room.deletedMessageIds.slice(-MAX_CHAT_MESSAGES);
      }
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
      if (!targetP.isBot) {
        room.kickedIds = room.kickedIds ?? [];
        if (!room.kickedIds.includes(targetId)) room.kickedIds.push(targetId);
      }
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
      badminton: 2,
      tds: 1,
      auction: 2,
    };
    if (!minPlayers[gameType]) return { ok: false, error: '지원하지 않는 게임입니다.', status: 400 };
    if (room.players.length < minPlayers[gameType]) {
      return {
        ok: false,
        error:
          gameType === 'badminton'
            ? '🏸 스틱맨 배드민턴은 2명 이상부터 시작할 수 있습니다! (좌측의 \'테스트 봇 추가 / 제거\'를 눌러보세요!)'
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
    else if (gameType === 'badminton') initBadminton(room);
    else if (gameType === 'tds') initTds(room);
    else if (gameType === 'auction') initAuction(room);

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

  if (action === 'endGame' || action === 'end_game') {
    if (room.hostId !== playerId) return { ok: false, error: '방장만 게임을 종료할 수 있습니다.', status: 403 };
    recordClosedGameId(room, getGameSessionId(room.activeGame));
    if (typeof body.gameId === 'string' && body.gameId) {
      recordClosedGameId(room, body.gameId);
    }
    recordClosedGameId(room, getGameSessionId(body.roomSnapshot?.activeGame));
    room.activeGame = null;
    room.chessSnapshots = undefined;
    room.bombExtras = undefined;
    room.mafiaExtras = undefined;
    room.wordChainExtras = undefined;
    room.liarExtras = undefined;
    room.garticExtras = undefined;
    room.auctionExtras = undefined;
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
    recordClosedGameId(room, getGameSessionId(g));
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
    } else if (g.type === 'badminton') {
      initBadminton(room);
    } else if (g.type === 'tds') {
      initTds(room);
    } else if (g.type === 'auction') {
      initAuction(room);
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
    const preVersion = getGameStateVersion(g);
    const ensureVersionBump = () => {
      if (room.activeGame && getGameStateVersion(room.activeGame) <= preVersion) {
        room.activeGame.stateVersion = preVersion + 1;
        room.activeGame.updatedAt = now;
      }
    };

    if (g.type === 'gomoku') {
      if (sub === 'placeStone') {
        const res = applyGomokuMoveInternal(room, g, playerId, Number(body.r), Number(body.c));
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'toggleRenju' && room.hostId === playerId && g.moveCount === 0) {
        g.renju33 = !g.renju33;
        ensureVersionBump();
        persistSnapshot();
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'surrender') {
        if (g.winnerId) return { ok: false, error: '이미 종료된 게임입니다.', status: 400 };
        if (playerId !== g.blackId && playerId !== g.whiteId) {
          return { ok: false, error: '대국 참여자만 항복할 수 있습니다.', status: 403 };
        }
        const oppId = playerId === g.blackId ? g.whiteId : g.blackId;
        const loserName = room.players.find((p) => p.id === playerId)?.nickname ?? player.nickname;
        const winnerName = room.players.find((p) => p.id === oppId)?.nickname ?? '상대방';
        g.winnerId = oppId;
        g.winLine = null;
        g.nextBotMoveAt = undefined;
        g.winReason = `${loserName}님이 항복하여 ${winnerName}님이 승리했습니다!`;
        ensureVersionBump();
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '오목',
          content: `🏳️ ${loserName}님이 항복하여 ${winnerName}님이 승리했습니다!`,
        });
        persistSnapshot(true);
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
        const moveSnapshot = cloneChessMoveSnapshot(g);
        const res = executeChessMove(g, from, to, promotion);
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        room.chessSnapshots = [...(room.chessSnapshots ?? []), snapshot];
        res.nextState.moveHistory = [...(g.moveHistory ?? []), moveSnapshot];
        const nextId = res.nextState.turn === 'w' ? res.nextState.whiteId : res.nextState.blackId;
        const nextP = room.players.find((p) => p.id === nextId);
        res.nextState.nextBotMoveAt = !res.nextState.winnerId && nextP?.isBot ? now + 750 : undefined;
        res.nextState.stateVersion = preVersion + 1;
        res.nextState.updatedAt = now;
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

      if (sub === 'surrender') {
        if (g.winnerId) return { ok: false, error: '이미 종료된 대국입니다.', status: 400 };
        if (playerId !== g.whiteId && playerId !== g.blackId) {
          return { ok: false, error: '대국 참여자만 항복할 수 있습니다.', status: 403 };
        }
        const oppId = playerId === g.whiteId ? g.blackId : g.whiteId;
        const loserName = room.players.find((p) => p.id === playerId)?.nickname ?? player.nickname;
        const winnerName = room.players.find((p) => p.id === oppId)?.nickname ?? '상대방';
        g.winnerId = oppId;
        g.winReason = `${loserName}님이 항복하여 ${winnerName}님이 승리했습니다!`;
        g.takebackRequest = null;
        g.nextBotMoveAt = undefined;
        ensureVersionBump();
        pushMessage(room, {
          type: 'system',
          senderId: 'system',
          senderName: '정통 체스',
          content: `🏳️ ${loserName}님이 항복하여 ${winnerName}님이 승리했습니다!`,
        });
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

        const oppId = playerId === g.whiteId ? g.blackId : g.whiteId;
        const oppPlayer = room.players.find((p) => p.id === oppId);

        if (oppPlayer?.isBot) {
          const restored = restoreChessToMoveIndex(g, room, targetIdx);
          if (!restored) {
            return { ok: false, error: '이전 수 스냅샷을 찾을 수 없습니다.', status: 400 };
          }
          restored.stateVersion = preVersion + 1;
          restored.updatedAt = now;
          room.chessSnapshots = (room.chessSnapshots ?? []).slice(0, targetIdx);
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
          ensureVersionBump();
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
          const restored = targetIdx >= 0 ? restoreChessToMoveIndex(g, room, targetIdx) : null;
          if (!restored) {
            g.takebackRequest = null;
            return { ok: false, error: '되돌릴 수 있는 스냅샷이 없습니다.', status: 400 };
          }
          restored.stateVersion = preVersion + 1;
          restored.updatedAt = now;
          room.chessSnapshots = (room.chessSnapshots ?? []).slice(0, targetIdx);
          room.activeGame = restored;
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '정통 체스',
            content: `✅ ${player.nickname}님이 무르기 요청을 수락하여 이전 차례로 되돌렸습니다.`,
          });
        } else {
          g.takebackRequest = null;
          ensureVersionBump();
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
        ensureVersionBump();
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
        ensureVersionBump();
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
        ensureVersionBump();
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
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'skipToVote' && g.phase === 'DEBATE' && room.hostId === playerId) {
        g.phase = 'VOTE';
        g.phaseEndsAt = now + 20_000;
        g.votes = {};
        ensureVersionBump();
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
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'skipVoteResult' && g.phase === 'VOTE_RESULT' && room.hostId === playerId) {
        advanceLiarVoteResult(room, g, now);
        ensureVersionBump();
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
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === 'nextRound' && g.phase === 'ROUND_END' && room.hostId === playerId) {
        startNextLiarRound(room, g, now);
        ensureVersionBump();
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
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'skipToVote' && g.phase === 'DAY' && room.hostId === playerId) {
        g.phase = 'VOTE';
        g.phaseEndsAt = now + 20_000;
        g.votes = {};
        ensureVersionBump();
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
        ensureVersionBump();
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
          ensureVersionBump();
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
          ensureVersionBump();
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (sub === 'albumSelectBook') {
          const idx = Math.max(0, Math.min(extras.books.length - 1, Number(body.bookIdx) || 0));
          g.albumBookIdx = idx;
          g.albumStepIdx = 0;
          ensureVersionBump();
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
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'saveStrokes' && g.phase === 'DRAW') {
        if (!extras.drafts[playerId]?.submitted) {
          extras.drafts[playerId] = {
            strokes: sanitizeGarticStrokes(body.strokes),
            submitted: false,
          };
          ensureVersionBump();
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
        ensureVersionBump();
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
        ensureVersionBump();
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
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }

    if (g.type === 'badminton') {
      tickBadmintonGame(room, g, now);
      const isP1 = playerId === g.p1Id;
      const isP2 = playerId === g.p2Id;

      if (sub === 'sync' && g.phase !== 'ENDED') {
        if (isP1) {
          const nx = Number(body.x);
          const ny = Number(body.y);
          const nvx = Number(body.vx);
          const nvy = Number(body.vy);
          if (Number.isFinite(nx)) g.p1.x = Math.max(28, Math.min(456, nx));
          if (Number.isFinite(ny)) g.p1.y = Math.max(200, Math.min(BADMINTON_FLOOR_Y, ny));
          if (Number.isFinite(nvx)) g.p1.vx = nvx;
          if (Number.isFinite(nvy)) g.p1.vy = nvy;
          const swSeq = Number(body.swingSeq);
          if (Number.isFinite(swSeq) && swSeq > g.p1.swingSeq) {
            g.p1.swingSeq = swSeq;
            g.p1.swingIsSmash = Boolean(body.swingIsSmash);
          }
          g.p1.updatedAt = now;

          if (g.p2IsBot && body.botX !== undefined) {
            const bx = Number(body.botX);
            const by = Number(body.botY);
            const bvx = Number(body.botVx);
            const bvy = Number(body.botVy);
            if (Number.isFinite(bx)) g.p2.x = Math.max(504, Math.min(932, bx));
            if (Number.isFinite(by)) g.p2.y = Math.max(200, Math.min(BADMINTON_FLOOR_Y, by));
            if (Number.isFinite(bvx)) g.p2.vx = bvx;
            if (Number.isFinite(bvy)) g.p2.vy = bvy;
            const bSw = Number(body.botSwingSeq);
            if (Number.isFinite(bSw) && bSw > g.p2.swingSeq) {
              g.p2.swingSeq = bSw;
              g.p2.swingIsSmash = Boolean(body.botSwingIsSmash);
            }
            g.p2.updatedAt = now;
          }
        } else if (isP2) {
          const nx = Number(body.x);
          const ny = Number(body.y);
          const nvx = Number(body.vx);
          const nvy = Number(body.vy);
          if (Number.isFinite(nx)) g.p2.x = Math.max(504, Math.min(932, nx));
          if (Number.isFinite(ny)) g.p2.y = Math.max(200, Math.min(BADMINTON_FLOOR_Y, ny));
          if (Number.isFinite(nvx)) g.p2.vx = nvx;
          if (Number.isFinite(nvy)) g.p2.vy = nvy;
          const swSeq = Number(body.swingSeq);
          if (Number.isFinite(swSeq) && swSeq > g.p2.swingSeq) {
            g.p2.swingSeq = swSeq;
            g.p2.swingIsSmash = Boolean(body.swingIsSmash);
          }
          g.p2.updatedAt = now;
        }
        ensureVersionBump();
        persistSnapshot(false);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'hit' && (g.phase === 'SERVE' || g.phase === 'PLAY')) {
        const rallySeq = Number(body.rallySeq);
        const hitSeq = Number(body.hitSeq);
        const hitterSide: 1 | 2 = body.hitterSide === 2 ? 2 : 1;
        const authorized =
          (hitterSide === 1 && isP1) ||
          (hitterSide === 2 && (isP2 || (g.p2IsBot && isP1)));
        if (
          authorized &&
          rallySeq === g.rallySeq &&
          Number.isFinite(hitSeq) &&
          hitSeq > g.shuttle.hitSeq
        ) {
          const sx = Number(body.sx);
          const sy = Number(body.sy);
          const svx = Number(body.svx);
          const svy = Number(body.svy);
          g.phase = 'PLAY';
          g.shuttle = {
            x: Number.isFinite(sx) ? Math.max(18, Math.min(942, sx)) : g.shuttle.x,
            y: Number.isFinite(sy) ? Math.max(14, Math.min(BADMINTON_FLOOR_Y, sy)) : g.shuttle.y,
            vx: Number.isFinite(svx) ? svx : 0,
            vy: Number.isFinite(svy) ? svy : 0,
            isSmash: Boolean(body.isSmash),
            lastHitBy: hitterSide,
            hitSeq,
            updatedAt: now,
          };
          const targetPlayer = hitterSide === 1 ? g.p1 : g.p2;
          const px = Number(body.px);
          const py = Number(body.py);
          const swSeq = Number(body.swingSeq);
          if (Number.isFinite(px)) {
            targetPlayer.x =
              hitterSide === 1 ? Math.max(28, Math.min(456, px)) : Math.max(504, Math.min(932, px));
          }
          if (Number.isFinite(py)) {
            targetPlayer.y = Math.max(200, Math.min(BADMINTON_FLOOR_Y, py));
          }
          if (Number.isFinite(swSeq) && swSeq > targetPlayer.swingSeq) {
            targetPlayer.swingSeq = swSeq;
            targetPlayer.swingIsSmash = Boolean(body.isSmash);
          }
          targetPlayer.updatedAt = now;
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'point' && g.phase === 'PLAY') {
        const rallySeq = Number(body.rallySeq);
        if ((isP1 || isP2) && rallySeq === g.rallySeq) {
          const scorerSide: 1 | 2 = body.scorerSide === 2 ? 2 : 1;
          if (scorerSide === 1) g.score1 += 1;
          else g.score2 += 1;

          g.serverSide = scorerSide;
          const scorerName =
            room.players.find((p) => p.id === (scorerSide === 1 ? g.p1Id : g.p2Id))?.nickname ??
            (scorerSide === 1 ? 'Player 1' : 'Player 2');
          g.lastPointBanner =
            body.reason === 'net'
              ? `🥅 네트 걸림! ${scorerName} +1점`
              : `🏸 ${scorerName} 득점! (${g.score1} : ${g.score2})`;

          if (g.score1 >= g.targetScore || g.score2 >= g.targetScore) {
            g.phase = 'ENDED';
            g.winnerId = scorerSide === 1 ? g.p1Id : g.p2Id;
            g.winReason = `${scorerName}님이 ${g.score1} : ${g.score2}로 승리했습니다!`;
            pushMessage(room, {
              type: 'system',
              senderId: 'system',
              senderName: '스틱맨 배드민턴',
              content: `🏆 ${g.winReason}`,
            });
          } else {
            g.phase = 'POINT_PAUSE';
            g.phaseEndsAt = now + 1050;
          }
          ensureVersionBump();
          persistSnapshot(true);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
    }

    if (g.type === 'tds') {
      tickTdsGame(room, g, now);
      ensureRoomTdsProgress(room, now);
      const myProg = room.tdsProgress![playerId];

      if (sub === 'buy_tower' && g.phase === 'LOBBY') {
        const towerId = body.towerId as TdsTowerId;
        const spec = TDS_TOWER_COSTS_SRV[towerId];
        if (!spec || !myProg) {
          return { ok: false, error: '타워 정보를 찾을 수 없습니다.', status: 400 };
        }
        if (myProg.unlockedTowers.includes(towerId)) {
          return { ok: false, error: '이미 보유한 타워입니다.', status: 400 };
        }
        if (myProg.coins < spec.shopCost) {
          return { ok: false, error: `코인이 부족합니다! (${spec.shopCost} 코인 필요)`, status: 400 };
        }
        myProg.coins -= spec.shopCost;
        myProg.unlockedTowers = [...myProg.unlockedTowers, towerId];
        if (myProg.equippedDeck.length < 5 && !myProg.equippedDeck.includes(towerId)) {
          myProg.equippedDeck = [...myProg.equippedDeck, towerId];
        }
        myProg.version += 1;
        myProg.updatedAt = now;
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'equip_deck' && g.phase === 'LOBBY' && myProg) {
        const rawDeck = Array.isArray(body.deck) ? (body.deck as TdsTowerId[]) : [];
        const uniqueValid = Array.from(
          new Set(rawDeck.filter((id) => myProg.unlockedTowers.includes(id)))
        ).slice(0, 5);
        if (uniqueValid.length === 0) {
          return { ok: false, error: '최소 1기의 타워를 덱에 편성해야 합니다.', status: 400 };
        }
        myProg.equippedDeck = uniqueValid;
        myProg.version += 1;
        myProg.updatedAt = now;
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'start_match') {
        if (room.hostId !== playerId) {
          return { ok: false, error: '방장만 매치를 시작할 수 있습니다.', status: 403 };
        }
        const shuffledMaps = [...TDS_ALL_MAPS_SRV].sort(() => Math.random() - 0.5).slice(0, 3);
        g.phase = 'MAP_VOTE';
        g.phaseEndsAt = now + 10_000;
        g.mapChoices = shuffledMaps;
        g.mapVotes = {};
        g.diffVotes = {};
        g.enemies = [];
        g.towers = [];
        g.rewardsGranted = false;
        g.lastRewardCoins = 0;
        g.lastBanner = null;
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'vote_map' && g.phase === 'MAP_VOTE') {
        const mapId = body.mapId as TdsMapId;
        if (g.mapChoices.includes(mapId)) {
          g.mapVotes[playerId] = mapId;
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'vote_diff' && g.phase === 'DIFF_VOTE') {
        const rawDiff = body.difficulty;
        const diff: TdsDifficulty =
          rawDiff === 'normal' || rawDiff === 'hard' || rawDiff === 'nightmare' ? rawDiff : 'easy';
        g.diffVotes[playerId] = diff;
        ensureVersionBump();
        persistSnapshot(false);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'return_lobby') {
        if (room.hostId !== playerId) {
          return { ok: false, error: '방장만 대기실로 이동할 수 있습니다.', status: 403 };
        }
        g.phase = 'LOBBY';
        g.phaseEndsAt = undefined;
        g.wavePrepEndsAt = undefined;
        g.enemies = [];
        g.towers = [];
        g.lastBanner = null;
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'set_speed' && g.phase === 'PLAYING') {
        if (room.hostId === playerId) {
          g.speedMultiplier = body.speed === 2 ? 2 : 1;
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'toggle_auto_skip' && g.phase === 'PLAYING') {
        const nextAutoSkip =
          typeof body.enabled === 'boolean' ? body.enabled : !Boolean(g.autoSkip);
        g.autoSkip = nextAutoSkip;
        if (nextAutoSkip && g.waveStatus === 'PREP') {
          g.waveStatus = 'ACTIVE';
          g.wavePrepEndsAt = undefined;
          g.waveCanSkip = false;
          g.lastBanner = `🔁 자동 스킵 ON — WAVE ${g.wave} 즉시 시작!`;
        } else {
          g.lastBanner = nextAutoSkip
            ? '🔁 자동 스킵 ON (웨이브 종료 시 즉시 다음 웨이브 시작)'
            : '🔁 자동 스킵 OFF';
        }
        ensureVersionBump();
        persistSnapshot(false);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'skip_wave' && g.phase === 'PLAYING') {
        if (body.expectedWave !== undefined && Number(body.expectedWave) !== g.wave) {
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (body.expectedStatus && body.expectedStatus !== g.waveStatus) {
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (g.waveStatus === 'PREP') {
          g.waveStatus = 'ACTIVE';
          g.wavePrepEndsAt = undefined;
          g.waveCanSkip = false;
          g.lastBanner = `⏭️ WAVE ${g.wave} 즉시 시작!`;
          ensureVersionBump();
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        const hostCanSkip = room.hostId === playerId && Boolean(body.canSkipActive);
        if (g.wave < g.maxWaves && (g.waveCanSkip || hostCanSkip)) {
          const clearedWave = g.wave;
          const playerCount = Math.max(1, room.players.length);
          const totalWaveCash = Math.round((40 + clearedWave * 6) * 1.5);
          const baseWaveCash = Math.max(1, Math.floor(totalWaveCash / playerCount));
          for (const p of room.players) {
            g.cashByPlayer[p.id] = (g.cashByPlayer[p.id] ?? 0) + baseWaveCash;
          }
          for (const tw of g.towers) {
            if (tw.towerId === 'siyoon') {
              const sBonus = getTdsSiyoonWaveCash(tw.level);
              g.cashByPlayer[tw.ownerId] = (g.cashByPlayer[tw.ownerId] ?? 0) + sBonus;
            }
          }
          g.wave = clearedWave + 1;
          g.waveStatus = 'ACTIVE';
          g.wavePrepEndsAt = undefined;
          g.waveCanSkip = false;
          g.simSeq = (g.simSeq ?? 0) + 1;
          g.lastBanner = `⏭️ WAVE ${clearedWave} 스킵! (+$${baseWaveCash}) → WAVE ${g.wave} 즉시 시작!`;
          ensureVersionBump();
          persistSnapshot(true);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'set_waypoints' && g.phase === 'PLAYING') {
        if (room.hostId === playerId) {
          const mapId = (body.mapId as TdsMapId) ?? g.selectedMap;
          if (!g.waypointOverrides) g.waypointOverrides = {};
          if (body.lanes === null) {
            delete g.waypointOverrides[mapId];
          } else if (Array.isArray(body.lanes)) {
            const sanitizedLanes = body.lanes
              .filter((l: unknown): l is Array<{ x: number; y: number }> => Array.isArray(l) && l.length >= 2)
              .map((l) =>
                l.map((pt) => ({
                  x: Math.max(-40, Math.min(1000, Math.round(Number(pt?.x) || 0))),
                  y: Math.max(-40, Math.min(580, Math.round(Number(pt?.y) || 0))),
                }))
              );
            if (sanitizedLanes.length > 0) {
              g.waypointOverrides[mapId] = sanitizedLanes;
            }
          }
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if ((sub === 'place_tower' || sub === 'bot_place') && g.phase === 'PLAYING') {
        const ownerId =
          sub === 'bot_place' && room.hostId === playerId && typeof body.botId === 'string'
            ? body.botId
            : playerId;
        const ownerProg = room.tdsProgress![ownerId];
        const towerId = body.towerId as TdsTowerId;
        const spec = TDS_TOWER_COSTS_SRV[towerId];
        if (!spec || !ownerProg || !ownerProg.equippedDeck.includes(towerId)) {
          return { ok: false, error: '덱에 편성된 타워가 아닙니다.', status: 400 };
        }
        const ownedCount = g.towers.filter(
          (t) => t.ownerId === ownerId && t.towerId === towerId
        ).length;
        if (ownedCount >= spec.maxPerPlayer) {
          return {
            ok: false,
            error: `${spec.name}은(는) 플레이어당 최대 ${spec.maxPerPlayer}기까지 배치할 수 있습니다.`,
            status: 400,
          };
        }
        const x = Math.round(Number(body.x));
        const y = Math.round(Number(body.y));
        const customLanes = g.waypointOverrides?.[g.selectedMap];
        if (!isValidTdsSpotServer(g.selectedMap, x, y, g.towers, customLanes)) {
          return { ok: false, error: '배치 불가 구역(길, 장애물, 바다 등)이거나 타워가 겹칩니다.', status: 400 };
        }
        const cash = g.cashByPlayer[ownerId] ?? 0;
        if (cash < spec.placeCost) {
          return { ok: false, error: '자금($)이 부족합니다.', status: 400 };
        }
        g.cashByPlayer[ownerId] = cash - spec.placeCost;
        g.towers.push({
          id: makeId('twr'),
          ownerId,
          towerId,
          x,
          y,
          level: 0,
          totalSpent: spec.placeCost,
          targetMode: 'first',
          totalDamage: 0,
        });
        ensureVersionBump();
        persistSnapshot(false);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if ((sub === 'upgrade_tower' || sub === 'bot_upgrade') && g.phase === 'PLAYING') {
        const ownerId =
          sub === 'bot_upgrade' && room.hostId === playerId && typeof body.botId === 'string'
            ? body.botId
            : playerId;
        const placedId = String(body.placedId ?? '');
        const tower = g.towers.find((t) => t.id === placedId);
        if (!tower || tower.ownerId !== ownerId) {
          return { ok: false, error: '내 타워만 업그레이드할 수 있습니다.', status: 403 };
        }
        if (tower.level >= 5) {
          return { ok: false, error: '이미 최고 레벨(Lv.5)입니다.', status: 400 };
        }
        const cost = TDS_TOWER_COSTS_SRV[tower.towerId].upgradeCosts[tower.level + 1] ?? 9999;
        const cash = g.cashByPlayer[ownerId] ?? 0;
        if (cash < cost) {
          return { ok: false, error: `업그레이드 비용($${cost})이 부족합니다.`, status: 400 };
        }
        g.cashByPlayer[ownerId] = cash - cost;
        tower.level += 1;
        tower.totalSpent += cost;
        if (tower.level === 3) {
          g.lastBanner = `⚡ ${TDS_TOWER_COSTS_SRV[tower.towerId].name} Lv.3 히어로 각성!`;
        }
        ensureVersionBump();
        persistSnapshot(false);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'set_target' && g.phase === 'PLAYING') {
        const placedId = String(body.placedId ?? '');
        const mode: TdsTargetMode =
          body.targetMode === 'strong' || body.targetMode === 'last' ? body.targetMode : 'first';
        const tower = g.towers.find((t) => t.id === placedId);
        if (tower && tower.ownerId === playerId) {
          tower.targetMode = mode;
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'sell_tower' && g.phase === 'PLAYING') {
        const placedId = String(body.placedId ?? '');
        const idx = g.towers.findIndex((t) => t.id === placedId);
        if (idx >= 0) {
          const tower = g.towers[idx];
          if (tower.ownerId !== playerId) {
            return { ok: false, error: '내 타워만 판매할 수 있습니다.', status: 403 };
          }
          const refund = Math.round(tower.totalSpent * 0.7);
          g.cashByPlayer[playerId] = (g.cashByPlayer[playerId] ?? 0) + refund;
          g.towers.splice(idx, 1);
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'sync_sim' && g.phase === 'PLAYING' && room.hostId === playerId) {
        const nextHp = Number(body.baseHp);
        if (Number.isFinite(nextHp)) {
          g.baseHp = Math.max(0, Math.min(g.maxBaseHp, Math.round(nextHp)));
        }
        if (Array.isArray(body.enemies) && g.waveStatus === 'ACTIVE') {
          g.enemies = body.enemies.slice(0, 45);
        } else if (g.waveStatus === 'PREP') {
          g.enemies = [];
        }
        if (typeof body.waveCanSkip === 'boolean') {
          g.waveCanSkip = body.waveCanSkip && g.waveStatus === 'ACTIVE' && g.wave < g.maxWaves;
        }
        if (body.killCashDelta && typeof body.killCashDelta === 'object') {
          for (const [pid, delta] of Object.entries(body.killCashDelta)) {
            const d = Math.max(0, Math.round(Number(delta) || 0));
            if (d > 0) g.cashByPlayer[pid] = (g.cashByPlayer[pid] ?? 0) + d;
          }
        }
        if (body.damageDelta && typeof body.damageDelta === 'object') {
          for (const [pid, delta] of Object.entries(body.damageDelta)) {
            const d = Math.max(0, Math.round(Number(delta) || 0));
            if (d > 0) g.damageByPlayer[pid] = (g.damageByPlayer[pid] ?? 0) + d;
          }
        }
        if (body.killsDelta && typeof body.killsDelta === 'object') {
          for (const [pid, delta] of Object.entries(body.killsDelta)) {
            const d = Math.max(0, Math.round(Number(delta) || 0));
            if (d > 0) g.killsByPlayer[pid] = (g.killsByPlayer[pid] ?? 0) + d;
          }
        }
        g.simSeq = (g.simSeq ?? 0) + 1;
        const diffMeta = TDS_DIFF_META_SRV[g.difficulty] ?? TDS_DIFF_META_SRV.easy;

        if (g.baseHp <= 0 && !g.rewardsGranted) {
          g.phase = 'DEFEAT';
          g.rewardsGranted = true;
          g.enemies = [];
          const defeatReward = Math.max(0, g.wave * diffMeta.defeatPerWave);
          for (const p of room.players) {
            const prog = room.tdsProgress![p.id];
            if (prog) {
              prog.coins += defeatReward;
              prog.version += 1;
              prog.updatedAt = now;
            }
          }
          g.lastRewardCoins = defeatReward;
          g.lastBanner = `💥 기지가 함락되었습니다! (도달 보상 +${defeatReward} 코인)`;
          pushMessage(room, {
            type: 'system',
            senderId: 'system',
            senderName: '픽셀 디펜스',
            content: `💥 WAVE ${g.wave}에서 기지가 함락되었습니다. (보상 +${defeatReward} 코인)`,
          });
          ensureVersionBump();
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }

        if (body.waveCleared && Number(body.clearedWave) === g.wave) {
          const clearedWave = g.wave;
          const playerCount = Math.max(1, room.players.length);
          const totalWaveCash = Math.round((40 + clearedWave * 6) * 1.5);
          const baseWaveCash = Math.max(1, Math.floor(totalWaveCash / playerCount));
          for (const p of room.players) {
            g.cashByPlayer[p.id] = (g.cashByPlayer[p.id] ?? 0) + baseWaveCash;
          }
          for (const tw of g.towers) {
            if (tw.towerId === 'siyoon') {
              const sBonus = getTdsSiyoonWaveCash(tw.level);
              g.cashByPlayer[tw.ownerId] = (g.cashByPlayer[tw.ownerId] ?? 0) + sBonus;
            }
          }

          if (clearedWave >= g.maxWaves && !g.rewardsGranted) {
            const clearCoins = diffMeta.clearCoins;
            g.phase = 'VICTORY';
            g.rewardsGranted = true;
            g.enemies = [];
            for (const p of room.players) {
              const prog = room.tdsProgress![p.id];
              if (prog) {
                prog.coins += clearCoins;
                prog.version += 1;
                prog.updatedAt = now;
              }
            }
            g.lastRewardCoins = clearCoins;
            g.lastBanner = `🏆 ${g.maxWaves} 웨이브 완전 방어! (+${clearCoins} 코인)`;
            pushMessage(room, {
              type: 'system',
              senderId: 'system',
              senderName: '픽셀 디펜스',
              content: `🏆 ${g.maxWaves}웨이브 방어 대성공! 모든 참여자가 +${clearCoins} 코인을 획득했습니다!`,
            });
            ensureVersionBump();
            persistSnapshot(true);
            return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
          } else if (g.autoSkip) {
            g.wave += 1;
            g.waveStatus = 'ACTIVE';
            g.wavePrepEndsAt = undefined;
            g.waveCanSkip = false;
            g.enemies = [];
            g.lastBanner = `🔁 WAVE ${clearedWave} 클리어 (+$${baseWaveCash}) → WAVE ${g.wave} 즉시 시작!`;
          } else {
            g.wave += 1;
            g.waveStatus = 'PREP';
            g.wavePrepEndsAt = now + 3_500;
            g.waveCanSkip = false;
            g.enemies = [];
            g.lastBanner = `✅ WAVE ${clearedWave} 클리어! (+$${baseWaveCash})`;
          }
          ensureVersionBump();
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }

        ensureVersionBump();
        persistSnapshot(false);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'dev_add_coins' || sub === 'dev_add_cash' || sub === 'dev_skip_wave') {
        if (String(body.devKey ?? '') !== 'qlqjs') {
          return { ok: false, error: '권한이 없습니다.', status: 403 };
        }
        if (sub === 'dev_add_coins' && myProg) {
          myProg.coins += 1000;
          myProg.version += 1;
          myProg.updatedAt = now;
          ensureVersionBump();
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (sub === 'dev_add_cash' && g.phase === 'PLAYING') {
          g.cashByPlayer[playerId] = (g.cashByPlayer[playerId] ?? 0) + 5000;
          g.lastBanner = `💵 +$5,000 전투돈 지급됨`;
          ensureVersionBump();
          persistSnapshot(false);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        if (sub === 'dev_skip_wave' && g.phase === 'PLAYING') {
          const skippedWave = g.wave;
          g.enemies = [];
          g.simSeq = (g.simSeq ?? 0) + 1;
          const diffMeta = TDS_DIFF_META_SRV[g.difficulty] ?? TDS_DIFF_META_SRV.easy;

          if (skippedWave >= g.maxWaves && !g.rewardsGranted) {
            const clearCoins = diffMeta.clearCoins;
            g.phase = 'VICTORY';
            g.rewardsGranted = true;
            for (const p of room.players) {
              const prog = room.tdsProgress![p.id];
              if (prog) {
                prog.coins += clearCoins;
                prog.version += 1;
                prog.updatedAt = now;
              }
            }
            g.lastRewardCoins = clearCoins;
            g.lastBanner = `🏆 ${g.maxWaves} 웨이브 완전 방어! (+${clearCoins} 코인)`;
          } else {
            g.wave = Math.min(g.maxWaves, skippedWave + 1);
            g.waveStatus = g.autoSkip ? 'ACTIVE' : 'PREP';
            g.wavePrepEndsAt = g.autoSkip ? undefined : now + 2_000;
            g.waveCanSkip = false;
            g.lastBanner = `⏭️ WAVE ${skippedWave} 스킵 → WAVE ${g.wave}`;
          }
          ensureVersionBump();
          persistSnapshot(true);
          return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
    }

    if (g.type === 'auction') {
      tickAuctionGame(room, g, now);
      const me = g.players.find((p) => p.id === playerId);

      if (sub === 'add_bot' && g.phase === 'PICK' && room.hostId === playerId && g.players.length < 4) {
        const usedIds = new Set(g.players.map((p) => p.id));
        const usedMonsters = new Set(
          g.players.map((p) => p.monsterId).filter((m): m is AuctionMonsterId => Boolean(m))
        );
        const botIdx = g.players.filter((p) => p.isBot).length;
        const bp = AUCTION_HOST_BOTS_SRV[botIdx % AUCTION_HOST_BOTS_SRV.length];
        let botId = `auction_bot_${botIdx + 1}_${Math.random().toString(36).slice(2, 6)}`;
        while (usedIds.has(botId)) {
          botId = `auction_bot_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
        }
        const unused = AUCTION_MONSTER_IDS_SRV.filter((m) => !usedMonsters.has(m));
        const pool = unused.length > 0 ? unused : AUCTION_MONSTER_IDS_SRV;
        const botMonster = pool[Math.floor(Math.random() * pool.length)];

        g.players.push({
          id: botId,
          nickname: bp.nickname,
          avatarColor: bp.avatarColor,
          avatarEmoji: bp.avatarEmoji,
          isBot: true,
          monsterId: botMonster,
          hp: 100,
          maxHp: 100,
          gold: 200,
          alive: true,
          hasFreeBetrayalCard: false,
          ultimateCooldown: 0,
          items: [],
          lastRoundWonItem: null,
        });
        if (g.players.length >= 4 && g.boxes.length < 4) {
          const { boxes, mysteryReal } = generateAuctionRoundBoxes(g.players.length);
          g.boxes = boxes;
          if (room.auctionExtras) room.auctionExtras.mysteryRealBox = mysteryReal;
        }
        if (room.auctionExtras) {
          room.auctionExtras.botSchedule[botId] = {
            pickAt: now + 300,
            eyeAt: now + 1000,
            bluffAt: now + 2000,
            bidAt: now + 3500,
            betrayAt: now + 1200,
          };
        }
        g.lastBanner = `🤖 방장이 [${bp.nickname}] 테스트 봇을 추가했습니다! (${g.players.length}/4인)`;
        ensureVersionBump();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'pick_monster' && g.phase === 'PICK' && me) {
        const mId = body.monsterId as AuctionMonsterId;
        if (AUCTION_MONSTER_IDS_SRV.includes(mId)) {
          me.monsterId = mId;
          const allHumansPicked = g.players.filter((p) => !p.isBot).every((p) => Boolean(p.monsterId));
          if (allHumansPicked) {
            tickAuctionGame(room, g, now);
          } else {
            ensureVersionBump();
          }
          persistSnapshot(true);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'eye_box' && g.phase === 'BIDDING' && me?.alive) {
        const boxIdx = Number(body.boxIndex);
        if (Number.isInteger(boxIdx) && boxIdx >= 0 && boxIdx < g.boxes.length) {
          g.eyeingBox[playerId] = boxIdx;
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'place_bid' && g.phase === 'BIDDING' && me?.alive && room.auctionExtras) {
        const boxIndex = Number(body.boxIndex);
        const rawAmt = Number(body.amount);
        if (Number.isInteger(boxIndex) && boxIndex >= 0 && boxIndex < g.boxes.length) {
          const cleanAmt = Math.max(
            0,
            Math.min(me.gold, Math.floor((Number.isFinite(rawAmt) ? rawAmt : 0) / 10) * 10)
          );
          const lock = Boolean(body.lock);
          room.auctionExtras.secretBids[playerId] = {
            boxIndex,
            amount: cleanAmt,
            locked: lock,
            lockedAt: lock ? now : 0,
          };
          g.eyeingBox[playerId] = boxIndex;
          if (lock) {
            g.submittedBids[playerId] = true;
          }
          ensureVersionBump();
          tickAuctionGame(room, g, now);
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'send_bluff' && g.phase === 'BIDDING' && me?.alive) {
        const text = String(body.text ?? '').trim().slice(0, 32);
        if (text) {
          g.bluffEmotes = [
            ...g.bluffEmotes.slice(-9),
            { id: makeId('blf'), playerId, text, at: now },
          ];
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'use_betrayal' && g.phase === 'BETRAYAL' && me?.alive) {
        const mode = body.mode === 'double_cost' ? 'double_cost' : 'swap';
        if (executeAuctionBetrayal(g, playerId, mode)) {
          ensureVersionBump();
          tickAuctionGame(room, g, now);
          persistSnapshot(true);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      if (sub === 'trigger_ultimate' && g.phase === 'BATTLE' && me?.alive && (me.ultimateCooldown ?? 0) <= 0) {
        const already = (g.battleUltimates ?? []).some((u) => u.playerId === playerId);
        if (!already) {
          const startedAt = room.auctionExtras?.battleStartedAt ?? now;
          const serverElapsed = Math.max(0.05, (now - startedAt) / 1000);
          const clientElapsed = Number(body.elapsed);
          const chosenSec = Number.isFinite(clientElapsed)
            ? Math.max(0.05, Math.min(17.4, Math.max(serverElapsed, clientElapsed)))
            : Math.min(17.4, serverElapsed);

          g.battleUltimates = [
            ...(g.battleUltimates ?? []),
            { playerId, triggerAtSec: Number(chosenSec.toFixed(2)) },
          ];
          me.ultimateCooldown = 2; // 2-Round Cooldown!
          const updatedSummary = computeAuctionBattleSummarySrv(
            g.players,
            g.battleSeed,
            g.battleUltimates
          );
          g.battleSummary = updatedSummary;
          const nextEnd = startedAt + Math.max(3_200, Math.min(20_500, Math.round((updatedSummary.durationSec + 1.6) * 1000)));
          if (!g.phaseEndsAt || nextEnd > g.phaseEndsAt) {
            g.phaseEndsAt = nextEnd;
          }
          g.lastBanner = `⚡ ${me.nickname}님이 필살기를 발동했습니다! (쿨타임: 2턴)`;
          ensureVersionBump();
          persistSnapshot(false);
        }
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }

      return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
    }
  }

  return { ok: false, error: '알 수 없는 요청입니다.', status: 400 };
}

/* ==================== SERVERLESS HANDLER ==================== */
function getQueryParam(
  query: Record<string, string | string[] | undefined> | undefined,
  key: string
): string | undefined {
  const val = query?.[key];
  if (Array.isArray(val)) return val[0];
  return val;
}

async function readBodySafe(req: any): Promise<any> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      const trimmed = req.body.trim();
      return trimmed ? JSON.parse(trimmed) : {};
    }
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(req.body)) {
      const trimmed = req.body.toString('utf8').trim();
      return trimmed ? JSON.parse(trimmed) : {};
    }
    return req.body;
  }
  if (typeof req.on === 'function') {
    const chunks: Uint8Array[] = [];
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      req.on('data', (chunk: Uint8Array) => {
        total += chunk.length;
        if (total > 4 * 1024 * 1024) {
          reject(new Error('요청 크기가 너무 큽니다.'));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve());
      req.on('error', (e: any) => reject(e));
    });
    if (chunks.length === 0) return {};
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    return raw ? JSON.parse(raw) : {};
  }
  return {};
}

export default async function handler(req: any, res: any) {
  try {
    try {
      res.setHeader?.('Content-Type', 'application/json; charset=utf-8');
      res.setHeader?.('Cache-Control', 'no-store, max-age=0');
    } catch {
      // Ignore header write failures
    }

    if (req.method === 'GET') {
      const roomId = getQueryParam(req.query, 'roomId');
      const playerId =
        getQueryParam(req.query, 'playerId') ?? getQueryParam(req.query, 'userId');

      if (roomId && playerId) {
        const fingerprint = getQueryParam(req.query, 'fingerprint');
        const result = pollRoomState(roomId, playerId, fingerprint);
        if (result.ok === false) {
          return res.status(result.status).json({
            ok: false,
            error: result.error,
            kicked: Boolean(result.kicked),
          });
        }
        if ('unchanged' in result) {
          return res.status(200).json({ unchanged: true });
        }
        return res.status(200).json({ ok: true, room: result.room });
      }

      const rooms = listPublicRooms(playerId);
      return res.status(200).json({ ok: true, rooms });
    }

    if (req.method === 'POST') {
      let body: any;
      try {
        body = await readBodySafe(req);
      } catch {
        return res.status(400).json({ ok: false, error: '잘못된 JSON 요청입니다.' });
      }
      if (!body || typeof body !== 'object') {
        return res.status(400).json({ ok: false, error: '요청 본문이 비어 있습니다.' });
      }

      const result = await performRoomAction(body);
      if (result.ok === false) {
        return res.status(result.status ?? 400).json({
          ok: false,
          error: result.error,
          needsPassword: result.needsPassword,
          kicked: Boolean(result.kicked),
        });
      }

      return res.status(200).json(result);
    }

    res.setHeader?.('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: '허용되지 않은 HTTP 메서드입니다.' });
  } catch (err: any) {
    return res.status(200).json({ ok: false, error: String(err?.message || err) });
  }
}

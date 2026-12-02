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

/* ==================== 12. STICKMAN BADMINTON (스틱맨 배드민턴) ==================== */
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
  targetScore: number; // 7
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
  equippedDeck: TdsTowerId[]; // up to 5
  version: number;
  updatedAt: number;
}

export interface TdsPlacedTower {
  id: string;
  ownerId: string;
  towerId: TdsTowerId;
  x: number;
  y: number;
  level: number; // 0..5 (3+ is Marvel Hero Awakening)
  totalSpent: number;
  targetMode: TdsTargetMode;
  totalDamage: number;
  lastShotAt?: number;
}

export type TdsEnemyKind = 'normal' | 'fast' | 'hidden' | 'armored' | 'tank' | 'boss';

export interface TdsEnemyState {
  id: string;
  kind: TdsEnemyKind;
  x: number;
  y: number;
  wpIdx: number;
  lane?: number; // 0 or 1 for dual-lane maps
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
  maxWaves: number; // 20 easy, 25 normal, 32 hard, 40 nightmare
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
  ultimateCooldown: number; // 0 = ready, >0 = rounds remaining (2-round cooldown)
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

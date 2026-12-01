export type GameType =
  | 'gomoku'
  | 'chess'
  | 'wordchain'
  | 'liar'
  | 'mafia'
  | 'catchmind'
  | 'bomb'
  | 'pico'
  | 'farm'
  | 'badminton'
  | 'brawl';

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

/* ==================== 10. PICO PARK CO-OP (10 STAGES) ==================== */
export interface PicoPlayerState {
  id: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  alive: boolean;
  enteredDoor: boolean;
  updatedAt: number;
}

export interface PicoCrateState {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  requiredPlayers: number;
}

export interface PicoEnemyState {
  id: string;
  x: number;
  y: number;
  vx: number;
  minX: number;
  maxX: number;
}

export interface PicoState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'pico';
  stage: number;
  totalStages: number;
  stageAttempt: number;
  phase: 'ACTIVE' | 'STAGE_CLEAR' | 'GAME_END';
  phaseEndsAt?: number;
  players: Record<string, PicoPlayerState>;
  crates: PicoCrateState[];
  switches: Record<string, boolean>;
  switchLatchUntil?: Record<string, number>;
  lifts: Record<string, number>;
  bridges: Record<string, number>;
  crumbleTriggeredAt: Record<string, number>;
  seesawAngle: number;
  enemies: PicoEnemyState[];
  keyPickedUpBy: string | null;
  doorUnlocked: boolean;
  winReason: string | null;
  tickSeq: number;
}

/* ==================== 11. CO-OP FARM (다함께 농장) ==================== */
export type FarmCropType = 'wheat' | 'carrot' | 'strawberry' | 'corn' | 'watermelon' | 'pumpkin';
export type FarmProductType = 'egg' | 'milk';
export type FarmDishType = 'bread' | 'soup' | 'cake' | 'juice' | 'pie';

export interface FarmCargoItem {
  category: 'crop' | 'product' | 'dish';
  item: FarmCropType | FarmProductType | FarmDishType;
  golden?: boolean;
}

export type FarmCarryingItem =
  | { kind: 'seed'; crop: FarmCropType; count: number }
  | { kind: 'water'; charges: number }
  | { kind: 'basket'; items: FarmCargoItem[] }
  | null;

export interface FarmPlotState {
  id: number; // 0..23
  x: number;
  y: number;
  unlocked: boolean;
  crop: FarmCropType | null;
  progress: number; // 0..1
  watered: boolean;
  ready: boolean;
  golden?: boolean;
}

export interface FarmAnimalPenState {
  unlocked: boolean;
  progress: number; // 0..1
  ready: boolean;
  fedBoostUntil: number;
}

export interface FarmWeatherEvent {
  kind: 'rain' | 'sunshine';
  label: string;
  endsAt: number;
}

export interface FarmPlayerState {
  id: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  carrying: FarmCarryingItem;
  updatedAt: number;
}

export interface FarmState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'farm';
  gold: number;
  totalHarvested: number;
  totalCrafted: number;
  milestoneLevel: number; // 0..10 completed
  plotLevel: number; // 1 (8 plots), 2 (16 plots), 3 (24 plots)
  seedLevel: number; // 1..6 (wheat, carrot, strawberry, corn, watermelon, pumpkin)
  sprinklerLevel: number; // 0..3
  cartLevel: number; // 0..2 (capacity 1..3)
  bootLevel: number; // 0..3
  coop: FarmAnimalPenState;
  barn: FarmAnimalPenState;
  kitchenSlots: FarmCargoItem[];
  activeEvent: FarmWeatherEvent | null;
  nextEventAt: number;
  lastSprinklerAt: number;
  players: Record<string, FarmPlayerState>;
  plots: FarmPlotState[];
  tickSeq: number;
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

/* ==================== 13. STICKMAN BRAWL (스틱맨 격투 배틀) ==================== */
export type BrawlAttackKind = 'combo1' | 'combo2' | 'combo3' | 'special';

export type BrawlActionKind =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'guard'
  | 'combo1'
  | 'combo2'
  | 'combo3'
  | 'special'
  | 'hurt'
  | 'ko';

export interface BrawlFighterState {
  id: string;
  side: 1 | 2;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  hp: number;
  energy: number;
  guarding: boolean;
  action: BrawlActionKind;
  actionSeq: number;
  updatedAt: number;
}

export interface BrawlProjectileState {
  id: string;
  ownerSide: 1 | 2;
  x: number;
  y: number;
  vx: number;
  createdAt: number;
}

export interface BrawlHitEvent {
  hitSeq: number;
  attackerSide: 1 | 2;
  victimSide: 1 | 2;
  kind: BrawlAttackKind;
  damage: number;
  blocked: boolean;
  isHeavy: boolean;
  x: number;
  y: number;
  knockVx: number;
  knockVy: number;
  timestamp: number;
}

export interface BrawlState {
  id?: string;
  stateVersion?: number;
  updatedAt?: number;
  type: 'brawl';
  p1Id: string;
  p2Id: string;
  p2IsBot: boolean;
  roundNumber: number;
  roundSeq: number;
  wins1: number;
  wins2: number;
  targetWins: number; // 2 (Best of 3)
  phase: 'ROUND_INTRO' | 'FIGHT' | 'ROUND_END' | 'ENDED';
  phaseEndsAt?: number;
  lastBanner: string | null;
  winnerId: string | null;
  winReason: string | null;
  p1: BrawlFighterState;
  p2: BrawlFighterState;
  projectiles: BrawlProjectileState[];
  lastHit: BrawlHitEvent | null;
  lastEnergyTickAt?: number;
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
  | PicoState
  | FarmState
  | BadmintonState
  | BrawlState;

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
  createdAt: number;
  serverNow?: number;
}

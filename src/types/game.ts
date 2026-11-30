export type GameType =
  | 'gomoku'
  | 'chess'
  | 'wordchain'
  | 'liar'
  | 'mafia'
  | 'catchmind'
  | 'bomb';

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
  type: 'gomoku';
  board: GomokuStone[][]; // 15x15
  blackId: string;
  whiteId: string;
  turn: 1 | 2;
  renju33: boolean;
  lastMove: { r: number; c: number } | null;
  moveCount: number;
  turnDeadline: number;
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

export interface ChessState {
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

export type ActiveGameState =
  | GomokuState
  | ChessState
  | WordChainState
  | LiarState
  | MafiaState
  | CatchMindState
  | BombState;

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
  activeGame: ActiveGameState | null;
  createdAt: number;
  serverNow?: number;
}

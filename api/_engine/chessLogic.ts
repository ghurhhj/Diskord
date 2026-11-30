import type {
  ChessCastlingRights,
  ChessColor,
  ChessPiece,
  ChessPieceType,
  ChessState,
} from '../../src/types/game';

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

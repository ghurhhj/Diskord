// server.ts
import express from "express";
import fs2 from "fs";
import path from "path";

// api/_engine/roomStore.ts
import crypto from "crypto";
import fs from "fs";

// api/_engine/chessLogic.ts
function createInitialChessBoard() {
  const backRank = ["r", "n", "b", "q", "k", "b", "n", "r"];
  const board = Array.from(
    { length: 8 },
    () => Array(8).fill(null)
  );
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: "b", type: backRank[c] };
    board[1][c] = { color: "b", type: "p" };
    board[6][c] = { color: "w", type: "p" };
    board[7][c] = { color: "w", type: backRank[c] };
  }
  return board;
}
function cloneBoard(board) {
  return board.map((row) => row.map((cell) => cell ? { ...cell } : null));
}
function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}
function findKing(board, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === "k") {
        return [r, c];
      }
    }
  }
  return null;
}
function isSquareAttackedBy(board, targetR, targetC, attackerColor) {
  const pawnDir = attackerColor === "w" ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === attackerColor && p.type === "p") return true;
    }
  }
  const knightOffsets = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1]
  ];
  for (const [dr, dc] of knightOffsets) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === attackerColor && p.type === "n") return true;
    }
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === attackerColor && p.type === "k") return true;
      }
    }
  }
  const straightDirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];
  for (const [dr, dc] of straightDirs) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === attackerColor && (p.type === "r" || p.type === "q")) {
          return true;
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  const diagDirs = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
  ];
  for (const [dr, dc] of diagDirs) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === attackerColor && (p.type === "b" || p.type === "q")) {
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
function isKingInCheck(board, color) {
  const kingPos = findKing(board, color);
  if (!kingPos) return false;
  const opp = color === "w" ? "b" : "w";
  return isSquareAttackedBy(board, kingPos[0], kingPos[1], opp);
}
function generatePseudoMovesForSquare(board, r, c, castling, enPassant) {
  const piece = board[r][c];
  if (!piece) return [];
  const moves = [];
  const color = piece.color;
  const opp = color === "w" ? "b" : "w";
  if (piece.type === "p") {
    const dir = color === "w" ? -1 : 1;
    const startRow = color === "w" ? 6 : 1;
    const promoRow = color === "w" ? 0 : 7;
    const oneR = r + dir;
    if (inBounds(oneR, c) && !board[oneR][c]) {
      if (oneR === promoRow) {
        for (const promo of ["q", "r", "b", "n"]) {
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
          for (const promo of ["q", "r", "b", "n"]) {
            moves.push({ from: [r, c], to: [cr, cc], promotion: promo });
          }
        } else {
          moves.push({ from: [r, c], to: [cr, cc] });
        }
      } else if (enPassant && enPassant[0] === cr && enPassant[1] === cc) {
        moves.push({ from: [r, c], to: [cr, cc], isEnPassant: true });
      }
    }
  } else if (piece.type === "n") {
    const offsets = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1]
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
  } else if (piece.type === "b" || piece.type === "r" || piece.type === "q") {
    const dirs = [];
    if (piece.type === "b" || piece.type === "q") {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (piece.type === "r" || piece.type === "q") {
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
  } else if (piece.type === "k") {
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
    const homeRow = color === "w" ? 7 : 0;
    if (r === homeRow && c === 4 && !isKingInCheck(board, color)) {
      const canK = color === "w" ? castling.wK : castling.bK;
      const canQ = color === "w" ? castling.wQ : castling.bQ;
      if (canK && !board[homeRow][5] && !board[homeRow][6] && board[homeRow][7]?.type === "r" && board[homeRow][7]?.color === color && !isSquareAttackedBy(board, homeRow, 5, opp) && !isSquareAttackedBy(board, homeRow, 6, opp)) {
        moves.push({ from: [r, c], to: [homeRow, 6], isCastle: "K" });
      }
      if (canQ && !board[homeRow][3] && !board[homeRow][2] && !board[homeRow][1] && board[homeRow][0]?.type === "r" && board[homeRow][0]?.color === color && !isSquareAttackedBy(board, homeRow, 3, opp) && !isSquareAttackedBy(board, homeRow, 2, opp)) {
        moves.push({ from: [r, c], to: [homeRow, 2], isCastle: "Q" });
      }
    }
  }
  return moves;
}
function applyMoveOnBoard(board, move) {
  const nextBoard = cloneBoard(board);
  const [fr, fc] = move.from;
  const [tr, tc] = move.to;
  const moving = nextBoard[fr][fc];
  if (!moving) return { nextBoard };
  let capturedType = nextBoard[tr][tc]?.type;
  if (move.isEnPassant) {
    const capRow = moving.color === "w" ? tr + 1 : tr - 1;
    capturedType = nextBoard[capRow][tc]?.type;
    nextBoard[capRow][tc] = null;
  }
  nextBoard[tr][tc] = move.promotion ? { color: moving.color, type: move.promotion } : moving;
  nextBoard[fr][fc] = null;
  if (move.isCastle === "K") {
    nextBoard[tr][5] = nextBoard[tr][7];
    nextBoard[tr][7] = null;
  } else if (move.isCastle === "Q") {
    nextBoard[tr][3] = nextBoard[tr][0];
    nextBoard[tr][0] = null;
  }
  return { nextBoard, capturedType };
}
function getLegalChessMoves(board, color, castling, enPassant) {
  const legal = [];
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
function squareName(r, c) {
  return String.fromCharCode(97 + c) + (8 - r);
}
function getChessPositionKey(board, turn, castling, enPassant) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let rowStr = "";
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      rowStr += p ? `${p.color}${p.type}` : ".";
    }
    rows.push(rowStr);
  }
  let epStr = "-";
  if (enPassant) {
    const [epr, epc] = enPassant;
    const pawnRow = turn === "w" ? epr + 1 : epr - 1;
    const canCaptureEP = [-1, 1].some((dc) => {
      const pc = epc + dc;
      if (!inBounds(pawnRow, pc)) return false;
      const p = board[pawnRow][pc];
      if (!p || p.color !== turn || p.type !== "p") return false;
      const { nextBoard } = applyMoveOnBoard(board, {
        from: [pawnRow, pc],
        to: [epr, epc],
        isEnPassant: true
      });
      return !isKingInCheck(nextBoard, turn);
    });
    if (canCaptureEP) {
      epStr = `${epr},${epc}`;
    }
  }
  const cStr = `${castling.wK ? "K" : ""}${castling.wQ ? "Q" : ""}${castling.bK ? "k" : ""}${castling.bQ ? "q" : ""}`;
  return `${rows.join("/")}|${turn}|${cStr || "-"}|${epStr}`;
}
function isInsufficientMaterial(board) {
  const pieces = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.type === "k") continue;
      if (p.type === "p" || p.type === "r" || p.type === "q") return false;
      pieces.push({ color: p.color, type: p.type, sqColor: (r + c) % 2 });
    }
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1) return true;
  if (pieces.length === 2 && pieces[0].type === "b" && pieces[1].type === "b" && pieces[0].color !== pieces[1].color && pieces[0].sqColor === pieces[1].sqColor) {
    return true;
  }
  return false;
}
function executeChessMove(state, from, to, promotion) {
  const legalMoves = getLegalChessMoves(
    state.board,
    state.turn,
    state.castling,
    state.enPassant
  );
  const matched = legalMoves.find(
    (m) => m.from[0] === from[0] && m.from[1] === from[1] && m.to[0] === to[0] && m.to[1] === to[1] && (!m.promotion || m.promotion === (promotion || "q"))
  );
  if (!matched) {
    return { ok: false, error: "\uC720\uD6A8\uD558\uC9C0 \uC54A\uC740 \uCCB4\uC2A4 \uC218\uC785\uB2C8\uB2E4." };
  }
  const movingPiece = state.board[from[0]][from[1]];
  const { nextBoard, capturedType } = applyMoveOnBoard(state.board, matched);
  const nextCastling = { ...state.castling };
  if (movingPiece.type === "k") {
    if (movingPiece.color === "w") {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (movingPiece.type === "r") {
    if (from[0] === 7 && from[1] === 0) nextCastling.wQ = false;
    if (from[0] === 7 && from[1] === 7) nextCastling.wK = false;
    if (from[0] === 0 && from[1] === 0) nextCastling.bQ = false;
    if (from[0] === 0 && from[1] === 7) nextCastling.bK = false;
  }
  if (to[0] === 7 && to[1] === 0) nextCastling.wQ = false;
  if (to[0] === 7 && to[1] === 7) nextCastling.wK = false;
  if (to[0] === 0 && to[1] === 0) nextCastling.bQ = false;
  if (to[0] === 0 && to[1] === 7) nextCastling.bK = false;
  let nextEnPassant = null;
  if (movingPiece.type === "p" && Math.abs(to[0] - from[0]) === 2) {
    nextEnPassant = [(from[0] + to[0]) / 2, from[1]];
  }
  const nextTurn = state.turn === "w" ? "b" : "w";
  const nextHalfMoveClock = movingPiece.type === "p" || capturedType ? 0 : state.halfMoveClock + 1;
  const oppInCheck = isKingInCheck(nextBoard, nextTurn);
  const oppMoves = getLegalChessMoves(nextBoard, nextTurn, nextCastling, nextEnPassant);
  const nextPositionCounts = { ...state.positionCounts ?? {} };
  const posKey = getChessPositionKey(nextBoard, nextTurn, nextCastling, nextEnPassant);
  nextPositionCounts[posKey] = (nextPositionCounts[posKey] ?? 0) + 1;
  let winnerId = null;
  let winReason = null;
  if (oppMoves.length === 0) {
    if (oppInCheck) {
      winnerId = state.turn === "w" ? state.whiteId : state.blackId;
      winReason = "\uCCB4\uD06C\uBA54\uC774\uD2B8";
    } else {
      winnerId = "draw";
      winReason = "\uC2A4\uD14C\uC77C\uBA54\uC774\uD2B8 (\uBB34\uC2B9\uBD80)";
    }
  } else if (nextPositionCounts[posKey] >= 3) {
    winnerId = "draw";
    winReason = "3\uD68C \uB3D9\uD615 \uBC18\uBCF5 \uBB34\uC2B9\uBD80 (FIDE \uADDC\uCE59)";
  } else if (nextHalfMoveClock >= 100) {
    winnerId = "draw";
    winReason = "50\uC218 \uADDC\uCE59 \uBB34\uC2B9\uBD80 (FIDE \uADDC\uCE59)";
  } else if (isInsufficientMaterial(nextBoard)) {
    winnerId = "draw";
    winReason = "\uAE30\uBB3C \uBD80\uC871 \uBB34\uC2B9\uBD80 (FIDE \uADDC\uCE59)";
  }
  let notation = "";
  if (matched.isCastle === "K") notation = "O-O";
  else if (matched.isCastle === "Q") notation = "O-O-O";
  else {
    const pieceLetter = movingPiece.type === "p" ? capturedType ? squareName(from[0], from[1])[0] : "" : movingPiece.type.toUpperCase();
    const cap = capturedType ? "x" : "";
    const promo = matched.promotion ? `=${matched.promotion.toUpperCase()}` : "";
    notation = `${pieceLetter}${cap}${squareName(to[0], to[1])}${promo}`;
  }
  if (oppMoves.length === 0 && oppInCheck) notation += "#";
  else if (oppInCheck) notation += "+";
  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (capturedType) {
    if (state.turn === "w") capturedByWhite.push(capturedType);
    else capturedByBlack.push(capturedType);
  }
  const nextState = {
    ...state,
    board: nextBoard,
    turn: nextTurn,
    castling: nextCastling,
    enPassant: nextEnPassant,
    halfMoveClock: nextHalfMoveClock,
    fullMoveNumber: state.turn === "b" ? state.fullMoveNumber + 1 : state.fullMoveNumber,
    lastMove: { from, to },
    history: [
      ...state.history,
      {
        from,
        to,
        notation,
        color: state.turn,
        captured: capturedType,
        promotion: matched.promotion
      }
    ],
    capturedByWhite,
    capturedByBlack,
    inCheck: oppInCheck ? nextTurn : null,
    winnerId,
    winReason,
    turnDeadline: Date.now() + 6e4,
    positionCounts: nextPositionCounts,
    nextBotMoveAt: void 0
  };
  return { ok: true, nextState };
}
var PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 2e4
};
function evaluateBoard(board, aiColor) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
      const posBonus = (7 - centerDist) * (p.type === "p" ? 4 : 3);
      const val = PIECE_VALUES[p.type] + posBonus;
      score += p.color === aiColor ? val : -val;
    }
  }
  return score;
}
function pickBestChessBotMove(state) {
  const aiColor = state.turn;
  const oppColor = aiColor === "w" ? "b" : "w";
  const moves = getLegalChessMoves(
    state.board,
    aiColor,
    state.castling,
    state.enPassant
  );
  if (moves.length === 0) return null;
  let bestScore = -Infinity;
  let bestMoves = [];
  for (const mv of moves) {
    const { nextBoard } = applyMoveOnBoard(state.board, mv);
    const oppMoves = getLegalChessMoves(nextBoard, oppColor, state.castling, null);
    let worstReply = Infinity;
    if (oppMoves.length === 0) {
      worstReply = isKingInCheck(nextBoard, oppColor) ? 999999 : 0;
    } else {
      const rankedOpp = oppMoves.map((om) => {
        const cap = nextBoard[om.to[0]][om.to[1]];
        return { om, priority: cap ? PIECE_VALUES[cap.type] : 0 };
      }).sort((a, b) => b.priority - a.priority).slice(0, 14);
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

// api/_engine/gomokuLogic.ts
var GOMOKU_SIZE = 15;
function createEmptyGomokuBoard() {
  return Array.from(
    { length: GOMOKU_SIZE },
    () => Array(GOMOKU_SIZE).fill(0)
  );
}
var DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
];
function getLineAlongDirection(board, r, c, dr, dc, stone) {
  const line = [{ r, c }];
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
function checkGomokuWin(board, r, c, stone, renjuRules = true) {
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
function buildAxisWindow(board, r, c, dr, dc) {
  let str = "";
  for (let offset = -5; offset <= 5; offset++) {
    const nr = r + dr * offset;
    const nc = c + dc * offset;
    if (offset === 0) {
      str += "B";
    } else if (nr < 0 || nr >= GOMOKU_SIZE || nc < 0 || nc >= GOMOKU_SIZE) {
      str += "W";
    } else if (board[nr][nc] === 1) {
      str += "B";
    } else if (board[nr][nc] === 2) {
      str += "W";
    } else {
      str += ".";
    }
  }
  return str;
}
function formsExactFiveAtIndex(str, centerIdx = 5) {
  for (let start = 0; start <= str.length - 5; start++) {
    if (centerIdx < start || centerIdx > start + 4) continue;
    let allB = true;
    for (let k = 0; k < 5; k++) {
      if (str[start + k] !== "B") {
        allB = false;
        break;
      }
    }
    if (!allB) continue;
    const before = start > 0 ? str[start - 1] : "W";
    const after = start + 5 < str.length ? str[start + 5] : "W";
    if (before !== "B" && after !== "B") {
      return true;
    }
  }
  return false;
}
function countFoursInDirection(board, r, c, dr, dc) {
  const str = buildAxisWindow(board, r, c, dr, dc);
  const completingIndices = [];
  for (let i = 1; i <= 9; i++) {
    if (str[i] !== ".") continue;
    const testStr = str.slice(0, i) + "B" + str.slice(i + 1);
    if (formsExactFiveAtIndex(testStr, 5)) {
      completingIndices.push(i);
    }
  }
  if (completingIndices.length === 0) return 0;
  if (completingIndices.length === 2) {
    const [a, b] = completingIndices;
    if (b - a === 5 && str.slice(a + 1, b) === "BBBB") {
      return 1;
    }
  }
  return completingIndices.length;
}
function isOpenThreeInDirection(board, r, c, dr, dc, depth) {
  const str = buildAxisWindow(board, r, c, dr, dc);
  for (let i = 1; i <= 9; i++) {
    if (str[i] !== ".") continue;
    const testStr = str.slice(0, i) + "B" + str.slice(i + 1);
    for (let start = 0; start <= testStr.length - 6; start++) {
      if (testStr.slice(start, start + 6) !== ".BBBB.") continue;
      const before = start > 0 ? testStr[start - 1] : "W";
      const after = start + 6 < testStr.length ? testStr[start + 6] : "W";
      if (before !== "B" && after !== "B" && start + 1 <= 5 && 5 <= start + 4) {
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
function getRenjuForbiddenReasonInternal(board, r, c, depth) {
  if (board[r][c] !== 0) return null;
  board[r][c] = 1;
  let hasExactFive = false;
  let hasOverline = false;
  for (const [dr, dc] of DIRECTIONS) {
    const line = getLineAlongDirection(board, r, c, dr, dc, 1);
    if (line.length === 5) hasExactFive = true;
    else if (line.length >= 6) hasOverline = true;
  }
  if (hasExactFive) {
    board[r][c] = 0;
    return null;
  }
  if (hasOverline) {
    board[r][c] = 0;
    return "overline";
  }
  let fourCount = 0;
  for (const [dr, dc] of DIRECTIONS) {
    fourCount += countFoursInDirection(board, r, c, dr, dc);
    if (fourCount >= 2) {
      board[r][c] = 0;
      return "4-4";
    }
  }
  let openThreeCount = 0;
  for (const [dr, dc] of DIRECTIONS) {
    if (isOpenThreeInDirection(board, r, c, dr, dc, depth)) {
      openThreeCount++;
      if (openThreeCount >= 2) {
        board[r][c] = 0;
        return "3-3";
      }
    }
  }
  board[r][c] = 0;
  return null;
}
function getRenjuForbiddenReason(board, r, c) {
  return getRenjuForbiddenReasonInternal(board, r, c, 1);
}
function evaluatePointForStone(board, r, c, stone) {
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
    if (count === 5 || stone === 2 && count >= 5) total += 1e6;
    else if (count === 4 && openEnds === 2) total += 1e5;
    else if (count === 4 && openEnds === 1) total += 12e3;
    else if (count === 3 && openEnds === 2) total += 5e3;
    else if (count === 3 && openEnds === 1) total += 600;
    else if (count === 2 && openEnds === 2) total += 250;
    else if (count === 2 && openEnds === 1) total += 40;
    else if (openEnds === 2) total += 10;
  }
  return total;
}
function pickBestGomokuBotMove(board, botStone, renju33) {
  const oppStone = botStone === 1 ? 2 : 1;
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
  let bestMoves = [];
  for (let r = 0; r < GOMOKU_SIZE; r++) {
    for (let c = 0; c < GOMOKU_SIZE; c++) {
      if (board[r][c] !== 0) continue;
      if (botStone === 1 && renju33 && getRenjuForbiddenReason(board, r, c) !== null) {
        continue;
      }
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < GOMOKU_SIZE && nc >= 0 && nc < GOMOKU_SIZE && board[nr][nc] !== 0) {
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

// api/_engine/wordBanks.ts
var CATCHMIND_WORDS = [
  { word: "\uC0AC\uACFC", category: "\uC74C\uC2DD", templateId: "apple" },
  { word: "\uD53C\uC790", category: "\uC74C\uC2DD", templateId: "pizza" },
  { word: "\uC9D1", category: "\uC7A5\uC18C", templateId: "house" },
  { word: "\uC790\uB3D9\uCC28", category: "\uC0AC\uBB3C", templateId: "car" },
  { word: "\uC6B0\uC0B0", category: "\uC0AC\uBB3C", templateId: "umbrella" },
  { word: "\uACE0\uC591\uC774", category: "\uB3D9\uBB3C", templateId: "cat" },
  { word: "\uD0DC\uC591", category: "\uC790\uC5F0", templateId: "sun" },
  { word: "\uB85C\uCF13", category: "\uC6B0\uC8FC", templateId: "rocket" },
  { word: "\uC655\uAD00", category: "\uC0AC\uBB3C", templateId: "crown" },
  { word: "\uB098\uBB34", category: "\uC790\uC5F0", templateId: "tree" },
  { word: "\uB208\uC0AC\uB78C", category: "\uACA8\uC6B8", templateId: "snowman" },
  { word: "\uBB3C\uACE0\uAE30", category: "\uB3D9\uBB3C", templateId: "fish" },
  { word: "\uBCC4", category: "\uC790\uC5F0", templateId: "star" },
  { word: "\uD558\uD2B8", category: "\uAE30\uD638", templateId: "heart" },
  { word: "\uCEF5", category: "\uC0AC\uBB3C", templateId: "cup" },
  { word: "\uC2DC\uACC4", category: "\uC0AC\uBB3C", templateId: "clock" }
];
function buildBotDrawingStrokes(templateId) {
  const mk = (id, color, size, points) => ({
    id,
    color,
    size,
    points: points.map(([x, y]) => ({ x, y }))
  });
  switch (templateId) {
    case "apple":
      return [
        mk("s1", "#ef4444", 8, [
          [0.5, 0.3],
          [0.35, 0.28],
          [0.28, 0.45],
          [0.33, 0.68],
          [0.46, 0.75],
          [0.54, 0.75],
          [0.67, 0.68],
          [0.72, 0.45],
          [0.65, 0.28],
          [0.5, 0.3]
        ]),
        mk("s2", "#92400e", 6, [[0.5, 0.3], [0.52, 0.18]]),
        mk("s3", "#22c55e", 7, [[0.52, 0.2], [0.64, 0.16], [0.58, 0.25], [0.52, 0.2]])
      ];
    case "house":
      return [
        mk("s1", "#ef4444", 7, [[0.24, 0.46], [0.5, 0.2], [0.76, 0.46], [0.24, 0.46]]),
        mk("s2", "#f59e0b", 6, [[0.3, 0.46], [0.3, 0.78], [0.7, 0.78], [0.7, 0.46]]),
        mk("s3", "#92400e", 6, [[0.45, 0.78], [0.45, 0.58], [0.55, 0.58], [0.55, 0.78]])
      ];
    case "sun":
      return [
        mk("s1", "#facc15", 8, [
          [0.5, 0.32],
          [0.62, 0.38],
          [0.68, 0.5],
          [0.62, 0.62],
          [0.5, 0.68],
          [0.38, 0.62],
          [0.32, 0.5],
          [0.38, 0.38],
          [0.5, 0.32]
        ]),
        mk("s2", "#f97316", 5, [[0.5, 0.14], [0.5, 0.25]]),
        mk("s3", "#f97316", 5, [[0.5, 0.75], [0.5, 0.86]]),
        mk("s4", "#f97316", 5, [[0.14, 0.5], [0.25, 0.5]]),
        mk("s5", "#f97316", 5, [[0.75, 0.5], [0.86, 0.5]])
      ];
    case "umbrella":
      return [
        mk("s1", "#3b82f6", 8, [[0.22, 0.48], [0.32, 0.28], [0.5, 0.22], [0.68, 0.28], [0.78, 0.48], [0.22, 0.48]]),
        mk("s2", "#e4e4e7", 6, [[0.5, 0.22], [0.5, 0.74], [0.56, 0.8], [0.62, 0.74]])
      ];
    case "crown":
      return [
        mk("s1", "#f59e0b", 8, [
          [0.24, 0.68],
          [0.22, 0.34],
          [0.38, 0.52],
          [0.5, 0.26],
          [0.62, 0.52],
          [0.78, 0.34],
          [0.76, 0.68],
          [0.24, 0.68]
        ]),
        mk("s2", "#ef4444", 9, [[0.5, 0.56], [0.51, 0.56]])
      ];
    case "cat":
      return [
        mk("s1", "#e4e4e7", 6, [
          [0.34, 0.42],
          [0.32, 0.24],
          [0.44, 0.35],
          [0.56, 0.35],
          [0.68, 0.24],
          [0.66, 0.42],
          [0.7, 0.6],
          [0.58, 0.72],
          [0.42, 0.72],
          [0.3, 0.6],
          [0.34, 0.42]
        ]),
        mk("s2", "#38bdf8", 7, [[0.42, 0.5], [0.43, 0.5]]),
        mk("s3", "#38bdf8", 7, [[0.58, 0.5], [0.59, 0.5]]),
        mk("s4", "#f472b6", 5, [[0.22, 0.54], [0.34, 0.56]]),
        mk("s5", "#f472b6", 5, [[0.66, 0.56], [0.78, 0.54]])
      ];
    case "pizza":
      return [
        mk("s1", "#f59e0b", 8, [[0.5, 0.2], [0.26, 0.74], [0.74, 0.74], [0.5, 0.2]]),
        mk("s2", "#ef4444", 10, [[0.46, 0.48], [0.47, 0.48]]),
        mk("s3", "#ef4444", 10, [[0.56, 0.6], [0.57, 0.6]]),
        mk("s4", "#ef4444", 10, [[0.4, 0.64], [0.41, 0.64]])
      ];
    case "rocket":
      return [
        mk("s1", "#e4e4e7", 7, [[0.5, 0.16], [0.62, 0.36], [0.6, 0.68], [0.4, 0.68], [0.38, 0.36], [0.5, 0.16]]),
        mk("s2", "#ef4444", 7, [[0.38, 0.56], [0.26, 0.72], [0.4, 0.68]]),
        mk("s3", "#ef4444", 7, [[0.62, 0.56], [0.74, 0.72], [0.6, 0.68]]),
        mk("s4", "#f97316", 8, [[0.45, 0.72], [0.5, 0.86], [0.55, 0.72]])
      ];
    default:
      return [
        mk("s1", "#f59e0b", 7, [
          [0.5, 0.22],
          [0.66, 0.36],
          [0.68, 0.58],
          [0.5, 0.74],
          [0.32, 0.58],
          [0.34, 0.36],
          [0.5, 0.22]
        ]),
        mk("s2", "#38bdf8", 6, [[0.42, 0.46], [0.58, 0.46], [0.5, 0.6], [0.42, 0.46]])
      ];
  }
}
var PREFIX_PROMPTS = [
  { prefix: "\uC0AC", samples: ["\uC0AC\uACFC", "\uC0AC\uC790", "\uC0AC\uB791", "\uC0AC\uC804", "\uC0AC\uD0D5", "\uC0AC\uC9C4"] },
  { prefix: "\uBC14", samples: ["\uBC14\uB2E4", "\uBC14\uB098\uB098", "\uBC14\uB78C", "\uBC14\uC9C0", "\uBC14\uC704"] },
  { prefix: "\uACE0", samples: ["\uACE0\uC591\uC774", "\uACE0\uAD6C\uB9C8", "\uACE0\uB798", "\uACE0\uBBFC", "\uACE0\uCD94"] },
  { prefix: "\uB9C8", samples: ["\uB9C8\uC74C", "\uB9C8\uBC95", "\uB9C8\uC744", "\uB9C8\uC2A4\uD06C", "\uB9C8\uD53C\uC544"] },
  { prefix: "\uD558", samples: ["\uD558\uB298", "\uD558\uB9C8", "\uD558\uB8E8", "\uD558\uD2B8", "\uD558\uAD50"] },
  { prefix: "\uC6B0", samples: ["\uC6B0\uC8FC", "\uC6B0\uC0B0", "\uC6B0\uC720", "\uC6B0\uC815", "\uC6B0\uB9AC"] },
  { prefix: "\uCE74", samples: ["\uCE74\uBA54\uB77C", "\uCE74\uB4DC", "\uCE74\uD398", "\uCE74\uB808", "\uCE74\uCE74\uC624"] },
  { prefix: "\uAE30", samples: ["\uAE30\uCC28", "\uAE30\uB9B0", "\uAE30\uC5B5", "\uAE30\uBD84", "\uAE30\uD0C0"] },
  { prefix: "\uB3C4", samples: ["\uB3C4\uC2DC", "\uB3C4\uC11C\uAD00", "\uB3C4\uB11B", "\uB3C4\uC6C0", "\uB3C4\uC7A5"] },
  { prefix: "\uC218", samples: ["\uC218\uBC15", "\uC218\uC601", "\uC218\uD559", "\uC218\uC5C5", "\uC218\uC800"] }
];
var CHOSUNG_MAP = {
  \u3131: ["\u3131", "\u3132"],
  \u3134: ["\u3134"],
  \u3137: ["\u3137", "\u3138"],
  \u3139: ["\u3139"],
  \u3141: ["\u3141"],
  \u3142: ["\u3142", "\u3143"],
  \u3145: ["\u3145", "\u3146"],
  \u3147: ["\u3147"],
  \u3148: ["\u3148", "\u3149"],
  \u314A: ["\u314A"],
  \u314B: ["\u314B"],
  \u314C: ["\u314C"],
  \u314D: ["\u314D"],
  \u314E: ["\u314E"]
};
var CHOSUNG_LIST = [
  "\u3131",
  "\u3132",
  "\u3134",
  "\u3137",
  "\u3138",
  "\u3139",
  "\u3141",
  "\u3142",
  "\u3143",
  "\u3145",
  "\u3146",
  "\u3147",
  "\u3148",
  "\u3149",
  "\u314A",
  "\u314B",
  "\u314C",
  "\u314D",
  "\u314E"
];
function getChosung(word) {
  let out = "";
  for (const ch of word) {
    const code = ch.charCodeAt(0);
    if (code >= 44032 && code <= 55203) {
      const idx = Math.floor((code - 44032) / 588);
      out += CHOSUNG_LIST[idx];
    } else {
      out += ch;
    }
  }
  return out;
}
var CHOSUNG_PROMPTS = [
  { chosung: "\u3131\u3148", samples: ["\uAC10\uC790", "\uACFC\uC790", "\uAC00\uC871", "\uAE40\uC7A5", "\uAD6C\uC870", "\uACF5\uC8FC", "\uAC70\uC9D3"] },
  { chosung: "\u3145\u3131", samples: ["\uC0AC\uACFC", "\uC2DC\uAC04", "\uC138\uACC4", "\uC18C\uAE08", "\uC218\uAC74", "\uC120\uBB3C", "\uC131\uACF5"] },
  { chosung: "\u3142\u3134", samples: ["\uBE44\uB204", "\uBD84\uB178", "\uBC14\uB298", "\uBC30\uB0AD", "\uBD04\uB0A0"] },
  { chosung: "\u314E\u3131", samples: ["\uD55C\uAD6D", "\uD559\uAD50", "\uD55C\uAC15", "\uD669\uAE08", "\uD574\uACE8"] },
  { chosung: "\u3147\u3139", samples: ["\uC624\uB9AC", "\uC6B0\uB9AC", "\uC720\uB9AC", "\uC5EC\uB984", "\uC5BC\uC74C", "\uC694\uB9AC"] },
  { chosung: "\u3141\u3148", samples: ["\uBAA8\uC790", "\uBB38\uC790", "\uBB38\uC81C", "\uBA3C\uC9C0", "\uB9E5\uC8FC"] }
];
function generateBombPrompt() {
  const roll = Math.random();
  if (roll < 0.38) {
    const a = Math.floor(Math.random() * 45) + 12;
    const b = Math.floor(Math.random() * 35) + 8;
    const isMul = Math.random() < 0.35;
    if (isMul) {
      const m1 = Math.floor(Math.random() * 11) + 4;
      const m2 = Math.floor(Math.random() * 9) + 3;
      return {
        kind: "math",
        display: `${m1} \xD7 ${m2}`,
        subtext: "\uC815\uB2F5 \uC22B\uC790\uB97C \uC785\uB825\uD558\uC138\uC694!",
        expectedTarget: `math:${m1 * m2}`,
        sampleAnswers: [String(m1 * m2)]
      };
    }
    return {
      kind: "math",
      display: `${a} + ${b}`,
      subtext: "\uC815\uB2F5 \uC22B\uC790\uB97C \uC785\uB825\uD558\uC138\uC694!",
      expectedTarget: `math:${a + b}`,
      sampleAnswers: [String(a + b)]
    };
  }
  if (roll < 0.72) {
    const pick2 = PREFIX_PROMPTS[Math.floor(Math.random() * PREFIX_PROMPTS.length)];
    return {
      kind: "prefix",
      display: `"${pick2.prefix}" \uC2DC\uC791 \uB2E8\uC5B4`,
      subtext: `'${pick2.prefix}'(\uC73C)\uB85C \uC2DC\uC791\uD558\uB294 2\uAE00\uC790 \uC774\uC0C1 \uB2E8\uC5B4`,
      expectedTarget: `prefix:${pick2.prefix}`,
      sampleAnswers: pick2.samples
    };
  }
  const pick = CHOSUNG_PROMPTS[Math.floor(Math.random() * CHOSUNG_PROMPTS.length)];
  return {
    kind: "chosung",
    display: `\uCD08\uC131 "${pick.chosung}"`,
    subtext: "\uCD08\uC131\uC5D0 \uB9DE\uB294 2\uAE00\uC790 \uB2E8\uC5B4\uB97C \uC785\uB825\uD558\uC138\uC694!",
    expectedTarget: `chosung:${pick.chosung}`,
    sampleAnswers: pick.samples
  };
}
function validateBombAnswer(expectedTarget, rawInput) {
  const input = rawInput.trim();
  if (!input) return false;
  const [kind, target] = expectedTarget.split(":");
  if (kind === "math") {
    return input === target;
  }
  if (kind === "prefix") {
    return input.length >= 2 && input.startsWith(target) && /^[가-힣]+$/.test(input);
  }
  if (kind === "chosung") {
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
var DUEUM_MAP = {
  // ㄴ -> ㅇ
  \uB140: "\uC5EC",
  \uB1E8: "\uC694",
  \uB274: "\uC720",
  \uB2C8: "\uC774",
  \uB144: "\uC5F0",
  \uB150: "\uC5FC",
  \uB155: "\uC601",
  // ㄹ -> ㅇ
  \uB7B4: "\uC57C",
  \uB824: "\uC5EC",
  \uB840: "\uC608",
  \uB8CC: "\uC694",
  \uB958: "\uC720",
  \uB9AC: "\uC774",
  \uB7C9: "\uC591",
  \uB825: "\uC5ED",
  \uB828: "\uC5F0",
  \uB82C: "\uC5F4",
  \uB834: "\uC5FC",
  \uB835: "\uC5FD",
  \uB839: "\uC601",
  \uB9BD: "\uC785",
  \uB9B0: "\uC778",
  \uB9BC: "\uC784",
  \uB9B4: "\uC77C",
  \uB9AD: "\uC775",
  \uB9BF: "\uC787",
  \uB9C1: "\uC789",
  \uB96D: "\uC735",
  // ㄹ -> ㄴ
  \uB77C: "\uB098",
  \uB77D: "\uB099",
  \uB780: "\uB09C",
  \uB784: "\uB0A0",
  \uB78C: "\uB0A8",
  \uB78D: "\uB0A9",
  \uB791: "\uB0AD",
  \uB798: "\uB0B4",
  \uB7AD: "\uB0C9",
  \uB85C: "\uB178",
  \uB85D: "\uB179",
  \uB860: "\uB17C",
  \uB871: "\uB18D",
  \uB1CC: "\uB1CC",
  \uB8B0: "\uB1CC",
  \uB8E8: "\uB204",
  \uB8E9: "\uB205",
  \uB8EC: "\uB208",
  \uB8F0: "\uB20C",
  \uB974: "\uB290",
  \uB975: "\uB291",
  \uB978: "\uB294",
  \uB97C: "\uB298",
  \uB984: "\uB2A0",
  \uB989: "\uB2A5"
};
function getAllowedWordChainStarts(lastChar) {
  const code = lastChar.charCodeAt(0);
  let dueum = DUEUM_MAP[lastChar];
  if (code >= 44032 && code <= 55203) {
    const offset = code - 44032;
    const cho = Math.floor(offset / 588);
    const jung = Math.floor(offset % 588 / 28);
    const jong = offset % 28;
    if (cho === 2 && (jung === 6 || jung === 12 || jung === 17 || jung === 20)) {
      dueum = String.fromCharCode(44032 + (11 * 21 + jung) * 28 + jong);
    } else if (cho === 5 && (jung === 2 || jung === 6 || jung === 7 || jung === 12 || jung === 17 || jung === 20)) {
      dueum = String.fromCharCode(44032 + (11 * 21 + jung) * 28 + jong);
    } else if (cho === 5 && (jung === 0 || jung === 1 || jung === 8 || jung === 11 || jung === 13 || jung === 18)) {
      dueum = String.fromCharCode(44032 + (2 * 21 + jung) * 28 + jong);
    }
  }
  return dueum && dueum !== lastChar ? [lastChar, dueum] : [lastChar];
}
var WORDCHAIN_STARTERS = [
  "\uC0AC\uACFC",
  "\uBC14\uB098\uB098",
  "\uACE0\uC591\uC774",
  "\uCEF4\uD4E8\uD130",
  "\uB3C4\uC11C\uAD00",
  "\uC790\uB3D9\uCC28",
  "\uBE44\uD589\uAE30",
  "\uBB34\uC9C0\uAC1C",
  "\uC790\uC804\uAC70",
  "\uCE74\uBA54\uB77C",
  "\uD53C\uC544\uB178",
  "\uD558\uB298",
  "\uC6B0\uC8FC\uC120",
  "\uCD08\uCF5C\uB9BF",
  "\uC120\uBB3C",
  "\uB178\uD2B8\uBD81",
  "\uD638\uB791\uC774",
  "\uC218\uBC15",
  "\uB3C4\uD1A0\uB9AC",
  "\uAC70\uC6B8",
  "\uC18C\uB098\uBB34",
  "\uC0AC\uB2E4\uB9AC",
  "\uBC14\uB2E4",
  "\uBC14\uB78C",
  "\uAE30\uCC28"
];
var MANNER_DEAD_END_SYLLABLES = /* @__PURE__ */ new Set([
  "\uB158",
  "\uB284",
  "\uB4D0",
  "\uBBB4",
  "\uBE00",
  "\uC298",
  "\uD2AC",
  "\uD514",
  "\uB987",
  "\uB801",
  "\uB98E",
  "\uAFBC",
  "\uCB5D",
  "\uAC39",
  "\uAC8D",
  "\uCF01",
  "\uD019",
  "\uAD35",
  "\uB045",
  "\uB2A3",
  "\uB4C1",
  "\uB761",
  "\uB8DF",
  "\uBBB7",
  "\uBE1F",
  "\uC299",
  "\uC757",
  "\uC951",
  "\uCC0E",
  "\uD281",
  "\uD517",
  "\uD763",
  "\uC2AD",
  "\uC754",
  "\uD290",
  "\uB08F",
  "\uB783",
  "\uBE28",
  "\uC2B3",
  "\uC9EF",
  "\uD083",
  "\uD4D0",
  "\uC20C",
  "\uC4D4",
  "\uC505",
  "\uC596",
  "\uC618",
  "\uC650",
  "\uC731",
  "\uC7D8",
  "\uC88D",
  "\uC934",
  "\uCB74",
  "\uCBE9",
  "\uCC70",
  "\uCD19",
  "\uCDF9",
  "\uD07F",
  "\uD13A",
  "\uD164",
  "\uD1D8",
  "\uD303",
  "\uD348",
  "\uD3B2",
  "\uD408",
  "\uD464",
  "\uD4D4",
  "\uD774"
]);
function isMannerDeadEndChar(ch) {
  return MANNER_DEAD_END_SYLLABLES.has(ch);
}
function getWordChainPoints(wordLength) {
  if (wordLength >= 6) return 150;
  if (wordLength === 5) return 90;
  if (wordLength === 4) return 50;
  if (wordLength === 3) return 25;
  return 10;
}
var WORDCHAIN_BOT_POOL = [
  "\uC0AC\uACFC",
  "\uACFC\uC790",
  "\uC790\uC804\uAC70",
  "\uAC70\uC6B8",
  "\uC6B8\uD0C0\uB9AC",
  "\uB9AC\uBCF8",
  "\uC774\uBC1C\uC18C",
  "\uC18C\uB098\uBB34",
  "\uBB34\uC9C0\uAC1C",
  "\uAC1C\uAD6C\uB9AC",
  "\uBC14\uB098\uB098",
  "\uB098\uBE44",
  "\uBE44\uD589\uAE30",
  "\uAE30\uCC28",
  "\uCC28\uD45C",
  "\uD45C\uBC94",
  "\uBC94\uACE0\uB798",
  "\uB798\uD37C",
  "\uD37C\uC990",
  "\uC990\uAC70\uC6C0",
  "\uACE0\uC591\uC774",
  "\uC774\uC57C\uAE30",
  "\uAE30\uB9B0",
  "\uC778\uD615",
  "\uD615\uAD11\uB4F1",
  "\uB4F1\uB300",
  "\uB300\uB098\uBB34",
  "\uBB34\uAD81\uD654",
  "\uD654\uBD84",
  "\uBD84\uC218",
  "\uCEF4\uD4E8\uD130",
  "\uD130\uB110",
  "\uB110\uB6F0\uAE30",
  "\uAE30\uC5B5",
  "\uC5B5\uC0C8",
  "\uC0C8\uC6B0",
  "\uC6B0\uC0B0",
  "\uC0B0\uCC45",
  "\uCC45\uC0C1",
  "\uC0C1\uC5B4",
  "\uB3C4\uC11C\uAD00",
  "\uAD00\uB78C\uCC28",
  "\uCC28\uACE0",
  "\uACE0\uAD6C\uB9C8",
  "\uB9C8\uC74C",
  "\uC74C\uC545",
  "\uC545\uAE30",
  "\uAE30\uD0C0",
  "\uD0C0\uC774\uC5B4",
  "\uC5B4\uBB35",
  "\uC790\uB3D9\uCC28",
  "\uB3D9\uD654",
  "\uD654\uC694\uC77C",
  "\uC77C\uAE30",
  "\uAE30\uBD84",
  "\uBD84\uD544",
  "\uD544\uD1B5",
  "\uD1B5\uB098\uBB34",
  "\uBB34\uB300",
  "\uB300\uD1B5\uB839",
  "\uD558\uB298",
  "\uB298\uBCF4",
  "\uBCF4\uBB3C",
  "\uBB3C\uACE0\uAE30",
  "\uAE30\uC0C1\uCCAD",
  "\uCCAD\uC18C\uAE30",
  "\uAE30\uC801",
  "\uC801\uAE08",
  "\uAE08\uC694\uC77C",
  "\uC77C\uCD9C",
  "\uD53C\uC544\uB178",
  "\uB178\uB798",
  "\uB798\uB514\uC2DC",
  "\uC2DC\uACC4",
  "\uACC4\uB2E8",
  "\uB2E8\uCD94",
  "\uCD94\uC5B5",
  "\uC5B5\uC591",
  "\uC591\uB9D0",
  "\uB9D0\uD48D\uC120",
  "\uC120\uBB3C",
  "\uBB3C\uAC10",
  "\uAC10\uC790",
  "\uC790\uB450",
  "\uB450\uBD80",
  "\uBD80\uCC44",
  "\uCC44\uC18C",
  "\uC18C\uB77C",
  "\uB77C\uB514\uC624",
  "\uC624\uB9AC",
  "\uB098\uD314",
  "\uD314\uCC0C",
  "\uCC0C\uAC1C",
  "\uAC1C\uBBF8",
  "\uBBF8\uC220\uAD00",
  "\uAD00\uAC1D",
  "\uAC1D\uC2E4",
  "\uC2E4\uC218",
  "\uC218\uBC15",
  "\uBC15\uC218",
  "\uC218\uC601",
  "\uC601\uD654",
  "\uD654\uC0B0",
  "\uC0B0\uC18C",
  "\uC18C\uAE08",
  "\uAE08\uBD95\uC5B4",
  "\uC5B4\uB9B0\uC774",
  "\uC774\uBD88",
  "\uBD88\uAF43",
  "\uAF43\uBCD1",
  "\uC6B0\uC8FC\uC120",
  "\uC120\uD48D\uAE30",
  "\uAE30\uB465",
  "\uB465\uC9C0",
  "\uC9C0\uAD6C",
  "\uAD6C\uB984",
  "\uC74C\uC2DD",
  "\uC2DD\uB2F9",
  "\uB2F9\uADFC",
  "\uADFC\uC721",
  "\uC721\uAD50",
  "\uAD50\uC2E4",
  "\uC2E4\uB0B4\uD654",
  "\uD654\uC7A5\uC2E4",
  "\uC2E4\uD06C",
  "\uD06C\uB9BC",
  "\uC784\uAE08",
  "\uAE08\uBC18\uC9C0",
  "\uC5EC\uC6B0",
  "\uC6B0\uC720",
  "\uC720\uB9AC",
  "\uC774\uC720",
  "\uC720\uCE58\uC6D0",
  "\uC6D0\uC22D\uC774",
  "\uC774\uBAA8",
  "\uBAA8\uC790",
  "\uC790\uC11D",
  "\uC11D\uC591",
  "\uC591\uD30C",
  "\uD30C\uB3C4",
  "\uB3C4\uC2DC",
  "\uC2DC\uC7A5",
  "\uC7A5\uBBF8",
  "\uBBF8\uC18C",
  "\uC18C\uC124",
  "\uC124\uD0D5",
  "\uD0D5\uC218\uC721",
  "\uC721\uC9C0",
  "\uC9C0\uC6B0\uAC1C",
  "\uAC1C\uB098\uB9AC",
  "\uB098\uCE68\uBC18",
  "\uBC18\uC9C0",
  "\uC9C0\uB3C4",
  "\uB3C4\uB11B",
  "\uD0A4\uC704",
  "\uC704\uC131",
  "\uC131\uACF5",
  "\uACF5\uCC45",
  "\uCC45\uBC29",
  "\uBC29\uD328",
  "\uD328\uC158",
  "\uC778\uC0BC",
  "\uC0BC\uACB9\uC0B4",
  "\uC0B4\uAD6C",
  "\uAD6C\uB450",
  "\uB204\uB098",
  "\uB098\uBB34",
  "\uBB34\uAC8C",
  "\uAC8C\uC784",
  "\uC784\uBB34",
  "\uBB34\uC6A9",
  "\uC6A9\uAE30",
  "\uAE30\uC801",
  "\uB099\uD0C0",
  "\uB099\uC5FD",
  "\uC5FD\uC11C",
  "\uC11C\uC6B8",
  "\uC6B8\uC74C",
  "\uC74C\uB8CC\uC218",
  "\uC218\uAC74",
  "\uAC74\uBB3C",
  "\uBB3C\uBCD1",
  "\uBCD1\uC6D0",
  "\uC6D0\uBC18",
  "\uBC18\uCC2C",
  "\uCC2C\uBB3C",
  "\uBB3C\uBC29\uC6B8",
  "\uC6B8\uC0B0",
  "\uC0B0\uD0C0",
  "\uD0C0\uC870",
  "\uC870\uAC1C",
  "\uAC1C\uC120",
  "\uC120\uC0DD\uB2D8",
  "\uC790\uAC08",
  "\uAC08\uB9E4\uAE30",
  "\uAE30\uC068",
  "\uC774\uC2AC",
  "\uC2AC\uB9AC\uD37C",
  "\uD37C\uB808\uC774\uB4DC",
  "\uB4DC\uB7FC",
  "\uC8FC\uC2A4",
  "\uC2A4\uC6E8\uD130",
  "\uC608\uC758",
  "\uC758\uC790",
  "\uC790\uC2E0\uAC10",
  "\uAC10\uAE30",
  "\uAE30\uB984",
  "\uB2A5\uB825",
  "\uC5ED\uC0AC",
  "\uC0AC\uC804",
  "\uC804\uAD6C",
  "\uAD6C\uC2AC",
  "\uC2AC\uD514",
  "\uC74C\uC131",
  "\uC131\uC801",
  "\uC801\uB3C4",
  "\uB3C4\uC7A5",
  "\uC7A5\uAC11",
  "\uAC11\uC637",
  "\uC637\uC7A5",
  "\uC7A5\uB09C\uAC10",
  "\uB178\uD2B8\uBD81",
  "\uBD81\uADF9",
  "\uADF9\uC7A5",
  "\uC7A5\uC5B4",
  "\uC5B4\uAE68",
  "\uAE68\uB2EC\uC74C",
  "\uC74C\uD45C",
  "\uD45C\uC9C0\uD310",
  "\uD310\uB2E4",
  "\uB2E4\uB78C\uC950",
  "\uC950\uD3EC",
  "\uD3EC\uB3C4",
  "\uB3C4\uD1A0\uB9AC",
  "\uB9AC\uBAA8\uCEE8",
  "\uCEE8\uBC84\uC2A4",
  "\uBC84\uC2A4",
  "\uC2A4\uCF00\uC774\uD2B8",
  "\uD2B8\uB7ED",
  "\uB7ED\uBE44",
  "\uBE44\uB204",
  "\uB204\uB8FD\uC9C0",
  "\uC9C0\uAC11",
  "\uAC11\uD310",
  "\uD310\uC0AC",
  "\uC0AC\uC790",
  "\uC790\uBB3C\uC1E0",
  "\uC1E0\uACE0\uAE30",
  "\uAE30\uCC28\uD45C",
  "\uD45C\uC815",
  "\uC815\uC6D0",
  "\uC6D0\uD53C\uC2A4",
  "\uC2A4\uD53C\uCEE4",
  "\uCEE4\uD53C",
  "\uD53C\uC790",
  "\uB450\uB8E8\uBBF8",
  "\uBBF8\uC5ED",
  "\uC5ED\uC804",
  "\uC804\uCC28",
  "\uCC28\uC120",
  "\uC120\uC778\uC7A5",
  "\uC7A5\uB3C5\uB300",
  "\uB300\uBB38",
  "\uBB38\uC5B4",
  "\uC5B4\uBA38\uB2C8",
  "\uB2C8\uD2B8",
  "\uD2B8\uB9AC",
  "\uC774\uC0C1\uD615",
  "\uD615\uC81C",
  "\uC81C\uBE44",
  "\uBE44\uB458\uAE30",
  "\uAE30\uB150\uC77C",
  "\uC77C\uC694\uC77C",
  "\uC694\uB9AC",
  "\uB9AC\uB354",
  "\uB354\uC704",
  "\uC704\uD5D8",
  "\uD5D8\uB85C",
  "\uB178\uC744",
  "\uC744\uC9C0\uB85C",
  "\uB178\uB8E8",
  "\uB204\uB9AC",
  "\uC774\uC6C3",
  "\uC6C3\uC74C",
  "\uC74C\uC815",
  "\uC815\uB2F5",
  "\uB2F5\uC7A5",
  "\uC7A5\uAD70",
  "\uAD70\uACE0\uAD6C\uB9C8",
  "\uB9C8\uBC95\uC0AC",
  "\uC0AC\uD0D5",
  "\uD0D5\uC57D",
  "\uC57D\uC18D",
  "\uC18D\uB3C4",
  "\uB3C4\uB9C8",
  "\uB9C8\uC2A4\uD06C",
  "\uD06C\uAE30",
  "\uB0A8\uC790",
  "\uB0A8\uC0B0",
  "\uC0B0\uD638",
  "\uD638\uB791\uC774",
  "\uC774\uAE00\uB8E8",
  "\uB8E8\uBE44",
  "\uBE44\uBE54\uBC25",
  "\uBC25\uC0C1",
  "\uC0C1\uCD94",
  "\uCD94\uC11D",
  "\uC11D\uB958",
  "\uC720\uC131",
  "\uB18D\uAD6C",
  "\uB18D\uC7A5",
  "\uB179\uCC28",
  "\uB17C\uB9AC",
  "\uB208\uC0AC\uB78C",
  "\uB208\uBB3C",
  "\uB0B4\uC77C",
  "\uB0C4\uBE44",
  "\uB0C9\uBA74",
  "\uBA74\uB3C4\uAE30",
  "\uC544\uC774\uC2A4\uD06C\uB9BC",
  "\uB300\uD55C\uBBFC\uAD6D",
  "\uC6B0\uC8FC\uC815\uAC70\uC7A5",
  "\uD53C\uACA8\uC2A4\uCF00\uC774\uD305",
  "\uD504\uB85C\uADF8\uB798\uBA38",
  "\uACE0\uC18D\uB3C4\uB85C",
  "\uB3C4\uAE68\uBE44\uBC29\uB9DD\uC774"
];
function pickWordChainBotWord(requiredChars, usedWords, mannerMode = true) {
  const candidates = WORDCHAIN_BOT_POOL.filter(
    (w) => w.length >= 2 && !usedWords.has(w) && requiredChars.some((ch) => w.startsWith(ch)) && (!mannerMode || !isMannerDeadEndChar(w[w.length - 1]))
  );
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
var LIAR_CATEGORIES = [
  {
    category: "\uC74C\uC2DD",
    words: ["\uAE40\uCE58\uCC0C\uAC1C", "\uB5A1\uBCF6\uC774", "\uC0BC\uACB9\uC0B4", "\uCD08\uBC25", "\uCE58\uD0A8", "\uD30C\uC2A4\uD0C0", "\uBE44\uBE54\uBC25", "\uD53C\uC790", "\uB77C\uBA74", "\uBD95\uC5B4\uBE75"],
    citizenHints: {
      \uAE40\uCE58\uCC0C\uAC1C: ["\uBCF4\uAE00\uBCF4\uAE00 \uB053\uC5EC\uC11C \uBC25\uC774\uB791 \uBA39\uC73C\uBA74 \uCD5C\uACE0\uC608\uC694.", "\uBE68\uAC04 \uAD6D\uBB3C\uC774 \uD3EC\uC778\uD2B8\uC778 \uD55C\uAD6D \uB300\uD45C \uBA54\uB274\uC785\uB2C8\uB2E4."],
      \uB5A1\uBCF6\uC774: ["\uB9E4\uCF64\uB2EC\uCF64\uD55C \uC18C\uC2A4\uC5D0 \uC5B4\uBB35\uC774 \uC798 \uC5B4\uC6B8\uB824\uC694.", "\uBD84\uC2DD\uC9D1\uC5D0\uC11C \uC808\uB300 \uBE60\uC9C8 \uC218 \uC5C6\uB294 \uBA54\uB274\uC785\uB2C8\uB2E4."],
      \uC0BC\uACB9\uC0B4: ["\uBD88\uD310 \uC704\uC5D0\uC11C \uC9C0\uAE00\uC9C0\uAE00 \uAD6C\uC6CC \uBA39\uC5B4\uC694.", "\uC0C1\uCD94\uC308\uC774\uB791 \uB9C8\uB298\uC774 \uAF2D \uD544\uC694\uD574\uC694."],
      \uCD08\uBC25: ["\uBC25 \uC704\uC5D0 \uC2E0\uC120\uD55C \uC7AC\uB8CC\uAC00 \uC62C\uB77C\uAC00\uC694.", "\uAC04\uC7A5\uC5D0 \uC0B4\uC9DD \uCC0D\uC5B4 \uBA39\uC73C\uBA74 \uB9DB\uC788\uC2B5\uB2C8\uB2E4."],
      \uCE58\uD0A8: ["\uBC14\uC0AD\uD55C \uAECD\uC9C8\uC5D0 \uCF5C\uB77C\uB098 \uB9E5\uC8FC\uB791 \uC798 \uC5B4\uC6B8\uB824\uC694.", "\uBC30\uB2EC\uB85C \uC57C\uC2DD \uC2DC\uD0AC \uB54C 1\uC21C\uC704\uB85C \uB5A0\uC62C\uB77C\uC694."],
      \uD30C\uC2A4\uD0C0: ["\uD3EC\uD06C\uB85C \uB3CC\uB3CC \uB9D0\uC544 \uBA39\uB294 \uBA74 \uC694\uB9AC\uC608\uC694.", "\uD06C\uB9BC\uC774\uB098 \uD1A0\uB9C8\uD1A0 \uC18C\uC2A4\uB97C \uC790\uC8FC \uC501\uB2C8\uB2E4."],
      \uBE44\uBE54\uBC25: ["\uC5EC\uB7EC \uB098\uBB3C\uC744 \uB123\uACE0 \uC4F1\uC4F1 \uBE44\uBCBC \uBA39\uC5B4\uC694.", "\uACE0\uCD94\uC7A5\uC774\uB791 \uCC38\uAE30\uB984 \uD5A5\uC774 \uC88B\uC2B5\uB2C8\uB2E4."],
      \uD53C\uC790: ["\uB3D9\uADF8\uB780 \uD310\uC744 \uC870\uAC01\uB0B4\uC11C \uB098\uB220 \uBA39\uC5B4\uC694.", "\uCE58\uC988\uAC00 \uCB49 \uB298\uC5B4\uB098\uB294 \uAC8C \uB9E4\uB825\uC774\uC5D0\uC694."],
      \uB77C\uBA74: ["\uBB3C \uB053\uC774\uACE0 3~4\uBD84\uC774\uBA74 \uAE08\uBC29 \uC644\uC131\uB3FC\uC694.", "\uBC24\uC5D0 \uBA39\uC73C\uBA74 \uC720\uB3C5 \uB354 \uB9DB\uC788\uAC8C \uB290\uAEF4\uC838\uC694."],
      \uBD95\uC5B4\uBE75: ["\uACA8\uC6B8 \uAE38\uAC70\uB9AC\uC5D0\uC11C \uC885\uC774\uBD09\uD22C\uC5D0 \uB2F4\uC544 \uD314\uC544\uC694.", "\uBA38\uB9AC\uBD80\uD130 \uBA39\uC744\uC9C0 \uAF2C\uB9AC\uBD80\uD130 \uBA39\uC744\uC9C0 \uAC08\uB9AC\uC8E0."]
    },
    vagueHints: ["\uB530\uB73B\uD560 \uB54C \uBA39\uC73C\uBA74 \uC815\uB9D0 \uB9DB\uC788\uACE0 \uC778\uAE30 \uB9CE\uC740 \uC74C\uC2DD\uC774\uC5D0\uC694.", "\uCE5C\uAD6C\uB4E4\uACFC \uBAA8\uC5EC\uC11C \uBA39\uAE30 \uB531 \uC88B\uC740 \uBA54\uB274\uC785\uB2C8\uB2E4."]
  },
  {
    category: "\uB3D9\uBB3C",
    words: ["\uD3AD\uADC4", "\uAE30\uB9B0", "\uCF54\uB07C\uB9AC", "\uACE0\uB798", "\uC0AC\uC790", "\uD310\uB2E4", "\uACE0\uC2B4\uB3C4\uCE58", "\uCE74\uBA5C\uB808\uC628", "\uCE58\uD0C0", "\uB3CC\uACE0\uB798"],
    citizenHints: {
      \uD3AD\uADC4: ["\uB4A4\uB6B1\uB4A4\uB6B1 \uAC77\uB294 \uBAA8\uC2B5\uC774 \uC544\uC8FC \uADC0\uC5EC\uC6CC\uC694.", "\uCD94\uC6B4 \uACF3\uC5D0 \uC0B4\uC9C0\uB9CC \uC218\uC601 \uC2E4\uB825\uC774 \uB300\uB2E8\uD569\uB2C8\uB2E4."],
      \uAE30\uB9B0: ["\uB192\uC740 \uB098\uBB47\uC78E\uB3C4 \uAC70\uB72C\uD788 \uBA39\uC744 \uC218 \uC788\uC5B4\uC694.", "\uD2B9\uC720\uC758 \uBB34\uB2AC\uC640 \uAE34 \uC2E4\uB8E8\uC5E3\uC774 \uD2B9\uC9D5\uC785\uB2C8\uB2E4."],
      \uCF54\uB07C\uB9AC: ["\uBAB8\uC9D1\uC774 \uC544\uC8FC \uD06C\uACE0 \uBB3C\uC744 \uBFDC\uC744 \uC218\uB3C4 \uC788\uC5B4\uC694.", "\uAE34 \uBD80\uBD84\uC744 \uC190\uCC98\uB7FC \uC790\uC720\uC790\uC7AC\uB85C \uC501\uB2C8\uB2E4."],
      \uACE0\uB798: ["\uBC14\uB2E4\uC5D0\uC11C \uC0B4\uC9C0\uB9CC \uBB3C\uACE0\uAE30\uAC00 \uC544\uB2C8\uB77C \uD3EC\uC720\uB958\uC608\uC694.", "\uC5C4\uCCAD\uB098\uAC8C \uD070 \uBAB8\uC9D1\uC73C\uB85C \uBB3C\uC744 \uBFDC\uC5B4 \uC62C\uB824\uC694."],
      \uC0AC\uC790: ["\uCD08\uC6D0\uC758 \uC655\uC73C\uB85C \uBD88\uB9AC\uB294 \uB9F9\uC218\uC608\uC694.", "\uC218\uCEF7\uC740 \uD48D\uC131\uD55C \uAC08\uAE30\uAC00 \uBA4B\uC9D1\uB2C8\uB2E4."],
      \uD310\uB2E4: ["\uD751\uBC31 \uBB34\uB2AC\uAC00 \uB9E4\uB825\uC801\uC774\uACE0 \uB300\uB098\uBB34\uB97C \uC88B\uC544\uD574\uC694.", "\uB290\uAE0B\uD558\uAC8C \uB4B9\uAD6C\uB294 \uBAA8\uC2B5\uC774 \uC778\uAE30 \uB9CC\uC810\uC785\uB2C8\uB2E4."],
      \uACE0\uC2B4\uB3C4\uCE58: ["\uB4F1 \uCABD\uC774 \uC544\uC8FC \uBFB0\uC871\uD574\uC11C \uC870\uC2EC\uD574\uC57C \uD574\uC694.", "\uC704\uD5D8\uD558\uBA74 \uBAB8\uC744 \uB3D9\uADF8\uB797\uAC8C \uB9D0\uC544\uBC84\uB9BD\uB2C8\uB2E4."],
      \uCE74\uBA5C\uB808\uC628: ["\uC8FC\uBCC0 \uD658\uACBD\uC5D0 \uB530\uB77C \uC0C9\uAE54\uC744 \uBC14\uAFC0 \uC218 \uC788\uC5B4\uC694.", "\uB208\uC774 \uC591\uCABD \uB530\uB85C \uC6C0\uC9C1\uC774\uB294 \uAC8C \uC2E0\uAE30\uD569\uB2C8\uB2E4."],
      \uCE58\uD0C0: ["\uC721\uC9C0 \uB3D9\uBB3C \uC911\uC5D0\uC11C \uB2EC\uB9AC\uAE30 \uC18D\uB3C4\uAC00 \uCD5C\uACE0\uC608\uC694.", "\uB208 \uBC11\uC5D0 \uAC80\uC740 \uC904\uBB34\uB2AC\uAC00 \uC788\uC5B4\uC694."],
      \uB3CC\uACE0\uB798: ["\uC9C0\uB2A5\uC774 \uB192\uACE0 \uBC14\uB2E4 \uC704\uB85C \uC810\uD504\uB97C \uC798\uD574\uC694.", "\uCD08\uC74C\uD30C\uB85C \uC18C\uD1B5\uD558\uBA70 \uBB34\uB9AC \uC9C0\uC5B4 \uB2E4\uB2D9\uB2C8\uB2E4."]
    },
    vagueHints: ["\uB3D9\uBB3C\uC6D0\uC774\uB098 \uB2E4\uD050\uBA58\uD130\uB9AC\uC5D0\uC11C \uC790\uC8FC \uBCFC \uC218 \uC788\uB294 \uB3D9\uBB3C\uC774\uC5D0\uC694.", "\uD2B9\uC9D5\uC774 \uB69C\uB837\uD574\uC11C \uC544\uC774\uB4E4\uC774 \uC815\uB9D0 \uC88B\uC544\uD569\uB2C8\uB2E4."]
  },
  {
    category: "\uC9C1\uC5C5",
    words: ["\uC18C\uBC29\uAD00", "\uC694\uB9AC\uC0AC", "\uC6B0\uC8FC\uBE44\uD589\uC0AC", "\uD0D0\uC815", "\uBCC0\uD638\uC0AC", "\uC218\uC758\uC0AC", "\uD30C\uC77C\uB7FF", "\uD504\uB85C\uADF8\uB798\uBA38", "\uB9C8\uC220\uC0AC", "\uACE0\uACE0\uD559\uC790"],
    citizenHints: {
      \uC18C\uBC29\uAD00: ["\uC704\uAE09\uD55C \uD604\uC7A5\uC5D0 \uAC00\uC7A5 \uBA3C\uC800 \uB2EC\uB824\uAC00\uC694.", "\uBD88\uACFC \uC0AC\uD22C\uB97C \uBC8C\uC774\uBA70 \uC0DD\uBA85\uC744 \uAD6C\uD569\uB2C8\uB2E4."],
      \uC694\uB9AC\uC0AC: ["\uC8FC\uBC29\uC5D0\uC11C \uCE7C\uACFC \uBD88\uC744 \uB2A5\uC219\uD558\uAC8C \uB2E4\uB904\uC694.", "\uC0AC\uB78C\uB4E4\uC5D0\uAC8C \uB9DB\uC788\uB294 \uD55C \uB07C\uB97C \uC120\uBB3C\uD569\uB2C8\uB2E4."],
      \uC6B0\uC8FC\uBE44\uD589\uC0AC: ["\uBB34\uC911\uB825 \uD658\uACBD\uC5D0\uC11C\uB3C4 \uC0DD\uD65C\uD558\uACE0 \uD6C8\uB828\uD574\uC694.", "\uD2B9\uC218 \uD5EC\uBA67\uACFC \uB450\uAEBC\uC6B4 \uBCF4\uD638\uBCF5\uC744 \uC785\uC2B5\uB2C8\uB2E4."],
      \uD0D0\uC815: ["\uB2E8\uC11C\uB97C \uBAA8\uC544 \uC228\uACA8\uC9C4 \uBE44\uBC00\uC744 \uD30C\uD5E4\uCCD0\uC694.", "\uB3CB\uBCF4\uAE30\uB098 \uCD94\uB9AC \uB178\uD2B8\uAC00 \uC798 \uC5B4\uC6B8\uB9BD\uB2C8\uB2E4."],
      \uBCC0\uD638\uC0AC: ["\uBC95\uC815\uC5D0\uC11C \uB17C\uB9AC\uC801\uC73C\uB85C \uB204\uAD70\uAC00\uB97C \uB300\uBCC0\uD574\uC694.", "\uBC95\uC804\uC744 \uB298 \uAC00\uAE4C\uC774 \uB450\uACE0 \uC77C\uD569\uB2C8\uB2E4."],
      \uC218\uC758\uC0AC: ["\uB9D0 \uBABB \uD558\uB294 \uBC18\uB824\uB3D9\uBB3C\uB4E4\uC758 \uAC74\uAC15\uC744 \uB3CC\uBD10\uC694.", "\uB3D9\uBB3C\uBCD1\uC6D0\uC5D0\uC11C \uCCAD\uC9C4\uAE30\uB97C \uC0AC\uC6A9\uD569\uB2C8\uB2E4."],
      \uD30C\uC77C\uB7FF: ["\uC218\uB9CE\uC740 \uACC4\uAE30\uD310 \uC55E\uC5D0\uC11C \uD558\uB298\uAE38\uC744 \uC548\uB0B4\uD574\uC694.", "\uAD00\uC81C\uD0D1\uACFC \uAD50\uC2E0\uD558\uBA70 \uC548\uC804\uD558\uAC8C \uCC29\uB959\uD569\uB2C8\uB2E4."],
      \uD504\uB85C\uADF8\uB798\uBA38: ["\uD0A4\uBCF4\uB4DC\uB97C \uB450\uB4DC\uB9AC\uBA70 \uB17C\uB9AC\uC801\uC778 \uCF54\uB4DC\uB97C \uC9DC\uC694.", "\uBC84\uADF8\uB97C \uCC3E\uC73C\uBA74 \uD558\uB8E8\uAC00 \uBFCC\uB4EF\uD574\uC9D1\uB2C8\uB2E4."],
      \uB9C8\uC220\uC0AC: ["\uB208\uC55E\uC5D0\uC11C \uBBFF\uAE30 \uD798\uB4E0 \uC7A5\uBA74\uC744 \uC5F0\uCD9C\uD574\uC694.", "\uCE74\uB4DC\uB098 \uBAA8\uC790\uB97C \uC18C\uD488\uC73C\uB85C \uC790\uC8FC \uC501\uB2C8\uB2E4."],
      \uACE0\uACE0\uD559\uC790: ["\uC624\uB798\uB41C \uC720\uC801\uC9C0\uB97C \uBC1C\uAD74\uD558\uBA70 \uACFC\uAC70\uB97C \uC5F0\uAD6C\uD574\uC694.", "\uBD93\uC73C\uB85C \uD759\uC744 \uC870\uC2EC\uC870\uC2EC \uD138\uC5B4\uB0C5\uB2C8\uB2E4."]
    },
    vagueHints: ["\uC804\uBB38 \uC9C0\uC2DD\uACFC \uD6C8\uB828\uC774 \uD544\uC694\uD55C \uBA4B\uC9C4 \uC9C1\uC5C5\uC774\uC5D0\uC694.", "\uC5B4\uB9B4 \uB54C \uC7A5\uB798\uD76C\uB9DD\uC73C\uB85C \uD55C \uBC88\uCBE4 \uAFC8\uAFD4\uBCFC \uB9CC\uD574\uC694."]
  },
  {
    category: "\uC2A4\uD3EC\uCE20",
    words: ["\uCD95\uAD6C", "\uC57C\uAD6C", "\uC218\uC601", "\uBC30\uB4DC\uBBFC\uD134", "\uD53C\uACA8\uC2A4\uCF00\uC774\uD305", "\uC591\uAD81", "\uB18D\uAD6C", "\uD14C\uB2C8\uC2A4", "\uD0DC\uAD8C\uB3C4", "\uBCFC\uB9C1"],
    citizenHints: {
      \uCD95\uAD6C: ["\uC190\uC744 \uC4F0\uC9C0 \uC54A\uACE0 \uACE8\uB300 \uC548\uC73C\uB85C \uB123\uC5B4\uC57C \uD574\uC694.", "\uC804\uBC18\uC804\uACFC \uD6C4\uBC18\uC804\uC73C\uB85C \uB098\uB258\uC5B4 \uC9C4\uD589\uB429\uB2C8\uB2E4."],
      \uC57C\uAD6C: ["9\uD68C\uAE4C\uC9C0 \uC774\uC5B4\uC9C0\uBA70 \uD648\uC73C\uB85C \uB4E4\uC5B4\uC640\uC57C \uB4DD\uC810\uD574\uC694.", "\uD22C\uC218\uC640 \uD0C0\uC790\uC758 \uC218 \uC2F8\uC6C0\uC774 \uCE58\uC5F4\uD569\uB2C8\uB2E4."],
      \uC218\uC601: ["\uBB3C\uC18D\uC5D0\uC11C \uD638\uD761\uC744 \uB9DE\uCDB0 \uC55E\uC73C\uB85C \uB098\uC544\uAC00\uC694.", "\uC790\uC720\uD615\uC774\uB098 \uC811\uC601 \uAC19\uC740 \uC601\uBC95\uC774 \uC788\uC5B4\uC694."],
      \uBC30\uB4DC\uBBFC\uD134: ["\uAE43\uD138 \uB2EC\uB9B0 \uACF5\uC744 \uB77C\uCF13\uC73C\uB85C \uCCD0 \uB118\uACA8\uC694.", "\uC57D\uC218\uD130\uB098 \uCCB4\uC721\uAD00\uC5D0\uC11C \uAC00\uBCCD\uAC8C \uC990\uAE30\uAE30 \uC88B\uC544\uC694."],
      \uD53C\uACA8\uC2A4\uCF00\uC774\uD305: ["\uBE59\uD310 \uC704\uC5D0\uC11C \uC74C\uC545\uC5D0 \uB9DE\uCDB0 \uD68C\uC804\uD558\uACE0 \uC810\uD504\uD574\uC694.", "\uD654\uB824\uD55C \uC758\uC0C1\uACFC \uC6B0\uC544\uD55C \uC5F0\uAE30\uAC00 \uB3CB\uBCF4\uC785\uB2C8\uB2E4."],
      \uC591\uAD81: ["\uBC14\uB78C\uC744 \uC77D\uACE0 \uACFC\uB141 \uD55C\uAC00\uC6B4\uB370\uB97C \uACA8\uB220\uC694.", "\uB300\uD55C\uBBFC\uAD6D\uC774 \uC138\uACC4 \uCD5C\uAC15\uC73C\uB85C \uAF3D\uD788\uB294 \uC885\uBAA9\uC774\uC8E0."],
      \uB18D\uAD6C: ["\uB192\uC774 \uC788\uB294 \uB9C1\uC5D0 \uACF5\uC744 \uD1B5\uACFC\uC2DC\uCF1C\uC57C \uD574\uC694.", "\uB4DC\uB9AC\uBE14\uACFC \uB9AC\uBC14\uC6B4\uB4DC\uAC00 \uC544\uC8FC \uC911\uC694\uD569\uB2C8\uB2E4."],
      \uD14C\uB2C8\uC2A4: ["\uB178\uB780 \uACF5\uC744 \uB124\uD2B8 \uB108\uBA38 \uCF54\uD2B8\uB85C \uC8FC\uACE0\uBC1B\uC544\uC694.", "\uB7A0\uB9AC\uAC00 \uAE38\uC5B4\uC9C0\uBA74 \uCCB4\uB825 \uC18C\uBAA8\uAC00 \uD07D\uB2C8\uB2E4."],
      \uD0DC\uAD8C\uB3C4: ["\uBC1C\uCC28\uAE30\uC640 \uD488\uC0C8\uAC00 \uBA4B\uC788\uB294 \uBB34\uC220\uC774\uC5D0\uC694.", "\uD770 \uB3C4\uBCF5\uC5D0 \uB760\uB97C \uB9E4\uACE0 \uC218\uB828\uD569\uB2C8\uB2E4."],
      \uBCFC\uB9C1: ["\uBB34\uAC70\uC6B4 \uACF5\uC744 \uAD74\uB824 10\uAC1C\uC758 \uD540\uC744 \uC4F0\uB7EC\uB728\uB824\uC694.", "\uC2A4\uD2B8\uB77C\uC774\uD06C\uB97C \uCE58\uBA74 \uAE30\uBD84\uC774 \uC815\uB9D0 \uC88B\uC2B5\uB2C8\uB2E4."]
    },
    vagueHints: ["\uC62C\uB9BC\uD53D\uC774\uB098 TV \uC911\uACC4\uB85C \uBCF4\uBA74 \uC190\uC5D0 \uB540\uC744 \uC950\uAC8C \uD574\uC694.", "\uC9C1\uC811 \uD574\uBCF4\uBA74 \uC6B4\uB3D9 \uD6A8\uACFC\uAC00 \uAF64 \uD070 \uC885\uBAA9\uC785\uB2C8\uB2E4."]
  },
  {
    category: "\uC601\uD654/\uB4DC\uB77C\uB9C8",
    words: ["\uAE30\uC0DD\uCDA9", "\uC624\uC9D5\uC5B4 \uAC8C\uC784", "\uC5B4\uBCA4\uC838\uC2A4", "\uD574\uB9AC \uD3EC\uD130", "\uD0C0\uC774\uD0C0\uB2C9", "\uD1A0\uC774 \uC2A4\uD1A0\uB9AC", "\uACA8\uC6B8\uC655\uAD6D", "\uC778\uD130\uC2A4\uD154\uB77C", "\uBC94\uC8C4\uB3C4\uC2DC", "\uC2AC\uB7A8\uB369\uD06C"],
    citizenHints: {
      \uAE30\uC0DD\uCDA9: ["\uBC18\uC9C0\uD558 \uAC00\uC871\uACFC \uB300\uC800\uD0DD \uAC00\uC871\uC758 \uC774\uC57C\uAE30\uAC00 \uC5BD\uD600\uC694.", "\uC544\uCE74\uB370\uBBF8 \uC2DC\uC0C1\uC2DD\uC5D0\uC11C \uD070 \uC0C1\uC744 \uBC1B\uC558\uC2B5\uB2C8\uB2E4."],
      "\uC624\uC9D5\uC5B4 \uAC8C\uC784": ["\uCD08\uB85D\uC0C9 \uCCB4\uC721\uBCF5\uC744 \uC785\uACE0 \uC11C\uBC14\uC774\uBC8C\uC5D0 \uCC38\uAC00\uD574\uC694.", "\uB2EC\uACE0\uB098\uB098 \uBB34\uAD81\uD654 \uAF43\uC774 \uD53C\uC5C8\uC2B5\uB2C8\uB2E4\uAC00 \uB098\uC640\uC694."],
      \uC5B4\uBCA4\uC838\uC2A4: ["\uAC01\uC790 \uCD08\uB2A5\uB825\uC744 \uAC00\uC9C4 \uC601\uC6C5\uB4E4\uC774 \uD55C \uD300\uC73C\uB85C \uBAA8\uC5EC\uC694.", "\uAC70\uB300\uD55C \uBCF4\uC2A4 \uD0C0\uB178\uC2A4\uC640 \uB9DE\uC11C \uC2F8\uC6C1\uB2C8\uB2E4."],
      "\uD574\uB9AC \uD3EC\uD130": ["\uAE30\uC219\uC0AC\uB97C \uBC30\uC815\uBC1B\uB294 \uB9C8\uBC95 \uD559\uAD50 \uC774\uC57C\uAE30\uC608\uC694.", "\uC9C0\uD321\uC774\uB97C \uD718\uB450\uB974\uACE0 \uBE57\uC790\uB8E8\uB97C \uD0C0\uACE0 \uB0A0\uC544\uB2E4\uB140\uC694."],
      \uD0C0\uC774\uD0C0\uB2C9: ["\uAC70\uB300\uD55C \uBC30 \uC704\uC5D0\uC11C \uD3BC\uCCD0\uC9C0\uB294 \uC560\uC808\uD55C \uB85C\uB9E8\uC2A4\uC608\uC694.", "\uBE59\uC0B0\uACFC\uC758 \uCDA9\uB3CC \uC7A5\uBA74\uC774 \uC544\uC8FC \uC720\uBA85\uD569\uB2C8\uB2E4."],
      "\uD1A0\uC774 \uC2A4\uD1A0\uB9AC": ["\uC0AC\uB78C\uB4E4\uC774 \uC548 \uBCFC \uB54C \uC7A5\uB09C\uAC10\uB4E4\uC774 \uC0B4\uC544 \uC6C0\uC9C1\uC5EC\uC694.", "\uCE74\uC6B0\uBCF4\uC774 \uC778\uD615\uACFC \uC6B0\uC8FC\uBE44\uD589\uC0AC \uC778\uD615\uC774 \uB2E8\uC9DD\uC774\uC8E0."],
      \uACA8\uC6B8\uC655\uAD6D: ["\uC5BC\uC74C \uB9C8\uBC95\uC744 \uC4F0\uB294 \uC790\uB9E4\uC758 \uC774\uC57C\uAE30\uC608\uC694.", "OST\uAC00 \uC804 \uC138\uACC4\uC801\uC73C\uB85C \uC5C4\uCCAD\uB09C \uC720\uD589\uC744 \uD0D4\uC5B4\uC694."],
      \uC778\uD130\uC2A4\uD154\uB77C: ["\uC778\uB958\uB97C \uAD6C\uD558\uAE30 \uC704\uD574 \uBE14\uB799\uD640 \uB108\uBA38 \uC6B0\uC8FC\uB85C \uB5A0\uB098\uC694.", "\uC544\uBC84\uC9C0\uC640 \uB538\uC758 \uC2DC\uAC04 \uCC28\uC774\uAC00 \uAC10\uB3D9\uC801\uC785\uB2C8\uB2E4."],
      \uBC94\uC8C4\uB3C4\uC2DC: ["\uAC15\uB825\uD55C \uC8FC\uBA39 \uD55C \uBC29\uC73C\uB85C \uC545\uB2F9\uC744 \uC81C\uC555\uD574\uC694.", "\uC2DC\uC6D0\uC2DC\uC6D0\uD55C \uC561\uC158\uACFC \uC720\uD589\uC5B4\uAC00 \uAC00\uB4DD\uD569\uB2C8\uB2E4."],
      \uC2AC\uB7A8\uB369\uD06C: ["\uBD89\uC740 \uBA38\uB9AC\uC758 \uC18C\uB144\uC774 \uC2A4\uD3EC\uCE20\uC5D0 \uBE60\uC838\uB4DC\uB294 \uBA85\uC791\uC774\uC5D0\uC694.", "\uC67C\uC190\uC740 \uAC70\uB4E4 \uBFD0\uC774\uB77C\uB294 \uBA85\uB300\uC0AC\uAC00 \uC720\uBA85\uD569\uB2C8\uB2E4."]
    },
    vagueHints: ["\uC804 \uC138\uACC4\uC801\uC73C\uB85C \uB9CE\uC740 \uD32C\uC774 \uC788\uB294 \uC720\uBA85 \uC791\uD488\uC774\uC5D0\uC694.", "\uD55C \uBC88 \uBCF4\uBA74 \uBA85\uC7A5\uBA74\uC774 \uC624\uB7AB\uB3D9\uC548 \uAE30\uC5B5\uC5D0 \uB0A8\uC2B5\uB2C8\uB2E4."]
  },
  {
    category: "\uC7A5\uC18C",
    words: ["\uB180\uC774\uACF5\uC6D0", "\uB3C4\uC11C\uAD00", "\uC6B0\uC8FC\uC815\uAC70\uC7A5", "\uD574\uC218\uC695\uC7A5", "\uC601\uD654\uAD00", "\uD3B8\uC758\uC810", "\uCC1C\uC9C8\uBC29", "\uB3D9\uBB3C\uC6D0", "\uBBF8\uC220\uAD00", "\uACF5\uD56D"],
    citizenHints: {
      \uB180\uC774\uACF5\uC6D0: ["\uC2A4\uB9B4 \uB118\uCE58\uB294 \uAE30\uAD6C\uC640 \uD37C\uB808\uC774\uB4DC\uB97C \uC990\uAE38 \uC218 \uC788\uC5B4\uC694.", "\uC8FC\uB9D0\uC774\uBA74 \uC0AC\uB78C\uB4E4\uB85C \uBD81\uC801\uC774\uB294 \uACF3\uC785\uB2C8\uB2E4."],
      \uB3C4\uC11C\uAD00: ["\uC870\uC6A9\uD788 \uCC45\uC744 \uC77D\uACE0 \uC790\uB8CC\uB97C \uCC3E\uC744 \uC218 \uC788\uC5B4\uC694.", "\uB300\uCD9C\uC99D\uC744 \uCC0D\uACE0 \uC6D0\uD558\uB294 \uCC45\uC744 \uBE4C\uB824 \uAC11\uB2C8\uB2E4."],
      \uC6B0\uC8FC\uC815\uAC70\uC7A5: ["\uC9C0\uAD6C \uBC16 \uADA4\uB3C4\uB97C \uB3CC\uBA70 \uC5F0\uAD6C\uB97C \uC9C4\uD589\uD558\uB294 \uACF3\uC774\uC5D0\uC694.", "\uBAA8\uB4E0 \uAC83\uC774 \uB465\uB465 \uB5A0\uB2E4\uB2C8\uB294 \uD658\uACBD\uC785\uB2C8\uB2E4."],
      \uD574\uC218\uC695\uC7A5: ["\uD30C\uB77C\uC194 \uC544\uB798\uC11C \uC26C\uB2E4\uAC00 \uBC14\uB2E4\uB85C \uB6F0\uC5B4\uB4E4\uC5B4\uC694.", "\uBAA8\uB798\uC0AC\uC7A5\uACFC \uD30C\uB3C4 \uC18C\uB9AC\uAC00 \uC5B4\uC6B0\uB7EC\uC9D1\uB2C8\uB2E4."],
      \uC601\uD654\uAD00: ["\uC5B4\uB450\uC6B4 \uACF5\uAC04\uC5D0\uC11C \uCEE4\uB2E4\uB780 \uC2A4\uD06C\uB9B0\uC744 \uBC14\uB77C\uBD10\uC694.", "\uC785\uC7A5 \uC804\uC5D0 \uD31D\uCF58\uC774\uB791 \uCF5C\uB77C\uB97C \uAF2D \uC0AC\uAC8C \uB418\uC8E0."],
      \uD3B8\uC758\uC810: ["24\uC2DC\uAC04 \uBD88\uC774 \uCF1C\uC838 \uC788\uACE0 \uAE09\uD55C \uBB3C\uAC74\uC744 \uC0AC\uAE30 \uC88B\uC544\uC694.", "\uC0BC\uAC01\uAE40\uBC25\uC774\uB098 \uB3C4\uC2DC\uB77D \uCF54\uB108\uAC00 \uC778\uAE30\uC785\uB2C8\uB2E4."],
      \uCC1C\uC9C8\uBC29: ["\uB530\uB73B\uD55C \uBC29\uC5D0\uC11C \uB540\uC744 \uBE7C\uBA70 \uD734\uC2DD\uC744 \uCDE8\uD574\uC694.", "\uC2DD\uD61C\uB791 \uAD6C\uC6B4 \uB2EC\uAC40, \uC591\uBA38\uB9AC \uC218\uAC74\uC774 \uAD6D\uB8F0\uC774\uC8E0."],
      \uB3D9\uBB3C\uC6D0: ["\uB2E4\uC591\uD55C \uC57C\uC0DD \uC0DD\uBB3C\uB4E4\uC744 \uAC00\uAE4C\uC774\uC11C \uAD6C\uACBD\uD574\uC694.", "\uAC00\uC871 \uB098\uB4E4\uC774 \uCF54\uC2A4\uB85C \uD56D\uC0C1 \uC190\uAF3D\uD799\uB2C8\uB2E4."],
      \uBBF8\uC220\uAD00: ["\uC561\uC790 \uC18D \uC791\uD488\uB4E4\uC744 \uAC10\uC0C1\uD558\uBA70 \uC5EC\uC720\uB97C \uC990\uACA8\uC694.", "\uC870\uC6A9\uD55C \uBD84\uC704\uAE30 \uC18D\uC5D0\uC11C \uC601\uAC10\uC744 \uC5BB\uC2B5\uB2C8\uB2E4."],
      \uACF5\uD56D: ["\uC124\uB808\uB294 \uB9C8\uC74C\uC744 \uC548\uACE0 \uCD9C\uAD6D \uC218\uC18D\uC744 \uBC1F\uB294 \uACF3\uC774\uC5D0\uC694.", "\uCEE4\uB2E4\uB780 \uCE90\uB9AC\uC5B4\uB97C \uB04C\uACE0 \uB2E4\uB2C8\uB294 \uC0AC\uB78C\uC774 \uB9CE\uC544\uC694."]
    },
    vagueHints: ["\uD2B9\uC815\uD55C \uBAA9\uC801\uC744 \uAC00\uC9C0\uACE0 \uB9CE\uC740 \uC0AC\uB78C\uB4E4\uC774 \uBC29\uBB38\uD558\uB294 \uACF5\uAC04\uC774\uC5D0\uC694.", "\uBD84\uC704\uAE30\uAC00 \uB3C5\uD2B9\uD574\uC11C \uAC00\uBA74 \uAE30\uBD84 \uC804\uD658\uC774 \uB429\uB2C8\uB2E4."]
  },
  {
    category: "\uC0AC\uBB3C",
    words: ["\uC2A4\uB9C8\uD2B8\uD3F0", "\uC6B0\uC0B0", "\uB9DD\uC6D0\uACBD", "\uBAA8\uB798\uC2DC\uACC4", "\uC120\uD48D\uAE30", "\uCCB4\uC2A4\uD310", "\uB4DC\uB860", "\uAC00\uC2B5\uAE30", "\uC804\uC790\uB808\uC778\uC9C0", "\uC5EC\uAD8C"],
    citizenHints: {
      \uC2A4\uB9C8\uD2B8\uD3F0: ["\uC190\uBC14\uB2E5 \uC548\uC5D0 \uB4E4\uC5B4\uAC00\uC9C0\uB9CC \uC628\uAC16 \uAE30\uB2A5\uC744 \uB2E4 \uD574\uC694.", "\uBC30\uD130\uB9AC\uAC00 \uC5C6\uC73C\uBA74 \uBD88\uC548\uD574\uC9C0\uACE4 \uD569\uB2C8\uB2E4."],
      \uC6B0\uC0B0: ["\uBE44\uAC00 \uC624\uAC70\uB098 \uD587\uBCD5\uC774 \uAC15\uD560 \uB54C \uD3BC\uCCD0\uC11C \uC368\uC694.", "\uAC00\uB054 \uC9C0\uD558\uCCA0\uC774\uB098 \uCE74\uD398\uC5D0 \uAE5C\uBE61 \uB450\uACE0 \uB0B4\uB9BD\uB2C8\uB2E4."],
      \uB9DD\uC6D0\uACBD: ["\uBA40\uB9AC \uC788\uB294 \uD48D\uACBD\uC774\uB098 \uBC24\uD558\uB298 \uBCC4\uC744 \uD06C\uAC8C \uBCF4\uC5EC\uC918\uC694.", "\uB80C\uC988\uC758 \uCD08\uC810\uC744 \uB9DE\uCDB0\uAC00\uBA70 \uAD00\uCC30\uD569\uB2C8\uB2E4."],
      \uBAA8\uB798\uC2DC\uACC4: ["\uC704\uC544\uB798\uB97C \uB4A4\uC9D1\uC73C\uBA74 \uC77C\uC815\uD55C \uC2DC\uAC04\uC774 \uD758\uB7EC\uAC00\uC694.", "\uBCF4\uB4DC\uAC8C\uC784\uC774\uB098 \uC694\uB9AC \uD0C0\uC774\uBA38\uB85C \uC4F0\uAE30\uB3C4 \uD574\uC694."],
      \uC120\uD48D\uAE30: ["\uB0A0\uAC1C\uAC00 \uBE60\uB974\uAC8C \uB3CC\uBA74\uC11C \uC2DC\uC6D0\uD55C \uBC14\uB78C\uC744 \uBCF4\uB0B4\uC918\uC694.", "\uC5EC\uB984\uC5D0 \uD68C\uC804 \uBC84\uD2BC\uC744 \uCF1C\uB193\uACE0 \uC790\uC8FC \uC501\uB2C8\uB2E4."],
      \uCCB4\uC2A4\uD310: ["64\uAC1C\uC758 \uD751\uBC31 \uCE78\uC774 \uBC88\uAC08\uC544 \uBC30\uCE58\uB418\uC5B4 \uC788\uC5B4\uC694.", "\uB9D0\uB4E4\uC744 \uC6C0\uC9C1\uC774\uBA70 \uCE58\uC5F4\uD55C \uB450\uB1CC \uC2F8\uC6C0\uC744 \uD569\uB2C8\uB2E4."],
      \uB4DC\uB860: ["\uC5EC\uB7EC \uAC1C\uC758 \uD504\uB85C\uD3A0\uB7EC\uB85C \uD558\uB298\uC744 \uB0A0\uC544\uB2E4\uB140\uC694.", "\uACF5\uC911 \uCD2C\uC601\uC774\uB098 \uBC30\uC1A1\uC5D0\uB3C4 \uC790\uC8FC \uD65C\uC6A9\uB429\uB2C8\uB2E4."],
      \uAC00\uC2B5\uAE30: ["\uAC74\uC870\uD55C \uC2E4\uB0B4 \uACF5\uAE30\uB97C \uCD09\uCD09\uD558\uAC8C \uB9CC\uB4E4\uC5B4 \uC918\uC694.", "\uBB3C\uD1B5\uC744 \uCC44\uC6CC\uB450\uBA74 \uD558\uC580 \uC218\uC99D\uAE30\uAC00 \uB098\uC635\uB2C8\uB2E4."],
      \uC804\uC790\uB808\uC778\uC9C0: ["\uBC84\uD2BC \uBA87 \uBC88\uB9CC \uB204\uB974\uBA74 \uC2DD\uC740 \uC74C\uC2DD\uC744 \uB370\uC6CC\uC918\uC694.", "\uC548\uCABD \uC811\uC2DC\uAC00 \uBE59\uAE00\uBE59\uAE00 \uB3CC\uC544\uAC11\uB2C8\uB2E4."],
      \uC5EC\uAD8C: ["\uB2E4\uB978 \uB098\uB77C\uB85C \uB5A0\uB0A0 \uB54C \uC2E0\uBD84\uC744 \uC99D\uBA85\uD558\uB294 \uC791\uC740 \uCC45\uC790\uC608\uC694.", "\uCD9C\uC785\uAD6D \uB3C4\uC7A5\uC774 \uD558\uB098\uC529 \uC313\uC774\uB294 \uC7AC\uBBF8\uAC00 \uC788\uC5B4\uC694."]
    },
    vagueHints: ["\uC0DD\uD65C \uC18D\uC5D0\uC11C \uD2B9\uC815 \uC5ED\uD560\uC744 \uD1A1\uD1A1\uD788 \uD574\uB0B4\uB294 \uBB3C\uAC74\uC774\uC5D0\uC694.", "\uC0DD\uAE40\uC0C8\uC640 \uC4F0\uC784\uC0C8\uAC00 \uAF64 \uD2B9\uC9D5\uC801\uC785\uB2C8\uB2E4."]
  }
];
function pickLiarPrompt() {
  const item = LIAR_CATEGORIES[Math.floor(Math.random() * LIAR_CATEGORIES.length)];
  const secretWord = item.words[Math.floor(Math.random() * item.words.length)];
  return { category: item.category, secretWord, item };
}
function pickLiarBotHint(category, secretWord, isLiar) {
  const cat = LIAR_CATEGORIES.find((c) => c.category === category);
  if (!cat) return "\uC798 \uC0DD\uAC01\uD574\uBCF4\uBA74 \uC775\uC219\uD55C \uD0A4\uC6CC\uB4DC\uC785\uB2C8\uB2E4.";
  if (isLiar) {
    return cat.vagueHints[Math.floor(Math.random() * cat.vagueHints.length)];
  }
  const hints = cat.citizenHints[secretWord];
  if (hints && hints.length > 0) {
    return hints[Math.floor(Math.random() * hints.length)];
  }
  return cat.vagueHints[0];
}

// api/_engine/roomStore.ts
var SNAPSHOT_PATH = "/tmp/diskord_rooms_v1.json";
var HEARTBEAT_TIMEOUT_MS = 1e4;
var MAX_CHAT_MESSAGES = 100;
var BOT_PROFILES = [
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 A", avatarColor: "#6366f1", avatarEmoji: "\u{1F916}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 B", avatarColor: "#10b981", avatarEmoji: "\u{1F98A}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 C", avatarColor: "#f59e0b", avatarEmoji: "\u{1F981}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 D", avatarColor: "#ec4899", avatarEmoji: "\u{1F431}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 E", avatarColor: "#06b6d4", avatarEmoji: "\u{1F43C}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 F", avatarColor: "#f97316", avatarEmoji: "\u{1F419}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 G", avatarColor: "#3b82f6", avatarEmoji: "\u{1F43A}" },
  { nickname: "\uD14C\uC2A4\uD2B8\uBD07 H", avatarColor: "#e11d48", avatarEmoji: "\u{1F430}" }
];
function getStore() {
  if (!globalThis.__DISKORD_ROOMS__) {
    globalThis.__DISKORD_ROOMS__ = /* @__PURE__ */ new Map();
  }
  const store = globalThis.__DISKORD_ROOMS__;
  if (!globalThis.__DISKORD_LOADED__) {
    globalThis.__DISKORD_LOADED__ = true;
    try {
      if (fs.existsSync(SNAPSHOT_PATH)) {
        const raw = fs.readFileSync(SNAPSHOT_PATH, "utf-8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const r of parsed) {
            if (r && r.id && Array.isArray(r.players) && r.players.some((p) => !p.isBot)) {
              store.set(r.id, r);
            }
          }
        }
      }
    } catch {
    }
  }
  return store;
}
var lastSaveAt = 0;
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
  }
}
function makeId(prefix = "id") {
  return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
}
function generateInviteCode(store) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const exists = Array.from(store.values()).some((r) => r.inviteCode === code);
    if (!exists) return code;
  }
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}
function hashRoomPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return { salt, hash };
}
function verifyRoomPassword(room, password) {
  if (!room.passwordHash || !room.passwordSalt) return true;
  const derived = crypto.scryptSync(password, room.passwordSalt, 32);
  const stored = Buffer.from(room.passwordHash, "hex");
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}
function pushMessage(room, msg) {
  room.messages.push({
    id: msg.id ?? makeId("msg"),
    type: msg.type,
    senderId: msg.senderId,
    senderName: msg.senderName,
    avatarColor: msg.avatarColor,
    avatarEmoji: msg.avatarEmoji,
    content: msg.content,
    timestamp: msg.timestamp ?? Date.now(),
    reactions: {},
    poll: msg.poll
  });
  if (room.messages.length > MAX_CHAT_MESSAGES) {
    room.messages = room.messages.slice(-MAX_CHAT_MESSAGES);
  }
}
function getGameLabel(type) {
  switch (type) {
    case "gomoku":
      return "\u26AB\u26AA \uC624\uBAA9";
    case "chess":
      return "\u265F\uFE0F \uC815\uD1B5 \uCCB4\uC2A4";
    case "wordchain":
      return "\u{1F524} \uB05D\uB9D0\uC787\uAE30";
    case "liar":
      return "\u{1F3AD} \uB77C\uC774\uC5B4 \uAC8C\uC784";
    case "mafia":
      return "\u{1F575}\uFE0F \uBC24\uC758 \uB9C8\uD53C\uC544";
    case "catchmind":
      return "\u{1F3A8} \uCE90\uCE58\uB9C8\uC778\uB4DC";
    case "bomb":
      return "\u{1F4A3} \uD3ED\uD0C4 \uB3CC\uB9AC\uAE30";
    default:
      return "\uB300\uAE30\uC2E4";
  }
}
function pruneInactivePlayers(room, now) {
  const beforeCount = room.players.length;
  const removed = [];
  room.players = room.players.filter((p) => {
    if (p.isBot) return true;
    const active = now - p.lastSeen <= HEARTBEAT_TIMEOUT_MS;
    if (!active) removed.push(p);
    return active;
  });
  if (removed.length > 0) {
    for (const r of removed) {
      pushMessage(room, {
        type: "system",
        senderId: "system",
        senderName: "\uC2DC\uC2A4\uD15C",
        content: `${r.nickname}\uB2D8\uC774 \uC5F0\uACB0 \uC885\uB8CC\uB85C \uD1F4\uC7A5\uD588\uC2B5\uB2C8\uB2E4.`
      });
    }
  }
  const humans = room.players.filter((p) => !p.isBot);
  if (humans.length === 0) {
    room.activeGame = null;
    room.bombExtras = void 0;
    room.mafiaExtras = void 0;
    room.wordChainExtras = void 0;
    room.liarExtras = void 0;
    return 0;
  }
  const hostPlayer = room.players.find((p) => p.id === room.hostId);
  if (!hostPlayer || hostPlayer.isBot) {
    room.hostId = humans[0].id;
    if (beforeCount > 0) {
      pushMessage(room, {
        type: "system",
        senderId: "system",
        senderName: "\uC2DC\uC2A4\uD15C",
        content: `\u{1F451} ${humans[0].nickname}\uB2D8\uC774 \uC0C8\uB85C\uC6B4 \uBC29\uC7A5\uC774 \uB418\uC5C8\uC2B5\uB2C8\uB2E4.`
      });
    }
  }
  return humans.length;
}
function cleanupRooms(store, now) {
  for (const [id, room] of store.entries()) {
    const humanCount = pruneInactivePlayers(room, now);
    if (humanCount === 0) {
      store.delete(id);
    }
  }
}
function initGomoku(room, options) {
  const candidates = room.players;
  const blackId = options?.blackId && candidates.some((p) => p.id === options.blackId) ? options.blackId : candidates[0]?.id ?? "";
  const whiteCandidate = options?.whiteId && candidates.some((p) => p.id === options.whiteId && p.id !== blackId) ? options.whiteId : candidates.find((p) => p.id !== blackId)?.id ?? blackId;
  const now = Date.now();
  const blackPlayer = room.players.find((p) => p.id === blackId);
  const state = {
    type: "gomoku",
    board: createEmptyGomokuBoard(),
    blackId,
    whiteId: whiteCandidate,
    turn: 1,
    renju33: options?.renju33 ?? true,
    lastMove: null,
    moveCount: 0,
    turnDeadline: now + 3e4,
    winnerId: null,
    winReason: null,
    winLine: null,
    nextBotMoveAt: blackPlayer?.isBot ? now + 700 : void 0
  };
  room.activeGame = state;
}
function initChess(room, options) {
  const candidates = room.players;
  const whiteId = options?.whiteId && candidates.some((p) => p.id === options.whiteId) ? options.whiteId : candidates[0]?.id ?? "";
  const blackId = options?.blackId && candidates.some((p) => p.id === options.blackId && p.id !== whiteId) ? options.blackId : candidates.find((p) => p.id !== whiteId)?.id ?? whiteId;
  const now = Date.now();
  const whitePlayer = room.players.find((p) => p.id === whiteId);
  const initialBoard = createInitialChessBoard();
  const initialCastling = { wK: true, wQ: true, bK: true, bQ: true };
  const initialKey = getChessPositionKey(initialBoard, "w", initialCastling, null);
  const state = {
    type: "chess",
    board: initialBoard,
    whiteId,
    blackId,
    turn: "w",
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
    turnDeadline: now + 6e4,
    positionCounts: { [initialKey]: 1 },
    nextBotMoveAt: whitePlayer?.isBot ? now + 700 : void 0
  };
  room.activeGame = state;
}
function getWordChainTurnDuration(streak) {
  return Math.max(6e3, 12e3 - streak * 400);
}
function initWordChain(room, options) {
  const aliveIds = room.players.map((p) => p.id);
  const firstTurnId = aliveIds[Math.floor(Math.random() * aliveIds.length)];
  const starterWord = WORDCHAIN_STARTERS[Math.floor(Math.random() * WORDCHAIN_STARTERS.length)];
  const lastChar = starterWord[starterWord.length - 1];
  const requiredChars = getAllowedWordChainStarts(lastChar);
  const now = Date.now();
  const firstPlayer = room.players.find((p) => p.id === firstTurnId);
  const maxRounds = options?.maxRounds === 5 ? 5 : 3;
  const mannerMode = options?.mannerMode ?? true;
  const scores = {};
  for (const p of room.players) scores[p.id] = 0;
  const state = {
    type: "wordchain",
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
    turnEndsAt: now + 12e3,
    phase: "ACTIVE",
    alertText: null,
    winnerId: null,
    nextBotMoveAt: firstPlayer?.isBot ? now + 1400 + Math.random() * 1100 : void 0
  };
  room.activeGame = state;
  room.wordChainExtras = {
    usedWords: [starterWord],
    botWillFail: false
  };
}
function initLiar(room) {
  const participants = room.players.slice(0, 12);
  const speakerOrder = [...participants].sort(() => Math.random() - 0.5).map((p) => p.id);
  const liarId = speakerOrder[Math.floor(Math.random() * speakerOrder.length)];
  const { category, secretWord } = pickLiarPrompt();
  const now = Date.now();
  const state = {
    type: "liar",
    category,
    secretWord,
    liarId,
    phase: "ROLE_REVEAL",
    phaseEndsAt: now + 5e3,
    speakerOrder,
    currentSpeakerIdx: 0,
    explanations: [],
    votes: {},
    accusedId: null,
    liarCaught: false,
    liarGuessText: null,
    winnerTeam: null,
    winReason: null
  };
  room.activeGame = state;
  room.liarExtras = { botDebated: {} };
}
function initMafia(room) {
  const participants = room.players.slice(0, 12);
  const shuffled = [...participants].sort(() => Math.random() - 0.5);
  const count = participants.length;
  const mafiaCount = count >= 9 ? 3 : count >= 6 ? 2 : 1;
  const roles = [];
  for (let i = 0; i < mafiaCount; i++) roles.push("mafia");
  if (count >= 3) roles.push("police");
  if (count >= 4) roles.push("doctor");
  while (roles.length < count) roles.push("citizen");
  const playersMap = {};
  shuffled.forEach((p, idx) => {
    playersMap[p.id] = {
      id: p.id,
      alive: true,
      role: roles[idx]
    };
  });
  const now = Date.now();
  const state = {
    type: "mafia",
    dayNumber: 1,
    phase: "NIGHT",
    phaseEndsAt: now + 25e3,
    players: playersMap,
    nightActions: {},
    morningAnnouncement: null,
    votes: {},
    winnerTeam: null,
    winReason: null
  };
  room.activeGame = state;
  room.mafiaExtras = {
    submittedRoles: {},
    policeLogs: {},
    dayChattedBots: {},
    lastDoctorTarget: void 0
  };
}
function createCatchMindRound(room, round, maxRounds, scores) {
  const players = room.players;
  const drawer = players[(round - 1) % players.length];
  const wordItem = CATCHMIND_WORDS[Math.floor(Math.random() * CATCHMIND_WORDS.length)];
  const now = Date.now();
  return {
    type: "catchmind",
    round,
    maxRounds,
    drawerId: drawer.id,
    secretWord: wordItem.word,
    wordHint: `${Array.from(wordItem.word).map(() => "\u25CB").join(" ")} (${wordItem.word.length}\uAE00\uC790)`,
    wordCategory: wordItem.category,
    strokes: [],
    roundEndsAt: now + 6e4,
    roundStatus: "DRAWING",
    winnerOfRoundName: null,
    revealedWord: null,
    scores,
    correctGuessers: [],
    drawerDone: false,
    skipVotes: [],
    botStrokeCursor: 0,
    botTemplateId: wordItem.templateId
  };
}
function initCatchMind(room) {
  const scores = {};
  for (const p of room.players) scores[p.id] = 0;
  const maxRounds = room.players.length <= 2 ? room.players.length * 2 : room.players.length;
  room.activeGame = createCatchMindRound(room, 1, maxRounds, scores);
}
function initBomb(room) {
  const aliveIds = room.players.map((p) => p.id);
  const firstHolder = aliveIds[Math.floor(Math.random() * aliveIds.length)];
  const prompt = generateBombPrompt();
  const now = Date.now();
  const fuseMs = 15e3 + Math.floor(Math.random() * 20001);
  const holderPlayer = room.players.find((p) => p.id === firstHolder);
  const state = {
    type: "bomb",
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
    phase: "ACTIVE",
    nextBotAnswerAt: holderPlayer?.isBot ? now + 1800 + Math.random() * 1400 : void 0
  };
  room.activeGame = state;
  room.bombExtras = {
    expectedTarget: prompt.expectedTarget,
    sampleAnswers: prompt.sampleAnswers,
    botWillFail: Math.random() < 0.2
  };
}
function applyGomokuMoveInternal(room, g, playerId, r, c) {
  if (g.winnerId) return { ok: false, error: "\uC774\uBBF8 \uC885\uB8CC\uB41C \uAC8C\uC784\uC785\uB2C8\uB2E4." };
  const expectedId = g.turn === 1 ? g.blackId : g.whiteId;
  if (playerId !== expectedId) return { ok: false, error: "\uC0C1\uB300\uBC29\uC758 \uCC28\uB840\uC785\uB2C8\uB2E4." };
  if (r < 0 || r >= GOMOKU_SIZE || c < 0 || c >= GOMOKU_SIZE) {
    return { ok: false, error: "\uBC14\uB451\uD310 \uBC94\uC704\uB97C \uBC97\uC5B4\uB0AC\uC2B5\uB2C8\uB2E4." };
  }
  if (g.board[r][c] !== 0) return { ok: false, error: "\uC774\uBBF8 \uB3CC\uC774 \uB193\uC778 \uC790\uB9AC\uC785\uB2C8\uB2E4." };
  if (g.turn === 1 && g.renju33) {
    const forbidden = getRenjuForbiddenReason(g.board, r, c);
    if (forbidden === "3-3") return { ok: false, error: "\uB80C\uC8FC \uB8F0 \uC30D\uC0BC(3\xB73) \uAE08\uC218 \uC790\uB9AC\uC785\uB2C8\uB2E4." };
    if (forbidden === "4-4") return { ok: false, error: "\uB80C\uC8FC \uB8F0 \uC30D\uC0AC(4\xB74) \uAE08\uC218 \uC790\uB9AC\uC785\uB2C8\uB2E4." };
    if (forbidden === "overline") return { ok: false, error: "\uB80C\uC8FC \uB8F0 \uC7A5\uBAA9(6\uBAA9 \uC774\uC0C1) \uAE08\uC218 \uC790\uB9AC\uC785\uB2C8\uB2E4." };
  }
  g.board[r][c] = g.turn;
  g.lastMove = { r, c };
  g.moveCount += 1;
  const winLine = checkGomokuWin(g.board, r, c, g.turn, g.renju33);
  if (winLine) {
    g.winnerId = playerId;
    g.winLine = winLine;
    const winnerName = room.players.find((p) => p.id === playerId)?.nickname ?? "\uC2B9\uC790";
    g.winReason = `${g.turn === 1 ? "\uD751\uB3CC" : "\uBC31\uB3CC"} (${winnerName}) 5\uBAA9 \uC644\uC131!`;
    g.nextBotMoveAt = void 0;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uC624\uBAA9",
      content: `\u{1F3C6} ${g.winReason}`
    });
    return { ok: true };
  }
  if (g.moveCount >= GOMOKU_SIZE * GOMOKU_SIZE) {
    g.winnerId = "draw";
    g.winReason = "\uBB34\uC2B9\uBD80 (\uBC14\uB451\uD310\uC774 \uAC00\uB4DD \uCC3C\uC2B5\uB2C8\uB2E4)";
    g.nextBotMoveAt = void 0;
    return { ok: true };
  }
  g.turn = g.turn === 1 ? 2 : 1;
  const now = Date.now();
  g.turnDeadline = now + 3e4;
  const nextId = g.turn === 1 ? g.blackId : g.whiteId;
  const nextPlayer = room.players.find((p) => p.id === nextId);
  g.nextBotMoveAt = nextPlayer?.isBot ? now + 650 : void 0;
  return { ok: true };
}
function submitWordChainInternal(room, w, playerId, playerName, rawWord, now) {
  const word = rawWord.trim();
  if (!/^[가-힣]{2,12}$/.test(word)) {
    return { ok: false, error: "\uD55C\uAE00 2~12\uAE00\uC790\uC758 \uB2E8\uC5B4\uB97C \uC785\uB825\uD574\uC8FC\uC138\uC694." };
  }
  const extras = room.wordChainExtras ?? { usedWords: [w.currentWord] };
  if (extras.usedWords.includes(word)) {
    return { ok: false, error: `"${word}"\uB294 \uC774\uBBF8 \uC0AC\uC6A9\uB41C \uB2E8\uC5B4\uC785\uB2C8\uB2E4!` };
  }
  const firstChar = word[0];
  if (!w.requiredChars.includes(firstChar)) {
    return {
      ok: false,
      error: `"${w.requiredChars.join(" \uB610\uB294 ")}"(\uC73C)\uB85C \uC2DC\uC791\uD558\uB294 \uB2E8\uC5B4\uB97C \uC785\uB825\uD574\uC8FC\uC138\uC694.`
    };
  }
  const directLast = w.currentWord[w.currentWord.length - 1];
  const usedDueum = firstChar !== directLast;
  const nextLast = word[word.length - 1];
  if (w.mannerMode && isMannerDeadEndChar(nextLast)) {
    return {
      ok: false,
      error: `\u{1F6E1}\uFE0F \uB9E4\uB108 \uBAA8\uB4DC: "${nextLast}"(\uC73C)\uB85C \uB05D\uB098\uB294 \uD55C\uBC29 \uB2E8\uC5B4("${word}")\uB294 \uC0AC\uC6A9\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4! \uB2E4\uB978 \uB2E8\uC5B4\uB97C \uC785\uB825\uD574\uC8FC\uC138\uC694.`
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
    timestamp: now
  });
  if (w.history.length > 30) w.history = w.history.slice(-30);
  if (isLongCombo) {
    w.alertText = `\u{1F525} ${word.length}\uAE00\uC790 \uC7A5\uBB38 \uCF64\uBCF4! (+${points}\uC810)`;
  } else if (w.streak === 5) {
    w.alertText = `\u{1F525} 5\uC5F0\uC18D \uCF64\uBCF4! (+${points}\uC810)`;
  } else if (w.streak === 10) {
    w.alertText = `\u26A1 10\uC5F0\uC18D \uCF64\uBCF4! (+${points}\uC810)`;
  } else if (w.streak > 10 && w.streak % 5 === 0) {
    w.alertText = `\u{1F525} ${w.streak}\uC5F0\uC18D \uCF64\uBCF4! (+${points}\uC810)`;
  } else if (usedDueum) {
    w.alertText = `\uB450\uC74C\uBC95\uCE59 \uC801\uC6A9 (${directLast} \u2192 ${firstChar}) \xB7 +${points}\uC810`;
  } else {
    w.alertText = `+${points}\uC810`;
  }
  const idx = w.aliveIds.indexOf(w.currentTurnId);
  const nextId = w.aliveIds[(idx + 1) % w.aliveIds.length];
  const nextPlayer = room.players.find((p) => p.id === nextId);
  const duration = getWordChainTurnDuration(w.streak);
  w.currentTurnId = nextId;
  w.turnStartedAt = now;
  w.turnEndsAt = now + duration;
  w.nextBotMoveAt = nextPlayer?.isBot ? now + 1300 + Math.random() * 1100 : void 0;
  extras.botWillFail = w.streak >= 6 && Math.random() < 0.16;
  return { ok: true };
}
function advanceLiarExplain(room, l, now) {
  if (l.currentSpeakerIdx + 1 >= l.speakerOrder.length) {
    l.phase = "DEBATE";
    l.phaseEndsAt = now + 35e3;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uB77C\uC774\uC5B4 \uAC8C\uC784",
      content: "\u{1F4AC} \uBAA8\uB4E0 \uC124\uBA85\uC774 \uB05D\uB0AC\uC2B5\uB2C8\uB2E4! 35\uCD08 \uB3D9\uC548 \uCC44\uD305\uC73C\uB85C \uB77C\uC774\uC5B4\uB97C \uCD94\uB9AC\uD574\uBCF4\uC138\uC694."
    });
  } else {
    l.currentSpeakerIdx += 1;
    l.phaseEndsAt = now + 22e3;
  }
}
function resolveLiarVote(room, l, now) {
  const counts = {};
  for (const target of Object.values(l.votes)) {
    counts[target] = (counts[target] ?? 0) + 1;
  }
  let topCandidates = [];
  let topCount = 0;
  for (const [id, c] of Object.entries(counts)) {
    if (c > topCount) {
      topCount = c;
      topCandidates = [id];
    } else if (c === topCount) {
      topCandidates.push(id);
    }
  }
  const accusedId = topCandidates.length === 1 ? topCandidates[0] : null;
  l.accusedId = accusedId;
  const accusedName = room.players.find((p) => p.id === accusedId)?.nickname ?? "\uC5C6\uC74C";
  const liarName = room.players.find((p) => p.id === l.liarId)?.nickname ?? "\uB77C\uC774\uC5B4";
  if (accusedId && accusedId === l.liarId) {
    l.liarCaught = true;
    l.phase = "LIAR_GUESS";
    l.phaseEndsAt = now + 2e4;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uB77C\uC774\uC5B4 \uAC80\uAC70!",
      content: `\u{1F3AF} ${accusedName}\uB2D8\uC774 \uB77C\uC774\uC5B4\uB85C \uC9C0\uBAA9\uB418\uC5C8\uC2B5\uB2C8\uB2E4! \uB77C\uC774\uC5B4\uC5D0\uAC8C \uCD5C\uD6C4\uC758 \uC5ED\uC804 \uCC2C\uC2A4\uAC00 \uC8FC\uC5B4\uC9D1\uB2C8\uB2E4.`
    });
  } else {
    l.liarCaught = false;
    l.phase = "ENDED";
    l.winnerTeam = "liar";
    l.winReason = topCandidates.length > 1 ? `\uD22C\uD45C\uAC00 \uB3D9\uB960\uB85C \uAC08\uB824 \uB77C\uC774\uC5B4(${liarName})\uAC00 \uC815\uCCB4\uB97C \uC228\uAE30\uACE0 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!` : accusedId ? `\uC2DC\uBBFC\uB4E4\uC774 ${accusedName}\uB2D8\uC744 \uC624\uC778 \uC9C0\uBAA9\uD558\uC5EC \uB77C\uC774\uC5B4(${liarName})\uAC00 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!` : `\uD22C\uD45C\uAC00 \uC131\uB9BD\uB418\uC9C0 \uC54A\uC544 \uB77C\uC774\uC5B4(${liarName})\uAC00 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!`;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uB77C\uC774\uC5B4 \uC2B9\uB9AC",
      content: `\u{1F3AD} ${l.winReason} (\uC81C\uC2DC\uC5B4: ${l.secretWord})`
    });
  }
}
function resolveLiarGuess(room, l, guessRaw) {
  const guess = guessRaw.trim();
  l.liarGuessText = guess || "(\uC785\uB825 \uC5C6\uC74C)";
  const normGuess = guess.replace(/\s+/g, "").toLowerCase();
  const normSecret = (l.secretWord ?? "").replace(/\s+/g, "").toLowerCase();
  const liarName = room.players.find((p) => p.id === l.liarId)?.nickname ?? "\uB77C\uC774\uC5B4";
  l.phase = "ENDED";
  if (normGuess && normGuess === normSecret) {
    l.winnerTeam = "liar";
    l.winReason = `\uC815\uCCB4\uB294 \uB4E4\uCF30\uC9C0\uB9CC \uB77C\uC774\uC5B4(${liarName})\uAC00 \uC81C\uC2DC\uC5B4 "${l.secretWord}"\uB97C \uB9DE\uD600 \uC5ED\uC804 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!`;
  } else {
    l.winnerTeam = "citizen";
    l.winReason = `\uB77C\uC774\uC5B4(${liarName})\uB97C \uAC80\uAC70\uD558\uACE0 \uC81C\uC2DC\uC5B4 \uC5ED\uC804\uB3C4 \uB9C9\uC544 \uC2DC\uBBFC \uD300\uC774 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!`;
  }
  pushMessage(room, {
    type: "system",
    senderId: "system",
    senderName: "\uB77C\uC774\uC5B4 \uAC8C\uC784",
    content: `\u{1F3C6} ${l.winReason}`
  });
}
function checkMafiaWin(room, m) {
  const alive = Object.values(m.players).filter((p) => p.alive);
  const aliveMafia = alive.filter((p) => p.role === "mafia").length;
  const aliveCitizens = alive.length - aliveMafia;
  if (aliveMafia === 0) {
    m.phase = "ENDED";
    m.winnerTeam = "citizen";
    m.winReason = "\uBAA8\uB4E0 \uB9C8\uD53C\uC544\uAC00 \uAC80\uAC70\uB418\uC5B4 \uC2DC\uBBFC \uD300\uC774 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!";
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uBC24\uC758 \uB9C8\uD53C\uC544",
      content: `\u{1F3C6} ${m.winReason}`
    });
    return true;
  }
  if (aliveMafia >= aliveCitizens) {
    m.phase = "ENDED";
    m.winnerTeam = "mafia";
    m.winReason = "\uB9C8\uD53C\uC544 \uC138\uB825\uC774 \uB9C8\uC744\uC744 \uC7A5\uC545\uD558\uC5EC \uB9C8\uD53C\uC544 \uD300\uC774 \uC2B9\uB9AC\uD588\uC2B5\uB2C8\uB2E4!";
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uBC24\uC758 \uB9C8\uD53C\uC544",
      content: `\u{1F575}\uFE0F ${m.winReason}`
    });
    return true;
  }
  return false;
}
function resolveMafiaNight(room, m, now) {
  const targetId = m.nightActions.mafiaTarget;
  const doctorTarget = m.nightActions.doctorTarget;
  const policeTarget = m.nightActions.policeTarget;
  if (policeTarget && room.mafiaExtras) {
    const policePlayer = Object.values(m.players).find((p) => p.alive && p.role === "police");
    if (policePlayer) {
      const targetP = m.players[policeTarget];
      const targetName = room.players.find((p) => p.id === policeTarget)?.nickname ?? "\uC8FC\uBBFC";
      const logs = room.mafiaExtras.policeLogs[policePlayer.id] ?? [];
      logs.push({
        targetId: policeTarget,
        targetName,
        isMafia: targetP?.role === "mafia",
        day: m.dayNumber
      });
      room.mafiaExtras.policeLogs[policePlayer.id] = logs;
    }
  }
  let announcement = "\uC9C0\uB09C \uBC24\uC740 \uD3C9\uD654\uB85C\uC6E0\uC2B5\uB2C8\uB2E4. \uC544\uBB34\uB3C4 \uD76C\uC0DD\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.";
  if (targetId && m.players[targetId]?.alive) {
    const targetName = room.players.find((p) => p.id === targetId)?.nickname ?? "\uC8FC\uBBFC";
    if (doctorTarget === targetId) {
      announcement = `\uC758\uC0AC\uC758 \uAE30\uC801\uC801\uC778 \uCE58\uB8CC\uB85C ${targetName}\uB2D8\uC774 \uB9C8\uD53C\uC544\uC758 \uC2B5\uACA9\uC5D0\uC11C \uC0B4\uC544\uB0A8\uC558\uC2B5\uB2C8\uB2E4!`;
    } else {
      m.players[targetId].alive = false;
      announcement = `\uC5B4\uC82F\uBC24, ${targetName}\uB2D8\uC774 \uB9C8\uD53C\uC544\uC758 \uC2B5\uACA9\uC73C\uB85C \uC0AC\uB9DD\uD588\uC2B5\uB2C8\uB2E4.`;
    }
  }
  m.morningAnnouncement = announcement;
  pushMessage(room, {
    type: "system",
    senderId: "system",
    senderName: "\uC544\uCE68 \uB274\uC2A4",
    content: `\u{1F305} ${announcement}`
  });
  if (room.mafiaExtras) {
    room.mafiaExtras.lastDoctorTarget = doctorTarget;
  }
  if (checkMafiaWin(room, m)) return;
  m.phase = "MORNING";
  m.phaseEndsAt = now + 4500;
  m.nightActions = {};
  if (room.mafiaExtras) {
    room.mafiaExtras.submittedRoles = {};
    room.mafiaExtras.dayChattedBots = {};
  }
}
function resolveMafiaVote(room, m, now) {
  const counts = {};
  for (const t of Object.values(m.votes)) {
    counts[t] = (counts[t] ?? 0) + 1;
  }
  const aliveCount = Object.values(m.players).filter((p) => p.alive).length;
  const requiredMajority = Math.floor(aliveCount / 2) + 1;
  let topId = "skip";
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
  if (!tied && topId !== "skip" && topCount >= requiredMajority && m.players[topId]?.alive) {
    m.players[topId].alive = false;
    const pName = room.players.find((p) => p.id === topId)?.nickname ?? "\uC8FC\uBBFC";
    const roleLabel = m.players[topId].role === "mafia" ? "\uB9C8\uD53C\uC544" : "\uC120\uB7C9\uD55C \uC2DC\uBBFC";
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uD22C\uD45C \uACB0\uACFC",
      content: `\u2696\uFE0F \uACFC\uBC18\uC218 \uCC2C\uC131(${topCount}/${aliveCount}\uD45C)\uC73C\uB85C ${pName}\uB2D8\uC774 \uCC98\uD615\uB418\uC5C8\uC2B5\uB2C8\uB2E4. (\uC815\uCCB4: ${roleLabel})`
    });
  } else {
    const reason = tied ? "\uB3D9\uB960\uB85C \uC778\uD574" : topId === "skip" ? "\uAE30\uAD8C\uC774 \uB9CE\uC544" : `\uACFC\uBC18\uC218(${requiredMajority}\uD45C) \uBBF8\uB2EC\uB85C`;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uD22C\uD45C \uACB0\uACFC",
      content: `\u2696\uFE0F ${reason} \uC544\uBB34\uB3C4 \uCC98\uD615\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.`
    });
  }
  m.votes = {};
  if (checkMafiaWin(room, m)) return;
  m.dayNumber += 1;
  m.phase = "NIGHT";
  m.phaseEndsAt = now + 25e3;
  m.morningAnnouncement = null;
}
function passBombToNext(room, b, passerName, answerText, now) {
  const idx = b.aliveIds.indexOf(b.holderId);
  const nextId = b.aliveIds[(idx + 1) % b.aliveIds.length];
  const prompt = generateBombPrompt();
  const nextPlayer = room.players.find((p) => p.id === nextId);
  b.round += 1;
  b.holderId = nextId;
  b.promptKind = prompt.kind;
  b.promptDisplay = prompt.display;
  b.promptSubtext = prompt.subtext;
  b.lastPassText = `${passerName}: "${answerText}" \u2192 \uD328\uC2A4!`;
  b.explosionAlert = null;
  b.nextBotAnswerAt = nextPlayer?.isBot ? now + 1500 + Math.random() * 1900 : void 0;
  room.bombExtras = {
    expectedTarget: prompt.expectedTarget,
    sampleAnswers: prompt.sampleAnswers,
    botWillFail: Math.random() < 0.22
  };
}
function tickRoomGame(room, now) {
  const g = room.activeGame;
  if (!g) return;
  if (g.type === "gomoku") {
    if (g.winnerId) return;
    const currentId = g.turn === 1 ? g.blackId : g.whiteId;
    const currentPlayer = room.players.find((p) => p.id === currentId);
    if (currentPlayer?.isBot && g.nextBotMoveAt && now >= g.nextBotMoveAt) {
      const mv = pickBestGomokuBotMove(g.board, g.turn, g.renju33);
      applyGomokuMoveInternal(room, g, currentId, mv.r, mv.c);
    } else if (now >= g.turnDeadline) {
      const oppId = g.turn === 1 ? g.whiteId : g.blackId;
      const oppName = room.players.find((p) => p.id === oppId)?.nickname ?? "\uC0C1\uB300";
      g.winnerId = oppId;
      g.winReason = `\uC2DC\uAC04 \uCD08\uACFC! ${oppName}\uB2D8 \uC2B9\uB9AC`;
    }
  } else if (g.type === "chess") {
    if (g.winnerId) return;
    const currentId = g.turn === "w" ? g.whiteId : g.blackId;
    const currentPlayer = room.players.find((p) => p.id === currentId);
    if (currentPlayer?.isBot && g.nextBotMoveAt && now >= g.nextBotMoveAt) {
      const mv = pickBestChessBotMove(g);
      if (mv) {
        const res = executeChessMove(g, mv.from, mv.to, mv.promotion ?? "q");
        if (res.ok) {
          const nextId = res.nextState.turn === "w" ? res.nextState.whiteId : res.nextState.blackId;
          const nextP = room.players.find((p) => p.id === nextId);
          res.nextState.nextBotMoveAt = !res.nextState.winnerId && nextP?.isBot ? now + 750 : void 0;
          room.activeGame = res.nextState;
          if (res.nextState.winnerId) {
            pushMessage(room, {
              type: "system",
              senderId: "system",
              senderName: "\uC815\uD1B5 \uCCB4\uC2A4",
              content: `\u265F\uFE0F \uAC8C\uC784 \uC885\uB8CC: ${res.nextState.winReason}`
            });
          }
        }
      }
    } else if (now >= g.turnDeadline) {
      const oppId = g.turn === "w" ? g.blackId : g.whiteId;
      const oppName = room.players.find((p) => p.id === oppId)?.nickname ?? "\uC0C1\uB300";
      g.winnerId = oppId;
      g.winReason = `\uC2DC\uAC04 \uCD08\uACFC! ${oppName}\uB2D8 \uC2B9\uB9AC`;
    }
  } else if (g.type === "wordchain") {
    if (g.phase === "GAME_END") return;
    if (g.phase === "ACTIVE") {
      if (now >= g.turnEndsAt) {
        const victimId = g.currentTurnId;
        const victimName = room.players.find((p) => p.id === victimId)?.nickname ?? "\uD50C\uB808\uC774\uC5B4";
        g.eliminatedIds.push(victimId);
        g.alertText = `\u{1F4A5} \uC2DC\uAC04 \uCD08\uACFC! ${victimName}\uB2D8\uC774 ${g.round}\uB77C\uC6B4\uB4DC\uC5D0\uC11C \uD3ED\uD0C4\uC744 \uB9DE\uC558\uC2B5\uB2C8\uB2E4.`;
        pushMessage(room, {
          type: "system",
          senderId: "system",
          senderName: "\uB05D\uB9D0\uC787\uAE30",
          content: g.alertText
        });
        if (g.round >= g.maxRounds) {
          g.phase = "GAME_END";
          const ranked = [...room.players].sort((a, b) => {
            const diff = (g.scores?.[b.id] ?? 0) - (g.scores?.[a.id] ?? 0);
            if (diff !== 0) return diff;
            if (a.id === victimId) return 1;
            if (b.id === victimId) return -1;
            return 0;
          });
          g.winnerId = ranked[0]?.id ?? null;
          const champName = ranked[0]?.nickname ?? "\uC6B0\uC2B9\uC790";
          const topScore = g.scores?.[ranked[0]?.id ?? ""] ?? 0;
          pushMessage(room, {
            type: "system",
            senderId: "system",
            senderName: "\uB05D\uB9D0\uC787\uAE30",
            content: `\u{1F451} ${champName}\uB2D8\uC774 ${g.maxRounds}\uB77C\uC6B4\uB4DC \uD569\uC0B0 ${topScore}\uC810\uC73C\uB85C \uC6B0\uC2B9\uD588\uC2B5\uB2C8\uB2E4!`
          });
        } else {
          g.phase = "ROUND_END";
          g.turnEndsAt = now + 2600;
        }
        return;
      }
      const holder = room.players.find((p) => p.id === g.currentTurnId);
      if (holder?.isBot && g.nextBotMoveAt && now >= g.nextBotMoveAt && !room.wordChainExtras?.botWillFail) {
        const usedSet = new Set(room.wordChainExtras?.usedWords ?? [g.currentWord]);
        const botWord = pickWordChainBotWord(g.requiredChars, usedSet, g.mannerMode);
        if (botWord) {
          submitWordChainInternal(room, g, holder.id, holder.nickname, botWord, now);
        }
      }
    } else if (g.phase === "ROUND_END" && now >= g.turnEndsAt) {
      const allPlayerIds = room.players.map((p) => p.id);
      const nextTurnId = allPlayerIds[g.round % allPlayerIds.length] ?? allPlayerIds[0];
      const nextP = room.players.find((p) => p.id === nextTurnId);
      const freshStarter = WORDCHAIN_STARTERS[Math.floor(Math.random() * WORDCHAIN_STARTERS.length)];
      room.wordChainExtras = {
        usedWords: [freshStarter],
        botWillFail: false
      };
      g.round += 1;
      g.phase = "ACTIVE";
      g.aliveIds = allPlayerIds;
      g.eliminatedIds = [];
      g.currentTurnId = nextTurnId;
      g.currentWord = freshStarter;
      g.requiredChars = getAllowedWordChainStarts(freshStarter[freshStarter.length - 1]);
      g.streak = 0;
      g.alertText = null;
      g.turnStartedAt = now;
      g.turnEndsAt = now + 12e3;
      g.nextBotMoveAt = nextP?.isBot ? now + 1400 + Math.random() * 1e3 : void 0;
    }
  } else if (g.type === "liar") {
    if (g.phase === "ENDED") return;
    if (g.phase === "ROLE_REVEAL") {
      if (now >= g.phaseEndsAt) {
        g.phase = "EXPLAIN";
        g.phaseEndsAt = now + 22e3;
      }
    } else if (g.phase === "EXPLAIN") {
      const speakerId = g.speakerOrder[g.currentSpeakerIdx];
      const speakerMeta = room.players.find((p) => p.id === speakerId);
      if (speakerMeta?.isBot && now >= g.phaseEndsAt - 19500) {
        const hint = pickLiarBotHint(
          g.category,
          g.secretWord ?? "",
          speakerId === g.liarId
        );
        g.explanations.push({
          playerId: speakerMeta.id,
          playerName: speakerMeta.nickname,
          text: hint,
          timestamp: now
        });
        advanceLiarExplain(room, g, now);
        return;
      }
      if (now >= g.phaseEndsAt) {
        g.explanations.push({
          playerId: speakerId,
          playerName: speakerMeta?.nickname ?? "\uCC38\uC5EC\uC790",
          text: "(\uC2DC\uAC04 \uCD08\uACFC \u2014 \uC124\uBA85 \uD328\uC2A4)",
          timestamp: now
        });
        advanceLiarExplain(room, g, now);
      }
    } else if (g.phase === "DEBATE") {
      if (room.liarExtras && now >= g.phaseEndsAt - 31e3) {
        for (const pid of g.speakerOrder) {
          const meta = room.players.find((p) => p.id === pid);
          if (meta?.isBot && !room.liarExtras.botDebated?.[pid] && Math.random() < 0.25) {
            room.liarExtras.botDebated = room.liarExtras.botDebated ?? {};
            room.liarExtras.botDebated[pid] = true;
            const others = g.speakerOrder.filter((id) => id !== pid);
            const pickId = others[Math.floor(Math.random() * others.length)];
            const pickName = room.players.find((p) => p.id === pickId)?.nickname ?? "\uB204\uAD70\uAC00";
            const lines = [
              `${pickName}\uB2D8 \uC124\uBA85\uC774 \uC870\uAE08 \uB450\uB8E8\uBB49\uC220\uD55C \uAC83 \uAC19\uC9C0 \uC54A\uB098\uC694?`,
              "\uB2E4\uB4E4 \uC11C\uB85C \uC124\uBA85\uD55C \uB0B4\uC6A9\uC744 \uB2E4\uC2DC \uD55C\uBC88 \uBE44\uAD50\uD574\uBD10\uC694!",
              `\uC800\uB294 \uD655\uC2E4\uD788 \uC81C\uC2DC\uC5B4\uB97C \uC54C\uACE0 \uC788\uC5B4\uC694. ${pickName}\uB2D8\uC774 \uC218\uC0C1\uD574\uC694.`
            ];
            pushMessage(room, {
              type: "chat",
              senderId: meta.id,
              senderName: meta.nickname,
              avatarColor: meta.avatarColor,
              avatarEmoji: meta.avatarEmoji,
              content: lines[Math.floor(Math.random() * lines.length)]
            });
            break;
          }
        }
      }
      if (now >= g.phaseEndsAt) {
        g.phase = "VOTE";
        g.phaseEndsAt = now + 2e4;
        g.votes = {};
      }
    } else if (g.phase === "VOTE") {
      if (now >= g.phaseEndsAt - 17500) {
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
    } else if (g.phase === "LIAR_GUESS") {
      const liarMeta = room.players.find((p) => p.id === g.liarId);
      if (liarMeta?.isBot && now >= g.phaseEndsAt - 16500) {
        resolveLiarGuess(room, g, "\uAE00\uC384\uC694");
        return;
      }
      if (now >= g.phaseEndsAt) {
        resolveLiarGuess(room, g, "");
      }
    }
  } else if (g.type === "mafia") {
    if (g.phase === "ENDED") return;
    const extras = room.mafiaExtras;
    const alivePlayers = Object.values(g.players).filter((p) => p.alive);
    if (g.phase === "NIGHT") {
      if (now >= g.phaseEndsAt - 23e3 && extras) {
        for (const mp of alivePlayers) {
          const meta = room.players.find((p) => p.id === mp.id);
          if (!meta?.isBot || extras.submittedRoles[mp.id]) continue;
          if (mp.role === "mafia" && !g.nightActions.mafiaTarget) {
            const nonMafia = alivePlayers.filter((x) => x.role !== "mafia");
            if (nonMafia.length > 0) {
              g.nightActions.mafiaTarget = nonMafia[Math.floor(Math.random() * nonMafia.length)].id;
            }
          } else if (mp.role === "doctor" && !g.nightActions.doctorTarget) {
            const eligible = alivePlayers.filter((x) => x.id !== extras.lastDoctorTarget);
            const pool = eligible.length > 0 ? eligible : alivePlayers;
            g.nightActions.doctorTarget = pool[Math.floor(Math.random() * pool.length)].id;
          } else if (mp.role === "police" && !g.nightActions.policeTarget) {
            const others = alivePlayers.filter((x) => x.id !== mp.id);
            if (others.length > 0) {
              g.nightActions.policeTarget = others[Math.floor(Math.random() * others.length)].id;
            }
          }
          extras.submittedRoles[mp.id] = true;
        }
      }
      const specialAlive = alivePlayers.filter((p) => p.role !== "citizen");
      const allSubmitted = extras && specialAlive.every((p) => extras.submittedRoles[p.id]);
      if (allSubmitted || now >= g.phaseEndsAt) {
        resolveMafiaNight(room, g, now);
      }
    } else if (g.phase === "MORNING") {
      if (now >= g.phaseEndsAt) {
        g.phase = "DAY";
        g.phaseEndsAt = now + 45e3;
      }
    } else if (g.phase === "DAY") {
      if (extras && now >= g.phaseEndsAt - 41e3) {
        for (const mp of alivePlayers) {
          const meta = room.players.find((p) => p.id === mp.id);
          if (meta?.isBot && !extras.dayChattedBots?.[mp.id] && Math.random() < 0.25) {
            extras.dayChattedBots = extras.dayChattedBots ?? {};
            extras.dayChattedBots[mp.id] = true;
            const others = alivePlayers.filter((x) => x.id !== mp.id);
            const target = others[Math.floor(Math.random() * others.length)];
            const targetName = room.players.find((p) => p.id === target?.id)?.nickname ?? "\uB204\uAD70\uAC00";
            const lines = [
              `\uC870\uC6A9\uD788 \uC788\uB294 ${targetName}\uB2D8\uC774 \uC870\uAE08 \uC218\uC0C1\uD574 \uBCF4\uC5EC\uC694.`,
              "\uC800\uB294 \uD655\uC2E4\uD788 \uC2DC\uBBFC\uC785\uB2C8\uB2E4! \uB2E4\uB4E4 \uC11C\uB85C\uC758 \uC54C\uB9AC\uBC14\uC774\uB97C \uB4E4\uC5B4\uBCF4\uC8E0.",
              "\uACBD\uCC30 \uBD84 \uACC4\uC2DC\uBA74 \uC870\uC0AC \uACB0\uACFC\uB97C \uACF5\uC720\uD574\uC8FC\uC138\uC694!",
              `\uC774\uBC88\uC5D4 \uC2E0\uC911\uD558\uAC8C ${targetName}\uB2D8 \uC774\uC57C\uAE30\uB97C \uB4E4\uC5B4\uBD05\uC2DC\uB2E4.`
            ];
            pushMessage(room, {
              type: "chat",
              senderId: meta.id,
              senderName: meta.nickname,
              avatarColor: meta.avatarColor,
              avatarEmoji: meta.avatarEmoji,
              content: lines[Math.floor(Math.random() * lines.length)]
            });
            break;
          }
        }
      }
      if (now >= g.phaseEndsAt) {
        g.phase = "VOTE";
        g.phaseEndsAt = now + 2e4;
        g.votes = {};
      }
    } else if (g.phase === "VOTE") {
      if (now >= g.phaseEndsAt - 17500) {
        for (const mp of alivePlayers) {
          const meta = room.players.find((p) => p.id === mp.id);
          if (meta?.isBot && !g.votes[mp.id]) {
            if (Math.random() < 0.3) {
              g.votes[mp.id] = "skip";
            } else {
              const suspects = alivePlayers.filter(
                (x) => x.id !== mp.id && (mp.role !== "mafia" || x.role !== "mafia")
              );
              g.votes[mp.id] = suspects[Math.floor(Math.random() * suspects.length)]?.id ?? "skip";
            }
          }
        }
      }
      const allVoted = alivePlayers.every((p) => Boolean(g.votes[p.id]));
      if (allVoted || now >= g.phaseEndsAt) {
        resolveMafiaVote(room, g, now);
      }
    }
  } else if (g.type === "catchmind") {
    if (g.roundStatus === "GAME_END") return;
    if (g.roundStatus === "DRAWING") {
      const drawer = room.players.find((p) => p.id === g.drawerId);
      if (drawer?.isBot && g.botTemplateId) {
        const templateStrokes = buildBotDrawingStrokes(g.botTemplateId);
        const elapsed = 6e4 - Math.max(0, g.roundEndsAt - now);
        const expectedCount = Math.min(
          templateStrokes.length,
          Math.floor(elapsed / 1600) + 1
        );
        while ((g.botStrokeCursor ?? 0) < expectedCount) {
          const nextStroke = templateStrokes[g.botStrokeCursor ?? 0];
          if (nextStroke) g.strokes.push(nextStroke);
          g.botStrokeCursor = (g.botStrokeCursor ?? 0) + 1;
        }
      }
      if (now >= g.roundEndsAt) {
        g.roundStatus = "ROUND_END";
        g.revealedWord = g.secretWord ?? "";
        g.roundEndsAt = now + 3e3;
        pushMessage(room, {
          type: "system",
          senderId: "system",
          senderName: "\uCE90\uCE58\uB9C8\uC778\uB4DC",
          content: `\u23F0 \uC2DC\uAC04 \uC885\uB8CC! \uC815\uB2F5\uC740 "${g.revealedWord}" \uC600\uC2B5\uB2C8\uB2E4.`
        });
      }
    } else if (g.roundStatus === "ROUND_END" && now >= g.roundEndsAt) {
      if (g.round >= g.maxRounds) {
        g.roundStatus = "GAME_END";
        pushMessage(room, {
          type: "system",
          senderId: "system",
          senderName: "\uCE90\uCE58\uB9C8\uC778\uB4DC",
          content: "\u{1F3A8} \uCE90\uCE58\uB9C8\uC778\uB4DC \uBAA8\uB4E0 \uB77C\uC6B4\uB4DC\uAC00 \uC885\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4!"
        });
      } else {
        room.activeGame = createCatchMindRound(room, g.round + 1, g.maxRounds, g.scores);
      }
    }
  } else if (g.type === "bomb") {
    if (g.phase === "GAME_END") return;
    if (g.phase === "ACTIVE") {
      if (now >= (g.fuseEndsAt ?? 0)) {
        const victimId = bVictimId(g);
        const victimName = room.players.find((p) => p.id === victimId)?.nickname ?? "\uD50C\uB808\uC774\uC5B4";
        g.aliveIds = g.aliveIds.filter((id) => id !== victimId);
        g.eliminatedIds.push(victimId);
        g.explosionAlert = `\u{1F4A5} \uD391! ${victimName}\uB2D8\uC774 \uD3ED\uD0C4\uC744 \uB4E4\uACE0 \uC788\uB2E4\uAC00 \uD0C8\uB77D\uD588\uC2B5\uB2C8\uB2E4!`;
        pushMessage(room, {
          type: "system",
          senderId: "system",
          senderName: "\uD3ED\uD0C4 \uB3CC\uB9AC\uAE30",
          content: g.explosionAlert
        });
        if (g.aliveIds.length <= 1) {
          g.phase = "GAME_END";
          g.winnerId = g.aliveIds[0] ?? null;
          const champName = room.players.find((p) => p.id === g.winnerId)?.nickname ?? "\uC6B0\uC2B9\uC790";
          pushMessage(room, {
            type: "system",
            senderId: "system",
            senderName: "\uD3ED\uD0C4 \uB3CC\uB9AC\uAE30",
            content: `\u{1F451} ${champName}\uB2D8\uC774 \uCD5C\uD6C4\uC758 \uC0DD\uC874\uC790\uB85C \uC6B0\uC2B9\uD588\uC2B5\uB2C8\uB2E4!`
          });
        } else {
          g.phase = "EXPLODED";
          g.fuseEndsAt = now + 2600;
        }
        return;
      }
      const holder = room.players.find((p) => p.id === g.holderId);
      if (holder?.isBot && g.nextBotAnswerAt && now >= g.nextBotAnswerAt && room.bombExtras && !room.bombExtras.botWillFail) {
        const samples = room.bombExtras.sampleAnswers;
        const ans = samples[Math.floor(Math.random() * samples.length)] ?? "\uC815\uB2F5";
        passBombToNext(room, g, holder.nickname, ans, now);
      }
    } else if (g.phase === "EXPLODED" && now >= (g.fuseEndsAt ?? 0)) {
      const nextHolder = g.aliveIds[0];
      const nextP = room.players.find((p) => p.id === nextHolder);
      const prompt = generateBombPrompt();
      const fuseMs = 15e3 + Math.floor(Math.random() * 20001);
      g.phase = "ACTIVE";
      g.holderId = nextHolder;
      g.round += 1;
      g.promptKind = prompt.kind;
      g.promptDisplay = prompt.display;
      g.promptSubtext = prompt.subtext;
      g.fuseEndsAt = now + fuseMs;
      g.roundStartedAt = now;
      g.explosionAlert = null;
      g.nextBotAnswerAt = nextP?.isBot ? now + 1500 + Math.random() * 1800 : void 0;
      room.bombExtras = {
        expectedTarget: prompt.expectedTarget,
        sampleAnswers: prompt.sampleAnswers,
        botWillFail: Math.random() < 0.25
      };
    }
  }
}
function bVictimId(b) {
  return b.holderId;
}
function sanitizeRoomForPlayer(room, requesterId) {
  let sanitizedGame = null;
  if (room.activeGame) {
    const g = room.activeGame;
    if (g.type === "liar") {
      const isLiar = requesterId === g.liarId;
      const isEnded = g.phase === "ENDED";
      const showLiarId = isEnded || g.phase === "LIAR_GUESS" || isLiar;
      sanitizedGame = {
        ...g,
        secretWord: isEnded || !isLiar ? g.secretWord : void 0,
        liarId: showLiarId ? g.liarId : void 0,
        isLiar
      };
    } else if (g.type === "mafia") {
      const myState = g.players[requesterId];
      const isEnded = g.phase === "ENDED";
      const isMafia = myState?.role === "mafia";
      const sanitizedPlayers = {};
      for (const [pid, mp] of Object.entries(g.players)) {
        const canSee = isEnded || pid === requesterId || isMafia && mp.role === "mafia";
        sanitizedPlayers[pid] = {
          id: mp.id,
          alive: mp.alive,
          role: canSee ? mp.role : void 0
        };
      }
      sanitizedGame = {
        ...g,
        players: sanitizedPlayers,
        nightActions: {},
        // never leak others' night choices
        myRole: myState?.role,
        mafiaPeerIds: isMafia ? Object.values(g.players).filter((p) => p.role === "mafia").map((p) => p.id) : void 0,
        myNightSubmitted: Boolean(room.mafiaExtras?.submittedRoles[requesterId]),
        lastDoctorTarget: myState?.role === "doctor" ? room.mafiaExtras?.lastDoctorTarget : void 0,
        policeResults: myState?.role === "police" ? room.mafiaExtras?.policeLogs[requesterId] ?? [] : void 0
      };
    } else if (g.type === "catchmind") {
      const isDrawer = g.drawerId === requesterId;
      const showWord = isDrawer || g.roundStatus !== "DRAWING";
      sanitizedGame = {
        ...g,
        secretWord: showWord ? g.secretWord : void 0
      };
    } else if (g.type === "bomb") {
      if (g.phase === "ACTIVE" && g.fuseEndsAt) {
        const now = Date.now();
        const total = Math.max(15e3, g.fuseEndsAt - g.roundStartedAt);
        const rem = Math.max(0, g.fuseEndsAt - now);
        const ratio = rem / total;
        const fuseUrgency = ratio <= 0.25 ? "critical" : ratio <= 0.6 ? "fast" : "normal";
        sanitizedGame = {
          ...g,
          fuseEndsAt: void 0,
          fuseUrgency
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
    serverNow: Date.now()
  };
}
function listPublicRooms() {
  const store = getStore();
  const now = Date.now();
  cleanupRooms(store, now);
  const list = [];
  for (const room of store.values()) {
    if (!room.isPublic) continue;
    const host = room.players.find((p) => p.id === room.hostId);
    const hasPassword = Boolean(room.passwordHash);
    const recentMessages = room.messages.filter((m) => m.type !== "system").slice(-10).map((m) => ({
      id: m.id,
      type: m.type,
      senderId: m.senderId,
      senderName: hasPassword ? "\uBE44\uACF5\uAC1C \uCC38\uC5EC\uC790" : m.senderName,
      avatarColor: m.avatarColor,
      avatarEmoji: m.avatarEmoji,
      content: hasPassword ? "\u{1F512} \uC0C8 \uBA54\uC2DC\uC9C0\uAC00 \uB3C4\uCC29\uD588\uC2B5\uB2C8\uB2E4." : m.content,
      timestamp: m.timestamp
    }));
    list.push({
      id: room.id,
      name: room.name,
      inviteCode: room.inviteCode,
      isPublic: room.isPublic,
      hasPassword,
      maxPlayers: room.maxPlayers,
      playerCount: room.players.length,
      hostName: host?.nickname ?? "\uB300\uAE30 \uC911",
      statusText: room.activeGame ? `\u{1F3AE} \uAC8C\uC784 \uC9C4\uD589 \uC911 (${getGameLabel(room.activeGame.type)})` : "\u{1F4AC} \uB300\uAE30\uC2E4 \uCC44\uD305 \uC911",
      activeGameType: room.activeGame?.type ?? null,
      recentMessages
    });
  }
  persistSnapshot();
  return list;
}
function pollRoomState(roomId, playerId) {
  const store = getStore();
  const now = Date.now();
  const room = store.get(roomId);
  if (!room) return { ok: false, error: "\uC874\uC7AC\uD558\uC9C0 \uC54A\uAC70\uB098 \uC885\uB8CC\uB41C \uBC29\uC785\uB2C8\uB2E4.", status: 404 };
  const player = room.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, error: "\uBC29\uC5D0\uC11C \uD1F4\uC7A5\uB418\uC5C8\uAC70\uB098 \uCC38\uC5EC \uC911\uC774 \uC544\uB2D9\uB2C8\uB2E4.", status: 403 };
  }
  player.lastSeen = now;
  const humanCount = pruneInactivePlayers(room, now);
  if (humanCount === 0) {
    store.delete(room.id);
    persistSnapshot(true);
    return { ok: false, error: "\uC874\uC7AC\uD558\uC9C0 \uC54A\uAC70\uB098 \uC885\uB8CC\uB41C \uBC29\uC785\uB2C8\uB2E4.", status: 404 };
  }
  tickRoomGame(room, now);
  persistSnapshot();
  return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
}
function createRoom(profile, opts) {
  const store = getStore();
  const now = Date.now();
  cleanupRooms(store, now);
  const cleanName = String(opts.name ?? "").trim().slice(0, 32);
  if (!cleanName) return { ok: false, error: "\uBC29 \uC774\uB984\uC744 \uC785\uB825\uD574\uC8FC\uC138\uC694." };
  const maxPlayers = Math.max(2, Math.min(12, Number(opts.maxPlayers) || 8));
  const password = String(opts.password ?? "").trim();
  const passData = password ? hashRoomPassword(password) : null;
  const room = {
    id: makeId("room"),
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
        score: 0
      }
    ],
    messages: [],
    activeGame: null,
    createdAt: now
  };
  pushMessage(room, {
    type: "system",
    senderId: "system",
    senderName: "Diskord",
    content: `${profile.nickname}\uB2D8\uC774 "${cleanName}" \uBC29\uC744 \uAC1C\uC124\uD588\uC2B5\uB2C8\uB2E4. \uCD08\uB300\uCF54\uB4DC: ${room.inviteCode}`
  });
  store.set(room.id, room);
  persistSnapshot(true);
  return { ok: true, room: sanitizeRoomForPlayer(room, profile.id) };
}
function joinRoom(profile, opts) {
  const store = getStore();
  const now = Date.now();
  cleanupRooms(store, now);
  let target;
  if (opts.roomId) {
    target = store.get(opts.roomId);
  } else if (opts.inviteCode) {
    const code = opts.inviteCode.trim().toUpperCase();
    target = Array.from(store.values()).find((r) => r.inviteCode === code);
  }
  if (!target) {
    return { ok: false, error: "\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uCD08\uB300 \uCF54\uB4DC\uB97C \uD655\uC778\uD574\uC8FC\uC138\uC694." };
  }
  const existing = target.players.find((p) => p.id === profile.id);
  if (!existing) {
    if (target.passwordHash) {
      const pwd = String(opts.password ?? "");
      if (!pwd) {
        return { ok: false, error: "\uBE44\uBC00\uBC88\uD638\uAC00 \uD544\uC694\uD55C \uBC29\uC785\uB2C8\uB2E4.", needsPassword: true };
      }
      if (!verifyRoomPassword(target, pwd)) {
        return { ok: false, error: "\uBE44\uBC00\uBC88\uD638\uAC00 \uC62C\uBC14\uB974\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.", needsPassword: true };
      }
    }
    if (target.players.length >= target.maxPlayers) {
      const botIdx = target.players.findIndex((p) => p.isBot);
      if (botIdx !== -1 && !target.activeGame) {
        target.players.splice(botIdx, 1);
      } else {
        return { ok: false, error: "\uBC29 \uC778\uC6D0\uC774 \uAC00\uB4DD \uCC3C\uC2B5\uB2C8\uB2E4." };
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
      score: 0
    });
    const currentHost = target.players.find((p) => p.id === target.hostId);
    if (!currentHost || currentHost.isBot) {
      target.hostId = profile.id;
      const newP = target.players.find((p) => p.id === profile.id);
      if (newP) newP.isReady = true;
    }
    pushMessage(target, {
      type: "system",
      senderId: "system",
      senderName: "\uC785\uC7A5",
      content: `${profile.nickname}\uB2D8\uC774 \uB77C\uC6B4\uC9C0\uC5D0 \uC785\uC7A5\uD588\uC2B5\uB2C8\uB2E4.`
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
function leaveRoom(roomId, playerId) {
  const store = getStore();
  const room = store.get(roomId);
  if (!room) return { ok: true };
  const leaving = room.players.find((p) => p.id === playerId);
  room.players = room.players.filter((p) => p.id !== playerId);
  if (leaving) {
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uD1F4\uC7A5",
      content: `${leaving.nickname}\uB2D8\uC774 \uBC29\uC744 \uB098\uAC14\uC2B5\uB2C8\uB2E4.`
    });
  }
  const humans = room.players.filter((p) => !p.isBot);
  if (humans.length === 0) {
    store.delete(roomId);
  } else if (room.hostId === playerId) {
    room.hostId = humans[0].id;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uBC29\uC7A5 \uC704\uC784",
      content: `\u{1F451} ${humans[0].nickname}\uB2D8\uC774 \uC0C8\uB85C\uC6B4 \uBC29\uC7A5\uC774 \uB418\uC5C8\uC2B5\uB2C8\uB2E4.`
    });
  }
  persistSnapshot(true);
  return { ok: true };
}
function performRoomAction(body) {
  const action = String(body.action ?? "");
  const store = getStore();
  const now = Date.now();
  if (action === "list") {
    return { ok: true, rooms: listPublicRooms() };
  }
  if (action === "create") {
    const res = createRoom(body.profile, body.options ?? {});
    if (res.ok === false) return { ok: false, error: res.error, status: 400 };
    return { ok: true, room: res.room };
  }
  if (action === "join") {
    const res = joinRoom(body.profile, body.options ?? {});
    if (res.ok === false) {
      return { ok: false, error: res.error, status: 400, needsPassword: res.needsPassword };
    }
    return { ok: true, room: res.room };
  }
  if (action === "leave") {
    return leaveRoom(String(body.roomId ?? ""), String(body.playerId ?? ""));
  }
  const roomId = String(body.roomId ?? "");
  const playerId = String(body.playerId ?? "");
  const room = store.get(roomId);
  if (!room) return { ok: false, error: "\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 404 };
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: "\uBC29 \uCC38\uC5EC\uC790\uAC00 \uC544\uB2D9\uB2C8\uB2E4.", status: 403 };
  player.lastSeen = now;
  const humanCount = pruneInactivePlayers(room, now);
  if (humanCount === 0) {
    store.delete(room.id);
    persistSnapshot(true);
    return { ok: false, error: "\uBC29\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 404 };
  }
  tickRoomGame(room, now);
  if (action === "toggleReady") {
    if (room.hostId !== playerId) {
      player.isReady = !player.isReady;
    }
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "chat") {
    const content = String(body.content ?? "").trim().slice(0, 300);
    if (!content) return { ok: false, error: "\uBA54\uC2DC\uC9C0\uB97C \uC785\uB825\uD574\uC8FC\uC138\uC694.", status: 400 };
    if (room.activeGame?.type === "catchmind" && room.activeGame.roundStatus === "DRAWING" && room.activeGame.secretWord) {
      const cm = room.activeGame;
      const secretWord = cm.secretWord ?? "";
      if (cm.drawerId === playerId) {
        return {
          ok: false,
          error: "\uCD9C\uC81C \uC911\uC5D0\uB294 \uADF8\uB9BC\uC73C\uB85C\uB9CC \uC124\uBA85\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4! \uCC44\uD305\uC73C\uB85C \uC81C\uC2DC\uC5B4\uB97C \uC785\uB825\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.",
          status: 400
        };
      }
      const normalizedGuess = content.replace(/\s+/g, "").toLowerCase();
      const normalizedSecret = secretWord.replace(/\s+/g, "").toLowerCase();
      const alreadyGuessed = Boolean(cm.correctGuessers?.some((g) => g.playerId === playerId));
      if (alreadyGuessed) {
        if (normalizedGuess.includes(normalizedSecret)) {
          return {
            ok: false,
            error: "\uC774\uBBF8 \uC815\uB2F5\uC744 \uB9DE\uD788\uC168\uC2B5\uB2C8\uB2E4! \uB2E4\uB978 \uCC38\uC5EC\uC790\uB97C \uC704\uD574 \uC815\uB2F5\uC744 \uC785\uB825\uD558\uC9C0 \uB9C8\uC138\uC694.",
            status: 400
          };
        }
      } else if (normalizedGuess === normalizedSecret) {
        cm.correctGuessers = cm.correctGuessers ?? [];
        const rank = cm.correctGuessers.length + 1;
        const points = rank === 1 ? 100 : rank === 2 ? 70 : rank === 3 ? 50 : 30;
        cm.scores[playerId] = (cm.scores[playerId] ?? 0) + points;
        cm.scores[cm.drawerId] = (cm.scores[cm.drawerId] ?? 0) + 25;
        cm.correctGuessers.push({ playerId, playerName: player.nickname, points });
        if (!cm.winnerOfRoundName) {
          cm.winnerOfRoundName = player.nickname;
        }
        pushMessage(room, {
          type: "guess_correct",
          senderId: player.id,
          senderName: player.nickname,
          avatarColor: player.avatarColor,
          avatarEmoji: player.avatarEmoji,
          content: `\u{1F389} ${rank}\uB4F1\uC73C\uB85C \uC815\uB2F5\uC744 \uB9DE\uD614\uC2B5\uB2C8\uB2E4! (+${points}\uC810)`
        });
        const humanGuessers = room.players.filter((p) => !p.isBot && p.id !== cm.drawerId);
        const allHumansGuessed = humanGuessers.length > 0 && humanGuessers.every((p) => cm.correctGuessers.some((g) => g.playerId === p.id));
        if (allHumansGuessed) {
          cm.roundStatus = "ROUND_END";
          cm.revealedWord = cm.secretWord ?? null;
          cm.roundEndsAt = now + 3e3;
        } else if (rank === 1 && cm.roundEndsAt - now > 2e4) {
          cm.roundEndsAt = now + 2e4;
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    pushMessage(room, {
      type: "chat",
      senderId: player.id,
      senderName: player.nickname,
      avatarColor: player.avatarColor,
      avatarEmoji: player.avatarEmoji,
      content
    });
    persistSnapshot();
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "react") {
    const msgId = String(body.messageId ?? "");
    const emoji = String(body.emoji ?? "").slice(0, 8);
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
  if (action === "createPoll") {
    const question = String(body.question ?? "").trim().slice(0, 100);
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    const options = rawOptions.map((o) => String(o).trim().slice(0, 40)).filter(Boolean).slice(0, 5);
    if (!question || options.length < 2) {
      return { ok: false, error: "\uD22C\uD45C \uC9C8\uBB38\uACFC \uCD5C\uC18C 2\uAC1C\uC758 \uC120\uD0DD\uC9C0\uB97C \uC785\uB825\uD574\uC8FC\uC138\uC694.", status: 400 };
    }
    pushMessage(room, {
      type: "poll",
      senderId: player.id,
      senderName: player.nickname,
      avatarColor: player.avatarColor,
      avatarEmoji: player.avatarEmoji,
      content: question,
      poll: {
        question,
        options: options.map((text, idx) => ({ id: `opt_${idx}`, text, voterIds: [] }))
      }
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "votePoll") {
    const msgId = String(body.messageId ?? "");
    const optionId = String(body.optionId ?? "");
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
  if (action === "toggleTestBots" || action === "fillBots" || action === "removeBots") {
    if (room.hostId !== playerId || player.isBot) {
      return { ok: false, error: "\uBC29\uC7A5\uB9CC \uD14C\uC2A4\uD2B8 \uBD07\uC744 \uAD00\uB9AC\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
    }
    if (room.activeGame) {
      return { ok: false, error: "\uAC8C\uC784 \uC9C4\uD589 \uC911\uC5D0\uB294 \uD14C\uC2A4\uD2B8 \uBD07\uC744 \uBCC0\uACBD\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
    }
    const hasBots = room.players.some((p) => p.isBot);
    const shouldRemove = action === "removeBots" || action === "toggleTestBots" && hasBots;
    if (shouldRemove) {
      room.players = room.players.filter((p) => !p.isBot);
      pushMessage(room, {
        type: "system",
        senderId: "system",
        senderName: "\uD14C\uC2A4\uD2B8 \uBD07",
        content: "\u{1F916} \uD14C\uC2A4\uD2B8 \uBD07\uC774 \uBAA8\uB450 \uC81C\uAC70\uB418\uC5C8\uC2B5\uB2C8\uB2E4."
      });
    } else {
      const targetTotal = Math.min(room.maxPlayers, 5);
      let added = 0;
      while (room.players.length < targetTotal) {
        const usedNames = new Set(room.players.map((p) => p.nickname));
        const tpl = BOT_PROFILES.find((b) => !usedNames.has(b.nickname)) ?? BOT_PROFILES[room.players.length % BOT_PROFILES.length];
        room.players.push({
          id: makeId("bot"),
          nickname: usedNames.has(tpl.nickname) ? `${tpl.nickname} ${room.players.length}` : tpl.nickname,
          avatarColor: tpl.avatarColor,
          avatarEmoji: tpl.avatarEmoji,
          isBot: true,
          isReady: true,
          joinedAt: now,
          lastSeen: now,
          score: 0
        });
        added++;
      }
      if (added > 0) {
        pushMessage(room, {
          type: "system",
          senderId: "system",
          senderName: "\uD14C\uC2A4\uD2B8 \uBD07",
          content: `\u{1F916} \uD14C\uC2A4\uD2B8\uC6A9 AI \uBD07 ${added}\uBA85\uC774 \uB300\uAE30\uC2E4\uC5D0 \uD569\uB958\uD588\uC2B5\uB2C8\uB2E4.`
        });
      }
    }
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "kick") {
    if (room.hostId !== playerId) return { ok: false, error: "\uBC29\uC7A5\uB9CC \uAC15\uD1F4\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
    const targetId = String(body.targetId ?? "");
    if (targetId === playerId) return { ok: false, error: "\uC790\uAE30 \uC790\uC2E0\uC740 \uAC15\uD1F4\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
    const targetP = room.players.find((p) => p.id === targetId);
    if (targetP) {
      room.players = room.players.filter((p) => p.id !== targetId);
      pushMessage(room, {
        type: "system",
        senderId: "system",
        senderName: "\uAD00\uB9AC",
        content: `${targetP.nickname}\uB2D8\uC774 \uBC29\uC7A5\uC5D0 \uC758\uD574 \uD1F4\uC7A5\uB418\uC5C8\uC2B5\uB2C8\uB2E4.`
      });
    }
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "transferHost") {
    if (room.hostId !== playerId) return { ok: false, error: "\uBC29\uC7A5\uB9CC \uAD8C\uD55C\uC744 \uC704\uC784\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
    const targetId = String(body.targetId ?? "");
    const targetP = room.players.find((p) => p.id === targetId && !p.isBot);
    if (!targetP) return { ok: false, error: "\uC704\uC784\uD560 \uC2E4\uC81C \uD50C\uB808\uC774\uC5B4\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
    room.hostId = targetP.id;
    targetP.isReady = true;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uBC29\uC7A5 \uC704\uC784",
      content: `\u{1F451} ${targetP.nickname}\uB2D8\uC5D0\uAC8C \uBC29\uC7A5 \uAD8C\uD55C\uC774 \uC704\uC784\uB418\uC5C8\uC2B5\uB2C8\uB2E4.`
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "startGame") {
    if (room.hostId !== playerId) return { ok: false, error: "\uBC29\uC7A5\uB9CC \uAC8C\uC784\uC744 \uC2DC\uC791\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
    const gameType = body.gameType;
    const minPlayers = {
      gomoku: 2,
      chess: 2,
      wordchain: 2,
      liar: 3,
      mafia: 4,
      catchmind: 2,
      bomb: 2
    };
    if (!minPlayers[gameType]) return { ok: false, error: "\uC9C0\uC6D0\uD558\uC9C0 \uC54A\uB294 \uAC8C\uC784\uC785\uB2C8\uB2E4.", status: 400 };
    if (room.players.length < minPlayers[gameType]) {
      return {
        ok: false,
        error: `${getGameLabel(gameType)} \uC2DC\uC791\uC744 \uC704\uD574 \uCD5C\uC18C ${minPlayers[gameType]}\uBA85\uC774 \uD544\uC694\uD569\uB2C8\uB2E4. (\uC88C\uCE21\uC758 '\uD14C\uC2A4\uD2B8 \uBD07 \uCD94\uAC00 / \uC81C\uAC70'\uB97C \uB20C\uB7EC\uBCF4\uC138\uC694!)`,
        status: 400
      };
    }
    if (gameType === "gomoku") initGomoku(room, body.options);
    else if (gameType === "chess") initChess(room, body.options);
    else if (gameType === "wordchain") initWordChain(room, body.options);
    else if (gameType === "liar") initLiar(room);
    else if (gameType === "mafia") initMafia(room);
    else if (gameType === "catchmind") initCatchMind(room);
    else if (gameType === "bomb") initBomb(room);
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uAC8C\uC784 \uC2DC\uC791",
      content: `\u{1F3AE} ${getGameLabel(gameType)} \uAC8C\uC784\uC774 \uC2DC\uC791\uB418\uC5C8\uC2B5\uB2C8\uB2E4!`
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "endGame") {
    if (room.hostId !== playerId) return { ok: false, error: "\uBC29\uC7A5\uB9CC \uAC8C\uC784\uC744 \uC885\uB8CC\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
    room.activeGame = null;
    room.bombExtras = void 0;
    room.mafiaExtras = void 0;
    room.wordChainExtras = void 0;
    room.liarExtras = void 0;
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uB300\uAE30\uC2E4 \uBCF5\uADC0",
      content: "\uBC29\uC7A5\uC774 \uAC8C\uC784\uC744 \uC885\uB8CC\uD558\uACE0 \uB300\uAE30\uC2E4\uB85C \uB3CC\uC544\uC654\uC2B5\uB2C8\uB2E4."
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "rematch") {
    if (!room.activeGame) return { ok: false, error: "\uC9C4\uD589 \uC911\uC778 \uAC8C\uC784\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
    const g = room.activeGame;
    if (g.type === "gomoku") {
      initGomoku(room, { blackId: g.whiteId, whiteId: g.blackId, renju33: g.renju33 });
    } else if (g.type === "chess") {
      initChess(room, { whiteId: g.blackId, blackId: g.whiteId });
    } else if (g.type === "wordchain") {
      initWordChain(room, { maxRounds: g.maxRounds, mannerMode: g.mannerMode });
    } else if (g.type === "liar") {
      initLiar(room);
    } else if (g.type === "mafia") {
      initMafia(room);
    } else if (g.type === "catchmind") {
      initCatchMind(room);
    } else if (g.type === "bomb") {
      initBomb(room);
    }
    pushMessage(room, {
      type: "system",
      senderId: "system",
      senderName: "\uC7AC\uB300\uACB0",
      content: "\u{1F504} \uC0C8\uB85C\uC6B4 \uB77C\uC6B4\uB4DC\uB85C \uC7AC\uC2DC\uC791\uB418\uC5C8\uC2B5\uB2C8\uB2E4!"
    });
    persistSnapshot(true);
    return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
  }
  if (action === "gameAction") {
    const g = room.activeGame;
    if (!g) return { ok: false, error: "\uD65C\uC131\uD654\uB41C \uAC8C\uC784\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
    const sub = String(body.subAction ?? "");
    if (g.type === "gomoku") {
      if (sub === "placeStone") {
        const res = applyGomokuMoveInternal(room, g, playerId, Number(body.r), Number(body.c));
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "toggleRenju" && room.hostId === playerId && g.moveCount === 0) {
        g.renju33 = !g.renju33;
        persistSnapshot();
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    if (g.type === "chess") {
      if (sub === "move") {
        if (g.winnerId) return { ok: false, error: "\uC774\uBBF8 \uC885\uB8CC\uB41C \uB300\uAD6D\uC785\uB2C8\uB2E4.", status: 400 };
        const expectedId = g.turn === "w" ? g.whiteId : g.blackId;
        if (playerId !== expectedId) return { ok: false, error: "\uC0C1\uB300\uBC29\uC758 \uCC28\uB840\uC785\uB2C8\uB2E4.", status: 403 };
        const from = body.from;
        const to = body.to;
        const promotion = body.promotion;
        const res = executeChessMove(g, from, to, promotion);
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        const nextId = res.nextState.turn === "w" ? res.nextState.whiteId : res.nextState.blackId;
        const nextP = room.players.find((p) => p.id === nextId);
        res.nextState.nextBotMoveAt = !res.nextState.winnerId && nextP?.isBot ? now + 750 : void 0;
        room.activeGame = res.nextState;
        if (res.nextState.winnerId) {
          pushMessage(room, {
            type: "system",
            senderId: "system",
            senderName: "\uC815\uD1B5 \uCCB4\uC2A4",
            content: `\u265F\uFE0F \uAC8C\uC784 \uC885\uB8CC: ${res.nextState.winReason}`
          });
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    if (g.type === "wordchain") {
      if (sub === "toggleMannerMode" && room.hostId === playerId && g.phase !== "GAME_END") {
        g.mannerMode = !g.mannerMode;
        pushMessage(room, {
          type: "system",
          senderId: "system",
          senderName: "\uB05D\uB9D0\uC787\uAE30",
          content: g.mannerMode ? "\u{1F6E1}\uFE0F \uBC29\uC7A5\uC774 \uB9E4\uB108 \uBAA8\uB4DC\uB97C \uCF30\uC2B5\uB2C8\uB2E4 (\uD55C\uBC29 \uB2E8\uC5B4 \uAE08\uC9C0)." : "\u2694\uFE0F \uBC29\uC7A5\uC774 \uB9E4\uB108 \uBAA8\uB4DC\uB97C \uAED0\uC2B5\uB2C8\uB2E4 (\uBAA8\uB4E0 \uB2E8\uC5B4 \uD5C8\uC6A9)."
        });
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "submitWord" && g.phase === "ACTIVE") {
        if (g.currentTurnId !== playerId) {
          return { ok: false, error: "\uD604\uC7AC \uBCF8\uC778\uC758 \uCC28\uB840\uAC00 \uC544\uB2D9\uB2C8\uB2E4.", status: 403 };
        }
        const res = submitWordChainInternal(
          room,
          g,
          playerId,
          player.nickname,
          String(body.word ?? ""),
          now
        );
        if (res.ok === false) return { ok: false, error: res.error, status: 400 };
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    if (g.type === "liar") {
      if (!g.speakerOrder.includes(playerId)) {
        return { ok: false, error: "\uD604\uC7AC \uB77C\uC6B4\uB4DC \uCC38\uC5EC\uC790\uAC00 \uC544\uB2D9\uB2C8\uB2E4.", status: 403 };
      }
      if (sub === "skipReveal" && g.phase === "ROLE_REVEAL" && room.hostId === playerId) {
        g.phase = "EXPLAIN";
        g.phaseEndsAt = now + 22e3;
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "submitExplanation" && g.phase === "EXPLAIN") {
        const expectedId = g.speakerOrder[g.currentSpeakerIdx];
        if (expectedId !== playerId) {
          return { ok: false, error: "\uBCF8\uC778\uC758 \uC124\uBA85 \uCC28\uB840\uAC00 \uC544\uB2D9\uB2C8\uB2E4.", status: 403 };
        }
        const text = String(body.text ?? "").trim().slice(0, 80);
        if (!text) return { ok: false, error: "\uD55C \uC904 \uC124\uBA85\uC744 \uC785\uB825\uD574\uC8FC\uC138\uC694.", status: 400 };
        g.explanations.push({
          playerId,
          playerName: player.nickname,
          text,
          timestamp: now
        });
        advanceLiarExplain(room, g, now);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "skipToVote" && g.phase === "DEBATE" && room.hostId === playerId) {
        g.phase = "VOTE";
        g.phaseEndsAt = now + 2e4;
        g.votes = {};
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "vote" && g.phase === "VOTE") {
        const targetId = String(body.targetId ?? "");
        if (!g.speakerOrder.includes(targetId)) {
          return { ok: false, error: "\uC720\uD6A8\uD558\uC9C0 \uC54A\uC740 \uD22C\uD45C \uB300\uC0C1\uC785\uB2C8\uB2E4.", status: 400 };
        }
        g.votes[playerId] = targetId;
        if (g.speakerOrder.every((id) => Boolean(g.votes[id]))) {
          resolveLiarVote(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "submitLiarGuess" && g.phase === "LIAR_GUESS") {
        if (playerId !== g.liarId) {
          return { ok: false, error: "\uB77C\uC774\uC5B4\uB9CC \uCD5C\uC885 \uC815\uB2F5\uC744 \uC785\uB825\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
        }
        const guess = String(body.guess ?? "").trim().slice(0, 40);
        if (!guess) return { ok: false, error: "\uC81C\uC2DC\uC5B4 \uC815\uB2F5\uC744 \uC785\uB825\uD574\uC8FC\uC138\uC694.", status: 400 };
        resolveLiarGuess(room, g, guess);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    if (g.type === "mafia") {
      const me = g.players[playerId];
      if (!me || !me.alive) return { ok: false, error: "\uC0DD\uC874\uD55C \uCC38\uC5EC\uC790\uB9CC \uD589\uB3D9\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
      if (sub === "nightAction" && g.phase === "NIGHT") {
        const targetId = String(body.targetId ?? "");
        if (!g.players[targetId]?.alive) return { ok: false, error: "\uC720\uD6A8\uD558\uC9C0 \uC54A\uC740 \uB300\uC0C1\uC785\uB2C8\uB2E4.", status: 400 };
        if (me.role === "mafia") {
          g.nightActions.mafiaTarget = targetId;
        } else if (me.role === "doctor") {
          const aliveCount = Object.values(g.players).filter((p) => p.alive).length;
          if (aliveCount > 1 && room.mafiaExtras?.lastDoctorTarget === targetId) {
            return { ok: false, error: "\uC758\uC0AC\uB294 \uC5F0\uC18D\uC73C\uB85C \uAC19\uC740 \uB300\uC0C1\uC744 \uBCF4\uD638\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
          }
          g.nightActions.doctorTarget = targetId;
        } else if (me.role === "police") {
          g.nightActions.policeTarget = targetId;
        } else {
          return { ok: false, error: "\uC2DC\uBBFC\uC740 \uBC24 \uD589\uB3D9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.", status: 400 };
        }
        if (room.mafiaExtras) {
          room.mafiaExtras.submittedRoles[playerId] = true;
        }
        const aliveSpecial = Object.values(g.players).filter((p) => p.alive && p.role !== "citizen");
        if (room.mafiaExtras && aliveSpecial.every((p) => room.mafiaExtras.submittedRoles[p.id])) {
          resolveMafiaNight(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "skipToVote" && g.phase === "DAY" && room.hostId === playerId) {
        g.phase = "VOTE";
        g.phaseEndsAt = now + 2e4;
        g.votes = {};
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "vote" && g.phase === "VOTE") {
        const targetId = String(body.targetId ?? "skip");
        g.votes[playerId] = targetId;
        const alive = Object.values(g.players).filter((p) => p.alive);
        if (alive.every((p) => Boolean(g.votes[p.id]))) {
          resolveMafiaVote(room, g, now);
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    if (g.type === "catchmind") {
      if (sub === "voteSkip" && g.roundStatus === "DRAWING") {
        if (g.drawerId === playerId) {
          return { ok: false, error: "\uCD9C\uC81C\uC790\uB294 \uC544\uB798 \uC644\uB8CC/\uB118\uAE30\uAE30 \uBC84\uD2BC\uC744 \uC0AC\uC6A9\uD574\uC8FC\uC138\uC694.", status: 400 };
        }
        const votes = new Set(g.skipVotes ?? []);
        if (votes.has(playerId)) votes.delete(playerId);
        else votes.add(playerId);
        g.skipVotes = Array.from(votes);
        const activeGuessers = room.players.filter((p) => !p.isBot && p.id !== g.drawerId);
        if (activeGuessers.length > 0 && activeGuessers.every((p) => g.skipVotes.includes(p.id))) {
          g.roundStatus = "ROUND_END";
          g.revealedWord = g.secretWord ?? "";
          g.roundEndsAt = now + 3e3;
          pushMessage(room, {
            type: "system",
            senderId: "system",
            senderName: "\uCE90\uCE58\uB9C8\uC778\uB4DC",
            content: `\u23ED\uFE0F \uBAA8\uB4E0 \uCC38\uC5EC\uC790\uC758 \uB3D9\uC758\uB85C \uB77C\uC6B4\uB4DC\uB97C \uC2A4\uD0B5\uD569\uB2C8\uB2E4! \uC815\uB2F5\uC740 "${g.revealedWord}" \uC600\uC2B5\uB2C8\uB2E4.`
          });
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (g.drawerId !== playerId || g.roundStatus !== "DRAWING") {
        return { ok: false, error: "\uD604\uC7AC \uCD9C\uC81C\uC790\uB9CC \uADF8\uB9B4 \uC218 \uC788\uC2B5\uB2C8\uB2E4.", status: 403 };
      }
      if (sub === "drawerDone") {
        if ((g.correctGuessers?.length ?? 0) > 0 || g.drawerDone) {
          g.roundStatus = "ROUND_END";
          g.revealedWord = g.secretWord ?? "";
          g.roundEndsAt = now + 3e3;
          pushMessage(room, {
            type: "system",
            senderId: "system",
            senderName: "\uCE90\uCE58\uB9C8\uC778\uB4DC",
            content: `\u2705 \uCD9C\uC81C\uC790\uAC00 \uADF8\uB9AC\uAE30\uB97C \uB9C8\uCCD0 \uB2E4\uC74C \uB77C\uC6B4\uB4DC\uB85C \uB118\uC5B4\uAC11\uB2C8\uB2E4! \uC815\uB2F5\uC740 "${g.revealedWord}" \uC600\uC2B5\uB2C8\uB2E4.`
          });
        } else {
          g.drawerDone = true;
          pushMessage(room, {
            type: "system",
            senderId: "system",
            senderName: "\uCE90\uCE58\uB9C8\uC778\uB4DC",
            content: "\u{1F3A8} \uCD9C\uC81C\uC790\uAC00 \uADF8\uB9BC\uC744 \uC644\uC131\uD588\uC2B5\uB2C8\uB2E4! \uC815\uB2F5\uC744 \uC785\uB825\uD558\uAC70\uB098 \uD55C \uBC88 \uB354 \uB20C\uB7EC \uB118\uAE38 \uC218 \uC788\uC2B5\uB2C8\uB2E4."
          });
        }
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "addStroke") {
        const stroke = body.stroke;
        if (stroke && Array.isArray(stroke.points) && stroke.points.length > 0) {
          g.strokes.push({
            id: String(stroke.id ?? makeId("st")).slice(0, 32),
            color: String(stroke.color ?? "#ffffff").slice(0, 16),
            size: Math.max(2, Math.min(32, Number(stroke.size) || 6)),
            isEraser: Boolean(stroke.isEraser),
            points: stroke.points.slice(0, 400).map((pt) => ({
              x: Math.max(0, Math.min(1, Number(pt.x))),
              y: Math.max(0, Math.min(1, Number(pt.y)))
            }))
          });
          if (g.strokes.length > 220) g.strokes = g.strokes.slice(-220);
        }
        persistSnapshot();
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "clearCanvas") {
        g.strokes = [];
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
      if (sub === "undoStroke") {
        g.strokes.pop();
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
    if (g.type === "bomb") {
      if (sub === "answer" && g.phase === "ACTIVE") {
        if (g.holderId !== playerId) {
          return { ok: false, error: "\uD604\uC7AC \uD3ED\uD0C4\uC744 \uB4E4\uACE0 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.", status: 403 };
        }
        const answer = String(body.answer ?? "").trim().slice(0, 30);
        if (!room.bombExtras || !validateBombAnswer(room.bombExtras.expectedTarget, answer)) {
          return { ok: false, error: "\uC815\uB2F5\uC774 \uC544\uB2D9\uB2C8\uB2E4! \uB2E4\uC2DC \uC785\uB825\uD574\uBCF4\uC138\uC694.", status: 400 };
        }
        passBombToNext(room, g, player.nickname, answer, now);
        persistSnapshot(true);
        return { ok: true, room: sanitizeRoomForPlayer(room, playerId) };
      }
    }
  }
  return { ok: false, error: "\uC54C \uC218 \uC5C6\uB294 \uC694\uCCAD\uC785\uB2C8\uB2E4.", status: 400 };
}

// api/rooms.ts
function getQueryParam(query, key) {
  const val = query?.[key];
  if (Array.isArray(val)) return val[0];
  return val;
}
function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method === "GET") {
    const roomId = getQueryParam(req.query, "roomId");
    const playerId = getQueryParam(req.query, "playerId");
    if (roomId && playerId) {
      const result = pollRoomState(roomId, playerId);
      if (result.ok === false) {
        return res.status(result.status).json({ ok: false, error: result.error });
      }
      return res.status(200).json({ ok: true, room: result.room });
    }
    const rooms = listPublicRooms();
    return res.status(200).json({ ok: true, rooms });
  }
  if (req.method === "POST") {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ ok: false, error: "\uC798\uBABB\uB41C JSON \uC694\uCCAD\uC785\uB2C8\uB2E4." });
      }
    }
    if (!body || typeof body !== "object") {
      return res.status(400).json({ ok: false, error: "\uC694\uCCAD \uBCF8\uBB38\uC774 \uBE44\uC5B4 \uC788\uC2B5\uB2C8\uB2E4." });
    }
    const result = performRoomAction(body);
    if (result.ok === false) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error,
        needsPassword: result.needsPassword
      });
    }
    return res.status(200).json(result);
  }
  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ ok: false, error: "\uD5C8\uC6A9\uB418\uC9C0 \uC54A\uC740 HTTP \uBA54\uC11C\uB4DC\uC785\uB2C8\uB2E4." });
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var isProd = process.env.NODE_ENV === "production";
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.all("/api/rooms", (req, res) => {
    handler(req, res);
  });
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs2.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Diskord server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();

import type { GomokuStone } from '../../src/types/game';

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

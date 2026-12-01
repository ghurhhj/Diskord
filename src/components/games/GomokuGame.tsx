import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw, ShieldAlert, X } from 'lucide-react';
import { getRenjuForbiddenReason, type RenjuForbiddenReason } from '../../../api/_engine/gomokuLogic';
import type { GomokuState, Player } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
const STAR_POINTS = new Set(['3,3', '3,11', '7,7', '11,3', '11,11']);

function formatForbiddenMsg(reason: RenjuForbiddenReason): string {
  if (reason === '3-3') return '렌주 공식 금수: 흑돌 쌍삼(3·3) 위치에는 착수할 수 없습니다!';
  if (reason === '4-4') return '렌주 공식 금수: 흑돌 쌍사(4·4) 위치에는 착수할 수 없습니다!';
  return '렌주 공식 금수: 흑돌 장목(6목 이상) 위치에는 착수할 수 없습니다!';
}

interface GomokuBoardGridProps {
  board: GomokuState['board'];
  lastMove: GomokuState['lastMove'];
  winSet: Set<string>;
  forbiddenMap: Map<string, RenjuForbiddenReason>;
  isMyTurn: boolean;
  turn: GomokuState['turn'];
  onCellClick: (r: number, c: number) => void;
}

const GomokuBoardGrid = React.memo<GomokuBoardGridProps>(
  ({ board, lastMove, winSet, forbiddenMap, isMyTurn, turn, onCellClick }) => {
    const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);

    return (
      <div className="p-3 sm:p-4 rounded-2xl bg-[#c99b56] border-2 border-[#8c622b] shadow-xl select-none w-full max-w-[572px] mx-auto">
        <div className="flex items-center mb-1">
          <div className="w-5 mr-1 shrink-0" />
          <div className="grid grid-cols-15 w-full max-w-[520px] mx-auto">
            {COLS.map((col) => (
              <div
                key={col}
                className="text-center font-mono-tabular text-[10px] font-bold text-[#4a3110]"
              >
                {col}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-stretch">
          <div className="grid grid-rows-15 w-5 mr-1 shrink-0">
            {Array.from({ length: 15 }, (_, r) => (
              <div
                key={r}
                className="flex items-center justify-center font-mono-tabular text-[10px] font-bold text-[#4a3110]"
              >
                {15 - r}
              </div>
            ))}
          </div>

          <div className="aspect-square w-full max-w-[520px] mx-auto grid grid-cols-15 grid-rows-15 bg-[#dfb673] border border-[#6e4b1c]">
            {board.map((row, r) =>
              row.map((cell, c) => {
                const isLast = lastMove?.r === r && lastMove?.c === c;
                const isWinCell = winSet.has(`${r},${c}`);
                const isHovered = hoverCell?.r === r && hoverCell?.c === c;
                const forbiddenReason = cell === 0 ? forbiddenMap.get(`${r},${c}`) : undefined;
                const forbidden = Boolean(forbiddenReason);

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={!isMyTurn || cell !== 0}
                    onMouseEnter={() => setHoverCell({ r, c })}
                    onMouseLeave={() => setHoverCell(null)}
                    onClick={() => onCellClick(r, c)}
                    title={forbiddenReason ? formatForbiddenMsg(forbiddenReason) : undefined}
                    aria-label={`${COLS[c]}${15 - r}`}
                    className="aspect-square w-full h-full overflow-hidden relative cursor-pointer disabled:cursor-default focus:outline-none p-0 m-0"
                  >
                    <span
                      className="absolute bg-[#5c3e14]/75 pointer-events-none"
                      style={{
                        height: '1px',
                        left: c === 0 ? '50%' : 0,
                        right: c === 14 ? '50%' : 0,
                        top: '50%',
                      }}
                    />
                    <span
                      className="absolute bg-[#5c3e14]/75 pointer-events-none"
                      style={{
                        width: '1px',
                        top: r === 0 ? '50%' : 0,
                        bottom: r === 14 ? '50%' : 0,
                        left: '50%',
                      }}
                    />
                    {cell === 0 && STAR_POINTS.has(`${r},${c}`) && !forbidden && (
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-0 w-1.5 h-1.5 rounded-full bg-[#4a3110] pointer-events-none" />
                    )}
                    {forbidden && (
                      <span
                        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 font-bold leading-none select-none pointer-events-none transition-transform ${
                          isHovered ? 'text-[12px] scale-110 opacity-100' : 'text-[10px] opacity-80'
                        }`}
                      >
                        🚫
                      </span>
                    )}
                    {cell === 0 && isMyTurn && isHovered && !forbidden && (
                      <span
                        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[76%] h-[76%] rounded-full opacity-45 pointer-events-none ${
                          turn === 1 ? 'bg-zinc-950' : 'bg-zinc-50'
                        }`}
                      />
                    )}
                    {cell !== 0 && (
                      <span
                        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[76%] h-[76%] rounded-full shadow-md flex items-center justify-center pointer-events-none transition-transform ${
                          cell === 1
                            ? 'bg-gradient-to-br from-zinc-700 via-zinc-900 to-black border border-zinc-800'
                            : 'bg-gradient-to-br from-white via-zinc-100 to-zinc-300 border border-zinc-400'
                        } ${isWinCell ? 'ring-2 ring-amber-400 scale-105' : ''}`}
                      >
                        {isLast && (
                          <span
                            className={`w-2 h-2 rounded-full low-spec-no-glow ${
                              cell === 1
                                ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]'
                                : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]'
                            }`}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }
);
GomokuBoardGrid.displayName = 'GomokuBoardGrid';

interface GomokuGameProps {
  game: GomokuState;
  players: Player[];
  myId: string;
  isHost: boolean;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onRematch: (options?: Record<string, any>) => Promise<void>;
  onEndGame: () => Promise<void>;
}

export const GomokuGame: React.FC<GomokuGameProps> = ({
  game,
  players,
  myId,
  isHost,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const [now, setNow] = useState(Date.now());
  const [errorMsg, setErrorMsg] = useState('');
  const [bannerDismissedFor, setBannerDismissedFor] = useState<number | null>(null);
  const [rematchColor, setRematchColor] = useState<'random' | 'black' | 'white'>('random');
  const [confirmSurrender, setConfirmSurrender] = useState(false);
  const [submittingSurrender, setSubmittingSurrender] = useState(false);

  useEffect(() => {
    setBannerDismissedFor(null);
    setRematchColor('random');
    setConfirmSurrender(false);
  }, [game.startedAt, game.blackId, game.whiteId]);

  useEffect(() => {
    if (game.winnerId) {
      setConfirmSurrender(false);
    }
  }, [game.winnerId]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (game.lastMove) soundFX.playStone();
  }, [game.moveCount]);

  useEffect(() => {
    if (game.winnerId) soundFX.playWin();
  }, [game.winnerId]);

  const blackPlayer = players.find((p) => p.id === game.blackId);
  const whitePlayer = players.find((p) => p.id === game.whiteId);
  const myStone: 1 | 2 | null =
    myId === game.blackId ? 1 : myId === game.whiteId ? 2 : null;
  const isMyTurn = !game.winnerId && myStone === game.turn;
  const matchKey = game.startedAt ?? 0;
  const withinStartWindow = game.startedAt ? now - game.startedAt < 10_000 : game.moveCount <= 1;
  const showColorBanner =
    !game.winnerId &&
    bannerDismissedFor !== matchKey &&
    (game.moveCount <= 1 || withinStartWindow);

  const winSet = useMemo(
    () => new Set((game.winLine ?? []).map((pt) => `${pt.r},${pt.c}`)),
    [game.winLine]
  );

  const forbiddenMap = useMemo(() => {
    const map = new Map<string, RenjuForbiddenReason>();
    if (!game.renju33 || game.winnerId || game.turn !== 1) return map;
    for (let r = 0; r < game.board.length; r++) {
      for (let c = 0; c < game.board[r].length; c++) {
        if (game.board[r][c] === 0) {
          const reason = getRenjuForbiddenReason(game.board, r, c);
          if (reason) map.set(`${r},${c}`, reason);
        }
      }
    }
    return map;
  }, [game.board, game.renju33, game.winnerId, game.turn]);

  const handleCellClick = useCallback(async (r: number, c: number) => {
    if (!isMyTurn || game.board[r][c] !== 0) return;
    const reason = game.turn === 1 && game.renju33 ? forbiddenMap.get(`${r},${c}`) : undefined;
    if (reason) {
      setErrorMsg(formatForbiddenMsg(reason));
      setTimeout(() => setErrorMsg(''), 2200);
      return;
    }
    setErrorMsg('');
    try {
      await onAction('placeStone', { r, c });
    } catch (err: any) {
      setErrorMsg(err?.message || '착수할 수 없습니다.');
    }
  }, [isMyTurn, game.board, game.turn, game.renju33, forbiddenMap, onAction]);

  return (
    <div className="flex flex-col h-full bg-[#14151a] overflow-y-auto">
      {/* Top HUD */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#181920] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-4 min-w-0">
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
              !game.winnerId && game.turn === 1
                ? 'bg-amber-500/12 border-amber-400/40'
                : 'bg-[#121318] border-white/6'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-zinc-950 border border-zinc-600 shrink-0" />
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {blackPlayer?.nickname ?? '흑돌'}
              {myId === game.blackId ? ' (나)' : ''}
            </span>
            <span className="text-[11px] text-amber-300 font-medium">흑 · 선공</span>
          </div>

          <span className="text-xs font-bold text-zinc-500">VS</span>

          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
              !game.winnerId && game.turn === 2
                ? 'bg-amber-500/12 border-amber-400/40'
                : 'bg-[#121318] border-white/6'
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-zinc-100 border border-zinc-400 shrink-0" />
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {whitePlayer?.nickname ?? '백돌'}
              {myId === game.whiteId ? ' (나)' : ''}
            </span>
            <span className="text-[11px] text-zinc-400 font-medium">백 · 후공</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="오목 — 공식 렌주(Renju) 룰"
            rules={[
              '15×15 오목판에서 흑돌이 선공하며 번갈아 착수합니다.',
              '흑돌은 가로·세로·대각선으로 정확히 5목을 완성해야 승리합니다. (6목 이상 장목은 금수)',
              '흑돌에는 쌍삼(3·3), 쌍사(4·4), 장목(6목+) 금수가 적용되며 금수 위치는 🚫로 표시됩니다.',
              '백돌은 금수 제한 없이 5목 이상(장목 포함)을 완성하면 즉시 승리합니다.',
            ]}
          />
          {game.moveCount === 0 && isHost && (
            <button
              type="button"
              onClick={() => onAction('toggleRenju')}
              className={`h-8 px-2.5 rounded-lg text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                game.renju33
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
                  : 'bg-white/5 border-white/10 text-zinc-400'
              }`}
            >
              렌주 금수 {game.renju33 ? 'ON' : 'OFF'}
            </button>
          )}
          <span className="font-mono-tabular text-xs px-2.5 py-1 rounded-lg bg-[#111216] border border-white/8 text-zinc-200">
            {game.winnerId ? '종료' : '♾️ 시간 무제한'}
          </span>
          {!game.winnerId && myStone !== null && (
            confirmSurrender ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40">
                <span className="text-[11px] font-semibold text-rose-200 whitespace-nowrap">
                  정말 항복하시겠습니까?
                </span>
                <button
                  type="button"
                  disabled={submittingSurrender}
                  onClick={async () => {
                    if (submittingSurrender) return;
                    setSubmittingSurrender(true);
                    setErrorMsg('');
                    try {
                      await onAction('surrender');
                      setConfirmSurrender(false);
                    } catch (err: any) {
                      setErrorMsg(err?.message || '항복 처리에 실패했습니다.');
                    } finally {
                      setSubmittingSurrender(false);
                    }
                  }}
                  className="h-6 px-2 rounded bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
                >
                  확인
                </button>
                <button
                  type="button"
                  disabled={submittingSurrender}
                  onClick={() => setConfirmSurrender(false)}
                  className="h-6 px-2 rounded bg-white/10 hover:bg-white/15 text-zinc-200 text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSurrender(true)}
                className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-semibold text-rose-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                🏳️ 항복하기
              </button>
            )
          )}
          {isHost && (
            <button
              type="button"
              onClick={onEndGame}
              className="h-8 px-3 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              대기실로
            </button>
          )}
        </div>
      </div>

      {/* Arena */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 gap-3">
        {/* Color Assignment Banner */}
        {showColorBanner && (
          <div className="w-full max-w-[572px] px-4 py-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-100 text-xs font-semibold flex items-center justify-between gap-2 shadow-lg">
            <span>
              {(() => {
                const prefix =
                  game.assignmentMode === 'manual'
                    ? '🎯 진영 배정 완료!'
                    : '🎲 랜덤 진영 배정 완료!';
                if (myStone === 1) return `${prefix} 당신은 [⚫ 흑돌 (선공)] 입니다`;
                if (myStone === 2) return `${prefix} 당신은 [⚪ 백돌 (후공)] 입니다`;
                return `${prefix} ⚫ 흑돌(선공): ${blackPlayer?.nickname ?? '흑돌'} · ⚪ 백돌(후공): ${whitePlayer?.nickname ?? '백돌'}`;
              })()}
            </span>
            <button
              type="button"
              aria-label="배너 닫기"
              onClick={() => setBannerDismissedFor(matchKey)}
              className="p-1 rounded-md hover:bg-white/10 text-sky-200 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Status strip */}
        <div className="flex items-center gap-2 text-sm font-semibold w-full max-w-[572px] justify-center">
          {game.winnerId ? (
            <div className="w-full flex flex-col items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <span>🏆 {game.winReason}</span>
                <button
                  type="button"
                  onClick={() => onRematch(isHost ? { colorChoice: rematchColor } : undefined)}
                  className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  다시 하기
                </button>
              </div>
              {isHost && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 w-full pt-1 border-t border-amber-400/20">
                  {(
                    [
                      { id: 'random', label: '🎲 랜덤 배정' },
                      { id: 'black', label: '⚫ 내가 흑 (선공)' },
                      { id: 'white', label: '⚪ 내가 백 (후공)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRematchColor(opt.id)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        rematchColor === opt.id
                          ? 'bg-amber-400 text-zinc-950 border-amber-300 shadow-sm'
                          : 'bg-[#121318]/80 text-zinc-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="text-zinc-200 flex items-center gap-2">
              <span>
                {isMyTurn
                  ? `내 차례입니다 (${myStone === 1 ? '흑돌' : '백돌'})`
                  : myStone
                  ? '상대방의 수를 기다리는 중...'
                  : `${game.turn === 1 ? blackPlayer?.nickname : whitePlayer?.nickname}님 차례 (관전 중)`}
              </span>
              {game.renju33 && (
                <span className="text-xs text-zinc-400 font-normal">
                  · 렌주 공식 금수 (흑 3·3/4·4/장목 금지)
                </span>
              )}
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-center gap-1.5 text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 px-3 py-1.5 rounded-lg">
            <ShieldAlert className="w-3.5 h-3.5" />
            {errorMsg}
          </div>
        )}

        {/* 15x15 Wooden Board */}
        <GomokuBoardGrid
          board={game.board}
          lastMove={game.lastMove}
          winSet={winSet}
          forbiddenMap={forbiddenMap}
          isMyTurn={isMyTurn}
          turn={game.turn}
          onCellClick={handleCellClick}
        />
      </div>
    </div>
  );
};

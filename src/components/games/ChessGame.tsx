import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { getLegalChessMoves } from '../../../api/_engine/chessLogic';
import type { ChessColor, ChessPieceType, ChessState, Player } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

interface ChessPieceSvgProps {
  color: ChessColor;
  type: ChessPieceType;
  className?: string;
  style?: React.CSSProperties;
}

const ChessPieceSvg: React.FC<ChessPieceSvgProps> = ({
  color,
  type,
  className = '',
  style,
}) => {
  const fill = color === 'w' ? '#ffffff' : '#262421';
  const stroke = color === 'w' ? '#262421' : '#121110';
  const detailStroke = color === 'w' ? '#262421' : '#d4d4d4';

  return (
    <svg
      viewBox="0 0 45 45"
      style={style}
      className={`${className} select-none pointer-events-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)] low-spec-no-glow`}
      aria-hidden="true"
    >
      {type === 'p' && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      )}

      {type === 'r' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={detailStroke} strokeWidth="1.1" />
        </g>
      )}

      {type === 'n' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="1" fill={detailStroke} stroke="none" />
          <path d="M10.5 25.5c-.5 1-.7 1.7-.7 2.2" fill="none" stroke={detailStroke} strokeWidth="1.2" />
        </g>
      )}

      {type === 'b' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path
            d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.3"
          />
        </g>
      )}

      {type === 'q' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="6" cy="12" r="2.4" />
          <circle cx="14" cy="9" r="2.4" />
          <circle cx="22.5" cy="8" r="2.4" />
          <circle cx="31" cy="9" r="2.4" />
          <circle cx="39" cy="12" r="2.4" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={detailStroke} strokeWidth="1.15" />
        </g>
      )}

      {type === 'k' && (
        <g
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M22.5 11.63V6M20 8h5" stroke={stroke} strokeWidth="1.8" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path
            d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"
            fill="none"
            stroke={detailStroke}
            strokeWidth="1.15"
          />
        </g>
      )}
    </svg>
  );
};

interface ChessBoardGridProps {
  board: ChessState['board'];
  lastMove: ChessState['lastMove'];
  inCheck: ChessState['inCheck'];
  flipped: boolean;
  selected: [number, number] | null;
  selectedMoves: Array<{ to: [number, number] }>;
  onSquareClick: (r: number, c: number) => void;
}

const ChessBoardGrid = React.memo<ChessBoardGridProps>(
  ({ board, lastMove, inCheck, flipped, selected, selectedMoves, onSquareClick }) => {
    const rowOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const colOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

    return (
      <div className="w-full max-w-[520px] p-2.5 rounded-2xl bg-[#262421] border border-white/10 shadow-xl">
        <div
          className="aspect-square w-full max-w-[500px] mx-auto grid grid-cols-8 overflow-hidden rounded-lg ring-1 ring-black/40"
          style={{ gridTemplateRows: 'repeat(8, minmax(0, 1fr))' }}
        >
          {rowOrder.map((r) =>
            colOrder.map((c) => {
              const isLight = (r + c) % 2 === 0;
              const piece = board[r][c];
              const isSelected = selected?.[0] === r && selected?.[1] === c;
              const isLastMove =
                (lastMove?.from[0] === r && lastMove?.from[1] === c) ||
                (lastMove?.to[0] === r && lastMove?.to[1] === c);
              const legalTarget = selectedMoves.find(
                (m) => m.to[0] === r && m.to[1] === c
              );
              const isCheckedKing = piece?.type === 'k' && piece.color === inCheck;

              const baseBg = isLight ? 'bg-[#eeeed2]' : 'bg-[#769656]';
              const coordText = isLight ? 'text-[#769656]' : 'text-[#eeeed2]';

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => onSquareClick(r, c)}
                  aria-label={`${FILES[c]}${8 - r}`}
                  className={`relative w-full h-full overflow-hidden flex items-center justify-center select-none cursor-pointer focus:outline-none ${baseBg}`}
                >
                  {(isSelected || isLastMove) && !isCheckedKing && (
                    <span
                      className={`absolute inset-0 pointer-events-none ${
                        isSelected ? 'bg-[#f6f669]/80' : 'bg-[#f6f669]/55'
                      }`}
                    />
                  )}
                  {isCheckedKing && (
                    <span className="absolute inset-0 bg-rose-600/75 pointer-events-none" />
                  )}
                  {c === (flipped ? 7 : 0) && (
                    <span
                      className={`absolute top-0.5 left-1 font-mono-tabular text-[10px] font-bold leading-none z-20 pointer-events-none ${coordText}`}
                    >
                      {8 - r}
                    </span>
                  )}
                  {r === (flipped ? 0 : 7) && (
                    <span
                      className={`absolute bottom-0.5 right-1 font-mono-tabular text-[10px] font-bold leading-none z-20 pointer-events-none ${coordText}`}
                    >
                      {FILES[c]}
                    </span>
                  )}
                  {legalTarget && !piece && (
                    <span className="w-3.5 h-3.5 rounded-full bg-black/22 z-20 pointer-events-none" />
                  )}
                  {legalTarget && piece && (
                    <span className="absolute inset-1 rounded-full border-[4px] border-black/25 z-20 pointer-events-none" />
                  )}
                  {piece && (
                    <ChessPieceSvg
                      color={piece.color}
                      type={piece.type}
                      style={{
                        position: 'absolute',
                        inset: '12%',
                        width: '76%',
                        height: '76%',
                        pointerEvents: 'none',
                        zIndex: 10,
                      }}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }
);
ChessBoardGrid.displayName = 'ChessBoardGrid';

interface ChessGameProps {
  game: ChessState;
  players: Player[];
  myId: string;
  isHost: boolean;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onRematch: (options?: Record<string, any>) => Promise<void>;
  onEndGame: () => Promise<void>;
}

export const ChessGame: React.FC<ChessGameProps> = ({
  game,
  players,
  myId,
  isHost,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [promotionChoice, setPromotionChoice] = useState<{
    from: [number, number];
    to: [number, number];
  } | null>(null);
  const [submittingTakeback, setSubmittingTakeback] = useState(false);
  const [confirmSurrender, setConfirmSurrender] = useState(false);
  const [submittingSurrender, setSubmittingSurrender] = useState(false);
  const [actionError, setActionError] = useState('');
  const [bannerDismissedFor, setBannerDismissedFor] = useState<number | null>(null);
  const [bannerNow, setBannerNow] = useState(Date.now());
  const [rematchColor, setRematchColor] = useState<'random' | 'black' | 'white'>('random');

  useEffect(() => {
    setBannerDismissedFor(null);
    setBannerNow(Date.now());
    setRematchColor('random');
    setConfirmSurrender(false);
    setActionError('');
  }, [game.startedAt, game.whiteId, game.blackId]);

  useEffect(() => {
    if (game.winnerId) {
      setConfirmSurrender(false);
    }
  }, [game.winnerId]);

  useEffect(() => {
    if (!game.startedAt) return;
    const t = setInterval(() => setBannerNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [game.startedAt]);

  useEffect(() => {
    setSelected(null);
    if (game.history.length > 0) {
      const last = game.history[game.history.length - 1];
      soundFX.playChessMove(Boolean(last.captured));
    }
  }, [game.history.length]);

  useEffect(() => {
    if (game.winnerId) soundFX.playWin();
  }, [game.winnerId]);

  const whitePlayer = players.find((p) => p.id === game.whiteId);
  const blackPlayer = players.find((p) => p.id === game.blackId);

  const myColor: ChessColor | null =
    myId === game.whiteId ? 'w' : myId === game.blackId ? 'b' : null;
  const isMyTurn = !game.winnerId && myColor === game.turn;
  const flipped = myColor === 'b';
  const myHasMoved = Boolean(myColor && game.history.some((h) => h.color === myColor));

  const legalMoves = useMemo(() => {
    if (!isMyTurn) return [];
    return getLegalChessMoves(game.board, game.turn, game.castling, game.enPassant);
  }, [game.board, game.turn, game.castling, game.enPassant, isMyTurn]);

  const selectedMoves = useMemo(() => {
    if (!selected) return [];
    return legalMoves.filter(
      (m) => m.from[0] === selected[0] && m.from[1] === selected[1]
    );
  }, [legalMoves, selected]);

  const handleSquareClick = useCallback(async (r: number, c: number) => {
    if (!isMyTurn) return;

    const matchingMoves = selectedMoves.filter((m) => m.to[0] === r && m.to[1] === c);
    if (selected && matchingMoves.length > 0) {
      const hasPromotion = matchingMoves.some((m) => Boolean(m.promotion));
      if (hasPromotion) {
        setPromotionChoice({ from: selected, to: [r, c] });
        return;
      }
      setSelected(null);
      await onAction('move', { from: selected, to: [r, c] });
      return;
    }

    const piece = game.board[r][c];
    if (piece && piece.color === myColor) {
      if (selected && selected[0] === r && selected[1] === c) {
        setSelected(null);
      } else {
        setSelected([r, c]);
      }
    } else {
      setSelected(null);
    }
  }, [isMyTurn, selectedMoves, selected, game.board, myColor, onAction]);

  const handleRequestTakeback = async () => {
    if (submittingTakeback || game.winnerId || !myColor || !myHasMoved || game.takebackRequest) return;
    setSubmittingTakeback(true);
    setActionError('');
    try {
      await onAction('requestTakeback');
    } catch (err: any) {
      setActionError(err?.message || '무르기 요청을 처리하지 못했습니다.');
    } finally {
      setSubmittingTakeback(false);
    }
  };

  const handleRespondTakeback = async (accept: boolean) => {
    if (submittingTakeback) return;
    setSubmittingTakeback(true);
    setActionError('');
    try {
      await onAction('respondTakeback', { accept });
    } catch (err: any) {
      setActionError(err?.message || '무르기 응답을 처리하지 못했습니다.');
    } finally {
      setSubmittingTakeback(false);
    }
  };

  const handleConfirmSurrender = async () => {
    if (submittingSurrender || game.winnerId || !myColor) return;
    setSubmittingSurrender(true);
    setActionError('');
    try {
      await onAction('surrender');
      setConfirmSurrender(false);
    } catch (err: any) {
      setActionError(err?.message || '항복 처리에 실패했습니다.');
    } finally {
      setSubmittingSurrender(false);
    }
  };

  const pendingTakeback = !game.winnerId ? game.takebackRequest : null;
  const matchKey = game.startedAt ?? 0;
  const withinStartWindow = game.startedAt ? bannerNow - game.startedAt < 10_000 : game.history.length <= 1;
  const showColorBanner =
    !game.winnerId &&
    bannerDismissedFor !== matchKey &&
    (game.history.length <= 1 || withinStartWindow);

  return (
    <div className="flex flex-col h-full bg-[#14151a] overflow-y-auto">
      {/* Top HUD */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#181920] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
              !game.winnerId && game.turn === 'w'
                ? 'bg-amber-500/12 border-amber-400/40'
                : 'bg-[#121318] border-white/6'
            }`}
          >
            <ChessPieceSvg color="w" type="k" className="w-5 h-5" />
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {whitePlayer?.nickname ?? '백'}
              {myId === game.whiteId ? ' (나)' : ''}
            </span>
            <span className="text-[11px] text-amber-300 font-medium">백 · 선공</span>
          </div>
          <span className="text-xs font-bold text-zinc-500">VS</span>
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${
              !game.winnerId && game.turn === 'b'
                ? 'bg-amber-500/12 border-amber-400/40'
                : 'bg-[#121318] border-white/6'
            }`}
          >
            <ChessPieceSvg color="b" type="k" className="w-5 h-5" />
            <span className="text-xs font-semibold text-zinc-100 truncate">
              {blackPlayer?.nickname ?? '흑'}
              {myId === game.blackId ? ' (나)' : ''}
            </span>
            <span className="text-[11px] text-zinc-400 font-medium">흑 · 후공</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="정통 체스 — FIDE 국제 공식 룰"
            rules={[
              '8×8 체스판에서 백이 선공하며, 모든 기물은 FIDE 국제 표준 행마법으로 이동합니다.',
              '시간 제한 없이 여유롭게 수를 고민할 수 있으며, 착수 후 상대 동의 하에 무르기를 요청할 수 있습니다.',
              '캐슬링(킹사이드·퀸사이드)은 킹과 룩이 이동한 적 없고 경로가 비어 있으며, 킹이 체크 상태거나 체크 칸을 지나지 않을 때만 가능합니다.',
              '앙파상(En Passant)은 상대 폰이 두 칸 전진한 직후 턴에만 대각선 포획이 가능합니다.',
              '폰이 상대 진영 끝(1·8랭크)에 도달하면 퀸·룩·비숍·나이트 중 하나로 승격합니다.',
              '체크메이트 시 승리하며, 스테일메이트·동일 포지션 3회 반복·50수 무포획/무폰이동·기물 부족 시 무승부로 종료됩니다.',
            ]}
          />
          {game.inCheck && !game.winnerId && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-semibold">
              체크! ({game.inCheck === 'w' ? '백 킹' : '흑 킹'})
            </span>
          )}
          <span className="font-mono-tabular text-xs px-2.5 py-1 rounded-lg bg-[#111216] border border-white/8 text-zinc-200 whitespace-nowrap">
            {game.winnerId ? '종료' : '♾️ 시간 무제한'}
          </span>
          {!game.winnerId && myColor !== null && (
            confirmSurrender ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40">
                <span className="text-[11px] font-semibold text-rose-200 whitespace-nowrap">
                  정말 항복하시겠습니까?
                </span>
                <button
                  type="button"
                  disabled={submittingSurrender}
                  onClick={handleConfirmSurrender}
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

      {/* Main Arena */}
      <div className="flex-1 flex flex-col lg:flex-row items-center justify-center p-4 gap-6">
        <div className="flex flex-col items-center gap-3 w-full max-w-[520px]">
          {/* Color Assignment Banner */}
          {showColorBanner && (
            <div className="w-full max-w-[500px] px-4 py-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-100 text-xs font-semibold flex items-center justify-between gap-2 shadow-lg">
              <span>
                {(() => {
                  const prefix =
                    game.assignmentMode === 'manual'
                      ? '🎯 진영 배정 완료!'
                      : '🎲 랜덤 진영 배정 완료!';
                  if (myColor === 'w') return `${prefix} 당신은 [⚪ 백 (선공)] 입니다`;
                  if (myColor === 'b') return `${prefix} 당신은 [⚫ 흑 (후공)] 입니다`;
                  return `${prefix} ⚪ 백(선공): ${whitePlayer?.nickname ?? '백'} · ⚫ 흑(후공): ${blackPlayer?.nickname ?? '흑'}`;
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

          {/* Status / Winner Banner */}
          {game.winnerId ? (
            <div className="w-full max-w-[500px] flex flex-col items-center gap-2.5 px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-sm font-semibold">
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
                      { id: 'black', label: '⚫ 내가 흑 (후공)' },
                      { id: 'white', label: '⚪ 내가 백 (선공)' },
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
            <div className="text-sm font-semibold text-zinc-200">
              {isMyTurn
                ? `내 차례 (${myColor === 'w' ? '백' : '흑'}) — 기물을 선택하세요`
                : myColor
                ? '상대방의 수를 기다리는 중...'
                : `${game.turn === 'w' ? whitePlayer?.nickname : blackPlayer?.nickname}님 차례 (관전 중)`}
            </div>
          )}

          {/* Takeback Request Banner */}
          {pendingTakeback && (
            <div className="w-full max-w-[500px] px-4 py-2.5 rounded-xl bg-amber-500/12 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              {pendingTakeback.requesterId === myId ? (
                <span className="text-amber-200 font-medium">
                  ⏳ 상대방의 무르기 수락을 기다리는 중입니다...
                </span>
              ) : myColor ? (
                <>
                  <span className="text-amber-100 font-semibold">
                    ↩️ {pendingTakeback.requesterName}님이 무르기를 요청했습니다.
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={submittingTakeback}
                      onClick={() => handleRespondTakeback(true)}
                      className="h-8 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                    >
                      ✅ 수락
                    </button>
                    <button
                      type="button"
                      disabled={submittingTakeback}
                      onClick={() => handleRespondTakeback(false)}
                      className="h-8 px-3 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 disabled:opacity-50 text-rose-200 font-semibold text-xs cursor-pointer whitespace-nowrap"
                    >
                      ❌ 거절
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-amber-200">
                  ↩️ {pendingTakeback.requesterName}님이 무르기를 요청했습니다.
                </span>
              )}
            </div>
          )}

          {actionError && (
            <div className="w-full max-w-[500px] px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs text-center">
              {actionError}
            </div>
          )}

          {/* Classic Chess.com Style 8x8 Board with Strict 1:1 Equal Squares */}
          <ChessBoardGrid
            board={game.board}
            lastMove={game.lastMove}
            inCheck={game.inCheck}
            flipped={flipped}
            selected={selected}
            selectedMoves={selectedMoves}
            onSquareClick={handleSquareClick}
          />

          {/* Takeback Request Button Below Board */}
          {!game.winnerId && myColor && (
            <div className="w-full max-w-[500px] flex items-center justify-between gap-3 pt-0.5">
              <span className="text-xs text-zinc-400">
                {myHasMoved
                  ? '실수했다면 상대에게 무르기를 요청할 수 있습니다.'
                  : '본인의 수를 둔 후 무르기를 요청할 수 있습니다.'}
              </span>
              <button
                type="button"
                disabled={!myHasMoved || Boolean(pendingTakeback) || submittingTakeback}
                onClick={handleRequestTakeback}
                className="h-9 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 disabled:opacity-40 border border-white/10 text-xs font-semibold text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                ↩️ 무르기 요청
              </button>
            </div>
          )}
        </div>

        {/* Side Info: Captured Pieces & Move Notation */}
        <div className="w-full max-w-xs lg:w-60 rounded-2xl bg-[#1a1c23] border border-white/8 p-4 space-y-4">
          <div>
            <div className="text-xs font-semibold text-zinc-400 mb-1.5">잡은 기물</div>
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center flex-wrap gap-1 min-h-[28px] px-2 py-1 rounded-lg bg-[#121318]">
                <span className="text-[11px] text-zinc-500 mr-1">백:</span>
                {game.capturedByWhite.length === 0 ? (
                  <span className="text-xs text-zinc-600">-</span>
                ) : (
                  game.capturedByWhite.map((t, i) => (
                    <ChessPieceSvg key={i} color="b" type={t} className="w-4 h-4" />
                  ))
                )}
              </div>
              <div className="flex items-center flex-wrap gap-1 min-h-[28px] px-2 py-1 rounded-lg bg-[#121318]">
                <span className="text-[11px] text-zinc-500 mr-1">흑:</span>
                {game.capturedByBlack.length === 0 ? (
                  <span className="text-xs text-zinc-600">-</span>
                ) : (
                  game.capturedByBlack.map((t, i) => (
                    <ChessPieceSvg key={i} color="w" type={t} className="w-4 h-4" />
                  ))
                )}
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-zinc-400 mb-1.5">기보 ({game.history.length}수)</div>
            <div className="h-44 overflow-y-auto rounded-xl bg-[#121318] border border-white/6 p-2 space-y-1 font-mono-tabular text-xs">
              {game.history.length === 0 ? (
                <div className="text-zinc-500 text-center py-6">대국 시작 대기 중</div>
              ) : (
                Array.from({ length: Math.ceil(game.history.length / 2) }, (_, idx) => {
                  const wMove = game.history[idx * 2];
                  const bMove = game.history[idx * 2 + 1];
                  return (
                    <div key={idx} className="grid grid-cols-[28px_1fr_1fr] gap-1 text-zinc-300">
                      <span className="text-zinc-500">{idx + 1}.</span>
                      <span>{wMove?.notation}</span>
                      <span className="text-zinc-400">{bMove?.notation ?? ''}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Pawn Promotion Modal */}
      {promotionChoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="rounded-2xl bg-[#2b2d31] border border-white/10 p-5 shadow-2xl text-center">
            <h3 className="text-sm font-bold text-zinc-100 mb-3">폰 승격 기물 선택</h3>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as ChessPieceType[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={async () => {
                    const choice = promotionChoice;
                    setPromotionChoice(null);
                    setSelected(null);
                    await onAction('move', {
                      from: choice.from,
                      to: choice.to,
                      promotion: promo,
                    });
                  }}
                  className="w-14 h-14 rounded-xl bg-[#769656]/25 border border-white/10 hover:border-amber-400 flex items-center justify-center cursor-pointer"
                >
                  <ChessPieceSvg color={myColor ?? 'w'} type={promo} className="w-10 h-10" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

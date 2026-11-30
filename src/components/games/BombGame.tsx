import React, { useEffect, useRef, useState } from 'react';
import { Bomb, Flame, RotateCcw, Send } from 'lucide-react';
import type { BombState, Player } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

interface BombGameProps {
  game: BombState;
  players: Player[];
  myId: string;
  isHost: boolean;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

export const BombGame: React.FC<BombGameProps> = ({
  game,
  players,
  myId,
  isHost,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const [answer, setAnswer] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isHolder = game.phase === 'ACTIVE' && game.holderId === myId;
  const urgency = game.fuseUrgency ?? 'normal';

  useEffect(() => {
    if (game.phase !== 'ACTIVE') return;
    const intervalMs = urgency === 'critical' ? 240 : urgency === 'fast' ? 520 : 900;
    const t = setInterval(() => {
      soundFX.playTick();
    }, intervalMs);
    return () => clearInterval(t);
  }, [game.phase, urgency]);

  useEffect(() => {
    if (isHolder) {
      inputRef.current?.focus();
    }
  }, [isHolder, game.round]);

  useEffect(() => {
    if (game.phase === 'EXPLODED') soundFX.playBoom();
    else if (game.phase === 'GAME_END') soundFX.playWin();
  }, [game.phase]);

  useEffect(() => {
    if (game.lastPassText) soundFX.playPop();
  }, [game.round]);

  const holderPlayer = players.find((p) => p.id === game.holderId);
  const winnerPlayer = players.find((p) => p.id === game.winnerId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHolder || !answer.trim()) return;
    setErrorMsg('');
    try {
      await onAction('answer', { answer: answer.trim() });
      setAnswer('');
    } catch (err: any) {
      setErrorMsg(err?.message || '정답이 아닙니다!');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#14151a] overflow-y-auto">
      {/* Top HUD */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#181920] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300">
            💣 턴 #{game.round}
          </span>
          <span className="text-xs text-zinc-300">
            생존자 <strong className="font-mono-tabular text-zinc-100">{game.aliveIds.length}</strong>명
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="폭탄 돌리기 — 핫포테이토 표준 룰"
            rules={[
              '매 라운드 시작 시 15~35초 사이의 비밀 도화선 타이머가 무작위로 설정됩니다. (정확한 남은 시간은 비공개)',
              '폭탄을 쥔 플레이어가 제시된 문제(초성·끝말·암산)의 정답을 맞히면 다음 생존자에게 폭탄을 넘깁니다.',
              '폭탄이 넘어가도 도화선은 초기화되지 않고 계속 타들어갑니다.',
              '비밀 타이머가 0초가 되는 순간 폭탄을 쥐고 있던 플레이어가 탈락하며, 최후의 1인이 우승합니다.',
            ]}
          />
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
      <div className="flex-1 flex flex-col items-center justify-center p-5 gap-6 max-w-3xl w-full mx-auto">
        {/* Player Circle */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {players.map((p) => {
            const alive = game.aliveIds.includes(p.id);
            const holding = game.phase === 'ACTIVE' && game.holderId === p.id;
            return (
              <div
                key={p.id}
                className={`relative px-3.5 py-2.5 rounded-2xl border flex items-center gap-2.5 transition-all ${
                  !alive
                    ? 'bg-[#111216] border-white/5 opacity-40'
                    : holding
                    ? 'bg-rose-500/20 border-rose-400 scale-105 shadow-lg'
                    : 'bg-[#1a1c24] border-white/8'
                }`}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0"
                  style={{ backgroundColor: p.avatarColor }}
                >
                  {alive ? p.avatarEmoji : '💥'}
                </div>
                <div>
                  <div className="text-xs font-semibold text-zinc-100">{p.nickname}</div>
                  <div className="text-[11px] text-zinc-400">
                    {!alive ? '탈락' : holding ? '폭탄 보유 중!' : '생존'}
                  </div>
                </div>
                {holding && (
                  <Bomb className="w-5 h-5 text-rose-400 animate-bomb-pulse ml-1" />
                )}
              </div>
            );
          })}
        </div>

        {/* Center Bomb Prompt Card */}
        {game.phase === 'ACTIVE' && (
          <div
            className={`w-full max-w-lg rounded-3xl border p-6 text-center space-y-4 shadow-2xl ${
              isHolder
                ? 'bg-[#201619] border-rose-500/50'
                : 'bg-[#1a1c23] border-white/10'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-rose-300 flex-wrap">
              <Flame
                className={`w-4 h-4 ${
                  urgency === 'critical'
                    ? 'text-rose-400 animate-ping'
                    : urgency === 'fast'
                    ? 'text-amber-400 animate-bomb-pulse'
                    : 'text-rose-300 animate-pulse'
                }`}
              />
              <span>
                현재 폭탄 주인: <strong>{holderPlayer?.nickname}</strong>
              </span>
              <span
                className={`font-mono-tabular text-xs px-2.5 py-0.5 rounded ml-1 border ${
                  urgency === 'critical'
                    ? 'bg-rose-500/25 border-rose-400/50 text-rose-200 animate-pulse'
                    : urgency === 'fast'
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-white/8 border-white/15 text-zinc-200'
                }`}
              >
                ??.?s · {urgency === 'critical' ? '폭발 직전!' : urgency === 'fast' ? '도화선 가속' : '비밀 타이머'}
              </span>
            </div>

            <div className="py-2">
              <div className="text-3xl sm:text-4xl font-extrabold text-zinc-100 tracking-tight">
                {game.promptDisplay}
              </div>
              <p className="text-xs text-zinc-400 mt-2">{game.promptSubtext}</p>
            </div>

            {game.lastPassText && (
              <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl py-1.5 px-3">
                ✓ {game.lastPassText}
              </div>
            )}

            {isHolder ? (
              <form onSubmit={handleSubmit} className="space-y-2 pt-1">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={answer}
                    onChange={(e) => {
                      setAnswer(e.target.value);
                      setErrorMsg('');
                    }}
                    placeholder="정답 입력 후 Enter!"
                    className="flex-1 h-12 px-4 rounded-xl bg-[#111216] border border-rose-400/50 text-base text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-400"
                  />
                  <button
                    type="submit"
                    className="h-12 px-5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" /> 패스!
                  </button>
                </div>
                {errorMsg && <p className="text-xs text-rose-300">{errorMsg}</p>}
              </form>
            ) : (
              <div className="text-xs text-zinc-400 py-2">
                {holderPlayer?.nickname}님이 폭탄을 넘기려 하고 있습니다...
              </div>
            )}
          </div>
        )}

        {game.phase === 'EXPLODED' && (
          <div className="w-full max-w-md rounded-2xl bg-rose-500/15 border border-rose-500/40 p-6 text-center space-y-2">
            <div className="text-4xl">💥</div>
            <h3 className="text-lg font-bold text-rose-200">{game.explosionAlert}</h3>
            <p className="text-xs text-zinc-300">잠시 후 다음 라운드가 시작됩니다...</p>
          </div>
        )}

        {game.phase === 'GAME_END' && (
          <div className="w-full max-w-md rounded-2xl bg-[#1a1c23] border border-amber-400/40 p-6 text-center space-y-4">
            <div className="text-4xl">👑</div>
            <h3 className="text-xl font-bold text-amber-300">
              {winnerPlayer?.nickname ?? '우승자'}님 최후의 생존!
            </h3>
            <p className="text-sm text-zinc-300">
              모든 폭탄을 피하고 챔피언 자리를 차지했습니다.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onRematch}
                className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> 다시 하기
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onEndGame}
                  className="h-10 px-4 rounded-xl bg-white/8 hover:bg-white/14 text-sm text-zinc-200 cursor-pointer"
                >
                  대기실로
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

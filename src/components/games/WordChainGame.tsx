import React, { useEffect, useRef, useState } from 'react';
import { Flame, RotateCcw, Send, Shield, Sparkles, Timer, Trophy, Zap } from 'lucide-react';
import type { Player, WordChainState } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

interface WordChainGameProps {
  game: WordChainState;
  players: Player[];
  myId: string;
  isHost: boolean;
  serverNow?: number;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

export const WordChainGame: React.FC<WordChainGameProps> = ({
  game,
  players,
  myId,
  isHost,
  serverNow,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const [word, setWord] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);
  const ribbonRef = useRef<HTMLDivElement>(null);
  const clockOffsetRef = useRef<number>(serverNow ? Date.now() - serverNow : 0);

  useEffect(() => {
    if (typeof serverNow === 'number' && serverNow > 0) {
      clockOffsetRef.current = Date.now() - serverNow;
    }
  }, [serverNow]);

  const isMyTurn = game.phase === 'ACTIVE' && game.currentTurnId === myId;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 80);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (isMyTurn) {
      inputRef.current?.focus();
    }
  }, [isMyTurn, game.currentWord, game.round]);

  useEffect(() => {
    if (game.phase === 'ROUND_END') soundFX.playBoom();
    else if (game.phase === 'GAME_END') soundFX.playWin();
  }, [game.phase]);

  useEffect(() => {
    if (game.streak > 0) soundFX.playPop();
    if (ribbonRef.current) {
      ribbonRef.current.scrollLeft = ribbonRef.current.scrollWidth;
    }
  }, [game.history.length]);

  const turnLimitMs =
    game.turnDurationMs ?? Math.round(Math.max(3.5, 12.0 - game.streak * 0.6) * 1000);
  const turnLimitSec = (turnLimitMs / 1000).toFixed(1);
  const totalDuration = Math.max(1000, game.turnEndsAt - game.turnStartedAt);
  const adjustedNow = now - clockOffsetRef.current;
  const msLeft = Math.max(0, game.turnEndsAt - adjustedNow);
  const secLeft = (msLeft / 1000).toFixed(1);
  const pctLeft = Math.max(0, Math.min(100, (msLeft / totalDuration) * 100));
  const isDanger = msLeft < Math.min(3500, totalDuration * 0.6);

  const currentPlayer = players.find((p) => p.id === game.currentTurnId);
  const winnerPlayer = players.find((p) => p.id === game.winnerId);

  const leadPart = game.currentWord.slice(0, -1);
  const lastChar = game.currentWord.slice(-1);
  const dueumAlts = game.requiredChars.filter((ch) => ch !== lastChar);
  const hasDueum = dueumAlts.length > 0;
  const requiredDisplay = hasDueum ? `${lastChar} (${dueumAlts.join(', ')})` : lastChar;

  const rankedPlayers = [...players].sort(
    (a, b) => (game.scores?.[b.id] ?? 0) - (game.scores?.[a.id] ?? 0)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMyTurn || !word.trim() || submitting) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      await onAction('submitWord', { word: word.trim() });
      setWord('');
    } catch (err: any) {
      setErrorMsg(err?.message || '단어를 확인해주세요.');
    } finally {
      setSubmitting(false);
    }
  };

  const comboLabel =
    game.streak >= 10
      ? `${game.streak}연속`
      : game.streak >= 5
      ? `${game.streak}연속`
      : null;

  return (
    <div className="flex flex-col h-full bg-[#14151a] overflow-y-auto">
      {/* Top HUD */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#181920] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold text-zinc-100">
            🔤 끝말잇기 · 라운드{' '}
            <span className="font-mono-tabular text-amber-300">
              {game.round}/{game.maxRounds}
            </span>
          </span>
          {comboLabel && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono-tabular text-xs font-bold flex items-center gap-1">
              {game.streak >= 10 ? <Zap className="w-3.5 h-3.5" /> : <Flame className="w-3.5 h-3.5" />}
              {comboLabel}
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-md border font-mono-tabular text-[11px] font-bold flex items-center gap-1 ${
              turnLimitMs <= 5_000
                ? 'bg-rose-500/20 border-rose-400/45 text-rose-200 animate-pulse'
                : turnLimitMs < 10_000
                ? 'bg-amber-500/18 border-amber-400/40 text-amber-200'
                : 'bg-sky-500/12 border-sky-400/30 text-sky-200'
            }`}
          >
            ⚡ 제한시간 {turnLimitSec}s
          </span>
          {isHost && game.phase !== 'GAME_END' ? (
            <button
              type="button"
              onClick={() => onAction('toggleMannerMode')}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                game.mannerMode
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Shield className="w-3 h-3" />
              매너 모드 {game.mannerMode ? 'ON' : 'OFF'}
            </button>
          ) : (
            <span
              className={`text-[11px] font-semibold flex items-center gap-1 ${
                game.mannerMode ? 'text-emerald-300' : 'text-zinc-400'
              }`}
            >
              <Shield className="w-3 h-3" />
              매너 모드 {game.mannerMode ? 'ON' : 'OFF'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="한국어 끝말잇기 — 끄투(KKuTu) 공식 룰"
            rules={[
              '제시어 라운드제: 매 라운드 랜덤 2~3글자 제시어로 시작하며, 총 3라운드 또는 5라운드 합산 점수로 승부를 가립니다.',
              '장문 보너스 점수: 2글자 +10점, 3글자 +25점, 4글자 +50점, 5글자 +90점, 6글자 이상 +150점 + 🔥 장문 콤보가 부여됩니다.',
              '국립국어원 표준 두음법칙(녀→여, 리→이, 로→노 등)이 자동 허용되며 중복 단어는 사용할 수 없습니다.',
              '🛡️ 매너 모드(한방 방지): ON일 때 녘·늄·듐·릇 등 한방 끝글자 단어 입력 시 턴을 잃지 않고 경고 메시지로 차단합니다.',
              '연속 콤보가 쌓일수록 12.0초에서 단어당 0.6초씩, 최소 3.5초까지 제한 시간이 점진적으로 짧아집니다.',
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

      {/* Live Word Chain History Ribbon */}
      <div className="px-4 py-2.5 border-b border-white/6 bg-[#111217] shrink-0">
        <div
          ref={ribbonRef}
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          <span className="text-[11px] font-semibold text-zinc-500 shrink-0">단어 기록:</span>
          {game.history.length === 0 ? (
            <span className="text-xs text-zinc-500">제시어를 이어 첫 점수를 획득하세요!</span>
          ) : (
            game.history.map((item, idx) => (
              <div
                key={`${item.word}_${idx}`}
                className={`flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-lg border text-xs ${
                  item.isLongCombo
                    ? 'bg-amber-500/15 border-amber-400/40'
                    : 'bg-[#1c1e27] border-white/8'
                }`}
              >
                <span className="font-semibold text-zinc-100">{item.word}</span>
                <span className="text-[11px] text-zinc-400">· {item.playerName}</span>
                <span className="font-mono-tabular text-[11px] font-bold text-emerald-300">
                  +{item.points ?? 10}
                </span>
                {item.usedDueum && (
                  <span className="text-[10px] font-semibold text-sky-300">(두음)</span>
                )}
                {item.isLongCombo && (
                  <span className="text-[10px] font-bold text-amber-300">🔥장문</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Main Arena */}
      <div className="flex-1 flex flex-col items-center justify-center p-5 gap-5 max-w-3xl w-full mx-auto">
        {/* Player Score & Turn Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {players.map((p) => {
            const alive = game.aliveIds.includes(p.id);
            const active = game.phase === 'ACTIVE' && game.currentTurnId === p.id;
            const pScore = game.scores?.[p.id] ?? 0;
            return (
              <div
                key={p.id}
                className={`px-3 py-2 rounded-2xl border flex items-center gap-2.5 transition-all ${
                  !alive
                    ? 'bg-[#111216] border-white/5 opacity-45'
                    : active
                    ? 'bg-amber-500/18 border-amber-400 scale-105 shadow-lg'
                    : 'bg-[#1a1c24] border-white/8'
                }`}
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0"
                  style={{ backgroundColor: p.avatarColor }}
                >
                  {alive ? p.avatarEmoji : '💥'}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-zinc-100 truncate">
                      {p.nickname}
                    </span>
                    <span className="font-mono-tabular text-[11px] font-bold text-amber-300">
                      {pScore}점
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    {!alive ? '탈락' : active ? '입력 차례' : '대기'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Word & Fuse Timer Card */}
        <div className="w-full max-w-lg rounded-3xl bg-[#1a1c24] border border-white/10 p-6 shadow-2xl text-center space-y-5">
          {game.phase === 'ROUND_END' ? (
            <div className="py-5 space-y-3">
              <div className="text-4xl">💥</div>
              {game.timeoutExample ? (
                <>
                  <div className="text-base font-bold text-rose-300">
                    💥 시간 초과! ({game.timeoutExample.victimName}님 타임아웃)
                  </div>
                  <div className="px-4 py-3 rounded-2xl bg-amber-500/14 border border-amber-400/40 text-amber-100 text-sm font-bold shadow-inner">
                    💡 &apos;{game.timeoutExample.char}&apos;(으)로 시작하는 예시 단어:{' '}
                    <span className="text-amber-300">[{game.timeoutExample.word}]</span>
                  </div>
                </>
              ) : (
                <div className="text-lg font-bold text-rose-300">{game.alertText}</div>
              )}
              <div className="text-xs text-zinc-400">
                {game.round >= game.maxRounds
                  ? '잠시 후 최종 우승자가 발표됩니다...'
                  : `잠시 후 라운드 ${game.round + 1}/${game.maxRounds}이(가) 새 제시어로 시작됩니다...`}
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400 font-medium">
                  {isMyTurn ? (
                    <span className="text-amber-300 font-bold">🔥 지금 내 차례입니다!</span>
                  ) : (
                    <span>
                      현재 차례: <strong className="text-zinc-100">{currentPlayer?.nickname}</strong>
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                      turnLimitMs <= 5_000
                        ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                        : turnLimitMs < 10_000
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                        : 'bg-white/5 border-white/10 text-zinc-300'
                    }`}
                  >
                    ⚡ {turnLimitSec}s
                  </span>
                  <span
                    className={`font-mono-tabular font-bold flex items-center gap-1 ${
                      isDanger ? 'text-rose-400 animate-pulse' : 'text-amber-300'
                    }`}
                  >
                    <Timer className="w-3.5 h-3.5" /> {secLeft}s
                  </span>
                </div>
              </div>

              {/* Ticking Bomb Fuse Progress Bar */}
              <div className="w-full h-3 rounded-full bg-[#101116] border border-white/8 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    isDanger ? 'bg-rose-500' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${pctLeft}%` }}
                />
              </div>

              {/* Current Word Display */}
              <div className="py-4 px-5 rounded-2xl bg-[#121319] border border-white/8 space-y-2">
                <div className="text-xs text-zinc-400 font-mono-tabular">
                  라운드 {game.round}/{game.maxRounds} · 현재 제시 단어 (연속 {game.streak}회)
                </div>
                <div className="text-4xl sm:text-5xl font-extrabold tracking-tight text-zinc-100">
                  <span>{leadPart}</span>
                  <span className="text-amber-400 underline decoration-amber-400/50 underline-offset-8">
                    {lastChar}
                  </span>
                </div>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-zinc-400">이어야 할 첫 글자:</span>
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/18 border border-emerald-400/35 text-emerald-300 font-bold">
                    {requiredDisplay}
                  </span>
                  {hasDueum && (
                    <span className="text-[11px] text-sky-300 font-medium">두음법칙 허용</span>
                  )}
                </div>
              </div>

              {game.alertText && (
                <div className="text-xs font-semibold text-amber-300 flex items-center justify-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> {game.alertText}
                </div>
              )}

              {/* Input Form */}
              <form onSubmit={handleSubmit} className="space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    disabled={!isMyTurn || submitting}
                    value={word}
                    onChange={(e) => {
                      setWord(e.target.value);
                      if (errorMsg) setErrorMsg('');
                    }}
                    maxLength={14}
                    placeholder={
                      isMyTurn
                        ? `"${requiredDisplay}"(으)로 시작하는 2글자 이상 단어 (길수록 고득점!)`
                        : `${currentPlayer?.nickname ?? '상대'}님이 단어를 입력 중입니다...`
                    }
                    className="flex-1 h-12 px-4 rounded-xl bg-[#111216] border border-white/12 text-base font-medium text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400 disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={!isMyTurn || !word.trim() || submitting}
                    className="h-12 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="w-4 h-4" /> 입력
                  </button>
                </div>
                {errorMsg && (
                  <div className="text-xs font-semibold text-rose-400 text-left px-1">
                    {errorMsg}
                  </div>
                )}
              </form>
            </>
          )}
        </div>
      </div>

      {/* Game End Overlay */}
      {game.phase === 'GAME_END' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#1a1c23] border border-white/12 p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center mx-auto text-amber-300">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-zinc-100">
                {winnerPlayer ? `${winnerPlayer.nickname}님 최종 우승!` : '게임 종료'}
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                {game.maxRounds}라운드 합산 · 총 {game.history.length}단어 연결
              </p>
            </div>

            <div className="space-y-1.5 text-left">
              {rankedPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                    idx === 0
                      ? 'bg-amber-500/12 border-amber-400/35'
                      : 'bg-[#121318] border-white/6'
                  }`}
                >
                  <span className="font-semibold text-zinc-100 flex items-center gap-2">
                    <span className="font-mono-tabular text-zinc-400 w-4">{idx + 1}.</span>
                    <span>{p.avatarEmoji}</span>
                    <span>{p.nickname}</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-300">
                    {game.scores?.[p.id] ?? 0}점
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={onRematch}
                className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> 다시 하기
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onEndGame}
                  className="h-10 px-4 rounded-xl bg-white/8 hover:bg-white/14 text-sm text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  대기실로
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Timer,
  Trophy,
  Vote,
} from 'lucide-react';
import type { LiarPhase, LiarState, Player } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

interface LiarGameProps {
  game: LiarState;
  players: Player[];
  myId: string;
  isHost: boolean;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

const PHASE_STEPS: Array<{ key: LiarPhase; label: string }> = [
  { key: 'ROLE_REVEAL', label: '역할 확인' },
  { key: 'EXPLAIN', label: '한 줄 설명' },
  { key: 'DEBATE', label: '자유 토론' },
  { key: 'VOTE', label: '용의자 투표' },
  { key: 'VOTE_RESULT', label: '개표 결과' },
  { key: 'LIAR_GUESS', label: '라이어 역전' },
];

export const LiarGame: React.FC<LiarGameProps> = ({
  game,
  players,
  myId,
  isHost,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const [now, setNow] = useState(Date.now());
  const [hideSecret, setHideSecret] = useState(false);
  const [hintInput, setHintInput] = useState('');
  const [guessInput, setGuessInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (game.phase === 'VOTE' || game.phase === 'VOTE_RESULT' || game.phase === 'LIAR_GUESS') {
      soundFX.playAlert();
    }
    if (game.phase === 'ROUND_END' || game.phase === 'ENDED') {
      soundFX.playWin();
    }
  }, [game.phase, game.currentRound]);

  const secLeft = Math.max(0, Math.ceil((game.phaseEndsAt - now) / 1000));
  const isParticipant = game.speakerOrder.includes(myId);
  const isLiar = Boolean(game.isLiar);
  const currentSpeakerId = game.speakerOrder[game.currentSpeakerIdx];
  const isMyExplainTurn = game.phase === 'EXPLAIN' && currentSpeakerId === myId;
  const currentSpeaker = players.find((p) => p.id === currentSpeakerId);
  const liarPlayer = players.find((p) => p.id === game.liarId);
  const accusedPlayer = players.find((p) => p.id === game.accusedId);

  const totalPlayers = game.speakerOrder.length;
  const votedCount = Object.keys(game.votes).length;
  const currentRound = game.currentRound ?? 1;
  const totalRounds = game.totalRounds ?? 1;

  const rankedLeaderboard = [...game.speakerOrder]
    .map((pid) => {
      const p = players.find((pl) => pl.id === pid);
      return {
        id: pid,
        nickname: p?.nickname ?? '참여자',
        avatarColor: p?.avatarColor ?? '#6366f1',
        avatarEmoji: p?.avatarEmoji ?? '👤',
        score: game.scores?.[pid] ?? 0,
        delta: game.roundPointsDelta?.[pid] ?? 0,
      };
    })
    .sort((a, b) => b.score - a.score);

  const handleSubmitExplanation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMyExplainTurn || !hintInput.trim()) return;
    setErrorMsg('');
    try {
      await onAction('submitExplanation', { text: hintInput.trim() });
      setHintInput('');
      soundFX.playPop();
    } catch (err: any) {
      setErrorMsg(err?.message || '설명을 등록할 수 없습니다.');
    }
  };

  const handleSubmitLiarGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (game.phase !== 'LIAR_GUESS' || !isLiar || !guessInput.trim()) return;
    setErrorMsg('');
    try {
      await onAction('submitLiarGuess', { guess: guessInput.trim() });
      setGuessInput('');
    } catch (err: any) {
      setErrorMsg(err?.message || '정답을 전송할 수 없습니다.');
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#14151a] overflow-y-auto">
      {/* Top HUD & Phase Stepper */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#181920] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-zinc-100">🎭 라이어 게임</span>
          <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-300">
            라운드 {currentRound} / {totalRounds}
          </span>
          <div className="hidden xl:flex items-center gap-1 text-[11px]">
            {PHASE_STEPS.map((s, idx) => {
              const active = game.phase === s.key;
              return (
                <React.Fragment key={s.key}>
                  {idx > 0 && <span className="text-zinc-600">→</span>}
                  <span
                    className={`px-2 py-0.5 rounded-md font-medium ${
                      active
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/35 font-bold'
                        : 'text-zinc-500'
                    }`}
                  >
                    {s.label}
                  </span>
                </React.Fragment>
              );
            })}
          </div>
          {game.phase !== 'ENDED' && (
            <span className="font-mono-tabular text-xs font-bold px-2.5 py-1 rounded-lg bg-[#111216] border border-white/10 text-amber-300 flex items-center gap-1">
              <Timer className="w-3.5 h-3.5" /> {secLeft}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="라이어 게임 — 공식 룰"
            rules={[
              '시민들에게는 주제와 비밀 제시어가 공개되지만, 라이어 1명에게는 주제만 공개됩니다.',
              '순서대로 제시어에 대한 한 줄 설명을 입력한 뒤 자유 토론 및 용의자 지목 투표를 진행합니다.',
              '모두가 투표를 마치면 즉시 개표되어 각자 받은 표수가 공개됩니다. 동률이면 라이어가 승리합니다.',
              '라이어가 검거되면 1회의 최후의 역전 찬스가 주어지며, 제시어를 맞히면 라이어(+150점), 못 맞히면 시민(+100점, 정확히 지목 시 +50 보너스)이 점수를 얻습니다.',
              '설정한 총 라운드 종료 후 누적 점수 순위 포디움으로 최종 우승자를 가립니다.',
            ]}
          />
          {game.phase === 'ROLE_REVEAL' && isHost && (
            <button
              type="button"
              onClick={() => onAction('skipReveal')}
              className="h-8 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              설명 바로 시작
            </button>
          )}
          {game.phase === 'DEBATE' && isHost && (
            <button
              type="button"
              onClick={() => onAction('skipToVote')}
              className="h-8 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              투표 바로 시작
            </button>
          )}
          {game.phase === 'VOTE_RESULT' && isHost && (
            <button
              type="button"
              onClick={() => onAction('skipVoteResult')}
              className="h-8 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              다음 단계로
            </button>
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

      {/* Main Content */}
      <div className="flex-1 p-5 max-w-4xl w-full mx-auto space-y-5">
        {/* Secret Role & Category Card */}
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
            !isParticipant
              ? 'bg-[#181920] border-white/8'
              : isLiar
              ? 'bg-rose-500/12 border-rose-500/35'
              : 'bg-sky-500/12 border-sky-500/35'
          }`}
        >
          <div className="space-y-1">
            <div className="text-xs text-zinc-400">
              라운드 {currentRound}/{totalRounds} 주제:{' '}
              <strong className="text-amber-300">{game.category}</strong>
            </div>
            {!isParticipant ? (
              <div className="text-sm font-semibold text-zinc-300">관전자 모드로 관전 중입니다.</div>
            ) : hideSecret ? (
              <div className="text-sm font-bold text-zinc-400">••••• (가려짐)</div>
            ) : isLiar ? (
              <div className="text-base font-extrabold text-rose-300">
                🎭 당신은 라이어입니다! (주제 &ldquo;{game.category}&rdquo;만 알고 있습니다)
              </div>
            ) : (
              <div className="text-base font-extrabold text-sky-200">
                🧑‍💼 당신은 시민입니다 · 비밀 제시어:{' '}
                <span className="text-amber-300 underline underline-offset-4">
                  {game.secretWord}
                </span>
              </div>
            )}
          </div>

          {isParticipant && (
            <button
              type="button"
              onClick={() => setHideSecret((v) => !v)}
              className="h-9 px-3 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              {hideSecret ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {hideSecret ? '역할 보기' : '화면 가리기'}
            </button>
          )}
        </div>

        {/* Phase 1: ROLE_REVEAL */}
        {game.phase === 'ROLE_REVEAL' && (
          <div className="rounded-3xl bg-[#191b23] border border-white/10 p-8 text-center space-y-3">
            <div className="text-4xl">{isLiar ? '🎭' : '🤫'}</div>
            <h3 className="text-xl font-bold text-zinc-100">
              {isLiar
                ? '들키지 않게 자연스럽게 설명하세요!'
                : `제시어 "${game.secretWord ?? '...'}"를 라이어에게 들키지 않게 설명하세요!`}
            </h3>
            <p className="text-xs text-zinc-400">
              곧 순서대로 한 줄 설명이 시작됩니다. ({secLeft}초 후 전환)
            </p>
          </div>
        )}

        {/* Phase 2: EXPLAIN */}
        {game.phase === 'EXPLAIN' && (
          <div className="rounded-2xl bg-[#191b23] border border-white/10 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-zinc-100">
                {isMyExplainTurn ? (
                  <span className="text-amber-300">✍️ 지금 본인의 한 줄 설명 차례입니다!</span>
                ) : (
                  <span>
                    현재 설명자:{' '}
                    <strong className="text-amber-300">{currentSpeaker?.nickname}</strong>님
                  </span>
                )}
              </div>
              <span className="font-mono-tabular text-xs text-zinc-400">
                {game.currentSpeakerIdx + 1} / {game.speakerOrder.length}
              </span>
            </div>

            {isMyExplainTurn && (
              <form onSubmit={handleSubmitExplanation} className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={hintInput}
                    onChange={(e) => setHintInput(e.target.value)}
                    maxLength={80}
                    placeholder={
                      isLiar
                        ? `주제(${game.category})에 어울리는 그럴듯한 한 줄 설명을 적어보세요`
                        : `"${game.secretWord}"를 직접 말하지 말고 특징을 한 줄로 설명하세요`
                    }
                    className="flex-1 h-11 px-4 rounded-xl bg-[#111216] border border-white/12 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={!hintInput.trim()}
                    className="h-11 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-sm flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" /> 제출
                  </button>
                </div>
                {errorMsg && <div className="text-xs text-rose-400">{errorMsg}</div>}
              </form>
            )}
          </div>
        )}

        {/* Phase 3: DEBATE Banner */}
        {game.phase === 'DEBATE' && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-amber-100">
              <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                모든 한 줄 설명이 공개되었습니다! <strong>오른쪽 라이브 채팅</strong>에서 의심되는
                사람을 추궁하세요.
              </span>
            </div>
            <span className="font-mono-tabular text-xs font-bold text-amber-300">
              토론 남은 시간 {secLeft}s
            </span>
          </div>
        )}

        {/* Phase 4: VOTE Banner */}
        {game.phase === 'VOTE' && (
          <div className="rounded-2xl bg-amber-500/12 border border-amber-400/40 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-amber-100">
              <Vote className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                아래 카드에서 라이어로 의심되는 플레이어의{' '}
                <strong className="text-amber-300">🗳️ 이 사람 지목하기</strong>를 눌러주세요! (모두 완료 시 즉시 개표)
              </span>
            </div>
            <span className="font-mono-tabular text-xs font-bold px-3 py-1.5 rounded-xl bg-[#111216] border border-amber-400/35 text-amber-300">
              현재 투표 완료: {votedCount} / {totalPlayers}명
            </span>
          </div>
        )}

        {/* Phase 4.5: VOTE_RESULT Reveal Banner */}
        {game.phase === 'VOTE_RESULT' && (
          <div
            className={`rounded-2xl border p-5 text-center space-y-2 ${
              game.liarCaught
                ? 'bg-emerald-500/12 border-emerald-400/40'
                : 'bg-rose-500/12 border-rose-500/40'
            }`}
          >
            <div className="text-2xl">{game.liarCaught ? '🎯' : '🗳️'}</div>
            <h3 className="text-lg font-extrabold text-zinc-100">
              {game.liarCaught
                ? `투표 결과: ${accusedPlayer?.nickname ?? '용의자'}님이 라이어로 지목되었습니다!`
                : accusedPlayer
                ? `투표 결과: ${accusedPlayer.nickname}님이 최다 득표했지만 라이어가 아니었습니다!`
                : '투표 결과: 동률 또는 무효표로 아무도 검거되지 않았습니다!'}
            </h3>
            <p className="text-xs text-zinc-300">
              {game.liarCaught
                ? `잠시 후(${secLeft}s) 라이어의 최후의 제시어 맞히기 단계로 이동합니다.`
                : `잠시 후(${secLeft}s) 라운드 결과가 발표됩니다.`}
            </p>
          </div>
        )}

        {/* Phase 5: LIAR_GUESS (Liar Final Reversal Chance) */}
        {game.phase === 'LIAR_GUESS' && (
          <div className="rounded-3xl bg-rose-500/12 border border-rose-500/35 p-6 space-y-4 text-center">
            <div className="text-3xl">🎯</div>
            <h3 className="text-lg font-extrabold text-zinc-100">
              라이어 검거 성공! · 최후의 역전 찬스 ({liarPlayer?.nickname}님)
            </h3>
            <p className="text-xs text-zinc-300">
              라이어가 1회의 최후의 역전 찬스로 비밀 제시어를 정확히 맞히면 <strong>역전 승리</strong>합니다! ({secLeft}s)
            </p>
            {isLiar ? (
              <form
                onSubmit={handleSubmitLiarGuess}
                className="max-w-md mx-auto flex gap-2 pt-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={guessInput}
                  onChange={(e) => setGuessInput(e.target.value)}
                  maxLength={40}
                  placeholder={`주제 "${game.category}"의 정답 제시어 입력...`}
                  className="flex-1 h-11 px-4 rounded-xl bg-[#111216] border border-rose-400/50 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={!guessInput.trim()}
                  className="h-11 px-5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-bold text-sm cursor-pointer shrink-0"
                >
                  역전 도전!
                </button>
              </form>
            ) : (
              <div className="text-xs text-rose-200 font-semibold animate-pulse">
                {liarPlayer?.nickname ?? '라이어'}님이 최종 제시어를 추리하고 있습니다...
              </div>
            )}
          </div>
        )}

        {/* Explanations & Suspect Vote Grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="text-xs font-bold text-zinc-400 flex items-center gap-1.5">
              {game.phase === 'VOTE' ? (
                <>
                  <Vote className="w-3.5 h-3.5 text-amber-400" /> 용의자 지목 투표
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-sky-400" /> 참여자별 한 줄 설명 & 점수 현황
                </>
              )}
            </h4>
            {game.phase === 'VOTE' && (
              <span className="font-mono-tabular text-xs font-semibold text-amber-300">
                현재 투표 완료: {votedCount} / {totalPlayers}명
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {game.speakerOrder.map((pid, idx) => {
              const p = players.find((pl) => pl.id === pid);
              if (!p) return null;
              const exp = game.explanations.find((ex) => ex.playerId === pid);
              const isSpeaking = game.phase === 'EXPLAIN' && currentSpeakerId === pid;
              const myVote = game.votes[myId];
              const isSelectedByMe = game.phase === 'VOTE' && myVote === pid;
              const hasVotedThisPlayer = Boolean(game.votes[pid]);
              const canVote = game.phase === 'VOTE' && isParticipant && myVote !== pid;
              const revealedVoteCount = game.voteCounts?.[pid];
              const isAccused = game.accusedId === pid && game.phase !== 'VOTE';

              return (
                <div
                  key={pid}
                  role={canVote ? 'button' : undefined}
                  tabIndex={canVote ? 0 : undefined}
                  onClick={() => {
                    if (canVote) {
                      soundFX.playPop();
                      onAction('vote', { targetId: pid });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (canVote && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      soundFX.playPop();
                      onAction('vote', { targetId: pid });
                    }
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col gap-2.5 ${
                    isSelectedByMe
                      ? 'bg-emerald-500/15 border-emerald-400 ring-1 ring-emerald-400/50'
                      : isAccused
                      ? 'bg-rose-500/15 border-rose-400/70'
                      : isSpeaking
                      ? 'bg-amber-500/12 border-amber-400/60'
                      : canVote
                      ? 'bg-[#191b23] border-white/12 hover:border-amber-400/70 hover:bg-[#202330] cursor-pointer'
                      : 'bg-[#181a22] border-white/8'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-sm shrink-0"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {p.avatarEmoji}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-zinc-100 truncate flex items-center gap-1.5">
                          <span className="truncate">
                            {idx + 1}. {p.nickname}
                          </span>
                          <span className="font-mono-tabular text-[11px] font-semibold text-amber-300 shrink-0">
                            {game.scores?.[pid] ?? 0}점
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {isSpeaking
                            ? '설명 작성 중...'
                            : exp
                            ? '설명 완료'
                            : '순서 대기'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                      {game.phase === 'VOTE' && hasVotedThisPlayer && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/18 border border-emerald-500/35 text-emerald-300 whitespace-nowrap">
                          ✅ 투표 완료
                        </span>
                      )}
                      {revealedVoteCount !== undefined && game.phase !== 'VOTE' && (
                        <span
                          className={`font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-md border whitespace-nowrap ${
                            isAccused
                              ? 'bg-rose-500/25 border-rose-400/60 text-rose-200'
                              : 'bg-white/6 border-white/10 text-zinc-200'
                          }`}
                        >
                          받은 표수: {revealedVoteCount}표
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#111217] border border-white/6 px-3 py-2 text-xs text-zinc-200 min-h-[38px] flex items-center">
                    {exp ? (
                      <span>&ldquo;{exp.text}&rdquo;</span>
                    ) : (
                      <span className="text-zinc-500">
                        {isSpeaking ? '입력 중...' : '아직 차례가 오지 않았습니다'}
                      </span>
                    )}
                  </div>

                  {/* Unmistakable Vote Action Bar */}
                  {game.phase === 'VOTE' && isParticipant && (
                    <div
                      className={`w-full h-9 rounded-xl px-3 flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                        isSelectedByMe
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-amber-500/18 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200'
                      }`}
                    >
                      {isSelectedByMe ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>✅ 투표 완료 (선택됨)</span>
                        </>
                      ) : (
                        <span>🗳️ 이 사람 지목하기</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Intermediate Round End Modal */}
      {game.phase === 'ROUND_END' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#1a1c23] border border-white/12 p-6 shadow-2xl text-center space-y-4">
            <div className="text-xs font-bold text-amber-300">
              라운드 {currentRound} / {totalRounds} 종료
            </div>
            <div className="text-4xl">{game.roundWinnerTeam === 'citizen' ? '🧑‍💼' : '🎭'}</div>
            <h3 className="text-xl font-bold text-zinc-100">
              {game.roundWinnerTeam === 'citizen' ? '시민 팀 라운드 승리!' : '라이어 라운드 승리!'}
            </h3>
            <p className="text-sm text-zinc-300">{game.winReason}</p>
            <div className="rounded-xl bg-[#121318] border border-white/8 p-3.5 text-xs space-y-1.5">
              <div className="text-zinc-400">
                이번 라운드 라이어:{' '}
                <strong className="text-rose-300">{liarPlayer?.nickname ?? '알 수 없음'}</strong>
              </div>
              <div className="text-zinc-400">
                주제 / 제시어:{' '}
                <strong className="text-amber-300">
                  {game.category} · {game.secretWord}
                </strong>
              </div>
              {game.liarGuessText && (
                <div className="text-zinc-400">
                  라이어 최종 답변:{' '}
                  <strong className="text-zinc-200">{game.liarGuessText}</strong>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#121318] border border-white/8 p-3 space-y-1.5 text-left">
              <div className="text-[11px] font-semibold text-zinc-400 mb-1">현재 누적 점수</div>
              {rankedLeaderboard.map((entry, idx) => (
                <div key={entry.id} className="flex items-center justify-between text-xs">
                  <span className="text-zinc-200 truncate">
                    {idx + 1}. {entry.avatarEmoji} {entry.nickname}
                  </span>
                  <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                    {entry.delta > 0 && (
                      <span className="text-emerald-400 text-[11px]">+{entry.delta}</span>
                    )}
                    <span className="font-bold text-amber-300">{entry.score}점</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              {isHost ? (
                <button
                  type="button"
                  onClick={() => onAction('nextRound')}
                  className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm cursor-pointer"
                >
                  다음 라운드 시작 ({secLeft}s)
                </button>
              ) : (
                <span className="text-xs text-zinc-400">
                  {secLeft}초 후 라운드 {currentRound + 1}이 시작됩니다...
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Final Podium Leaderboard Modal */}
      {game.phase === 'ENDED' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-[#1a1c23] border border-amber-400/30 p-6 shadow-2xl text-center space-y-4 my-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-xs font-bold text-amber-300">
              <Trophy className="w-3.5 h-3.5" /> 총 {totalRounds}라운드 최종 결과
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-extrabold text-zinc-100">
                🏆 {rankedLeaderboard[0]?.nickname ?? '우승자'} 최종 우승!
              </h3>
              <p className="text-xs text-zinc-400">{game.winReason}</p>
            </div>

            {/* Podium Top 3 */}
            <div className="grid grid-cols-3 gap-2.5 pt-2 items-end">
              {[1, 0, 2].map((rankIdx) => {
                const entry = rankedLeaderboard[rankIdx];
                if (!entry) {
                  return <div key={rankIdx} className="h-20" />;
                }
                const medal = rankIdx === 0 ? '🥇' : rankIdx === 1 ? '🥈' : '🥉';
                const heightCls = rankIdx === 0 ? 'py-4 bg-amber-500/18 border-amber-400/50' : 'py-3 bg-[#121318] border-white/10';
                return (
                  <div
                    key={entry.id}
                    className={`rounded-2xl border px-2 flex flex-col items-center gap-1 ${heightCls}`}
                  >
                    <span className="text-xl">{medal}</span>
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-base"
                      style={{ backgroundColor: entry.avatarColor }}
                    >
                      {entry.avatarEmoji}
                    </div>
                    <span className="text-xs font-bold text-zinc-100 truncate max-w-full">
                      {entry.nickname}
                    </span>
                    <span className="font-mono-tabular text-xs font-extrabold text-amber-300">
                      {entry.score}점
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Full Leaderboard & Last Round Summary */}
            {rankedLeaderboard.length > 3 && (
              <div className="rounded-xl bg-[#121318] border border-white/8 p-3 space-y-1.5 text-left">
                {rankedLeaderboard.slice(3).map((entry, idx) => (
                  <div key={entry.id} className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">
                      {idx + 4}위 · {entry.avatarEmoji} {entry.nickname}
                    </span>
                    <span className="font-mono-tabular font-bold text-zinc-200">{entry.score}점</span>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl bg-[#121318] border border-white/8 p-3 text-xs space-y-1">
              <div className="text-zinc-400">
                마지막 라운드 라이어:{' '}
                <strong className="text-rose-300">{liarPlayer?.nickname ?? '알 수 없음'}</strong> ·{' '}
                제시어:{' '}
                <strong className="text-amber-300">
                  {game.category} · {game.secretWord}
                </strong>
              </div>
              {game.liarGuessText && (
                <div className="text-zinc-400">
                  라이어 최종 답변: <strong className="text-zinc-200">{game.liarGuessText}</strong>
                </div>
              )}
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onRematch}
                className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> 다시 하기 ({totalRounds}라운드)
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
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Moon, RotateCcw, Search, Shield, Skull, Sun, Vote } from 'lucide-react';
import type { MafiaRole, MafiaState, Player } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

const ROULETTE_ROLES: MafiaRole[] = ['mafia', 'police', 'doctor', 'citizen'];

const ROLE_META: Record<MafiaRole, { name: string; desc: string; color: string; icon: string }> = {
  mafia: {
    name: '마피아',
    desc: '밤마다 제거할 대상을 1명 지목하고, 낮에는 정체를 숨기세요.',
    color: 'text-rose-300 bg-rose-500/15 border-rose-500/35',
    icon: '🔪',
  },
  police: {
    name: '경찰',
    desc: '밤마다 1명을 조사하여 마피아 여부를 확인할 수 있습니다.',
    color: 'text-sky-300 bg-sky-500/15 border-sky-500/35',
    icon: '🔍',
  },
  doctor: {
    name: '의사',
    desc: '밤마다 1명을 치료하여 마피아의 습격으로부터 보호합니다.',
    color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
    icon: '🩺',
  },
  citizen: {
    name: '시민',
    desc: '낮 토론과 투표를 통해 마피아를 모두 찾아내세요.',
    color: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
    icon: '🧑',
  },
};

interface MafiaGameProps {
  game: MafiaState;
  players: Player[];
  myId: string;
  isHost: boolean;
  serverNow?: number;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

export const MafiaGame: React.FC<MafiaGameProps> = ({
  game,
  players,
  myId,
  isHost,
  serverNow,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const [hideRole, setHideRole] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [selectedNightTarget, setSelectedNightTarget] = useState<string | null>(null);
  const [rouletteTick, setRouletteTick] = useState(0);
  const [rouletteActive, setRouletteActive] = useState(false);
  const [rouletteLocked, setRouletteLocked] = useState(false);
  const clockOffsetRef = useRef<number>(serverNow ? Date.now() - serverNow : 0);
  const seenStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof serverNow === 'number' && serverNow > 0) {
      clockOffsetRef.current = Date.now() - serverNow;
    }
  }, [serverNow]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const key = game.startedAt ?? game.phaseEndsAt;
    if (!game.myRole || seenStartRef.current === key) return;
    seenStartRef.current = key;

    const adjustedNow = Date.now() - clockOffsetRef.current;
    const elapsed = game.startedAt ? adjustedNow - game.startedAt : 0;
    if (elapsed > 3500) {
      setRouletteActive(false);
      setRouletteLocked(false);
      return;
    }

    setRouletteActive(true);
    setRouletteLocked(false);
    setRouletteTick(0);

    const spinTimer = setInterval(() => {
      setRouletteTick((v) => v + 1);
    }, 95);

    const lockTimeout = setTimeout(() => {
      clearInterval(spinTimer);
      setRouletteLocked(true);
      soundFX.playAlert();
    }, Math.max(400, 2600 - Math.max(0, elapsed)));

    const closeTimeout = setTimeout(() => {
      setRouletteActive(false);
      setRouletteLocked(false);
    }, Math.max(900, 3500 - Math.max(0, elapsed)));

    return () => {
      clearInterval(spinTimer);
      clearTimeout(lockTimeout);
      clearTimeout(closeTimeout);
    };
  }, [game.startedAt, game.myRole]);

  useEffect(() => {
    setSelectedNightTarget(null);
    if (game.phase === 'MORNING' || game.phase === 'VOTE') soundFX.playAlert();
    if (game.phase === 'ENDED') soundFX.playWin();
  }, [game.phase, game.dayNumber]);

  const myState = game.players[myId];
  const myRole = game.myRole;
  const isAlive = Boolean(myState?.alive);
  const adjustedNow = now - clockOffsetRef.current;
  const rawSecondsLeft = Math.max(0, Math.ceil((game.phaseEndsAt - adjustedNow) / 1000));
  const secondsLeft =
    game.phase === 'DAY' && game.dayNumber === 1
      ? Math.min(60, rawSecondsLeft)
      : rawSecondsLeft;

  const phaseInfo = {
    NIGHT: { label: `${game.dayNumber}일차 밤 · 능력 사용`, icon: <Moon className="w-4 h-4 text-indigo-300" /> },
    MORNING: { label: `${game.dayNumber}일차 아침 · 결과 발표`, icon: <Sun className="w-4 h-4 text-amber-300" /> },
    DAY: {
      label:
        game.dayNumber === 1
          ? '☀️ 1일차 낮 토론 — 60초'
          : `☀️ ${game.dayNumber}일차 낮 · 자유 토론 (채팅창)`,
      icon: <Sun className="w-4 h-4 text-amber-300" />,
    },
    VOTE: { label: `${game.dayNumber}일차 투표 · 용의자 지목`, icon: <Vote className="w-4 h-4 text-rose-300" /> },
    ENDED: { label: '게임 종료', icon: null },
  }[game.phase];

  const aliveCount = Object.values(game.players).filter((p) => p.alive).length;
  const majorityNeeded = Math.floor(aliveCount / 2) + 1;

  const canActNight =
    game.phase === 'NIGHT' &&
    isAlive &&
    myRole &&
    myRole !== 'citizen' &&
    !game.myNightSubmitted;

  return (
    <div className="flex flex-col h-full bg-[#13141a] overflow-y-auto">
      {/* Top HUD */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#171922] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          {phaseInfo.icon}
          <span className="text-sm font-bold text-zinc-100">{phaseInfo.label}</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="밤의 마피아 — 클래식 표준 룰"
            rules={[
              '인원 비례 직업 배정: 4~5명(마피아1·경찰1·의사1), 6~8명(마피아2·경찰1·의사1), 9~12명(마피아3·경찰1·의사1).',
              '직업 확인 후 1일차 낮 토론(60초)으로 시작해 1일차 투표(20초) → 1일차 밤(30초) → 2일차 아침 순으로 진행됩니다.',
              '밤(30초): 마피아는 암살 대상 1명, 경찰은 1명의 마피아 여부 조사, 의사는 1명을 치료합니다. (의사는 연속 동일인 보호 불가)',
              '투표(20초): 생존자의 과반수 이상 찬성을 받은 대상만 처형됩니다. 동률 또는 과반 미달 시 처형되지 않습니다.',
              '마피아가 전멸하면 시민 팀 승리, 생존한 마피아 수 ≥ 시민 팀 수이면 마피아 팀 승리입니다.',
            ]}
          />
          {game.phase === 'DAY' && isHost && (
            <button
              type="button"
              onClick={() => onAction('skipToVote')}
              className="h-8 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              바로 투표로
            </button>
          )}
          <span className="font-mono-tabular text-xs px-2.5 py-1 rounded-lg bg-[#111216] border border-white/8 text-zinc-200">
            {game.phase === 'ENDED' ? '종료' : `${secondsLeft}s`}
          </span>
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
      <div className="flex-1 p-5 space-y-5 max-w-4xl w-full mx-auto">
        {/* Role Banner */}
        {myRole && (
          <div className="rounded-2xl bg-[#1a1c24] border border-white/8 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  hideRole ? 'bg-white/5 border-white/10 text-zinc-400' : ROLE_META[myRole].color
                }`}
              >
                <span>{hideRole ? '🔒' : ROLE_META[myRole].icon}</span>
                <span>{hideRole ? '직업 숨김' : `내 직업: ${ROLE_META[myRole].name}`}</span>
                {!isAlive && <span>(탈락)</span>}
              </div>
              {!hideRole && (
                <span className="text-xs text-zinc-300">{ROLE_META[myRole].desc}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setHideRole((v) => !v)}
              className="h-8 px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-zinc-300 flex items-center gap-1 cursor-pointer"
            >
              {hideRole ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {hideRole ? '보기' : '숨기기'}
            </button>
          </div>
        )}

        {/* Morning Announcement */}
        {game.morningAnnouncement && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-400/30 px-4 py-3 text-sm text-amber-200 font-medium">
            🌅 {game.morningAnnouncement}
          </div>
        )}

        {/* Police Investigation Log */}
        {myRole === 'police' && (game.policeResults?.length ?? 0) > 0 && (
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-3.5 space-y-1.5">
            <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" /> 경찰 수사 수첩
            </div>
            <div className="flex flex-wrap gap-2">
              {game.policeResults!.map((res, idx) => (
                <span
                  key={idx}
                  className={`text-xs px-2.5 py-1 rounded-lg border ${
                    res.isMafia
                      ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  }`}
                >
                  {res.day}일차 · {res.targetName}: {res.isMafia ? '마피아!' : '시민'}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Player Grid */}
        <div>
          <div className="text-xs font-semibold text-zinc-400 mb-2.5">
            {canActNight
              ? myRole === 'mafia'
                ? '🔪 제거할 대상을 선택하세요'
                : myRole === 'police'
                ? '🔍 조사할 대상을 선택하세요'
                : '🩺 보호할 대상을 선택하세요'
              : game.phase === 'NIGHT'
              ? '🌙 밤 행동이 진행 중입니다...'
              : game.phase === 'VOTE'
              ? `⚖️ 과반수(${majorityNeeded}표 이상) 찬성 시 처형 · 동률 시 부결`
              : '참여자 현황'}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {players.map((p) => {
              const mp = game.players[p.id];
              if (!mp) return null;
              const isSelectedNight = selectedNightTarget === p.id;
              const isVoted = game.votes[myId] === p.id;
              const voteCount = Object.values(game.votes).filter((v) => v === p.id).length;
              const blockedByConsecutiveHeal =
                canActNight &&
                myRole === 'doctor' &&
                aliveCount > 1 &&
                game.lastDoctorTarget === p.id;

              const nightDisabled =
                !canActNight ||
                !mp.alive ||
                (myRole === 'police' && p.id === myId) ||
                (myRole === 'mafia' && mp.role === 'mafia') ||
                blockedByConsecutiveHeal;

              const voteDisabled =
                game.phase !== 'VOTE' || !isAlive || !mp.alive || Boolean(game.votes[myId]);

              const clickable = canActNight ? !nightDisabled : game.phase === 'VOTE' ? !voteDisabled : false;

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!clickable}
                  onClick={async () => {
                    if (canActNight && !nightDisabled) {
                      setSelectedNightTarget(p.id);
                      soundFX.playPop();
                      await onAction('nightAction', { targetId: p.id });
                    } else if (game.phase === 'VOTE' && !voteDisabled) {
                      soundFX.playPop();
                      await onAction('vote', { targetId: p.id });
                    }
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all relative ${
                    !mp.alive
                      ? 'bg-[#121318] border-white/5 opacity-45 cursor-default'
                      : isSelectedNight || isVoted
                      ? 'bg-amber-500/20 border-amber-400'
                      : clickable
                      ? 'bg-[#1a1c24] border-white/10 hover:border-amber-400/60 cursor-pointer'
                      : 'bg-[#181a21] border-white/7 cursor-default'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {mp.alive ? p.avatarEmoji : '💀'}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-100 truncate">
                        {p.nickname}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {mp.alive ? '생존' : '탈락'}
                        {mp.role && ` · ${ROLE_META[mp.role].name}`}
                        {blockedByConsecutiveHeal && ' · 전날 보호'}
                      </div>
                    </div>
                  </div>
                  {game.phase === 'VOTE' && voteCount > 0 && (
                    <span className="absolute top-2.5 right-2.5 font-mono-tabular text-xs font-bold text-rose-300">
                      {voteCount}표
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Vote Skip Button */}
        {game.phase === 'VOTE' && isAlive && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-zinc-400">
              {game.votes[myId] ? '투표가 완료되었습니다. 다른 플레이어를 기다리는 중...' : '한 명을 지목하거나 기권할 수 있습니다.'}
            </span>
            <button
              type="button"
              disabled={Boolean(game.votes[myId])}
              onClick={() => onAction('vote', { targetId: 'skip' })}
              className="h-10 px-4 rounded-xl bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              기권하기 (Skip)
            </button>
          </div>
        )}

        {/* Night Action Confirmation */}
        {game.phase === 'NIGHT' && game.myNightSubmitted && (
          <div className="rounded-xl bg-indigo-500/12 border border-indigo-400/30 px-4 py-3 text-xs text-indigo-200 flex items-center gap-2">
            {myRole === 'mafia' ? <Skull className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
            밤 행동 선택을 완료했습니다. 다른 역할의 선택을 기다리는 중입니다.
          </div>
        )}

        {/* Ended Card */}
        {game.phase === 'ENDED' && (
          <div className="rounded-2xl bg-[#1a1c24] border border-amber-400/35 p-6 text-center space-y-3">
            <h3 className="text-xl font-bold text-amber-300">
              {game.winnerTeam === 'citizen' ? '🏆 시민 팀 승리!' : '🕵️ 마피아 팀 승리!'}
            </h3>
            <p className="text-sm text-zinc-300">{game.winReason}</p>
            <div className="flex items-center justify-center gap-2 pt-2">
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
      {/* 3.5s Role Roulette Intro Overlay */}
      {rouletteActive && myRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#181a22] border border-white/12 p-7 shadow-2xl text-center space-y-5">
            <div className="text-xs font-bold tracking-wide text-amber-300">
              🎰 직업 배정 룰렛
            </div>

            <div className="grid grid-cols-4 gap-2">
              {ROULETTE_ROLES.map((r, idx) => {
                const active = rouletteLocked
                  ? myRole === r
                  : rouletteTick % ROULETTE_ROLES.length === idx;
                return (
                  <div
                    key={r}
                    className={`rounded-2xl border p-3 transition-all duration-100 flex flex-col items-center gap-1.5 ${
                      active
                        ? `${ROLE_META[r].color} scale-105 shadow-lg ring-2 ring-amber-400/70`
                        : 'bg-[#111218] border-white/8 opacity-45'
                    }`}
                  >
                    <span className="text-2xl">{ROLE_META[r].icon}</span>
                    <span className="text-xs font-bold">{ROLE_META[r].name}</span>
                  </div>
                );
              })}
            </div>

            {rouletteLocked ? (
              <div className={`rounded-2xl border p-4 space-y-1.5 ${ROLE_META[myRole].color}`}>
                <div className="text-2xl">{ROLE_META[myRole].icon}</div>
                <div className="text-lg font-extrabold">
                  당신의 직업은 [{ROLE_META[myRole].name}] 입니다!
                </div>
                <p className="text-xs opacity-90">{ROLE_META[myRole].desc}</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-[#111218] p-4 space-y-1.5">
                <div className="text-2xl">
                  {ROLE_META[ROULETTE_ROLES[rouletteTick % ROULETTE_ROLES.length]].icon}
                </div>
                <div className="text-base font-bold text-zinc-200">
                  직업을 배정하고 있습니다...
                </div>
                <p className="text-xs text-zinc-400">잠시 후 당신의 정체가 공개됩니다</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

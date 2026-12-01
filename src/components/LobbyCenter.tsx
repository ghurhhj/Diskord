import React, { useState } from 'react';
import { Play, Plus, Trash2, Users, X } from 'lucide-react';
import type { GameType, RoomClientState } from '../types/game';
import { ChatFeed } from './ChatFeed';

interface GameMeta {
  type: GameType;
  icon: string;
  name: string;
  minPlayers: number;
  desc: string;
}

const GAMES: GameMeta[] = [
  {
    type: 'gomoku',
    icon: '⚫⚪',
    name: '오목',
    minPlayers: 2,
    desc: '15x15 렌주 공식 룰 · 1v1 + 관전',
  },
  {
    type: 'chess',
    icon: '♟️',
    name: '정통 체스',
    minPlayers: 2,
    desc: 'FIDE 공식 룰 · 1v1 + 관전',
  },
  {
    type: 'wordchain',
    icon: '🔤',
    name: '끝말잇기',
    minPlayers: 2,
    desc: '끄투 공식 룰 · 3/5라운드 · 매너 모드',
  },
  {
    type: 'liar',
    icon: '🎭',
    name: '라이어 게임',
    minPlayers: 3,
    desc: '한 줄 설명 · 역전 심리 추리',
  },
  {
    type: 'mafia',
    icon: '🕵️',
    name: '밤의 마피아',
    minPlayers: 4,
    desc: '마피아 · 경찰 · 의사 심리전',
  },
  {
    type: 'catchmind',
    icon: '📞',
    name: '갈틱폰 릴레이',
    minPlayers: 2,
    desc: '제시어 · 그리기 · 추측 · 앨범',
  },
  {
    type: 'bomb',
    icon: '💣',
    name: '폭탄 돌리기',
    minPlayers: 2,
    desc: '초성·끝말잇기·암산 서바이벌',
  },
  {
    type: 'pico',
    icon: '🐱',
    name: '피코 파크',
    minPlayers: 2,
    desc: '10스테이지 협동 퍼즐 · 머리 밟기',
  },
  {
    type: 'farm',
    icon: '🌾',
    name: '다함께 농장',
    minPlayers: 1,
    desc: '6종 작물 · 가축 · 요리 · 협동 농장',
  },
  {
    type: 'badminton',
    icon: '🏸',
    name: '스틱맨 배드민턴',
    minPlayers: 2,
    desc: '7점 선승 · 점프 스매시 · 벽 쿠션',
  },
  {
    type: 'brawl',
    icon: '🥊',
    name: '스틱맨 격투 배틀',
    minPlayers: 2,
    desc: '3판 2선승 · 3단 콤보 · 가드 · 장풍',
  },
];

interface LobbyCenterProps {
  room: RoomClientState;
  myId: string;
  onStartGame: (gameType: GameType, options?: Record<string, any>) => Promise<void>;
  onSendMessage: (content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onCreatePoll: (question: string, options: string[]) => Promise<void>;
  onVotePoll: (messageId: string, optionId: string) => Promise<void>;
  onToggleTestBots: () => Promise<void>;
}

export const LobbyCenter: React.FC<LobbyCenterProps> = ({
  room,
  myId,
  onStartGame,
  onSendMessage,
  onDeleteMessage,
  onReact,
  onCreatePoll,
  onVotePoll,
  onToggleTestBots,
}) => {
  const isHost = room.hostId === myId;
  const [matchModal, setMatchModal] = useState<'gomoku' | 'chess' | 'wordchain' | 'liar' | null>(null);
  const [playerA, setPlayerA] = useState('');
  const [playerB, setPlayerB] = useState('');
  const [renju33, setRenju33] = useState(true);
  const [colorChoice, setColorChoice] = useState<'random' | 'black' | 'white'>('random');
  const [wcMaxRounds, setWcMaxRounds] = useState<3 | 5>(3);
  const [wcMannerMode, setWcMannerMode] = useState(true);
  const [liarTotalRounds, setLiarTotalRounds] = useState<1 | 2 | 3 | 5 | 7 | 10>(3);

  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const openGameClick = (g: GameMeta) => {
    if (!isHost) return;
    if (g.type === 'gomoku' || g.type === 'chess') {
      const p1 = room.players.find((p) => p.id === myId)?.id ?? room.players[0]?.id ?? '';
      const p2 = room.players.find((p) => p.id !== p1)?.id ?? p1;
      setPlayerA(p1);
      setPlayerB(p2);
      setColorChoice('random');
      setMatchModal(g.type);
    } else if (g.type === 'wordchain') {
      setMatchModal('wordchain');
    } else if (g.type === 'liar') {
      setMatchModal('liar');
    } else {
      onStartGame(g.type);
    }
  };

  const handleConfirmMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchModal) return;
    const opts =
      matchModal === 'gomoku'
        ? { playerIds: [playerA, playerB], renju33, colorChoice }
        : matchModal === 'chess'
        ? { playerIds: [playerA, playerB], colorChoice }
        : matchModal === 'liar'
        ? { totalRounds: liarTotalRounds }
        : { maxRounds: wcMaxRounds, mannerMode: wcMannerMode };
    const targetGame = matchModal;
    setMatchModal(null);
    await onStartGame(targetGame, opts);
  };

  const handlePollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleaned.length < 2) return;
    await onCreatePoll(pollQuestion.trim(), cleaned);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollOpen(false);
  };

  const myPlayer = room.players.find((p) => p.id === myId);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#313338]">
      {/* Top Game Launcher Bar */}
      <div className="p-4 border-b border-white/7 bg-[#2b2d31] shrink-0">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-100">
              게임 런처 · {room.name}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {isHost
                ? '원하는 게임을 선택해 바로 시작하세요 (나머지 인원은 자동 관전 또는 함께 참여)'
                : '방장이 게임을 선택하면 즉시 아레나로 전환됩니다'}
            </p>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={onToggleTestBots}
              className={`h-8 px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                room.players.some((p) => p.isBot)
                  ? 'bg-rose-500/12 hover:bg-rose-500/20 border-rose-500/30 text-rose-200'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/25 text-emerald-300'
              }`}
            >
              🤖 테스트 봇 추가 / 제거
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-2">
          {GAMES.map((g) => {
            const enough = room.players.length >= g.minPlayers;
            const allowClickAnyway =
              isHost &&
              (g.type === 'pico' || g.type === 'badminton' || g.type === 'brawl') &&
              !enough;
            const disabled = !isHost || (!enough && !allowClickAnyway);
            return (
              <button
                key={g.type}
                type="button"
                disabled={disabled}
                onClick={() => openGameClick(g)}
                title={
                  !enough && g.type === 'pico'
                    ? '👥 피코 파크는 2명 이상부터 시작할 수 있습니다!'
                    : !enough && g.type === 'badminton'
                    ? '🏸 스틱맨 배드민턴은 2명 이상부터 시작할 수 있습니다! (테스트 봇 추가 가능)'
                    : !enough && g.type === 'brawl'
                    ? '🥊 스틱맨 격투 배틀은 2명 이상부터 시작할 수 있습니다! (테스트 봇 추가 가능)'
                    : undefined
                }
                className={`group text-left p-2.5 rounded-xl border transition-all flex flex-col justify-between min-h-[82px] ${
                  !isHost
                    ? 'bg-[#1b1d24] border-white/6 opacity-80 cursor-default'
                    : enough
                    ? 'bg-[#1d2029] border-white/8 hover:border-amber-400/50 hover:bg-[#232734] cursor-pointer'
                    : allowClickAnyway
                    ? 'bg-[#181a20] border-white/5 opacity-65 hover:border-rose-400/40 cursor-pointer'
                    : 'bg-[#181a20] border-white/5 opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-base">{g.icon}</span>
                  <span className="font-mono-tabular text-[11px] text-zinc-400">
                    {g.minPlayers}인+
                  </span>
                </div>
                <div className="mt-2">
                  <div className="text-xs font-semibold text-zinc-100 flex items-center justify-between gap-1">
                    <span className="truncate">{g.name}</span>
                    {isHost && enough && (
                      <Play className="w-3 h-3 text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                    {g.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Discord-Style Lobby Chat */}
      <div className="flex-1 min-h-0">
        <ChatFeed
          messages={room.messages}
          myId={myId}
          myNickname={myPlayer?.nickname}
          players={room.players}
          isHost={isHost}
          placeholder={`#${room.name}에 메시지 보내기... (@ 입력 시 멤버 멘션)`}
          onSendMessage={onSendMessage}
          onDeleteMessage={onDeleteMessage}
          onReact={onReact}
          onVotePoll={onVotePoll}
          onOpenPollModal={() => setPollOpen(true)}
        />
      </div>

      {/* Match Setup Modal (Gomoku / Chess / WordChain / Liar) */}
      {matchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#2b2d31] border border-white/10 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-100">
                {matchModal === 'gomoku'
                  ? '⚫⚪ 오목 대국 설정'
                  : matchModal === 'chess'
                  ? '♟️ 정통 체스 대국 설정'
                  : matchModal === 'liar'
                  ? '🎭 라이어 게임 설정'
                  : '🔤 끝말잇기 설정 (끄투 공식 룰)'}
              </h3>
              <button
                type="button"
                onClick={() => setMatchModal(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmMatch} className="space-y-4">
              {matchModal === 'liar' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-2">
                      총 라운드 설정
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {([1, 2, 3, 5, 7, 10] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setLiarTotalRounds(cnt)}
                          className={`h-11 rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                            liarTotalRounds === cnt
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : 'bg-[#111216] border-white/10 text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          {cnt}라운드
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-xs text-zinc-400 bg-white/[0.03] rounded-xl p-3 space-y-1">
                    <div>• 매 라운드 새로운 주제와 라이어가 배정되며 점수가 누적됩니다.</div>
                    <div>• 시민 승리 시 +100점(정확한 지목 +50점), 라이어 승리 시 +150~200점이 부여됩니다.</div>
                  </div>
                </>
              ) : matchModal === 'wordchain' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-2">
                      라운드 수 선택 (제시어 라운드제)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {([3, 5] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setWcMaxRounds(cnt)}
                          className={`h-11 rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                            wcMaxRounds === cnt
                              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                              : 'bg-[#111216] border-white/10 text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          {cnt}라운드
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-[#111216] border border-white/8 cursor-pointer gap-3">
                    <div>
                      <div className="text-xs font-semibold text-zinc-200">
                        🛡️ 매너 모드 (한방 단어 금지)
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        녘·늄·듐·릇 등 한방 끝글자 단어 입력 시 경고 후 턴을 유지합니다.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={wcMannerMode}
                      onChange={(e) => setWcMannerMode(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 shrink-0"
                    />
                  </label>

                  <div className="text-xs text-zinc-400 bg-white/[0.03] rounded-xl p-3 space-y-1">
                    <div>• 글자 수가 길수록 높은 장문 보너스 점수 (+10 ~ +150점)가 부여됩니다.</div>
                    <div>• 연속 콤보가 쌓이면 12초에서 6초까지 제한 시간이 단축됩니다.</div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      대국자 1
                    </label>
                    <select
                      value={playerA}
                      onChange={(e) => setPlayerA(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      {room.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.avatarEmoji} {p.nickname} {p.isBot ? '(AI 봇)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      대국자 2
                    </label>
                    <select
                      value={playerB}
                      onChange={(e) => setPlayerB(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                    >
                      {room.players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.avatarEmoji} {p.nickname} {p.isBot ? '(AI 봇)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-2">
                      내 진영 / 색상 선택
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'random',
                            title: '🎲 랜덤 배정',
                            sub: '50:50 랜덤',
                          },
                          {
                            id: 'black',
                            title: '⚫ 내가 흑',
                            sub: matchModal === 'chess' ? '체스: 후공' : '오목: 선공',
                          },
                          {
                            id: 'white',
                            title: '⚪ 내가 백',
                            sub: matchModal === 'chess' ? '체스: 선공' : '오목: 후공',
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setColorChoice(opt.id)}
                          className={`py-2 px-2 rounded-xl border text-center cursor-pointer transition-colors ${
                            colorChoice === opt.id
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-[#111216] border-white/10 text-zinc-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-bold whitespace-nowrap">{opt.title}</div>
                          <div className="text-[11px] opacity-80 mt-0.5 whitespace-nowrap">
                            {opt.sub}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {matchModal === 'gomoku' && (
                    <label className="flex items-center justify-between p-3 rounded-xl bg-[#111216] border border-white/8 cursor-pointer">
                      <div>
                        <div className="text-xs font-semibold text-zinc-200">렌주 공식 금수 적용</div>
                        <div className="text-[11px] text-zinc-400">흑돌 3·3 / 4·4 / 장목(6목+) 금지 및 정확히 5목 승리</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={renju33}
                        onChange={(e) => setRenju33(e.target.checked)}
                        className="w-4 h-4 accent-amber-500"
                      />
                    </label>
                  )}

                  <div className="flex items-center gap-2 text-xs text-zinc-400 bg-white/[0.03] rounded-xl p-3">
                    <Users className="w-4 h-4 text-zinc-400 shrink-0" />
                    <span>대국자 외의 멤버는 실시간으로 관전하며 채팅할 수 있습니다.</span>
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMatchModal(null)}
                  className="h-10 px-4 rounded-xl text-sm text-zinc-300 hover:bg-white/5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={
                    (matchModal === 'gomoku' || matchModal === 'chess') &&
                    (!playerA || !playerB || playerA === playerB)
                  }
                  className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {matchModal === 'wordchain' || matchModal === 'liar' ? '게임 시작' : '대국 시작'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Poll Modal */}
      {pollOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#2b2d31] border border-white/10 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-100">📊 빠른 투표 만들기</h3>
              <button
                type="button"
                onClick={() => setPollOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePollSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">질문</label>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  maxLength={100}
                  required
                  placeholder="예: 다음 게임 뭐 할까요?"
                  className="w-full h-10 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-zinc-300">선택지</label>
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const next = [...pollOptions];
                        next[idx] = e.target.value;
                        setPollOptions(next);
                      }}
                      maxLength={40}
                      placeholder={`선택지 ${idx + 1}`}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                        className="w-9 h-9 rounded-xl hover:bg-white/5 text-zinc-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions([...pollOptions, ''])}
                    className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 pt-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 선택지 추가
                  </button>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPollOpen(false)}
                  className="h-10 px-4 rounded-xl text-sm text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm cursor-pointer"
                >
                  투표 올리기
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

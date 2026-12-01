import React from 'react';
import { Crown, MessageSquare, Shield, UserMinus, Users } from 'lucide-react';
import type { RoomClientState } from '../types/game';
import { ChatFeed } from './ChatFeed';

interface RightSidebarProps {
  room: RoomClientState;
  myId: string;
  activeTab: 'chat' | 'members';
  onTabChange: (tab: 'chat' | 'members') => void;
  unreadChatCount?: number;
  onToggleReady: () => Promise<void>;
  onKick: (targetId: string) => Promise<void>;
  onTransferHost: (targetId: string) => Promise<void>;
  onSendMessage: (content: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onVotePoll: (messageId: string, optionId: string) => Promise<void>;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  room,
  myId,
  activeTab: controlledTab,
  onTabChange,
  unreadChatCount = 0,
  onToggleReady,
  onKick,
  onTransferHost,
  onSendMessage,
  onDeleteMessage,
  onReact,
  onVotePoll,
}) => {
  const isInGame = Boolean(room.activeGame);
  const isHost = room.hostId === myId;
  const me = room.players.find((p) => p.id === myId);

  const getPlayerRoleLabel = (pid: string): { label: string; tone: string } | null => {
    const g = room.activeGame;
    if (!g) return null;

    if (g.type === 'gomoku') {
      if (pid === g.blackId) return { label: '흑돌', tone: 'text-zinc-200' };
      if (pid === g.whiteId) return { label: '백돌', tone: 'text-amber-300' };
      return { label: '관전자', tone: 'text-zinc-500' };
    }
    if (g.type === 'chess') {
      if (pid === g.whiteId) return { label: '백 (White)', tone: 'text-amber-200' };
      if (pid === g.blackId) return { label: '흑 (Black)', tone: 'text-zinc-300' };
      return { label: '관전자', tone: 'text-zinc-500' };
    }
    if (g.type === 'wordchain') {
      if (pid === g.currentTurnId && g.phase === 'ACTIVE') {
        return { label: '🔤 입력 차례', tone: 'text-amber-300' };
      }
      if (g.aliveIds.includes(pid)) return { label: '생존', tone: 'text-emerald-300' };
      return { label: '탈락', tone: 'text-zinc-500' };
    }
    if (g.type === 'liar') {
      if (!g.speakerOrder.includes(pid)) return { label: '관전자', tone: 'text-zinc-500' };
      if (g.phase === 'ENDED' && pid === g.liarId) return { label: '🎭 라이어', tone: 'text-rose-300' };
      if (g.phase === 'EXPLAIN' && g.speakerOrder[g.currentSpeakerIdx] === pid) {
        return { label: '설명 중', tone: 'text-amber-300' };
      }
      return { label: '참여 중', tone: 'text-sky-300' };
    }
    if (g.type === 'mafia') {
      const mp = g.players[pid];
      if (!mp) return { label: '관전자', tone: 'text-zinc-500' };
      if (!mp.alive) return { label: '탈락', tone: 'text-rose-400' };
      if (mp.role === 'mafia') return { label: '마피아', tone: 'text-rose-300' };
      return { label: '생존', tone: 'text-emerald-300' };
    }
    if (g.type === 'catchmind') {
      if (g.phase === 'ALBUM') return { label: '📖 앨범 감상', tone: 'text-amber-300' };
      if (!g.playerOrder.includes(pid)) return { label: '관전자', tone: 'text-zinc-500' };
      if (g.submittedPlayerIds.includes(pid)) {
        return { label: '✓ 완료', tone: 'text-emerald-300' };
      }
      return {
        label: g.phase === 'DRAW' ? '🎨 그리는 중' : '✍️ 작성 중',
        tone: 'text-amber-300',
      };
    }
    if (g.type === 'bomb') {
      if (pid === g.holderId && g.phase === 'ACTIVE') return { label: '💣 폭탄 보유', tone: 'text-rose-300' };
      if (g.aliveIds.includes(pid)) return { label: '생존', tone: 'text-emerald-300' };
      return { label: '탈락', tone: 'text-zinc-500' };
    }
    if (g.type === 'pico') {
      const pp = g.players[pid];
      if (!pp) return { label: '대기 중', tone: 'text-zinc-500' };
      if (pp.enteredDoor) return { label: `🚪 도착 · ${g.stage}탄`, tone: 'text-emerald-300' };
      if (!pp.alive) return { label: '💫 리스폰 중', tone: 'text-amber-300' };
      return { label: `🐱 ${g.stage}스테이지`, tone: 'text-amber-300' };
    }
    if (g.type === 'farm') {
      return { label: `🌾 ${g.gold}G · Lv.${g.milestoneLevel}`, tone: 'text-emerald-300' };
    }
    if (g.type === 'badminton') {
      if (pid === g.p1Id) return { label: `🏸 헤드밴드 · ${g.score1}점`, tone: 'text-zinc-100' };
      if (pid === g.p2Id) return { label: `🏸 레드캡 · ${g.score2}점`, tone: 'text-rose-300' };
      return { label: '관전자', tone: 'text-zinc-500' };
    }
    if (g.type === 'brawl') {
      if (pid === g.p1Id) return { label: `🥊 블루 · ${g.wins1}승 (${Math.ceil(g.p1.hp)}HP)`, tone: 'text-sky-300' };
      if (pid === g.p2Id) return { label: `🥊 레드 · ${g.wins2}승 (${Math.ceil(g.p2.hp)}HP)`, tone: 'text-rose-300' };
      return { label: '관전자', tone: 'text-zinc-500' };
    }
    return null;
  };

  const activeTab = isInGame ? controlledTab : 'members';

  return (
    <aside className="flex flex-col h-full w-full bg-[#2b2d31] border-l border-white/7">
      {/* Header / In-Game Drawer Switcher */}
      <div className="px-3 h-14 flex items-center justify-between border-b border-white/7 shrink-0">
        {isInGame ? (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#1e1f22] border border-white/8 w-full">
            <button
              type="button"
              onClick={() => onTabChange('chat')}
              className={`h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>라이브 채팅</span>
              {unreadChatCount > 0 && activeTab !== 'chat' && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onTabChange('members')}
              className={`h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'members'
                  ? 'bg-amber-500 text-zinc-950 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              멤버 ({room.players.length})
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full px-1">
            <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-zinc-400" />
              참여 멤버
            </span>
            <span className="font-mono-tabular text-xs text-zinc-400">
              {room.players.length}/{room.maxPlayers}
            </span>
          </div>
        )}
      </div>

      {activeTab === 'chat' && isInGame ? (
        <div className="flex-1 min-h-0">
          <ChatFeed
            messages={room.messages}
            myId={myId}
            myNickname={me?.nickname}
            players={room.players}
            isHost={isHost}
            compact
            placeholder="게임 중 대화하기... (@ 멘션)"
            onSendMessage={onSendMessage}
            onDeleteMessage={onDeleteMessage}
            onReact={onReact}
            onVotePoll={onVotePoll}
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {room.players.map((p) => {
              const pIsHost = p.id === room.hostId;
              const isMe = p.id === myId;
              const roleInfo = getPlayerRoleLabel(p.id);

              return (
                <div
                  key={p.id}
                  className={`group flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                    isMe
                      ? 'bg-white/[0.04] border-white/10'
                      : 'bg-transparent border-transparent hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {p.avatarEmoji}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-semibold text-zinc-100 truncate">
                        {pIsHost && (
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="방장" />
                        )}
                        <span className="truncate">{p.nickname}</span>
                        {p.isBot && (
                          <span className="text-[11px] text-zinc-500 font-normal shrink-0">
                            · AI
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] flex items-center gap-1.5">
                        {roleInfo ? (
                          <span className={`font-medium ${roleInfo.tone}`}>
                            {roleInfo.label}
                          </span>
                        ) : pIsHost ? (
                          <span className="text-amber-400">방장</span>
                        ) : p.isReady ? (
                          <span className="text-emerald-400 font-semibold">READY</span>
                        ) : (
                          <span className="text-zinc-500">대기 중</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isHost && !isMe && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      {!p.isBot && (
                        <button
                          type="button"
                          onClick={() => onTransferHost(p.id)}
                          title="방장 위임"
                          className="w-7 h-7 rounded-lg hover:bg-amber-500/15 text-zinc-400 hover:text-amber-300 flex items-center justify-center cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onKick(p.id)}
                        title="강퇴하기"
                        className="w-7 h-7 rounded-lg hover:bg-rose-500/15 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!isInGame && !isHost && me && (
            <div className="p-3 border-t border-white/7 shrink-0">
              <button
                type="button"
                onClick={onToggleReady}
                className={`w-full h-10 rounded-xl font-semibold text-sm transition-colors cursor-pointer ${
                  me.isReady
                    ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                }`}
              >
                {me.isReady ? '✓ 준비 완료 (취소)' : '준비 완료 (READY)'}
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

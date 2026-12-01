import React, { useState } from 'react';
import {
  Bot,
  Copy,
  Check,
  Crown,
  DoorOpen,
  Hash,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RoomClientState, RoomPublicSummary, UserProfile } from '../types/game';

interface LeftSidebarProps {
  profile: UserProfile;
  publicRooms: RoomPublicSummary[];
  currentRoom: RoomClientState | null;
  muted: boolean;
  onToggleMute: () => void;
  onEditProfile: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (opts: {
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    password?: string;
  }) => Promise<void>;
  onJoinRoom: (opts: { roomId?: string; inviteCode?: string; password?: string }) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onToggleTestBots: () => Promise<void>;
  unreadCounts: Record<string, number>;
  mentionCounts?: Record<string, number>;
  onClearUnread: (roomId: string) => void;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  profile,
  publicRooms,
  currentRoom,
  muted,
  onToggleMute,
  onEditProfile,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleTestBots,
  unreadCounts,
  mentionCounts = {},
  onClearUnread,
}) => {
  const [inviteInput, setInviteInput] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState(false);

  const [passwordPromptTarget, setPasswordPromptTarget] = useState<{
    roomId?: string;
    inviteCode?: string;
    label: string;
  } | null>(null);
  const [promptPwd, setPromptPwd] = useState('');

  const isHost = currentRoom?.hostId === profile.id;
  const hasBots = Boolean(currentRoom?.players.some((p) => p.isBot));

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim() || creating) return;
    setCreating(true);
    try {
      await onCreateRoom({
        name: roomName.trim(),
        isPublic,
        maxPlayers,
        password: password.trim() || undefined,
      });
      setShowCreate(false);
      setRoomName('');
      setPassword('');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinAttempt = async (opts: {
    roomId?: string;
    inviteCode?: string;
    label: string;
    hasPassword?: boolean;
  }) => {
    if (opts.hasPassword) {
      setPasswordPromptTarget({
        roomId: opts.roomId,
        inviteCode: opts.inviteCode,
        label: opts.label,
      });
      setPromptPwd('');
      return;
    }
    try {
      await onJoinRoom({ roomId: opts.roomId, inviteCode: opts.inviteCode });
    } catch (err: any) {
      if (err?.needsPassword) {
        setPasswordPromptTarget({
          roomId: opts.roomId,
          inviteCode: opts.inviteCode,
          label: opts.label,
        });
        setPromptPwd('');
      }
    }
  };

  const handleCopyCode = () => {
    if (!currentRoom) return;
    navigator.clipboard?.writeText(currentRoom.inviteCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <aside className="flex flex-col h-full w-full bg-[#1e1f22] border-r border-white/7 select-none">
      {/* Brand Header */}
      <div className="px-4 h-14 flex items-center justify-between border-b border-white/7 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Crown className="w-4 h-4" />
          </div>
          <span className="font-bold text-sm tracking-tight text-zinc-100 whitespace-nowrap truncate">
            Diskord
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          title="새 방 만들기"
          className="h-8 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          방 만들기
        </button>
      </div>

      {/* Invite Code Join */}
      <div className="p-3 border-b border-white/7 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!inviteInput.trim()) return;
            handleJoinAttempt({
              inviteCode: inviteInput.trim().toUpperCase(),
              label: `초대코드 ${inviteInput.trim().toUpperCase()}`,
            });
          }}
          className="flex items-center gap-1.5"
        >
          <div className="relative flex-1 min-w-0">
            <Hash className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              maxLength={8}
              placeholder="초대코드 입장"
              className="w-full h-9 pl-7 pr-2 rounded-lg bg-[#101115] border border-white/10 text-xs font-mono-tabular text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            입장
          </button>
        </form>
      </div>

      {/* Current Room Quick Controls */}
      {currentRoom && (
        <div className="p-3 border-b border-white/7 bg-[#1b1d24] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-amber-400 font-medium">현재 접속 중인 방</div>
              <div className="text-sm font-semibold text-zinc-100 truncate">
                {currentRoom.name}
              </div>
            </div>
            <button
              type="button"
              onClick={onLeaveRoom}
              title="방 나가기"
              className="h-8 px-2.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/20 text-rose-300 text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              나가기
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#121318] border border-white/6">
            <div className="text-xs text-zinc-400">
              초대코드{' '}
              <span className="font-mono-tabular font-semibold text-zinc-100 ml-1">
                {currentRoom.inviteCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? '복사됨' : '복사'}
            </button>
          </div>

          {isHost && !currentRoom.activeGame && (
            <button
              type="button"
              onClick={onToggleTestBots}
              className={`w-full h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hasBots
                  ? 'bg-rose-500/12 hover:bg-rose-500/20 border-rose-500/30 text-rose-200'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/25 text-emerald-300'
              }`}
            >
              <Bot className="w-3.5 h-3.5 shrink-0" />
              <span>🤖 테스트 봇 추가 / 제거</span>
            </button>
          )}
        </div>
      )}

      {/* Public Room Browser */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="flex items-center justify-between px-1 mb-1">
          <span className="text-xs font-semibold text-zinc-400">
            공개 라운지 ({publicRooms.length})
          </span>
          <button
            type="button"
            onClick={onRefreshRooms}
            title="방 목록 새로고침"
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-white/5 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {publicRooms.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500">
            열려 있는 공개 방이 없습니다.
          </div>
        ) : (
          publicRooms.map((room) => {
            const isCurrent = currentRoom?.id === room.id;
            const unread = unreadCounts[room.id] ?? 0;
            const mentions = mentionCounts[room.id] ?? 0;
            const unreadLabel = unread > 9 ? '9+' : String(unread);
            const roomIcon =
              room.activeGameType === 'gomoku'
                ? '⚫'
                : room.activeGameType === 'chess'
                ? '♟️'
                : room.activeGameType === 'wordchain'
                ? '🔤'
                : room.activeGameType === 'liar'
                ? '🎭'
                : room.activeGameType === 'mafia'
                ? '🕵️'
                : room.activeGameType === 'catchmind'
                ? '📞'
                : room.activeGameType === 'bomb'
                ? '💣'
                : room.activeGameType === 'badminton'
                ? '🏸'
                : room.activeGameType === 'tds'
                ? '🛡️'
                : '#';

            return (
              <div key={room.id} className="relative flex items-center">
                {/* Discord-style left white vertical pill indicator */}
                {(isCurrent || unread > 0 || mentions > 0) && (
                  <span
                    aria-hidden="true"
                    className={`absolute -left-3 w-1 rounded-r-full bg-white transition-all ${
                      isCurrent ? 'h-7' : 'h-4'
                    }`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClearUnread(room.id);
                    if (!isCurrent) {
                      handleJoinAttempt({
                        roomId: room.id,
                        label: room.name,
                        hasPassword: room.hasPassword,
                      });
                    }
                  }}
                  className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-2.5 ${
                    isCurrent
                      ? 'bg-amber-500/12 border-amber-500/35'
                      : mentions > 0 || unread > 0
                      ? 'bg-[#2b2d31] border-white/14 hover:bg-[#313338]'
                      : 'bg-[#25272b] border-white/6 hover:bg-[#2b2d31] hover:border-white/12'
                  }`}
                >
                  {/* Room Icon + Red Mention (@) / Unread Badge */}
                  <div className="relative w-9 h-9 rounded-xl bg-[#13141a] border border-white/8 flex items-center justify-center text-sm font-bold text-zinc-300 shrink-0">
                    <span>{room.hasPassword ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : roomIcon}</span>
                    {mentions > 0 ? (
                      <span
                        aria-label={`나를 멘션한 메시지 ${mentions}개`}
                        className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#da373c] text-white font-mono-tabular text-[10px] font-extrabold flex items-center justify-center ring-2 ring-[#1e1f22] shadow"
                      >
                        @
                      </span>
                    ) : (
                      unread > 0 && (
                        <span
                          aria-label={`읽지 않은 메시지 ${unread}개`}
                          className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center ring-2 ring-[#1e1f22] shadow"
                        >
                          {unreadLabel}
                        </span>
                      )
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm truncate ${
                          unread > 0 ? 'font-bold text-white' : 'font-semibold text-zinc-100'
                        }`}
                      >
                        {room.name}
                      </span>
                      <span className="font-mono-tabular text-xs text-zinc-400 shrink-0">
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 truncate">
                      <span className="truncate">{room.statusText}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">방장 {room.hostName}</span>
                    </div>
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Discord-Style User Bar */}
      <div className="p-3 border-t border-white/7 bg-[#121318] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
            style={{ backgroundColor: profile.avatarColor }}
          >
            {profile.avatarEmoji}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-zinc-100 truncate">
              {profile.nickname}
            </div>
            <div className="text-[11px] text-zinc-400">
              {currentRoom ? (isHost ? '방장 · 온라인' : '참여 중') : '대기 중'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            title={muted ? '효과음 켜기' : '효과음 끄기'}
            className="w-8 h-8 rounded-lg hover:bg-white/8 text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onEditProfile}
            title="프로필 수정"
            className="w-8 h-8 rounded-lg hover:bg-white/8 text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#2b2d31] border border-white/10 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-zinc-100">새 라운지 방 만들기</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  방 제목
                </label>
                <input
                  type="text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  maxLength={32}
                  required
                  placeholder="예: 불금 마피아 & 오목 한 판"
                  className="w-full h-10 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    공개 설정
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#111216] border border-white/10">
                    <button
                      type="button"
                      onClick={() => setIsPublic(true)}
                      className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isPublic
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      공개방
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublic(false)}
                      className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        !isPublic
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      초대 전용
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    최대 인원 ({maxPlayers}명)
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={12}
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full accent-amber-500 mt-2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  비밀번호 (선택)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  maxLength={24}
                  placeholder="비워두면 비밀번호 없이 입장"
                  className="w-full h-10 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="h-10 px-4 rounded-xl text-sm text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={creating || !roomName.trim()}
                  className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm cursor-pointer"
                >
                  {creating ? '생성 중...' : '방 개설하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Prompt Modal */}
      {passwordPromptTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#2b2d31] border border-white/10 p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-zinc-100 mb-1">비밀번호 입력</h3>
            <p className="text-xs text-zinc-400 mb-4">{passwordPromptTarget.label}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onJoinRoom({
                  roomId: passwordPromptTarget.roomId,
                  inviteCode: passwordPromptTarget.inviteCode,
                  password: promptPwd,
                });
                setPasswordPromptTarget(null);
              }}
              className="space-y-3"
            >
              <input
                type="password"
                value={promptPwd}
                onChange={(e) => setPromptPwd(e.target.value)}
                autoFocus
                placeholder="방 비밀번호"
                className="w-full h-10 px-3 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordPromptTarget(null)}
                  className="h-9 px-3 rounded-lg text-xs text-zinc-300 hover:bg-white/5 cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-xs cursor-pointer"
                >
                  입장하기
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </aside>
  );
};

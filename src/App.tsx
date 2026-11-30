import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, Menu, MessageSquare, Plus, Users, X } from 'lucide-react';
import {
  apiCreateRoom,
  apiGameAction,
  apiJoinRoom,
  apiLeaveRoom,
  apiRoomAction,
  fetchPublicRooms,
  pollRoom,
} from './services/api';
import type { GameType, RoomClientState, RoomPublicSummary, UserProfile } from './types/game';
import { soundFX } from './utils/sound';
import { OnboardingModal } from './components/OnboardingModal';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { LobbyCenter } from './components/LobbyCenter';
import {
  NotificationToast,
  type MessageNotificationItem,
} from './components/NotificationToast';
import { GomokuGame } from './components/games/GomokuGame';
import { ChessGame } from './components/games/ChessGame';
import { WordChainGame } from './components/games/WordChainGame';
import { LiarGame } from './components/games/LiarGame';
import { MafiaGame } from './components/games/MafiaGame';
import { CatchMindGame } from './components/games/CatchMindGame';
import { BombGame } from './components/games/BombGame';

const PROFILE_STORAGE_KEY = 'crown_lounge_profile_v1';
const BASE_TITLE = 'Diskord — 실시간 소셜 게임 라운지';

function loadSavedProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed && parsed.id && parsed.nickname) return parsed;
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(() => loadSavedProfile());
  const [editingProfile, setEditingProfile] = useState(false);
  const [publicRooms, setPublicRooms] = useState<RoomPublicSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<RoomClientState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => soundFX.muted);
  const [notifMuted, setNotifMuted] = useState(() => soundFX.notifMuted);

  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [inGameRightTab, setInGameRightTab] = useState<'chat' | 'members'>('chat');

  // Notification states
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [inGameUnreadChat, setInGameUnreadChat] = useState(0);
  const [tabUnreadCount, setTabUnreadCount] = useState(0);
  const [slideToast, setSlideToast] = useState<MessageNotificationItem | null>(null);
  const [isWindowFocused, setIsWindowFocused] = useState<boolean>(() =>
    typeof document !== 'undefined' ? !document.hidden && document.hasFocus() : true
  );

  const roomRef = useRef<RoomClientState | null>(null);
  const profileRef = useRef<UserProfile | null>(null);
  const inGameTabRef = useRef<'chat' | 'members'>('chat');
  const mobileRightRef = useRef(false);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const roomsBaselineDoneRef = useRef(false);
  const joinedRoomIdRef = useRef<string | null>(null);
  const slideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  roomRef.current = currentRoom;
  profileRef.current = profile;
  inGameTabRef.current = inGameRightTab;
  mobileRightRef.current = mobileRightOpen;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const isChatCurrentlyVisible = useCallback((room: RoomClientState | null): boolean => {
    if (!room) return false;
    if (!room.activeGame) return true; // Lobby Center Stage displays chat
    const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    if (isDesktop) {
      return inGameTabRef.current === 'chat';
    }
    return mobileRightRef.current && inGameTabRef.current === 'chat';
  }, []);

  const triggerIncomingNotification = useCallback((item: MessageNotificationItem) => {
    soundFX.playNotificationChime();
    setSlideToast(item);
    if (slideTimerRef.current) clearTimeout(slideTimerRef.current);
    slideTimerRef.current = setTimeout(() => {
      setSlideToast((prev) => (prev?.id === item.id ? null : prev));
    }, 4000);

    const unfocused =
      typeof document !== 'undefined' && (document.hidden || !document.hasFocus());
    if (unfocused) {
      setTabUnreadCount((n) => n + 1);
    }
  }, []);

  // Track browser tab/window focus and update document.title
  useEffect(() => {
    const handleFocus = () => {
      const focused = !document.hidden && document.hasFocus();
      setIsWindowFocused(focused);
      if (focused) {
        setTabUnreadCount(0);
        if (isChatCurrentlyVisible(roomRef.current)) {
          setInGameUnreadChat(0);
        }
      }
    };
    const handleBlur = () => {
      setIsWindowFocused(false);
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [isChatCurrentlyVisible]);

  useEffect(() => {
    if (!isWindowFocused && tabUnreadCount > 0) {
      document.title = `(${tabUnreadCount}) Diskord`;
    } else {
      document.title = BASE_TITLE;
    }
  }, [isWindowFocused, tabUnreadCount]);

  // Clear in-game unread chat when user opens the chat tab / mobile drawer
  useEffect(() => {
    if (isChatCurrentlyVisible(currentRoom) && isWindowFocused) {
      setInGameUnreadChat(0);
    }
  }, [inGameRightTab, mobileRightOpen, currentRoom?.activeGame, isWindowFocused, currentRoom, isChatCurrentlyVisible]);

  const refreshPublicRooms = useCallback(async () => {
    try {
      const list = await fetchPublicRooms();
      setPublicRooms(list);

      const myId = profileRef.current?.id;
      const activeRoomId = roomRef.current?.id;

      if (!roomsBaselineDoneRef.current) {
        for (const r of list) {
          for (const m of r.recentMessages ?? []) {
            seenMsgIdsRef.current.add(m.id);
          }
        }
        roomsBaselineDoneRef.current = true;
        return;
      }

      for (const r of list) {
        if (r.id === activeRoomId) {
          // Active room messages are handled in detail by pollRoom
          continue;
        }
        let addedForRoom = 0;
        let latestNew: RoomPublicSummary['recentMessages'] extends Array<infer U> | undefined
          ? U | null
          : null = null;

        for (const m of r.recentMessages ?? []) {
          if (!seenMsgIdsRef.current.has(m.id)) {
            seenMsgIdsRef.current.add(m.id);
            if (m.senderId !== myId && m.type !== 'system') {
              addedForRoom += 1;
              latestNew = m;
            }
          }
        }

        if (addedForRoom > 0 && latestNew) {
          setUnreadCounts((prev) => ({
            ...prev,
            [r.id]: (prev[r.id] ?? 0) + addedForRoom,
          }));
          triggerIncomingNotification({
            id: latestNew.id,
            roomId: r.id,
            roomName: r.name,
            hasPassword: r.hasPassword,
            senderName: latestNew.senderName,
            avatarColor: latestNew.avatarColor || '#3b82f6',
            avatarEmoji: latestNew.avatarEmoji || '💬',
            content: latestNew.content,
          });
        }
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [triggerIncomingNotification]);

  // Poll public room browser every 1.5s for responsive unread notifications
  useEffect(() => {
    refreshPublicRooms();
    const t = setInterval(refreshPublicRooms, 1500);
    return () => clearInterval(t);
  }, [refreshPublicRooms]);

  // Process newly arrived messages in the active room
  const processActiveRoomMessages = useCallback(
    (nextRoom: RoomClientState, isInitialJoin: boolean) => {
      const myId = profileRef.current?.id;
      if (isInitialJoin) {
        for (const m of nextRoom.messages) {
          seenMsgIdsRef.current.add(m.id);
        }
        return;
      }

      const chatVisible = isChatCurrentlyVisible(nextRoom);
      const focused =
        typeof document !== 'undefined' && !document.hidden && document.hasFocus();

      for (const m of nextRoom.messages) {
        if (!seenMsgIdsRef.current.has(m.id)) {
          seenMsgIdsRef.current.add(m.id);
          if (m.senderId !== myId && m.type !== 'system') {
            if (!chatVisible || !focused) {
              if (!chatVisible) {
                setInGameUnreadChat((prev) => prev + 1);
              }
              triggerIncomingNotification({
                id: m.id,
                roomId: nextRoom.id,
                roomName: nextRoom.name,
                hasPassword: nextRoom.hasPassword,
                senderName: m.senderName,
                avatarColor: m.avatarColor || '#3b82f6',
                avatarEmoji: m.avatarEmoji || '💬',
                content: m.content,
              });
            }
          }
        }
      }
    },
    [isChatCurrentlyVisible, triggerIncomingNotification]
  );

  // Poll active room every 900ms
  useEffect(() => {
    if (!currentRoom?.id || !profile?.id) {
      joinedRoomIdRef.current = null;
      return;
    }
    let active = true;

    const tick = async () => {
      const rId = roomRef.current?.id;
      const pId = profileRef.current?.id;
      if (!rId || !pId) return;
      try {
        const nextRoom = await pollRoom(rId, pId);
        if (!active) return;
        const isInitial = joinedRoomIdRef.current !== nextRoom.id;
        joinedRoomIdRef.current = nextRoom.id;
        processActiveRoomMessages(nextRoom, isInitial);
        setCurrentRoom(nextRoom);
      } catch (err: any) {
        if (active && (err?.status === 403 || err?.status === 404)) {
          setCurrentRoom(null);
          joinedRoomIdRef.current = null;
          showToast(err.message || '방 연결이 종료되었습니다.');
          refreshPublicRooms();
        }
      }
    };

    const timer = setInterval(tick, 900);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [currentRoom?.id, profile?.id, processActiveRoomMessages, refreshPublicRooms, showToast]);

  const clearUnreadForRoom = useCallback((roomId: string) => {
    setUnreadCounts((prev) => {
      if (!prev[roomId]) return prev;
      const next = { ...prev };
      delete next[roomId];
      return next;
    });
  }, []);

  const handleSaveProfile = (next: UserProfile) => {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    setProfile(next);
    setEditingProfile(false);
  };

  const handleCreateRoom = async (opts: {
    name: string;
    isPublic: boolean;
    maxPlayers: number;
    password?: string;
  }) => {
    if (!profile) return;
    try {
      if (currentRoom) {
        await apiLeaveRoom(currentRoom.id, profile.id).catch(() => {});
      }
      const room = await apiCreateRoom(profile, opts);
      joinedRoomIdRef.current = room.id;
      processActiveRoomMessages(room, true);
      clearUnreadForRoom(room.id);
      setInGameUnreadChat(0);
      setCurrentRoom(room);
      setMobileLeftOpen(false);
      refreshPublicRooms();
    } catch (err: any) {
      showToast(err.message);
    }
  };

  const handleJoinRoom = async (opts: {
    roomId?: string;
    inviteCode?: string;
    password?: string;
  }) => {
    if (!profile) return;
    try {
      if (currentRoom && currentRoom.id !== opts.roomId) {
        await apiLeaveRoom(currentRoom.id, profile.id).catch(() => {});
      }
      const room = await apiJoinRoom(profile, opts);
      joinedRoomIdRef.current = room.id;
      processActiveRoomMessages(room, true);
      clearUnreadForRoom(room.id);
      setInGameUnreadChat(0);
      setCurrentRoom(room);
      setMobileLeftOpen(false);
      refreshPublicRooms();
    } catch (err: any) {
      if (!err?.needsPassword) {
        showToast(err.message);
      }
      throw err;
    }
  };

  const handleLeaveRoom = async () => {
    if (!currentRoom || !profile) return;
    const oldId = currentRoom.id;
    setCurrentRoom(null);
    joinedRoomIdRef.current = null;
    setInGameUnreadChat(0);
    await apiLeaveRoom(oldId, profile.id).catch(() => {});
    refreshPublicRooms();
  };

  const handleClickSlideNotification = async (notif: MessageNotificationItem) => {
    setSlideToast(null);
    clearUnreadForRoom(notif.roomId);
    if (currentRoom?.id === notif.roomId) {
      setInGameRightTab('chat');
      setInGameUnreadChat(0);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileRightOpen(true);
      }
      return;
    }
    try {
      await handleJoinRoom({ roomId: notif.roomId });
    } catch (err: any) {
      if (err?.needsPassword) {
        showToast('비밀번호 방입니다. 왼쪽 방 목록에서 비밀번호를 입력해 입장해주세요.');
        setMobileLeftOpen(true);
      }
    }
  };

  const runRoomAction = async (action: string, extra: Record<string, any> = {}) => {
    if (!currentRoom || !profile) return;
    try {
      const updated = await apiRoomAction(action, currentRoom.id, profile.id, extra);
      processActiveRoomMessages(updated, false);
      setCurrentRoom(updated);
    } catch (err: any) {
      showToast(err.message);
      throw err;
    }
  };

  const runGameAction = async (subAction: string, extra: Record<string, any> = {}) => {
    if (!currentRoom || !profile) return;
    try {
      const updated = await apiGameAction(currentRoom.id, profile.id, subAction, extra);
      processActiveRoomMessages(updated, false);
      setCurrentRoom(updated);
    } catch (err: any) {
      showToast(err.message);
      throw err;
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    soundFX.setMuted(next);
    setMuted(next);
  };

  const handleToggleNotifMute = () => {
    const next = !notifMuted;
    soundFX.setNotifMuted(next);
    setNotifMuted(next);
    if (!next) {
      soundFX.playNotificationChime();
    }
  };

  if (!profile) {
    return <OnboardingModal initialProfile={null} onSave={handleSaveProfile} />;
  }

  const isHost = currentRoom?.hostId === profile.id;

  const renderCenterStage = () => {
    if (!currentRoom) {
      return (
        <div className="flex flex-col items-center justify-center h-full p-6 bg-[#18191f] overflow-y-auto">
          <div className="w-full max-w-2xl space-y-6">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Crown className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-bold text-zinc-100 text-balance">
                Diskord에 오신 것을 환영합니다
              </h1>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                왼쪽에서 새 방을 개설하거나 초대코드로 입장해 친구들과 실시간 채팅과 미니게임을 즐겨보세요.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {publicRooms.map((r) => {
                const unread = unreadCounts[r.id] ?? 0;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      clearUnreadForRoom(r.id);
                      handleJoinRoom({ roomId: r.id }).catch(() => {});
                    }}
                    className="text-left p-4 rounded-2xl bg-[#1e2028] border border-white/8 hover:border-amber-400/50 hover:bg-[#242732] transition-colors space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-zinc-100 truncate">
                        {r.name}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {unread > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white font-mono-tabular text-[11px] font-bold flex items-center justify-center">
                            {unread > 9 ? '9+' : unread}
                          </span>
                        )}
                        <span className="font-mono-tabular text-xs text-amber-300">
                          {r.playerCount}/{r.maxPlayers}명
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-zinc-400 flex items-center gap-1.5 truncate">
                      <span>{r.statusText}</span>
                      <span aria-hidden="true">·</span>
                      <span>초대코드 {r.inviteCode}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {publicRooms.length === 0 && (
              <div className="text-center py-8 rounded-2xl border border-white/8 bg-[#1c1e26]">
                <p className="text-sm text-zinc-400 mb-3">
                  현재 열린 공개 방이 없습니다. 첫 번째 방을 만들어보세요!
                </p>
                <button
                  type="button"
                  onClick={() => setMobileLeftOpen(true)}
                  className="h-10 px-4 rounded-xl bg-amber-500 text-zinc-950 font-semibold text-sm inline-flex items-center gap-1.5 lg:hidden cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> 방 만들기
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    const g = currentRoom.activeGame;
    if (!g) {
      return (
        <LobbyCenter
          room={currentRoom}
          myId={profile.id}
          onStartGame={(gameType: GameType, options) =>
            runRoomAction('startGame', { gameType, options })
          }
          onSendMessage={(content) =>
            runRoomAction('chat', { content })
          }
          onDeleteMessage={(messageId) =>
            runRoomAction('deleteMessage', { messageId })
          }
          onReact={(messageId, emoji) => runRoomAction('react', { messageId, emoji })}
          onCreatePoll={(question, options) =>
            runRoomAction('createPoll', { question, options })
          }
          onVotePoll={(messageId, optionId) =>
            runRoomAction('votePoll', { messageId, optionId })
          }
          onToggleTestBots={() => runRoomAction('toggleTestBots')}
        />
      );
    }

    if (g.type === 'gomoku') {
      return (
        <GomokuGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          onAction={runGameAction}
          onRematch={(options) => runRoomAction('rematch', { options })}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    if (g.type === 'chess') {
      return (
        <ChessGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          onAction={runGameAction}
          onRematch={(options) => runRoomAction('rematch', { options })}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    if (g.type === 'wordchain') {
      return (
        <WordChainGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          serverNow={currentRoom.serverNow}
          onAction={runGameAction}
          onRematch={() => runRoomAction('rematch')}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    if (g.type === 'liar') {
      return (
        <LiarGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          onAction={runGameAction}
          onRematch={() => runRoomAction('rematch')}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    if (g.type === 'mafia') {
      return (
        <MafiaGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          serverNow={currentRoom.serverNow}
          onAction={runGameAction}
          onRematch={() => runRoomAction('rematch')}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    if (g.type === 'catchmind') {
      return (
        <CatchMindGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          serverNow={currentRoom.serverNow}
          onAction={runGameAction}
          onSendChat={(content) => runRoomAction('chat', { content })}
          onRematch={() => runRoomAction('rematch')}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    if (g.type === 'bomb') {
      return (
        <BombGame
          game={g}
          players={currentRoom.players}
          myId={profile.id}
          isHost={isHost}
          onAction={runGameAction}
          onRematch={() => runRoomAction('rematch')}
          onEndGame={() => runRoomAction('endGame')}
        />
      );
    }

    return null;
  };

  const totalSidebarUnread = Object.entries(unreadCounts).reduce(
    (sum, [rId, count]) => (rId !== currentRoom?.id ? sum + count : sum),
    0
  );

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[#111216] text-zinc-100">
      {/* Main 3-Column Discord Layout */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Left Sidebar Desktop */}
        <div className="hidden lg:block w-72 shrink-0 h-full">
          <LeftSidebar
            profile={profile}
            publicRooms={publicRooms}
            currentRoom={currentRoom}
            muted={muted}
            onToggleMute={handleToggleMute}
            onEditProfile={() => setEditingProfile(true)}
            onRefreshRooms={refreshPublicRooms}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
              onLeaveRoom={handleLeaveRoom}
              onToggleTestBots={() => runRoomAction('toggleTestBots')}
              unreadCounts={unreadCounts}
            onClearUnread={clearUnreadForRoom}
          />
        </div>

        {/* Center Column with Persistent Top Channel Bar (Desktop + Mobile) */}
        <div className="flex-1 min-w-0 h-full flex flex-col">
          <header className="h-14 px-3 sm:px-5 border-b border-white/7 bg-[#15161b] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileLeftOpen(true)}
                className="lg:hidden relative h-9 px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-zinc-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4" />
                <span>라운지</span>
                {totalSidebarUnread > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center">
                    {totalSidebarUnread > 9 ? '9+' : totalSidebarUnread}
                  </span>
                )}
              </button>

              {currentRoom ? (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-zinc-500 font-bold">#</span>
                  <h2 className="text-sm font-bold text-zinc-100 truncate">
                    {currentRoom.name}
                  </h2>
                  <span className="hidden sm:inline text-xs text-zinc-400 whitespace-nowrap shrink-0">
                    · {currentRoom.players.length}명 참여 중
                  </span>
                </div>
              ) : (
                <div className="text-sm font-bold text-zinc-100 truncate">
                  Diskord 로비
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Top-Bar Notification Chime Toggle (🔔/🔕) */}
              <button
                type="button"
                onClick={handleToggleNotifMute}
                title={notifMuted ? '메시지 알림음 켜기' : '메시지 알림음 끄기'}
                className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  notifMuted
                    ? 'bg-white/4 border-white/8 text-zinc-400 hover:text-zinc-200'
                    : 'bg-amber-500/12 border-amber-500/30 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <span aria-hidden="true">{notifMuted ? '🔕' : '🔔'}</span>
                <span className="hidden sm:inline">
                  {notifMuted ? '알림 꺼짐' : '알림 켜짐'}
                </span>
              </button>

              {currentRoom && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileRightOpen(true);
                    if (currentRoom.activeGame) {
                      setInGameRightTab('chat');
                      setInGameUnreadChat(0);
                    }
                  }}
                  className="lg:hidden relative h-9 px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-zinc-200 flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {currentRoom.activeGame ? (
                    <>
                      <MessageSquare className="w-4 h-4" />
                      <span>채팅</span>
                      {inGameUnreadChat > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono-tabular text-[10px] font-bold flex items-center justify-center">
                          {inGameUnreadChat > 9 ? '9+' : inGameUnreadChat}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <Users className="w-4 h-4" />
                      <span>{currentRoom.players.length}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 min-h-0 flex flex-col">
            {renderCenterStage()}
          </main>
        </div>

        {/* Right Sidebar Desktop (Members in Lobby / Chat+Members Drawer In-Game) */}
        {currentRoom && (
          <div className="hidden lg:block w-80 shrink-0 h-full">
            <RightSidebar
              room={currentRoom}
              myId={profile.id}
              activeTab={inGameRightTab}
              onTabChange={(t) => {
                setInGameRightTab(t);
                if (t === 'chat') setInGameUnreadChat(0);
              }}
              unreadChatCount={inGameUnreadChat}
              onToggleReady={() => runRoomAction('toggleReady')}
              onKick={(targetId) => runRoomAction('kick', { targetId })}
              onTransferHost={(targetId) => runRoomAction('transferHost', { targetId })}
              onSendMessage={(content) =>
                runRoomAction('chat', { content })
              }
              onDeleteMessage={(messageId) =>
                runRoomAction('deleteMessage', { messageId })
              }
              onReact={(messageId, emoji) => runRoomAction('react', { messageId, emoji })}
              onVotePoll={(messageId, optionId) =>
                runRoomAction('votePoll', { messageId, optionId })
              }
            />
          </div>
        )}
      </div>

      {/* Mobile Left Drawer */}
      {mobileLeftOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 h-full relative z-10">
            <LeftSidebar
              profile={profile}
              publicRooms={publicRooms}
              currentRoom={currentRoom}
              muted={muted}
              onToggleMute={handleToggleMute}
              onEditProfile={() => setEditingProfile(true)}
              onRefreshRooms={refreshPublicRooms}
              onCreateRoom={handleCreateRoom}
              onJoinRoom={handleJoinRoom}
              onLeaveRoom={handleLeaveRoom}
              onToggleTestBots={() => runRoomAction('toggleTestBots')}
              unreadCounts={unreadCounts}
              onClearUnread={clearUnreadForRoom}
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileLeftOpen(false)}
            aria-label="닫기"
            className="flex-1 bg-black/65"
          />
        </div>
      )}

      {/* Mobile Right Drawer */}
      {mobileRightOpen && currentRoom && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <button
            type="button"
            onClick={() => setMobileRightOpen(false)}
            aria-label="닫기"
            className="flex-1 bg-black/65"
          />
          <div className="w-80 max-w-[85vw] h-full relative z-10 flex flex-col bg-[#16171c]">
            <button
              type="button"
              onClick={() => setMobileRightOpen(false)}
              className="absolute top-3 right-3 z-20 p-1.5 rounded-lg bg-white/10 text-zinc-200"
            >
              <X className="w-4 h-4" />
            </button>
            <RightSidebar
              room={currentRoom}
              myId={profile.id}
              activeTab={inGameRightTab}
              onTabChange={(t) => {
                setInGameRightTab(t);
                if (t === 'chat') setInGameUnreadChat(0);
              }}
              unreadChatCount={inGameUnreadChat}
              onToggleReady={() => runRoomAction('toggleReady')}
              onKick={(targetId) => runRoomAction('kick', { targetId })}
              onTransferHost={(targetId) => runRoomAction('transferHost', { targetId })}
              onSendMessage={(content) =>
                runRoomAction('chat', { content })
              }
              onDeleteMessage={(messageId) =>
                runRoomAction('deleteMessage', { messageId })
              }
              onReact={(messageId, emoji) => runRoomAction('react', { messageId, emoji })}
              onVotePoll={(messageId, optionId) =>
                runRoomAction('votePoll', { messageId, optionId })
              }
            />
          </div>
        </div>
      )}

      {/* Profile Edit Modal */}
      {editingProfile && (
        <OnboardingModal
          initialProfile={profile}
          onSave={handleSaveProfile}
          onClose={() => setEditingProfile(false)}
        />
      )}

      {/* Bottom-Left Discord Slide-In Notification Popup */}
      <NotificationToast
        notification={slideToast}
        onClickNotification={handleClickSlideNotification}
        onDismiss={() => setSlideToast(null)}
      />

      {/* Non-blocking System Error Toast (Top-Center so it never covers chat input) */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2.5 rounded-xl bg-[#232631] border border-rose-400/45 text-xs font-semibold text-zinc-100 shadow-2xl text-center">
          {toast}
        </div>
      )}
    </div>
  );
}

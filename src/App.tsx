import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, Menu, MessageSquare, Plus, Users, X } from 'lucide-react';
import {
  apiCreateRoom,
  apiGameAction,
  apiHeartbeat,
  apiJoinRoom,
  apiLeaveRoom,
  apiRoomAction,
  apiSyncRoom,
  fetchPublicRooms,
  pollRoom,
  sendLeaveBeacon,
} from './services/api';
import type { GameType, RoomClientState, RoomPublicSummary, UserProfile } from './types/game';
import { soundFX } from './utils/sound';
import {
  doesMessageMentionUser,
  LOW_SPEC_STORAGE_KEY,
  NOTIF_MODE_STORAGE_KEY,
  type NotifMode,
} from './utils/mentions';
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
import { PicoGame } from './components/games/PicoGame';
import { FarmGame } from './components/games/FarmGame';

const PROFILE_STORAGE_KEY = 'crown_lounge_profile_v1';
const ROOM_SESSION_KEY = 'diskord_current_room_v1';
const BASE_TITLE = 'Diskord — 실시간 소셜 게임 라운지';
const DISKORD_NOTIF_ICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#18191f"/><path d="M16 44h32v4H16zm2-6l-4-16 11 8 7-12 7 12 11-8-4 16z" fill="#f59e0b"/></svg>'
  );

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

function loadSavedRoomSnapshot(): RoomClientState | null {
  try {
    const raw = sessionStorage.getItem(ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RoomClientState;
    if (parsed && parsed.id && Array.isArray(parsed.players)) {
      return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function saveRoomSnapshotToSession(room: RoomClientState): void {
  try {
    sessionStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(room));
  } catch {
    // Ignore storage errors
  }
}

function clearRoomSnapshotFromSession(): void {
  try {
    sessionStorage.removeItem(ROOM_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(() => loadSavedProfile());
  const [editingProfile, setEditingProfile] = useState(false);
  const [publicRooms, setPublicRooms] = useState<RoomPublicSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<RoomClientState | null>(() =>
    loadSavedProfile() ? loadSavedRoomSnapshot() : null
  );
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => soundFX.muted);
  const [notifMode, setNotifMode] = useState<NotifMode>(() => {
    try {
      const saved = localStorage.getItem(NOTIF_MODE_STORAGE_KEY);
      if (saved === 'all' || saved === 'mentions' || saved === 'mute') return saved;
    } catch {
      // Ignore storage errors
    }
    return soundFX.notifMode;
  });
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const [lowSpecMode, setLowSpecMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LOW_SPEC_STORAGE_KEY);
      return saved === null ? true : saved !== '0';
    } catch {
      return true;
    }
  });

  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [inGameRightTab, setInGameRightTab] = useState<'chat' | 'members'>('chat');

  // Notification states
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [mentionCounts, setMentionCounts] = useState<Record<string, number>>({});
  const [inGameUnreadChat, setInGameUnreadChat] = useState(0);
  const [tabUnreadCount, setTabUnreadCount] = useState(0);
  const [slideToast, setSlideToast] = useState<MessageNotificationItem | null>(null);
  const [isWindowFocused, setIsWindowFocused] = useState<boolean>(() =>
    typeof document !== 'undefined' ? !document.hidden && document.hasFocus() : true
  );

  const roomRef = useRef<RoomClientState | null>(currentRoom);
  const publicRoomsRef = useRef<RoomPublicSummary[]>([]);
  const publicRoomsFingerprintRef = useRef<string>('');
  const activeRoomFingerprintRef = useRef<string>('');
  const lastSessionSaveAtRef = useRef<number>(0);
  const profileRef = useRef<UserProfile | null>(null);
  const notifModeRef = useRef<NotifMode>(notifMode);
  const inGameTabRef = useRef<'chat' | 'members'>('chat');
  const mobileRightRef = useRef(false);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const roomsBaselineDoneRef = useRef(false);
  const joinedRoomIdRef = useRef<string | null>(currentRoom?.id ?? null);
  const slideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatInFlightRef = useRef(false);
  const isSyncingPublicRef = useRef(false);
  const isPollingRoomRef = useRef(false);
  const lastActivityAtRef = useRef<number>(Date.now());
  const leaveBeaconSentRef = useRef(false);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const onClickNotificationRef = useRef<(notif: MessageNotificationItem) => void>(() => {});
  const processActiveRoomMessagesRef = useRef<
    (nextRoom: RoomClientState, isInitialJoin: boolean) => void
  >(() => {});
  const refreshPublicRoomsRef = useRef<() => Promise<void>>(async () => {});
  const showToastRef = useRef<(msg: string) => void>(() => {});

  profileRef.current = profile;
  notifModeRef.current = notifMode;
  inGameTabRef.current = inGameRightTab;
  mobileRightRef.current = mobileRightOpen;

  const applyRoomState = useCallback((nextRoom: RoomClientState | null) => {
    const prevRoom = roomRef.current;
    roomRef.current = nextRoom;

    if (!nextRoom) {
      activeRoomFingerprintRef.current = '';
      setCurrentRoom(null);
      return;
    }

    const gType = nextRoom.activeGame?.type ?? '';
    const isIsolatedCanvasGame = gType === 'pico' || gType === 'farm';

    const playersFp = nextRoom.players
      .map((p) => `${p.id}:${p.nickname}:${p.isReady ? 1 : 0}:${p.isBot ? 1 : 0}`)
      .join(',');
    const msgsFp = nextRoom.messages
      .slice(-15)
      .map(
        (m) =>
          `${m.id}:${Object.values(m.reactions).reduce((acc, arr) => acc + arr.length, 0)}:${
            m.poll ? m.poll.options.map((o) => o.voterIds.length).join('.') : ''
          }`
      )
      .join(',');
    const gamePhaseFp =
      nextRoom.activeGame && 'phase' in nextRoom.activeGame
        ? String((nextRoom.activeGame as { phase?: string }).phase ?? '')
        : '';
    const structuralFp = `${nextRoom.id}|${nextRoom.hostId}|${nextRoom.name}|${playersFp}|${nextRoom.messages.length}:${msgsFp}|${gType}:${gamePhaseFp}`;

    const nowMs = Date.now();
    const structureChanged = structuralFp !== activeRoomFingerprintRef.current;
    if (structureChanged || nowMs - lastSessionSaveAtRef.current >= 900) {
      lastSessionSaveAtRef.current = nowMs;
      saveRoomSnapshotToSession(nextRoom);
    }

    if (
      isIsolatedCanvasGame &&
      prevRoom?.id === nextRoom.id &&
      prevRoom?.activeGame?.type === gType &&
      !structureChanged
    ) {
      // Skip React re-render during active 60fps 2D canvas gameplay; rAF + 4Hz HUD read roomRef.current
      return;
    }

    activeRoomFingerprintRef.current = structuralFp;
    setCurrentRoom(nextRoom);
  }, []);

  // Re-hydrate & sync saved sessionStorage room on initial mount (after page refresh or cold start)
  useEffect(() => {
    const me = profileRef.current;
    const saved = roomRef.current;
    if (!me?.id || !saved?.id) return;
    processActiveRoomMessagesRef.current(saved, true);
    apiSyncRoom(saved, me)
      .then((synced) => {
        if (synced && roomRef.current?.id === synced.id) {
          processActiveRoomMessagesRef.current(synced, false);
          applyRoomState(synced);
        }
      })
      .catch((err: any) => {
        if (err?.kicked) {
          clearRoomSnapshotFromSession();
          applyRoomState(null);
          joinedRoomIdRef.current = null;
          showToastRef.current(err.message || '방장에 의해 퇴장되었습니다.');
        }
      });
  }, [applyRoomState]);

  useEffect(() => {
    soundFX.setNotifMode(notifMode);
  }, [notifMode]);

  useEffect(() => {
    try {
      localStorage.setItem(LOW_SPEC_STORAGE_KEY, lowSpecMode ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('low-spec-mode', lowSpecMode);
    }
  }, [lowSpecMode]);

  useEffect(() => {
    if (!notifMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setNotifMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifMenuOpen]);

  useEffect(() => {
    const markActive = () => {
      lastActivityAtRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);
  showToastRef.current = showToast;

  const isChatCurrentlyVisible = useCallback((room: RoomClientState | null): boolean => {
    if (!room) return false;
    if (!room.activeGame) return true; // Lobby Center Stage displays chat
    const isDesktop = typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
    if (isDesktop) {
      return inGameTabRef.current === 'chat';
    }
    return mobileRightRef.current && inGameTabRef.current === 'chat';
  }, []);

  const triggerIncomingNotification = useCallback(
    (item: MessageNotificationItem, isMentioned = false) => {
      const mode = notifModeRef.current;
      if (mode === 'mute') return;
      if (mode === 'mentions' && !isMentioned) return;

      soundFX.playNotificationChime();
      setSlideToast(item);
      if (slideTimerRef.current) clearTimeout(slideTimerRef.current);
      slideTimerRef.current = setTimeout(() => {
        setSlideToast((prev) => (prev?.id === item.id ? null : prev));
      }, 4500);

      const isHidden = typeof document !== 'undefined' && document.hidden;
      const unfocused =
        typeof document !== 'undefined' && (document.hidden || !document.hasFocus());
      if (unfocused) {
        setTabUnreadCount((n) => n + 1);
      }

      if (
        isHidden &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        !soundFX.notifMuted
      ) {
        try {
          const desktopNotif = new Notification(`${item.senderName} · #${item.roomName}`, {
            body: item.content,
            icon: DISKORD_NOTIF_ICON,
            tag: `diskord-${item.roomId}-${item.id}`,
          });
          desktopNotif.onclick = () => {
            try {
              window.focus();
              desktopNotif.close();
            } catch {
              // Ignore focus/close errors
            }
            onClickNotificationRef.current(item);
          };
        } catch {
          // Ignore browsers that block Notification construction
        }
      }
    },
    []
  );

  // Politely request browser Notification permission on first user interaction
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    let requested = false;
    const requestOnce = () => {
      if (requested) return;
      requested = true;
      window.removeEventListener('pointerdown', requestOnce);
      window.removeEventListener('keydown', requestOnce);
      try {
        if (Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
      } catch {
        // Ignore permission request errors
      }
    };
    window.addEventListener('pointerdown', requestOnce, { once: true });
    window.addEventListener('keydown', requestOnce, { once: true });
    return () => {
      window.removeEventListener('pointerdown', requestOnce);
      window.removeEventListener('keydown', requestOnce);
    };
  }, []);

  // Track browser tab/window focus, update document.title, and immediately re-sync on return
  useEffect(() => {
    const syncImmediatelyOnReturn = () => {
      const me = profileRef.current;
      const snapshot = roomRef.current;
      if (!me?.id) return;

      if (snapshot?.id) {
        apiHeartbeat(me.id, snapshot, me)
          .then((synced) => {
            if (synced && roomRef.current?.id === synced.id) {
              processActiveRoomMessagesRef.current(synced, false);
              applyRoomState(synced);
            }
          })
          .catch((err: any) => {
            if (err?.kicked) {
              clearRoomSnapshotFromSession();
              applyRoomState(null);
              joinedRoomIdRef.current = null;
              showToastRef.current(err.message || '방장에 의해 퇴장되었습니다.');
            }
          });
      } else {
        apiHeartbeat(me.id, null, me).catch(() => {});
      }
      refreshPublicRoomsRef.current().catch(() => {});
    };

    const handleFocusOrVisibility = () => {
      const focused = !document.hidden && document.hasFocus();
      setIsWindowFocused(focused);
      if (focused) {
        setTabUnreadCount(0);
        if (isChatCurrentlyVisible(roomRef.current)) {
          setInGameUnreadChat(0);
        }
      }
      if (!document.hidden) {
        syncImmediatelyOnReturn();
      }
    };

    const handleBlur = () => {
      setIsWindowFocused(false);
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);
    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
    };
  }, [applyRoomState, isChatCurrentlyVisible]);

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
    if (isSyncingPublicRef.current) return;
    isSyncingPublicRef.current = true;
    try {
      const myId = profileRef.current?.id;
      const myNick = profileRef.current?.nickname;
      const list = await fetchPublicRooms(myId);
      publicRoomsRef.current = list;
      const roomsFp = list
        .map(
          (r) =>
            `${r.id}:${r.name}:${r.playerCount}:${r.activeGameType ?? ''}:${
              r.recentMessages?.length ?? 0
            }:${r.recentMessages?.[r.recentMessages.length - 1]?.id ?? ''}`
        )
        .join('|');
      if (roomsFp !== publicRoomsFingerprintRef.current) {
        publicRoomsFingerprintRef.current = roomsFp;
        setPublicRooms(list);
      }

      const me = profileRef.current;
      const activeRoom = roomRef.current ?? (me ? loadSavedRoomSnapshot() : null);
      if (
        activeRoom &&
        me &&
        activeRoom.isPublic &&
        !list.some((r) => r.id === activeRoom.id)
      ) {
        // Cold serverless instance may not have this room yet; silently heal via sync_room
        apiSyncRoom(activeRoom, me)
          .then((synced) => {
            if (synced && (!roomRef.current || roomRef.current.id === synced.id)) {
              processActiveRoomMessagesRef.current(synced, roomRef.current?.id !== synced.id);
              applyRoomState(synced);
            }
          })
          .catch((syncErr: any) => {
            if (syncErr?.kicked) {
              clearRoomSnapshotFromSession();
              applyRoomState(null);
              joinedRoomIdRef.current = null;
              showToastRef.current(syncErr.message || '방장에 의해 퇴장되었습니다.');
            }
          });
      }

      const activeRoomId = activeRoom?.id;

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
        let mentionsForRoom = 0;
        let latestNew: RoomPublicSummary['recentMessages'] extends Array<infer U> | undefined
          ? U | null
          : null = null;
        let latestMentioned: RoomPublicSummary['recentMessages'] extends Array<infer U> | undefined
          ? U | null
          : null = null;

        for (const m of r.recentMessages ?? []) {
          if (!seenMsgIdsRef.current.has(m.id)) {
            seenMsgIdsRef.current.add(m.id);
            if (m.senderId !== myId && m.type !== 'system') {
              addedForRoom += 1;
              latestNew = m;
              if (doesMessageMentionUser(m.content, myNick)) {
                mentionsForRoom += 1;
                latestMentioned = m;
              }
            }
          }
        }

        if (mentionsForRoom > 0) {
          setMentionCounts((prev) => ({
            ...prev,
            [r.id]: (prev[r.id] ?? 0) + mentionsForRoom,
          }));
        }

        if (addedForRoom > 0 && (latestMentioned || latestNew)) {
          const targetMsg = latestMentioned ?? latestNew!;
          setUnreadCounts((prev) => ({
            ...prev,
            [r.id]: (prev[r.id] ?? 0) + addedForRoom,
          }));
          triggerIncomingNotification(
            {
              id: targetMsg.id,
              roomId: r.id,
              roomName: r.name,
              hasPassword: r.hasPassword,
              senderName: targetMsg.senderName,
              avatarColor: targetMsg.avatarColor || '#3b82f6',
              avatarEmoji: targetMsg.avatarEmoji || '💬',
              content: targetMsg.content,
            },
            mentionsForRoom > 0
          );
        }
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      isSyncingPublicRef.current = false;
    }
  }, [applyRoomState, triggerIncomingNotification]);

  refreshPublicRoomsRef.current = refreshPublicRooms;

  // Adaptive polling for public room browser (1.2s active, 3.5s idle or hidden) with inFlight lock
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const getDelayMs = () => {
      const hidden = typeof document !== 'undefined' && document.hidden;
      const idle = Date.now() - lastActivityAtRef.current > 15_000;
      return hidden || idle ? 3500 : 1200;
    };

    const schedule = () => {
      if (!active) return;
      timer = setTimeout(async () => {
        await refreshPublicRooms();
        schedule();
      }, getDelayMs());
    };

    refreshPublicRooms().finally(schedule);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [refreshPublicRooms]);

  // Background-safe Web Worker Keep-Alive (ticks every 3s even when tab is hidden/minimized)
  useEffect(() => {
    if (!profile?.id) return;

    const runKeepAliveHeartbeat = async () => {
      const me = profileRef.current;
      const isHidden = typeof document !== 'undefined' && document.hidden;
      if (!me?.id || heartbeatInFlightRef.current) return;
      if (!isHidden && isPollingRoomRef.current) return;
      heartbeatInFlightRef.current = true;
      const snapshot = roomRef.current;
      try {
        const synced = await apiHeartbeat(me.id, snapshot, me);
        if (synced && roomRef.current?.id === synced.id) {
          processActiveRoomMessagesRef.current(synced, false);
          applyRoomState(synced);
        }
        if (isHidden) {
          refreshPublicRoomsRef.current().catch(() => {});
        }
      } catch (err: any) {
        if (err?.kicked) {
          clearRoomSnapshotFromSession();
          applyRoomState(null);
          joinedRoomIdRef.current = null;
          showToastRef.current(err.message || '방장에 의해 퇴장되었습니다.');
          refreshPublicRoomsRef.current().catch(() => {});
        }
      } finally {
        heartbeatInFlightRef.current = false;
      }
    };

    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    let fallbackInterval: ReturnType<typeof setInterval> | null = null;

    try {
      const workerCode =
        'const t = setInterval(() => postMessage("tick"), 3000); self.addEventListener("close", () => clearInterval(t));';
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      workerUrl = URL.createObjectURL(blob);
      worker = new Worker(workerUrl);
      worker.onmessage = () => {
        runKeepAliveHeartbeat();
      };
    } catch {
      fallbackInterval = setInterval(runKeepAliveHeartbeat, 3000);
    }

    return () => {
      if (worker) worker.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      if (fallbackInterval) clearInterval(fallbackInterval);
    };
  }, [applyRoomState, profile?.id]);

  // Send explicit leave beacon only when the tab/window is actually closing (never on tab switch)
  useEffect(() => {
    const handleUnloadLeave = (e: Event) => {
      if ('persisted' in e && (e as PageTransitionEvent).persisted) return;
      if (leaveBeaconSentRef.current) return;
      const room = roomRef.current;
      const me = profileRef.current;
      if (room?.id && me?.id) {
        leaveBeaconSentRef.current = true;
        sendLeaveBeacon(room.id, me.id);
      }
    };
    const handlePageShow = () => {
      leaveBeaconSentRef.current = false;
    };

    window.addEventListener('pagehide', handleUnloadLeave);
    window.addEventListener('beforeunload', handleUnloadLeave);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pagehide', handleUnloadLeave);
      window.removeEventListener('beforeunload', handleUnloadLeave);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Process newly arrived messages in the active room
  const processActiveRoomMessages = useCallback(
    (nextRoom: RoomClientState, isInitialJoin: boolean) => {
      const myId = profileRef.current?.id;
      const myNick = profileRef.current?.nickname;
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
            const mentioned = doesMessageMentionUser(m.content, myNick);
            if (!chatVisible || !focused) {
              if (!chatVisible) {
                setInGameUnreadChat((prev) => prev + 1);
              }
              triggerIncomingNotification(
                {
                  id: m.id,
                  roomId: nextRoom.id,
                  roomName: nextRoom.name,
                  hasPassword: nextRoom.hasPassword,
                  senderName: m.senderName,
                  avatarColor: m.avatarColor || '#3b82f6',
                  avatarEmoji: m.avatarEmoji || '💬',
                  content: m.content,
                },
                mentioned
              );
            }
          }
        }
      }
    },
    [isChatCurrentlyVisible, triggerIncomingNotification]
  );
  processActiveRoomMessagesRef.current = processActiveRoomMessages;

  // Adaptive active-room poll (1.2s active, 3.5s idle or hidden) with strict inFlight lock
  useEffect(() => {
    if (!currentRoom?.id || !profile?.id) {
      joinedRoomIdRef.current = null;
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const getDelayMs = () => {
      const hidden = typeof document !== 'undefined' && document.hidden;
      const gType = roomRef.current?.activeGame?.type;
      if (!hidden && (gType === 'pico' || gType === 'farm')) {
        return 170;
      }
      const idle = Date.now() - lastActivityAtRef.current > 15_000;
      return hidden || idle ? 3500 : 1200;
    };

    const tick = async () => {
      if (!active) return;
      if (isPollingRoomRef.current) {
        timer = setTimeout(tick, getDelayMs());
        return;
      }
      const snapshot = roomRef.current;
      const me = profileRef.current;
      if (!snapshot?.id || !me?.id) return;

      isPollingRoomRef.current = true;
      try {
        const nextRoom = await pollRoom(snapshot.id, me.id);
        if (!active) return;
        const isInitial = joinedRoomIdRef.current !== nextRoom.id;
        joinedRoomIdRef.current = nextRoom.id;
        processActiveRoomMessages(nextRoom, isInitial);
        applyRoomState(nextRoom);
      } catch (err: any) {
        if (!active) return;
        if (err?.kicked) {
          clearRoomSnapshotFromSession();
          applyRoomState(null);
          joinedRoomIdRef.current = null;
          showToast(err.message || '방장에 의해 퇴장되었습니다.');
          refreshPublicRooms();
          return;
        }
        // Self-healing sync: restore activeRoom on cold serverless instance instead of kicking user out
        try {
          const synced = await apiSyncRoom(snapshot, me);
          if (!active) return;
          const isInitial = joinedRoomIdRef.current !== synced.id;
          joinedRoomIdRef.current = synced.id;
          processActiveRoomMessages(synced, isInitial);
          applyRoomState(synced);
        } catch (syncErr: any) {
          if (active && syncErr?.kicked) {
            clearRoomSnapshotFromSession();
            applyRoomState(null);
            joinedRoomIdRef.current = null;
            showToast(syncErr.message || '방장에 의해 퇴장되었습니다.');
            refreshPublicRooms();
            return;
          }
          // Otherwise keep currentRoom intact; never kick user out without explicit leave or kicked:true
        }
      } finally {
        isPollingRoomRef.current = false;
        if (active) {
          timer = setTimeout(tick, getDelayMs());
        }
      }
    };

    timer = setTimeout(tick, getDelayMs());
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [applyRoomState, currentRoom?.id, profile?.id, processActiveRoomMessages, refreshPublicRooms, showToast]);

  const clearUnreadForRoom = useCallback((roomId: string) => {
    setUnreadCounts((prev) => {
      if (!prev[roomId]) return prev;
      const next = { ...prev };
      delete next[roomId];
      return next;
    });
    setMentionCounts((prev) => {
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
      applyRoomState(room);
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
      applyRoomState(room);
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
    clearRoomSnapshotFromSession();
    applyRoomState(null);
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
  onClickNotificationRef.current = handleClickSlideNotification;

  const runRoomAction = useCallback(
    async (action: string, extra: Record<string, any> = {}) => {
      const snapshot = roomRef.current;
      const me = profileRef.current;
      if (!snapshot || !me) return;
      try {
        const updated = await apiRoomAction(action, snapshot.id, me.id, {
          ...extra,
          profile: me,
          roomSnapshot: snapshot,
        });
        processActiveRoomMessages(updated, false);
        applyRoomState(updated);
      } catch (err: any) {
        if (err?.kicked) {
          clearRoomSnapshotFromSession();
          applyRoomState(null);
          joinedRoomIdRef.current = null;
          showToast(err.message || '방장에 의해 퇴장되었습니다.');
          refreshPublicRooms();
          return;
        }
        showToast(err.message);
        throw err;
      }
    },
    [applyRoomState, processActiveRoomMessages, refreshPublicRooms, showToast]
  );

  const handleRematch = useCallback(() => runRoomAction('rematch'), [runRoomAction]);
  const handleEndGame = useCallback(() => runRoomAction('endGame'), [runRoomAction]);

  const runGameAction = async (subAction: string, extra: Record<string, any> = {}) => {
    if (!currentRoom || !profile) return;
    try {
      const updated = await apiGameAction(currentRoom.id, profile.id, subAction, {
        ...extra,
        profile,
        roomSnapshot: currentRoom,
      });
      processActiveRoomMessages(updated, false);
      applyRoomState(updated);
    } catch (err: any) {
      if (err?.kicked) {
        clearRoomSnapshotFromSession();
        applyRoomState(null);
        joinedRoomIdRef.current = null;
        showToast(err.message || '방장에 의해 퇴장되었습니다.');
        refreshPublicRooms();
        return;
      }
      showToast(err.message);
      throw err;
    }
  };

  const lastArcadeHudSyncRef = useRef(0);
  const runArcadeAction = useCallback(
    async (
      subAction: string,
      extra: Record<string, any> = {}
    ): Promise<RoomClientState | void> => {
      const snapshot = roomRef.current;
      const me = profileRef.current;
      if (!snapshot || !me) return;
      try {
        const updated = await apiGameAction(snapshot.id, me.id, subAction, {
          ...extra,
          profile: me,
          roomSnapshot: snapshot,
        });
        processActiveRoomMessages(updated, false);
        applyRoomState(updated);
        return updated;
      } catch (err: any) {
        if (err?.kicked) {
          clearRoomSnapshotFromSession();
          applyRoomState(null);
          joinedRoomIdRef.current = null;
          showToast(err.message || '방장에 의해 퇴장되었습니다.');
          refreshPublicRooms();
          return;
        }
        if (subAction !== 'sync') {
          showToast(err.message);
        }
        throw err;
      }
    },
    [applyRoomState, processActiveRoomMessages, refreshPublicRooms, showToast]
  );

  const handleToggleMute = () => {
    const next = !muted;
    soundFX.setMuted(next);
    setMuted(next);
  };

  const handleSelectNotifMode = (mode: NotifMode) => {
    setNotifMode(mode);
    soundFX.setNotifMode(mode);
    setNotifMenuOpen(false);
    if (mode !== 'mute') {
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
        <div className="flex flex-col items-center justify-center h-full p-6 bg-[#313338] overflow-y-auto">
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

    if (g.type === 'pico') {
      return (
        <PicoGame
          key={`${currentRoom.id}:pico`}
          latestRoomRef={roomRef}
          myId={profile.id}
          onAction={runArcadeAction}
          onRematch={handleRematch}
          onEndGame={handleEndGame}
        />
      );
    }

    if (g.type === 'farm') {
      return (
        <FarmGame
          key={`${currentRoom.id}:farm`}
          latestRoomRef={roomRef}
          myId={profile.id}
          onAction={runArcadeAction}
          onRematch={handleRematch}
          onEndGame={handleEndGame}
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
    <div
      className={`h-dvh w-screen overflow-hidden flex flex-col bg-[#1e1f22] text-zinc-100 ${
        lowSpecMode ? 'low-spec-mode' : ''
      }`}
    >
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
            mentionCounts={mentionCounts}
            onClearUnread={clearUnreadForRoom}
          />
        </div>

        {/* Center Column with Persistent Top Channel Bar (Desktop + Mobile) */}
        <div className="flex-1 min-w-0 h-full flex flex-col bg-[#313338]">
          <header className="h-14 px-3 sm:px-5 border-b border-white/7 bg-[#2b2d31] flex items-center justify-between gap-3 shrink-0">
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
                  <span className="text-zinc-400 font-bold">#</span>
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
              {/* Low-Spec Mode Toggle (Default ON) */}
              <button
                type="button"
                onClick={() => setLowSpecMode((prev) => !prev)}
                title="애니메이션 및 블러 효과를 꺼서 학교 노트북 렉을 줄입니다"
                className={`h-9 px-2.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lowSpecMode
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/25'
                    : 'bg-white/4 border-white/8 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span aria-hidden="true">⚡</span>
                <span className="hidden sm:inline">저사양 모드</span>
              </button>

              {/* 3-Mode Notification Selector (🔔 전체 알림 | @ 멘션만 | 🔕 알림 끄기) */}
              <div ref={notifMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifMenuOpen((prev) => !prev)}
                  title="알림 모드 설정"
                  className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    notifMode === 'mute'
                      ? 'bg-white/4 border-white/8 text-zinc-400 hover:text-zinc-200'
                      : notifMode === 'mentions'
                      ? 'bg-[#5865f2]/20 border-[#5865f2]/45 text-[#c9cdfb] hover:bg-[#5865f2]/30'
                      : 'bg-amber-500/12 border-amber-500/30 text-amber-200 hover:bg-amber-500/20'
                  }`}
                >
                  <span aria-hidden="true">
                    {notifMode === 'all' ? '🔔' : notifMode === 'mentions' ? '@' : '🔕'}
                  </span>
                  <span className="hidden sm:inline">
                    {notifMode === 'all'
                      ? '전체 알림'
                      : notifMode === 'mentions'
                      ? '멘션만'
                      : '알림 끄기'}
                  </span>
                </button>

                {notifMenuOpen && (
                  <div className="absolute right-0 top-11 z-40 w-60 rounded-xl bg-[#1e1f22] border border-white/12 shadow-2xl p-1.5 space-y-1">
                    <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400">
                      알림 설정
                    </div>
                    {(
                      [
                        {
                          id: 'all',
                          label: '🔔 전체 알림',
                          desc: '모든 메시지에 소리 및 팝업 알림',
                        },
                        {
                          id: 'mentions',
                          label: '@ 멘션만',
                          desc: '@내닉네임 또는 @everyone 멘션 시에만 알림',
                        },
                        {
                          id: 'mute',
                          label: '🔕 알림 끄기',
                          desc: '모든 알림음 및 팝업 무음',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = notifMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectNotifMode(opt.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#5865f2]/25 text-white border border-[#5865f2]/40'
                              : 'text-zinc-300 hover:bg-white/[0.06] border border-transparent'
                          }`}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between">
                            <span>{opt.label}</span>
                            {active && <span className="text-[10px] text-amber-300">선택됨</span>}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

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
              mentionCounts={mentionCounts}
              onClearUnread={clearUnreadForRoom}
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileLeftOpen(false)}
            aria-label="닫기"
            className="flex-1 bg-black/75"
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
            className="flex-1 bg-black/75"
          />
          <div className="w-80 max-w-[85vw] h-full relative z-10 flex flex-col bg-[#2b2d31]">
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

      {/* Bottom-Right Discord Slide-In Notification Popup */}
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

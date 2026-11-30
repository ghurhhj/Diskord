import type { RoomClientState, RoomPublicSummary, UserProfile } from '../types/game';

async function safeParseJsonResponse(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) {
    return { ok: false, error: `서버 응답이 비어 있습니다 (HTTP ${res.status})` };
  }
  try {
    return JSON.parse(text);
  } catch {
    const preview = text.replace(/\s+/g, ' ').trim().slice(0, 120);
    return {
      ok: false,
      error: `서버 응답을 해석할 수 없습니다 (HTTP ${res.status}): ${preview || '잘못된 응답'}`,
    };
  }
}

async function postApi<T = any>(payload: Record<string, any>): Promise<T> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse(res);
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || '요청 처리 중 오류가 발생했습니다.') as Error & {
      needsPassword?: boolean;
      kicked?: boolean;
      status?: number;
    };
    err.needsPassword = data.needsPassword;
    err.kicked = Boolean(data.kicked);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchPublicRooms(playerId?: string): Promise<RoomPublicSummary[]> {
  const url = playerId
    ? `/api/rooms?${new URLSearchParams({ playerId, userId: playerId }).toString()}`
    : '/api/rooms';
  const res = await fetch(url, { cache: 'no-store' });
  const data = await safeParseJsonResponse(res);
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || '방 목록을 불러오지 못했습니다.');
  }
  return data.rooms ?? [];
}

export type PollRoomResult =
  | { unchanged: true }
  | { unchanged: false; room: RoomClientState };

export async function pollRoom(
  roomId: string,
  playerId: string,
  fingerprint?: string
): Promise<PollRoomResult> {
  const params = new URLSearchParams({ roomId, playerId, userId: playerId });
  if (fingerprint) {
    params.set('fingerprint', fingerprint);
  }
  const res = await fetch(`/api/rooms?${params.toString()}`, { cache: 'no-store' });
  const data = await safeParseJsonResponse(res);
  if (res.ok && data && data.unchanged === true) {
    return { unchanged: true };
  }
  if (!res.ok || data.ok === false || !data.room) {
    const err = new Error(data.error || '방 상태를 가져오지 못했습니다.') as Error & {
      status?: number;
      kicked?: boolean;
    };
    err.status = res.status;
    err.kicked = Boolean(data.kicked);
    throw err;
  }
  return { unchanged: false, room: data.room };
}

export async function apiSyncRoom(
  room: RoomClientState,
  profile: UserProfile
): Promise<RoomClientState> {
  const data = await postApi<{ room: RoomClientState }>({
    action: 'sync_room',
    roomId: room.id,
    playerId: profile.id,
    userId: profile.id,
    profile,
    recentMessages: room.messages.slice(-30),
    deletedMessageIds: room.deletedMessageIds ?? [],
    closedGameIds: room.closedGameIds ?? [],
    roomSnapshot: room,
  });
  return data.room;
}

export async function apiSyncGame(
  room: RoomClientState,
  profile: UserProfile
): Promise<RoomClientState> {
  const data = await postApi<{ room: RoomClientState }>({
    action: 'sync_game',
    roomId: room.id,
    playerId: profile.id,
    userId: profile.id,
    profile,
    activeGame: room.activeGame,
    closedGameIds: room.closedGameIds ?? [],
    recentMessages: room.messages.slice(-30),
    deletedMessageIds: room.deletedMessageIds ?? [],
    roomSnapshot: room,
  });
  return data.room;
}

export async function apiCreateRoom(
  profile: UserProfile,
  options: { name: string; isPublic: boolean; maxPlayers: number; password?: string }
): Promise<RoomClientState> {
  const data = await postApi<{ room: RoomClientState }>({
    action: 'create',
    profile,
    options,
  });
  return data.room;
}

export async function apiJoinRoom(
  profile: UserProfile,
  options: { roomId?: string; inviteCode?: string; password?: string }
): Promise<RoomClientState> {
  const data = await postApi<{ room: RoomClientState }>({
    action: 'join',
    profile,
    options,
  });
  return data.room;
}

export async function apiLeaveRoom(roomId: string, playerId: string): Promise<void> {
  await postApi({ action: 'leave', roomId, playerId });
}

export async function apiHeartbeat(
  playerId: string,
  room?: RoomClientState | null,
  profile?: UserProfile | null
): Promise<RoomClientState | null> {
  const data = await postApi<{ room?: RoomClientState }>({
    action: 'heartbeat',
    roomId: room?.id,
    playerId,
    userId: playerId,
    profile: profile ?? undefined,
    recentMessages: room?.messages?.slice(-30),
    deletedMessageIds: room?.deletedMessageIds ?? undefined,
    closedGameIds: room?.closedGameIds ?? undefined,
    roomSnapshot: room ?? undefined,
  });
  return data.room ?? null;
}

export function sendLeaveBeacon(roomId: string, playerId: string): void {
  if (!roomId || !playerId) return;
  const payload = JSON.stringify({ action: 'leave', roomId, playerId });
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const queued = navigator.sendBeacon('/api/rooms', blob);
      if (queued) return;
    }
  } catch {
    // Fallback to keepalive fetch
  }
  try {
    fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore unload errors
  }
}

export async function apiRoomAction(
  action: string,
  roomId: string,
  playerId: string,
  extra: Record<string, any> = {}
): Promise<RoomClientState> {
  const data = await postApi<{ room: RoomClientState }>({
    action,
    roomId,
    playerId,
    ...extra,
  });
  return data.room;
}

export async function apiGameAction(
  roomId: string,
  playerId: string,
  subAction: string,
  extra: Record<string, any> = {}
): Promise<RoomClientState> {
  const data = await postApi<{ room: RoomClientState }>({
    action: 'gameAction',
    roomId,
    playerId,
    subAction,
    ...extra,
  });
  return data.room;
}

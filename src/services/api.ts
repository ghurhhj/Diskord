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
      status?: number;
    };
    err.needsPassword = data.needsPassword;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchPublicRooms(): Promise<RoomPublicSummary[]> {
  const res = await fetch('/api/rooms', { cache: 'no-store' });
  const data = await safeParseJsonResponse(res);
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || '방 목록을 불러오지 못했습니다.');
  }
  return data.rooms ?? [];
}

export async function pollRoom(roomId: string, playerId: string): Promise<RoomClientState> {
  const params = new URLSearchParams({ roomId, playerId });
  const res = await fetch(`/api/rooms?${params.toString()}`, { cache: 'no-store' });
  const data = await safeParseJsonResponse(res);
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || '방 상태를 가져오지 못했습니다.') as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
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

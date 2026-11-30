import { listPublicRooms, performRoomAction, pollRoomState } from './_engine/roomStore';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: any;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  json: (data: any) => any;
  setHeader: (name: string, value: string) => void;
}

function getQueryParam(
  query: Record<string, string | string[] | undefined> | undefined,
  key: string
): string | undefined {
  const val = query?.[key];
  if (Array.isArray(val)) return val[0];
  return val;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'GET') {
    const roomId = getQueryParam(req.query, 'roomId');
    const playerId = getQueryParam(req.query, 'playerId');

    if (roomId && playerId) {
      const result = pollRoomState(roomId, playerId);
      if (result.ok === false) {
        return res.status(result.status).json({ ok: false, error: result.error });
      }
      return res.status(200).json({ ok: true, room: result.room });
    }

    const rooms = listPublicRooms();
    return res.status(200).json({ ok: true, rooms });
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ ok: false, error: '잘못된 JSON 요청입니다.' });
      }
    }
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ ok: false, error: '요청 본문이 비어 있습니다.' });
    }

    const result = await performRoomAction(body);
    if (result.ok === false) {
      return res.status(result.status ?? 400).json({
        ok: false,
        error: result.error,
        needsPassword: result.needsPassword,
      });
    }

    return res.status(200).json(result);
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ ok: false, error: '허용되지 않은 HTTP 메서드입니다.' });
}

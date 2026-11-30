import { validateKoreanWord } from './_engine/koreanDict';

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

  let rawWord = '';
  if (req.method === 'GET') {
    rawWord = String(getQueryParam(req.query, 'word') ?? '');
  } else if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ ok: false, error: '잘못된 JSON 요청입니다.' });
      }
    }
    rawWord = String(body?.word ?? '');
  } else {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: '허용되지 않은 HTTP 메서드입니다.' });
  }

  const result = await validateKoreanWord(rawWord);
  return res.status(200).json({
    ok: true,
    valid: result.valid,
    word: result.word,
    source: result.source,
    error: result.valid ? undefined : '❌ 국어사전에 등재되지 않은 단어입니다!',
  });
}

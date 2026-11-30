export type NotifMode = 'all' | 'mentions' | 'mute';

export const NOTIF_MODE_STORAGE_KEY = 'diskord_notif_mode_v1';
export const LOW_SPEC_STORAGE_KEY = 'diskord_low_spec_mode_v1';

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function doesMessageMentionUser(
  content: string,
  myNickname?: string | null
): boolean {
  if (!content || !content.includes('@')) return false;
  if (/(?:^|\s)@everyone(?=$|\s|[.,!?;:)\]])/i.test(content)) {
    return true;
  }
  const cleanNick = (myNickname ?? '').trim();
  if (!cleanNick) return false;
  const nickRegex = new RegExp(
    `(?:^|\\s)@${escapeRegExp(cleanNick)}(?=$|\\s|[.,!?;:)\\]])`,
    'i'
  );
  return nickRegex.test(content);
}

export interface MentionTriggerMatch {
  query: string;
  startIndex: number;
  endIndex: number;
}

export function findMentionTrigger(
  value: string,
  cursorPos: number
): MentionTriggerMatch | null {
  const safeCursor = Math.max(0, Math.min(cursorPos, value.length));
  const before = value.slice(0, safeCursor);
  const match = before.match(/(?:^|\s)@([^\s@]*)$/);
  if (!match || match.index === undefined) return null;
  const atOffset = match[0].indexOf('@');
  if (atOffset === -1) return null;
  return {
    query: match[1] ?? '',
    startIndex: match.index + atOffset,
    endIndex: safeCursor,
  };
}

export interface TextSegment {
  type: 'text' | 'mention';
  text: string;
}

export function splitMentionSegments(
  text: string,
  knownNicknames: string[] = []
): TextSegment[] {
  if (!text || !text.includes('@')) {
    return [{ type: 'text', text }];
  }

  const uniqueNicks = Array.from(
    new Set(knownNicknames.map((n) => n.trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  const knownAlternatives = [
    'everyone',
    ...uniqueNicks.map((n) => escapeRegExp(n)),
  ].join('|');

  const mentionRegex = new RegExp(
    `(^|\\s)(@(?:${knownAlternatives}|[^\\s@]{1,24}))(?=$|\\s|[.,!?;:)\\]])`,
    'gi'
  );

  const segments: TextSegment[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = mentionRegex.exec(text)) !== null) {
    const leadingWs = m[1] ?? '';
    const mentionText = m[2] ?? '';
    const matchStart = m.index;
    const mentionStart = matchStart + leadingWs.length;

    if (mentionStart > lastIndex) {
      segments.push({
        type: 'text',
        text: text.slice(lastIndex, mentionStart),
      });
    }
    segments.push({
      type: 'mention',
      text: mentionText,
    });
    lastIndex = mentionStart + mentionText.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      text: text.slice(lastIndex),
    });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text }];
}

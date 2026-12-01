import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart2, Send, SmilePlus, Trash2 } from 'lucide-react';
import type { ChatMessage, Player } from '../types/game';
import {
  doesMessageMentionUser,
  findMentionTrigger,
  splitMentionSegments,
  type MentionTriggerMatch,
} from '../utils/mentions';

const QUICK_REACTIONS = ['👍', '😂', '🔥', '👑', '😮'];
const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"'`]+)/g;
const MAX_CLIPBOARD_GIF_BYTES = 1.5 * 1024 * 1024;
const DATA_GIF_REGEX = /^data:image\/gif;base64,[A-Za-z0-9+/=]+$/i;

function isAnimatedImageUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (/\.(gif|webp)$/i.test(parsed.pathname)) {
      return parsed.href;
    }
    // Support Tenor/Giphy direct GIF links that carry format in query or path segment
    const host = parsed.hostname.toLowerCase();
    if (
      (host.includes('giphy.com') || host.includes('tenor.com')) &&
      /\.gif($|[/?#])/i.test(parsed.href)
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function extractAnimatedUrls(content: string): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const matches = content.match(URL_SPLIT_REGEX) ?? [];
  for (const raw of matches) {
    const clean = raw.replace(/[.,!?;:)\]]+$/, '');
    const valid = isAnimatedImageUrl(clean);
    if (valid && !seen.has(valid)) {
      seen.add(valid);
      urls.push(valid);
    }
  }
  return urls;
}

function renderRichText(content: string, knownNicknames: string[]): React.ReactNode {
  if (!content) return null;
  const parts = content.split(URL_SPLIT_REGEX);
  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      let cleanUrl = part;
      let trailing = '';
      const trailingMatch = cleanUrl.match(/[.,!?;:)\]]+$/);
      if (trailingMatch) {
        trailing = trailingMatch[0];
        cleanUrl = cleanUrl.slice(0, -trailing.length);
      }
      try {
        const parsed = new URL(cleanUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return (
            <React.Fragment key={idx}>
              <a
                href={parsed.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-sky-400 hover:text-sky-300 underline underline-offset-2 break-all"
              >
                <span aria-hidden="true">🔗</span>
                <span>{cleanUrl}</span>
              </a>
              {trailing}
            </React.Fragment>
          );
        }
      } catch {
        // Fallback to plain text if invalid URL
      }
    }

    const segments = splitMentionSegments(part, knownNicknames);
    return (
      <React.Fragment key={idx}>
        {segments.map((seg, sIdx) =>
          seg.type === 'mention' ? (
            <span
              key={sIdx}
              className="inline-block bg-[#5865f2]/25 text-[#c9cdfb] font-semibold px-1 rounded"
            >
              {seg.text}
            </span>
          ) : (
            <React.Fragment key={sIdx}>{seg.text}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  });
}

function formatMessageTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

interface ChatMessageRowProps {
  msg: ChatMessage;
  myId: string;
  myNickname?: string;
  isHost: boolean;
  compact: boolean;
  knownNicknames: string[];
  reactOpen: boolean;
  deleting: boolean;
  canDelete: boolean;
  onToggleReactMenu: (msgId: string) => void;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onDelete?: (messageId: string) => void;
  onVotePoll: (messageId: string, optionId: string) => Promise<void>;
}

const ChatMessageRow = React.memo<ChatMessageRowProps>(
  ({
    msg,
    myId,
    myNickname,
    compact,
    knownNicknames,
    reactOpen,
    deleting,
    canDelete,
    onToggleReactMenu,
    onReact,
    onDelete,
    onVotePoll,
  }) => {
    if (msg.type === 'system') {
      return (
        <div className="flex items-center justify-center gap-2 py-1 text-xs text-zinc-400 text-center">
          <span className="h-px flex-1 bg-white/6" />
          <span className="px-2 leading-relaxed">{msg.content}</span>
          <span className="h-px flex-1 bg-white/6" />
        </div>
      );
    }

    if (msg.type === 'guess_correct') {
      return (
        <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span>
            <strong className="text-emerald-300">{msg.senderName}</strong> · {msg.content}
          </span>
          <span className="font-mono-tabular text-[11px] text-emerald-400/80 shrink-0">
            {formatMessageTime(msg.timestamp)}
          </span>
        </div>
      );
    }

    const isMentioned =
      msg.type === 'chat' && doesMessageMentionUser(msg.content, myNickname);
    const totalPollVotes = msg.poll
      ? msg.poll.options.reduce((acc, o) => acc + o.voterIds.length, 0)
      : 0;

    return (
      <div
        className={`group relative flex items-start gap-2.5 rounded-xl px-2.5 py-1.5 transition-colors ${
          isMentioned
            ? 'border-l-4 border-[#f0b232] bg-[#f0b232]/10 hover:bg-[#f0b232]/15'
            : 'hover:bg-white/[0.04]'
        }`}
      >
        <div
          className={`${compact ? 'w-7 h-7 text-sm' : 'w-9 h-9 text-base'} rounded-xl flex items-center justify-center shrink-0 mt-0.5`}
          style={{ backgroundColor: msg.avatarColor || '#3b82f6' }}
        >
          {msg.avatarEmoji || '👤'}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span
              className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-zinc-100 truncate`}
            >
              {msg.senderName}
            </span>
            <span className="font-mono-tabular text-[11px] text-zinc-500 shrink-0">
              {formatMessageTime(msg.timestamp)}
            </span>
          </div>

          {msg.type === 'poll' && msg.poll ? (
            <div className="mt-1.5 rounded-xl bg-[#2b2d31] border border-white/8 p-3 space-y-2 max-w-md">
              <div className="text-xs font-semibold text-amber-300">
                📊 {msg.poll.question}
              </div>
              <div className="space-y-1.5">
                {msg.poll.options.map((opt) => {
                  const voted = opt.voterIds.includes(myId);
                  const pct =
                    totalPollVotes > 0
                      ? Math.round((opt.voterIds.length / totalPollVotes) * 100)
                      : 0;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onVotePoll(msg.id, opt.id)}
                      className={`relative w-full text-left rounded-lg px-3 py-2 text-xs border overflow-hidden transition-colors cursor-pointer ${
                        voted
                          ? 'border-amber-400/50 text-zinc-100'
                          : 'border-white/8 text-zinc-300 hover:border-white/18'
                      }`}
                    >
                      <div
                        className={`absolute inset-y-0 left-0 transition-all ${
                          voted ? 'bg-amber-500/20' : 'bg-white/6'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <div className="relative flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {voted ? '✓ ' : ''}
                          {opt.text}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-zinc-400 shrink-0">
                          {opt.voterIds.length}표 ({pct}%)
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="text-[11px] text-zinc-500 font-mono-tabular">
                총 {totalPollVotes}명 참여
              </div>
            </div>
          ) : DATA_GIF_REGEX.test(msg.content.trim()) ? (
            <div className="mt-1.5">
              <img
                src={msg.content.trim()}
                alt="GIF"
                className="max-h-52 w-auto rounded-lg object-contain bg-black/20"
                loading="lazy"
              />
            </div>
          ) : (
            <div className="mt-0.5 space-y-1.5">
              <p
                className={`${compact ? 'text-xs' : 'text-sm'} text-zinc-200 break-words leading-relaxed whitespace-pre-wrap`}
              >
                {renderRichText(msg.content, knownNicknames)}
              </p>
              {extractAnimatedUrls(msg.content).map((gifUrl) => (
                <div key={gifUrl}>
                  <img
                    src={gifUrl}
                    alt="GIF"
                    className="max-h-52 w-auto rounded-lg object-contain bg-black/20"
                    loading="lazy"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Existing reactions */}
          {Object.keys(msg.reactions).length > 0 && (
            <div className="flex flex-wrap items-center gap-1 mt-1.5">
              {Object.entries(msg.reactions).map(([emoji, users]) => {
                const mine = users.includes(myId);
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onReact(msg.id, emoji)}
                    className={`h-6 px-2 rounded-md text-xs flex items-center gap-1 border transition-colors cursor-pointer ${
                      mine
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                        : 'bg-white/5 border-white/8 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{emoji}</span>
                    <span className="font-mono-tabular text-[11px]">{users.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Hover reaction & delete triggers */}
        <div className="opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity relative shrink-0 flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleReactMenu(msg.id)}
            title="반응 추가"
            className="w-7 h-7 rounded-lg bg-[#2b2d31] border border-white/10 text-zinc-400 hover:text-zinc-100 flex items-center justify-center cursor-pointer"
          >
            <SmilePlus className="w-3.5 h-3.5" />
          </button>
          {canDelete && onDelete && (
            <button
              type="button"
              disabled={deleting}
              onClick={() => onDelete(msg.id)}
              title="삭제"
              className="h-7 px-2 rounded-lg bg-[#2b2d31] border border-white/10 text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-40 flex items-center gap-1 text-[11px] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3 h-3" />
              {!compact && <span>삭제</span>}
            </button>
          )}
          {reactOpen && (
            <div className="absolute right-0 top-8 z-20 flex items-center gap-1 p-1 rounded-xl bg-[#1e1f22] border border-white/12 shadow-xl">
              {QUICK_REACTIONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    onReact(msg.id, em);
                    onToggleReactMenu(msg.id);
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-sm cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }
);
ChatMessageRow.displayName = 'ChatMessageRow';

interface MentionCandidate {
  id: string;
  nickname: string;
  label: string;
  sub: string;
  avatarEmoji: string;
  avatarColor: string;
}

interface ChatFeedProps {
  messages: ChatMessage[];
  myId: string;
  myNickname?: string;
  players?: Player[];
  isHost?: boolean;
  compact?: boolean;
  placeholder?: string;
  onSendMessage: (content: string) => Promise<void>;
  onDeleteMessage?: (messageId: string) => Promise<void>;
  onReact: (messageId: string, emoji: string) => Promise<void>;
  onVotePoll: (messageId: string, optionId: string) => Promise<void>;
  onOpenPollModal?: () => void;
}

export const ChatFeed: React.FC<ChatFeedProps> = ({
  messages,
  myId,
  myNickname,
  players = [],
  isHost = false,
  compact = false,
  placeholder = '메시지를 입력하세요...',
  onSendMessage,
  onDeleteMessage,
  onReact,
  onVotePoll,
  onOpenPollModal,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [pasteWarning, setPasteWarning] = useState<string | null>(null);
  const [reactOpenFor, setReactOpenFor] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [mentionTrigger, setMentionTrigger] = useState<MentionTriggerMatch | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pasteWarnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length]);

  const knownNicknames = useMemo(
    () => players.map((p) => p.nickname).filter(Boolean),
    [players]
  );

  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    if (!mentionTrigger) return [];
    const q = mentionTrigger.query.toLowerCase();
    const list: MentionCandidate[] = [
      {
        id: '__everyone__',
        nickname: 'everyone',
        label: '@everyone',
        sub: '현재 방의 모든 멤버에게 알림',
        avatarEmoji: '📢',
        avatarColor: '#5865f2',
      },
      ...players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        label: `@${p.nickname}`,
        sub: p.id === myId ? '나' : p.isBot ? 'AI 봇' : '참여 멤버',
        avatarEmoji: p.avatarEmoji,
        avatarColor: p.avatarColor,
      })),
    ];

    if (!q) return list;
    return list.filter(
      (item) =>
        item.nickname.toLowerCase().includes(q) ||
        (item.id === '__everyone__' && '전체'.includes(q))
    );
  }, [mentionTrigger, players, myId]);

  useEffect(() => {
    setMentionIdx(0);
  }, [mentionTrigger?.query, mentionTrigger?.startIndex]);

  const updateMentionTrigger = useCallback((val: string, cursor: number | null) => {
    if (cursor === null) {
      setMentionTrigger(null);
      return;
    }
    setMentionTrigger(findMentionTrigger(val, cursor));
  }, []);

  const applyMentionCandidate = useCallback(
    (candidate: MentionCandidate) => {
      if (!mentionTrigger) return;
      const before = input.slice(0, mentionTrigger.startIndex);
      const after = input.slice(mentionTrigger.endIndex);
      const inserted = `@${candidate.nickname} `;
      const nextValue = `${before}${inserted}${after}`;
      const nextCursorPos = before.length + inserted.length;
      setInput(nextValue);
      setMentionTrigger(null);
      requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextCursorPos, nextCursorPos);
        }
      });
    },
    [input, mentionTrigger]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setInput('');
    setMentionTrigger(null);
    try {
      await onSendMessage(text);
    } catch {
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = useCallback(
    async (msgId: string) => {
      if (!onDeleteMessage) return;
      setDeletingId(msgId);
      try {
        await onDeleteMessage(msgId);
      } finally {
        setDeletingId(null);
      }
    },
    [onDeleteMessage]
  );

  const handleToggleReactMenu = useCallback((msgId: string) => {
    setReactOpenFor((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!mentionTrigger || mentionCandidates.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setMentionIdx((prev) => (prev + 1) % mentionCandidates.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setMentionIdx((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const target = mentionCandidates[mentionIdx] ?? mentionCandidates[0];
      if (target) applyMentionCandidate(target);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setMentionTrigger(null);
    }
  };

  const showPasteWarning = useCallback((msg: string) => {
    setPasteWarning(msg);
    if (pasteWarnTimerRef.current) clearTimeout(pasteWarnTimerRef.current);
    pasteWarnTimerRef.current = setTimeout(() => {
      setPasteWarning((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (pasteWarnTimerRef.current) clearTimeout(pasteWarnTimerRef.current);
    };
  }, []);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLInputElement>) => {
      const items = e.clipboardData?.items;
      if (!items || sending) return;

      let gifFile: File | null = null;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type === 'image/gif') {
          gifFile = item.getAsFile();
          if (gifFile) break;
        }
      }
      if (!gifFile && e.clipboardData?.files) {
        for (let i = 0; i < e.clipboardData.files.length; i++) {
          const f = e.clipboardData.files[i];
          if (f.type === 'image/gif') {
            gifFile = f;
            break;
          }
        }
      }
      if (!gifFile) return;

      e.preventDefault();
      if (gifFile.size > MAX_CLIPBOARD_GIF_BYTES) {
        showPasteWarning('🚫 GIF는 1.5MB 이하만 붙여넣을 수 있습니다!');
        return;
      }

      const reader = new FileReader();
      reader.onload = async () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!DATA_GIF_REGEX.test(result)) {
          showPasteWarning('🚫 올바른 GIF 데이터만 붙여넣을 수 있습니다.');
          return;
        }
        setSending(true);
        try {
          await onSendMessage(result);
        } catch (err: any) {
          showPasteWarning(err?.message || 'GIF 전송에 실패했습니다.');
        } finally {
          setSending(false);
        }
      };
      reader.readAsDataURL(gifFile);
    },
    [onSendMessage, sending, showPasteWarning]
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      <div
        className={`flex-1 overflow-y-auto ${compact ? 'px-3 py-2.5 space-y-2' : 'px-5 py-4 space-y-3'}`}
      >
        {messages.map((msg) => (
          <ChatMessageRow
            key={msg.id}
            msg={msg}
            myId={myId}
            myNickname={myNickname}
            isHost={isHost}
            compact={compact}
            knownNicknames={knownNicknames}
            reactOpen={reactOpenFor === msg.id}
            deleting={deletingId === msg.id}
            canDelete={Boolean(onDeleteMessage && (msg.senderId === myId || isHost))}
            onToggleReactMenu={handleToggleReactMenu}
            onReact={onReact}
            onDelete={onDeleteMessage ? handleDelete : undefined}
            onVotePoll={onVotePoll}
          />
        ))}
        <div ref={endRef} />
      </div>

      {/* Composer with Floating @Mention Autocomplete Picker */}
      <div className="relative shrink-0">
        {mentionTrigger && mentionCandidates.length > 0 && (
          <div className="absolute left-3 right-3 bottom-full mb-2 z-30 rounded-xl bg-[#2b2d31] border border-white/12 shadow-2xl overflow-hidden">
            <div className="px-3 py-1.5 border-b border-white/8 text-[11px] font-semibold text-zinc-400 flex items-center justify-between">
              <span>멘션할 멤버 선택</span>
              <span className="font-mono-tabular text-[10px] text-zinc-500">
                ↑↓ 이동 · Enter/Tab 선택
              </span>
            </div>
            <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
              {mentionCandidates.map((cand, idx) => {
                const active = idx === mentionIdx;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyMentionCandidate(cand);
                    }}
                    onMouseEnter={() => setMentionIdx(idx)}
                    className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#5865f2]/25 text-white'
                        : 'text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-xs shrink-0"
                        style={{ backgroundColor: cand.avatarColor }}
                      >
                        {cand.avatarEmoji}
                      </span>
                      <span className="text-xs font-semibold truncate">{cand.label}</span>
                    </div>
                    <span className="text-[11px] text-zinc-400 shrink-0">{cand.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {pasteWarning && (
          <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-xs font-medium text-rose-200">
            {pasteWarning}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={`${compact ? 'p-2.5' : 'px-5 py-3.5'} border-t border-white/7 flex items-center gap-2 bg-[#2b2d31]`}
        >
          {onOpenPollModal && (
            <button
              type="button"
              onClick={onOpenPollModal}
              title="빠른 투표 만들기"
              className="h-10 w-10 rounded-xl bg-white/6 hover:bg-white/12 text-zinc-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <BarChart2 className="w-4 h-4" />
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              const val = e.target.value;
              setInput(val);
              updateMentionTrigger(val, e.target.selectionStart);
            }}
            onClick={(e) =>
              updateMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart)
            }
            onKeyUp={(e) => {
              if (
                e.key === 'ArrowDown' ||
                e.key === 'ArrowUp' ||
                e.key === 'Enter' ||
                e.key === 'Tab' ||
                e.key === 'Escape'
              ) {
                return;
              }
              updateMentionTrigger(e.currentTarget.value, e.currentTarget.selectionStart);
            }}
            onKeyDown={handleInputKeyDown}
            onPaste={handlePaste}
            maxLength={1000}
            placeholder={placeholder}
            className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#1e1f22] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="전송"
            className="h-10 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-semibold text-sm flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {!compact && <span>전송</span>}
          </button>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { BarChart2, Send, SmilePlus, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../types/game';

const QUICK_REACTIONS = ['👍', '😂', '🔥', '👑', '😮'];
const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"'`]+)/g;

function renderMessageWithLinks(content: string): React.ReactNode {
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
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

interface ChatFeedProps {
  messages: ChatMessage[];
  myId: string;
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
  const [reactOpenFor, setReactOpenFor] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setInput('');
    try {
      await onSendMessage(text);
    } catch {
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msgId: string) => {
    if (!onDeleteMessage || deletingId) return;
    setDeletingId(msgId);
    try {
      await onDeleteMessage(msgId);
    } finally {
      setDeletingId(null);
    }
  };

  const formatTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className={`flex-1 overflow-y-auto ${compact ? 'px-3 py-2.5 space-y-2' : 'px-5 py-4 space-y-3'}`}>
        {messages.map((msg) => {
          if (msg.type === 'system') {
            return (
              <div
                key={msg.id}
                className="flex items-center justify-center gap-2 py-1 text-xs text-zinc-400 text-center"
              >
                <span className="h-px flex-1 bg-white/6" />
                <span className="px-2 leading-relaxed">{msg.content}</span>
                <span className="h-px flex-1 bg-white/6" />
              </div>
            );
          }

          if (msg.type === 'guess_correct') {
            return (
              <div
                key={msg.id}
                className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2"
              >
                <span>
                  <strong className="text-emerald-300">{msg.senderName}</strong> · {msg.content}
                </span>
                <span className="font-mono-tabular text-[11px] text-emerald-400/80 shrink-0">
                  {formatTime(msg.timestamp)}
                </span>
              </div>
            );
          }

          const totalPollVotes = msg.poll
            ? msg.poll.options.reduce((acc, o) => acc + o.voterIds.length, 0)
            : 0;
          const canDelete = Boolean(onDeleteMessage && (msg.senderId === myId || isHost));

          return (
            <div
              key={msg.id}
              className="group relative flex items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-white/[0.03] transition-colors"
            >
              <div
                className={`${compact ? 'w-7 h-7 text-sm' : 'w-9 h-9 text-base'} rounded-xl flex items-center justify-center shrink-0 mt-0.5`}
                style={{ backgroundColor: msg.avatarColor || '#3b82f6' }}
              >
                {msg.avatarEmoji || '👤'}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-zinc-100 truncate`}>
                    {msg.senderName}
                  </span>
                  <span className="font-mono-tabular text-[11px] text-zinc-500 shrink-0">
                    {formatTime(msg.timestamp)}
                  </span>
                </div>

                {msg.type === 'poll' && msg.poll ? (
                  <div className="mt-1.5 rounded-xl bg-[#16181f] border border-white/8 p-3 space-y-2 max-w-md">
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
                ) : (
                  <p className={`${compact ? 'text-xs' : 'text-sm'} text-zinc-200 break-words leading-relaxed mt-0.5 whitespace-pre-wrap`}>
                    {renderMessageWithLinks(msg.content)}
                  </p>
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
                  onClick={() => setReactOpenFor(reactOpenFor === msg.id ? null : msg.id)}
                  title="반응 추가"
                  className="w-7 h-7 rounded-lg bg-[#22252e] border border-white/10 text-zinc-400 hover:text-zinc-100 flex items-center justify-center cursor-pointer"
                >
                  <SmilePlus className="w-3.5 h-3.5" />
                </button>
                {canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === msg.id}
                    onClick={() => handleDelete(msg.id)}
                    title="삭제"
                    className="h-7 px-2 rounded-lg bg-[#22252e] border border-white/10 text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 disabled:opacity-40 flex items-center gap-1 text-[11px] cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3" />
                    {!compact && <span>삭제</span>}
                  </button>
                )}
                {reactOpenFor === msg.id && (
                  <div className="absolute right-0 top-8 z-20 flex items-center gap-1 p-1 rounded-xl bg-[#1e2028] border border-white/12 shadow-xl">
                    {QUICK_REACTIONS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          onReact(msg.id, em);
                          setReactOpenFor(null);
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
        })}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className={`${compact ? 'p-2.5' : 'px-5 py-3.5'} border-t border-white/7 flex items-center gap-2 shrink-0 bg-[#14151a]`}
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
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder={placeholder}
          className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#1c1e26] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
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
  );
};

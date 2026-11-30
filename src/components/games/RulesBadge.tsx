import React, { useEffect, useState } from 'react';
import { BookOpen, X } from 'lucide-react';

interface RulesBadgeProps {
  title: string;
  rules: string[];
}

export const RulesBadge: React.FC<RulesBadgeProps> = ({ title, rules }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-8 px-2.5 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span>📖 공식 룰 보기</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#1a1c23] border border-white/12 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/8">
              <h3 className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <span>📖</span>
                <span>{title}</span>
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="닫기"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/8 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="space-y-2 text-xs leading-relaxed text-zinc-300">
              {rules.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono-tabular text-amber-400 font-bold shrink-0 mt-0.5">
                    {idx + 1}.
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

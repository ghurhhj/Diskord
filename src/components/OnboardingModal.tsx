import React, { useState } from 'react';
import { Crown, Check } from 'lucide-react';
import type { UserProfile } from '../types/game';

const AVATAR_COLORS = [
  '#e5a93c',
  '#3b82f6',
  '#10b981',
  '#f43f5e',
  '#8b5cf6',
  '#06b6d4',
  '#f97316',
  '#ec4899',
];

const AVATAR_EMOJIS = [
  '👑', '🦊', '🐱', '🐼', '🦁', '🐰', '🐺', '🐙',
  '🚀', '♟️', '🎨', '🎮', '⚡', '🌟', '🍀', '🔥',
];

interface OnboardingModalProps {
  initialProfile: UserProfile | null;
  onSave: (profile: UserProfile) => void;
  onClose?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialProfile,
  onSave,
  onClose,
}) => {
  const [nickname, setNickname] = useState(initialProfile?.nickname ?? '');
  const [avatarColor, setAvatarColor] = useState(
    initialProfile?.avatarColor ?? AVATAR_COLORS[0]
  );
  const [avatarEmoji, setAvatarEmoji] = useState(
    initialProfile?.avatarEmoji ?? AVATAR_EMOJIS[0]
  );
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nickname.trim();
    if (clean.length < 1 || clean.length > 16) {
      setError('닉네임은 1~16자 이내로 입력해주세요.');
      return;
    }
    const id =
      initialProfile?.id ??
      `user_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
    onSave({
      id,
      nickname: clean,
      avatarColor,
      avatarEmoji,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#1a1c23] border border-white/10 p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-100">
              {initialProfile ? '프로필 수정' : 'Diskord 입장'}
            </h2>
            <p className="text-xs text-zinc-400">
              사용할 닉네임과 아바타를 선택하세요
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Preview */}
          <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#131419] border border-white/5">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shrink-0 shadow-inner"
              style={{ backgroundColor: avatarColor }}
            >
              {avatarEmoji}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-100 truncate">
                {nickname.trim() || '닉네임 미리보기'}
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">
                로컬 프로필에 자동 저장됩니다
              </div>
            </div>
          </div>

          {/* Nickname */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              닉네임
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                setError('');
              }}
              maxLength={16}
              placeholder="예: 보드게임왕"
              autoFocus
              className="w-full h-11 px-3.5 rounded-xl bg-[#111216] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
            />
            {error && <p className="mt-1.5 text-xs text-rose-400">{error}</p>}
          </div>

          {/* Color picker */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              아바타 색상
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAvatarColor(color)}
                  aria-label={`색상 ${color}`}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-transform cursor-pointer ${
                    avatarColor === color
                      ? 'ring-2 ring-white scale-105'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: color }}
                >
                  {avatarColor === color && <Check className="w-4 h-4 text-white drop-shadow" />}
                </button>
              ))}
            </div>
          </div>

          {/* Emoji picker */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              아바타 아이콘
            </label>
            <div className="grid grid-cols-8 gap-1.5">
              {AVATAR_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatarEmoji(emoji)}
                  className={`h-10 rounded-lg text-lg flex items-center justify-center transition-colors cursor-pointer ${
                    avatarEmoji === emoji
                      ? 'bg-amber-500/20 border border-amber-400'
                      : 'bg-[#111216] border border-white/5 hover:bg-white/5'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-xl text-sm font-medium text-zinc-300 hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                취소
              </button>
            )}
            <button
              type="submit"
              className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {initialProfile ? '저장하기' : '라운지 입장하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { BookOpen, Flame, Sparkles, Star, Swords, X, Zap } from 'lucide-react';

export type CodexTabId = 'rules' | 'evolution' | 'synergy';

interface AuctionCodexModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: CodexTabId;
}

const EVOLUTION_EXAMPLES: Array<{
  baseIcon: string;
  baseName: string;
  awakenedIcon: string;
  awakenedName: string;
  desc: string;
  accent: string;
}> = [
  {
    baseIcon: '⚡',
    baseName: '연쇄 번개 오브 ★★★',
    awakenedIcon: '🌩️',
    awakenedName: '천벌의 뇌신창',
    desc: '다중 적에게 초고압 연쇄 뇌격이 꽂히며 광역 감전 피해를 입힙니다.',
    accent: 'border-sky-400/40 bg-sky-500/10 text-sky-200',
  },
  {
    baseIcon: '☄️',
    baseName: '메테오 소환서 ★★★',
    awakenedIcon: '🌋',
    awakenedName: '종말의 유성우',
    desc: '거대 운석이 연속 낙하해 아레나를 뒤흔드는 초대형 폭발을 일으킵니다.',
    accent: 'border-orange-400/40 bg-orange-500/10 text-orange-200',
  },
  {
    baseIcon: '🩸',
    baseName: '흡혈의 송곳니 ★★★',
    awakenedIcon: '🦇',
    awakenedName: '혈마왕의 폭발',
    desc: '압도적인 흡혈 회복과 함께 초과 생명력이 폭발하며 주변 적을 휩씁니다.',
    accent: 'border-rose-400/40 bg-rose-500/10 text-rose-200',
  },
  {
    baseIcon: '🌵',
    baseName: '가시 갑옷 ★★★',
    awakenedIcon: '🏰',
    awakenedName: '절대 반사 요새',
    desc: '피격 피해를 극대화해 되돌려주며 난공불락의 반사 결계를 전개합니다.',
    accent: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200',
  },
];

const SYNERGY_ROWS: Array<{
  id: string;
  badge: string;
  title: string;
  items: string[];
  set2: string;
  set3: string;
  borderCls: string;
  badgeCls: string;
}> = [
  {
    id: 'lightning',
    badge: '⚡ 번개',
    title: '초고속 연쇄 감전 세트',
    items: ['⚡ 연쇄 번개 오브', '🌪️ 회오리 부츠', '⚡ 신의 분노'],
    set2: '연쇄 번개 확률 +30% & 공격 속도 +25%',
    set3: '번개 피격 적 0.4초 기절 & 번개 피해 +50%',
    borderCls: 'border-sky-400/35 bg-sky-950/25',
    badgeCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  },
  {
    id: 'fire',
    badge: '🔥 화염',
    title: '화상 & 운석 폭격 세트',
    items: ['☄️ 메테오 소환서', '🔥 불사조의 깃털', '⚔️ 광전사의 전투도끼'],
    set2: '공격 시 3초 화상 도트 & 공격력 +25',
    set3: '전투 중 3.5초마다 메테오 자동 투하',
    borderCls: 'border-orange-400/35 bg-orange-950/25',
    badgeCls: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
  },
  {
    id: 'vamp',
    badge: '🩸 흡혈',
    title: '생존 & 혈액 보호막 세트',
    items: ['🩸 흡혈의 송곳니', '🛡️ 수호자의 성배', '❄️ 서리 방패', '💎 철벽의 룬 갑옷'],
    set2: '흡혈량 +20% & 최대 체력 +150',
    set3: '최대 체력 초과 회복량이 최대 50% 혈액 보호막으로 전환',
    borderCls: 'border-rose-400/35 bg-rose-950/25',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  },
  {
    id: 'gamble',
    badge: '🎲 도박',
    title: '치명타 & 골드 약탈 세트',
    items: ['🗡️ 암살자의 단검', '🌵 가시 갑옷', '👑 패왕의 왕관'],
    set2: '치명타 확률 +30% (2.3배 피해)',
    set3: '치명타 적중 시마다 전투 중 즉시 +5G 골드 약탈 (라운드당 최대 +40G)',
    borderCls: 'border-amber-400/35 bg-amber-950/25',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
];

export const AuctionCodexModal: React.FC<AuctionCodexModalProps> = ({
  open,
  onClose,
  initialTab = 'rules',
}) => {
  const [activeTab, setActiveTab] = useState<CodexTabId>(initialTab);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[#1b1d28] border border-amber-400/35 shadow-2xl overflow-hidden text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#222534] border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-amber-300 shrink-0" />
            <h3 className="text-sm sm:text-base font-extrabold text-zinc-100 truncate">
              📖 배신의 경매장 — 게임 방법 & 시너지 도감
            </h3>
            <span className="hidden sm:inline-block text-[11px] px-2 py-0.5 rounded bg-white/8 text-zinc-300 font-mono-tabular">
              단축키 H · ESC 닫기
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="도감 닫기"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Tab Switcher */}
        <div className="px-4 sm:px-5 pt-3 pb-2 bg-[#1e202d] border-b border-white/10 flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'rules'
                ? 'bg-amber-400 text-zinc-950 shadow-md shadow-amber-500/20'
                : 'bg-white/6 hover:bg-white/12 text-zinc-300 border border-white/10'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>🎮 게임 방법 & 조작법</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('evolution')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'evolution'
                ? 'bg-amber-400 text-zinc-950 shadow-md shadow-amber-500/20'
                : 'bg-white/6 hover:bg-white/12 text-zinc-300 border border-white/10'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>⭐ 3성 합체 진화 도감</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('synergy')}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
              activeTab === 'synergy'
                ? 'bg-amber-400 text-zinc-950 shadow-md shadow-amber-500/20'
                : 'bg-white/6 hover:bg-white/12 text-zinc-300 border border-white/10'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>🔥 4대 속성 시너지 세트표</span>
          </button>
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* TAB 1: STEP-BY-STEP RULES & CONTROLS */}
          {activeTab === 'rules' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-[#242736] border border-white/10 p-3.5 space-y-1.5">
                <div className="text-xs font-extrabold text-amber-300">
                  1단계 · 몬스터 선택 (키보드 1~8)
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  고유 패시브 & 필살기를 지닌 <strong className="text-white">8종의 몬스터</strong> 중 1마리를 선택합니다. 모든 참가자는 본체 체력 <strong className="text-emerald-300">100 HP</strong>, 초기 자금 <strong className="text-amber-300">200G</strong>로 시작합니다.
                </p>
              </div>

              <div className="rounded-xl bg-[#242736] border border-white/10 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-amber-300">
                  2단계 · 블라인드 경매 (약 12초 · 매 라운드 +100G 지급)
                </div>
                <ul className="space-y-1.5 text-xs text-zinc-200 leading-relaxed">
                  <li>
                    • <strong className="text-white">상자 입찰:</strong> 3~4개의 상자 중 1개를 골라 비공개 입찰합니다. (<span className="text-amber-300 font-semibold">← →</span> 상자 선택 / <span className="text-amber-300 font-semibold">↑ ↓</span> 10G 조절 / <span className="text-amber-300 font-semibold">Enter</span> 입찰 확정)
                  </li>
                  <li>
                    • <strong className="text-white">낙찰 규칙:</strong> 상자별 최고 입찰자 <strong className="text-emerald-300">1명만 획득</strong>! 유찰되어 아무것도 못 사면 골드는 100% 보존되고 <strong className="text-amber-300">위로 이자 +20G</strong>(도박냥 +35G)를 추가로 받습니다.
                  </li>
                  <li>
                    • <strong className="text-fuchsia-300">미스터리 암시장 상자:</strong> <strong className="text-amber-300">70% 확률</strong>로 전설 사기 유물, <strong className="text-rose-300">30% 확률</strong>로 악마의 저주 폭탄이 등장합니다. (슬라임 대왕만 단독 투시 가능!)
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-[#2a1f32] border border-fuchsia-400/35 p-3.5 space-y-1.5">
                <div className="text-xs font-extrabold text-fuchsia-300">
                  3단계 · 🃏 암시장 배신권 (B 키)
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed">
                  직전 전투 꼴찌(최하위 HP)에게 무료 지급됩니다! 경매 직후 <strong className="text-white">1등 상자와 내 상자를 강제 바꿔치기</strong>하거나, <strong className="text-rose-300">상대의 낙찰가를 2배로 뻥튀기</strong>해 골드를 태워버릴 수 있습니다.
                </p>
              </div>

              <div className="rounded-xl bg-[#242736] border border-white/10 p-3.5 space-y-2">
                <div className="text-xs font-extrabold text-amber-300">
                  4단계 · 원형 경기장 난투 & 필살기 (Space 키)
                </div>
                <ul className="space-y-1.5 text-xs text-zinc-200 leading-relaxed">
                  <li>
                    • <strong className="text-white">전원 동시 자동 난투:</strong> 약 10~12초 후 외곽 용암 장판이 중앙으로 축소되어 닿으면 큰 지속 피해를 입습니다.
                  </li>
                  <li>
                    • <strong className="text-sky-300">Space 필살기:</strong> 전투당 1회 직접 타이밍을 재서 발동할 수 있으며, 사용 후 <strong className="text-amber-300">다음 2라운드 동안 재충전(쿨타임: 2턴)</strong>됩니다.
                  </li>
                  <li>
                    • <strong className="text-white">순위별 본체 피해:</strong> 1등 <strong className="text-emerald-300">0 피해 (+40G 상금)</strong> · 2등 <strong className="text-amber-200">-10~15 HP</strong> (2인전 -20) · 3등 <strong className="text-orange-300">-20 HP</strong> · 4등 <strong className="text-rose-300">-30 HP</strong>.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-black/35 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-300">
                <span><strong className="text-amber-300">1~8</strong> 몬스터 픽</span>
                <span>·</span>
                <span><strong className="text-amber-300">←/→</strong> 상자 이동</span>
                <span>·</span>
                <span><strong className="text-amber-300">↑/↓</strong> 금액 조절</span>
                <span>·</span>
                <span><strong className="text-amber-300">Enter</strong> 입찰 확정</span>
                <span>·</span>
                <span><strong className="text-fuchsia-300">B</strong> 배신 발동</span>
                <span>·</span>
                <span><strong className="text-sky-300">Space</strong> 필살기</span>
                <span>·</span>
                <span><strong className="text-emerald-300">H</strong> 도감 열기/닫기</span>
              </div>
            </div>
          )}

          {/* TAB 2: 3-STAR EVOLUTION CODEX */}
          {activeTab === 'evolution' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#242736] border border-white/12 p-3 space-y-1">
                  <div className="text-xs font-extrabold text-zinc-200">★1 기본 단계 (1개)</div>
                  <div className="text-[11px] font-bold text-amber-300">1.0배 기본 능력치</div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    유물 고유 스탯과 기본 패시브 스킬 효과가 활성화됩니다.
                  </p>
                </div>

                <div className="rounded-xl bg-[#26293d] border border-sky-400/40 p-3 space-y-1">
                  <div className="text-xs font-extrabold text-sky-200">★★2 합체 진화 (2개)</div>
                  <div className="text-[11px] font-bold text-sky-300">능력치 2.2배 상승!</div>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    같은 유물 2개가 자동 합체되어 스탯이 <strong className="text-white">2.2배</strong>로 오르고 투사체·이펙트 크기가 확대됩니다.
                  </p>
                </div>

                <div className="rounded-xl bg-[#2e2236] border border-amber-400/60 p-3 space-y-1 shadow-lg shadow-amber-500/10">
                  <div className="text-xs font-extrabold text-amber-300">★★★3 초월 각성 (3개)</div>
                  <div className="text-[11px] font-bold text-rose-300">능력치 4.0배 폭증!</div>
                  <p className="text-[11px] text-zinc-200 leading-relaxed">
                    같은 유물 3개 달성 시 스탯이 <strong className="text-amber-300">4.0배 폭증</strong>하며 경기장을 뒤흔드는 <strong className="text-white">신화급 각성 패시브</strong>가 해금됩니다!
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-rose-500/12 border border-rose-400/45 p-3 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="text-xs font-extrabold text-rose-200">
                    ⚠️ 3성 임박 경고 시스템
                  </div>
                  <p className="text-[11px] text-zinc-200 leading-relaxed">
                    경매 중 특정 플레이어가 같은 유물을 이미 2개(<strong className="text-sky-300">★★2</strong>) 보유한 상태에서 동일 상자가 매물로 나오면 <strong className="text-rose-300">⚠️ 3성 임박 경고</strong>가 발동합니다! 라이벌의 <strong className="text-amber-300">★★★3 초월 각성</strong>을 막으려면 견제 입찰로 가로채거나 <strong className="text-fuchsia-300">배신권(B)</strong>으로 강탈하세요!
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-zinc-200 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  <span>대표 ★★★3 초월 각성 예시</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EVOLUTION_EXAMPLES.map((ex) => (
                    <div
                      key={ex.awakenedName}
                      className={`rounded-xl border p-3 space-y-1.5 ${ex.accent}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-zinc-300">
                          {ex.baseIcon} {ex.baseName}
                        </span>
                        <span className="text-amber-300">→</span>
                        <span className="font-extrabold text-white">
                          {ex.awakenedIcon} {ex.awakenedName}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-200 leading-relaxed">{ex.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: 4 ELEMENT SYNERGY TABLE */}
          {activeTab === 'synergy' && (
            <div className="space-y-3">
              <p className="text-xs text-zinc-300 leading-relaxed">
                같은 속성 태그를 가진 경매 유물을 <strong className="text-white">2개</strong> 또는 <strong className="text-amber-300">3개</strong> 모으면 난투 중 강력한 속성 세트 효과가 자동으로 발동합니다!
              </p>

              <div className="grid grid-cols-1 gap-2.5">
                {SYNERGY_ROWS.map((syn) => (
                  <div
                    key={syn.id}
                    className={`rounded-xl border p-3.5 space-y-2.5 ${syn.borderCls}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-lg border text-xs font-extrabold ${syn.badgeCls}`}
                        >
                          {syn.badge}
                        </span>
                        <span className="text-xs font-bold text-zinc-100">{syn.title}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {syn.items.map((it) => (
                          <span
                            key={it}
                            className="text-[10px] px-2 py-0.5 rounded-md bg-black/40 border border-white/10 text-zinc-200"
                          >
                            {it}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-black/35 border border-white/10 px-3 py-2">
                        <span className="font-extrabold text-sky-300 mr-1.5">(2세트)</span>
                        <span className="text-zinc-200">{syn.set2}</span>
                      </div>
                      <div className="rounded-lg bg-black/45 border border-amber-400/35 px-3 py-2">
                        <span className="font-extrabold text-amber-300 mr-1.5">(3세트)</span>
                        <span className="text-zinc-100 font-semibold">{syn.set3}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-[#222534] border-t border-white/10 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-zinc-400">
            도감 창을 열어도 진행 중인 경매·전투 타이머는 멈추지 않고 정상 진행됩니다.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            확인 (닫기)
          </button>
        </div>
      </div>
    </div>
  );
};

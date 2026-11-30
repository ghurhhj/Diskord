import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Palette,
  PenTool,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { CatchMindState, DrawStroke, Player } from '../../types/game';
import { soundFX } from '../../utils/sound';
import { RulesBadge } from './RulesBadge';

const BRUSH_COLORS = [
  '#111827',
  '#ef4444',
  '#f97316',
  '#facc15',
  '#22c55e',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
];

function renderStrokesToCanvas(
  canvas: HTMLCanvasElement | null,
  strokes: DrawStroke[],
  tempStroke?: DrawStroke | null
) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#fafaf9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const all = tempStroke ? [...strokes, tempStroke] : strokes;
  for (const s of all) {
    if (!s.points || s.points.length === 0) continue;
    ctx.strokeStyle = s.isEraser ? '#fafaf9' : s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const p0 = s.points[0];
    ctx.moveTo(p0.x * canvas.width, p0.y * canvas.height);
    if (s.points.length === 1) {
      ctx.lineTo(p0.x * canvas.width + 0.01, p0.y * canvas.height + 0.01);
    } else {
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * canvas.width, s.points[i].y * canvas.height);
      }
    }
    ctx.stroke();
  }
}

const StrokePreviewCanvas: React.FC<{ strokes: DrawStroke[]; className?: string }> = ({
  strokes,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    renderStrokesToCanvas(ref.current, strokes);
  }, [strokes]);

  return (
    <canvas
      ref={ref}
      width={800}
      height={500}
      className={`w-full aspect-[16/10] bg-[#fafaf9] rounded-xl border border-white/10 shadow-inner ${className}`}
    />
  );
};

interface CatchMindGameProps {
  game: CatchMindState;
  players: Player[];
  myId: string;
  isHost: boolean;
  serverNow?: number;
  onAction: (subAction: string, extra?: Record<string, any>) => Promise<void>;
  onSendChat?: (text: string) => Promise<void>;
  onRematch: () => Promise<void>;
  onEndGame: () => Promise<void>;
}

export const CatchMindGame: React.FC<CatchMindGameProps> = ({
  game,
  players,
  myId,
  isHost,
  serverNow,
  onAction,
  onRematch,
  onEndGame,
}) => {
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const [brushColor, setBrushColor] = useState('#111827');
  const [brushSize, setBrushSize] = useState(6);
  const [isEraser, setIsEraser] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [localStrokes, setLocalStrokes] = useState<DrawStroke[]>([]);
  const activeStrokeRef = useRef<DrawStroke | null>(null);
  const [textInput, setTextInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [now, setNow] = useState(Date.now());
  const clockOffsetRef = useRef<number>(serverNow ? Date.now() - serverNow : 0);
  const lastStepKeyRef = useRef<string>('');

  useEffect(() => {
    if (typeof serverNow === 'number' && serverNow > 0) {
      clockOffsetRef.current = Date.now() - serverNow;
    }
  }, [serverNow]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  // Reset local working state whenever a new relay step begins
  useEffect(() => {
    const stepKey = `${game.phase}_${game.step}`;
    if (lastStepKeyRef.current !== stepKey) {
      lastStepKeyRef.current = stepKey;
      setTextInput(game.myTask?.myText ?? '');
      setLocalStrokes(game.myTask?.myStrokes ?? []);
      activeStrokeRef.current = null;
      setDrawing(false);
      setErrorMsg('');
      if (game.phase === 'ALBUM') {
        soundFX.playWin();
      } else {
        soundFX.playAlert();
      }
    }
  }, [game.phase, game.step, game.myTask?.myText, game.myTask?.myStrokes]);

  useEffect(() => {
    if (game.phase === 'DRAW') {
      renderStrokesToCanvas(drawCanvasRef.current, localStrokes, activeStrokeRef.current);
    }
  }, [game.phase, localStrokes]);

  const adjustedNow = now - clockOffsetRef.current;
  const secondsLeft = Math.max(0, Math.ceil((game.phaseEndsAt - adjustedNow) / 1000));
  const myTask = game.myTask;
  const isParticipant = game.playerOrder.includes(myId);
  const submittedCount = game.submittedPlayerIds.length;
  const totalCount = game.playerOrder.length;

  const getNormPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return { x: 0.5, y: 0.5 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const canDraw = game.phase === 'DRAW' && isParticipant && !myTask?.submitted;

  const syncStrokesDraft = (strokes: DrawStroke[]) => {
    onAction('saveStrokes', { strokes }).catch(() => {});
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = getNormPos(e);
    const stroke: DrawStroke = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      color: brushColor,
      size: isEraser ? Math.max(14, brushSize * 2) : brushSize,
      isEraser,
      points: [pos],
    };
    activeStrokeRef.current = stroke;
    setDrawing(true);
    renderStrokesToCanvas(drawCanvasRef.current, localStrokes, stroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing || !canDraw || !activeStrokeRef.current) return;
    const pos = getNormPos(e);
    activeStrokeRef.current.points.push(pos);
    renderStrokesToCanvas(drawCanvasRef.current, localStrokes, activeStrokeRef.current);
  };

  const finishStroke = () => {
    if (!drawing || !activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setDrawing(false);
    const next = [...localStrokes, finished].slice(-220);
    setLocalStrokes(next);
    syncStrokesDraft(next);
  };

  const handleSubmitPromptOrGuess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || submitting || myTask?.submitted) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      soundFX.playPop();
      await onAction(game.phase === 'PROMPT' ? 'submitPrompt' : 'submitGuess', {
        text: textInput.trim(),
      });
    } catch (err: any) {
      setErrorMsg(err?.message || '제출에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDraw = async () => {
    if (submitting || myTask?.submitted) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      soundFX.playPop();
      await onAction('submitDraw', { strokes: localStrokes });
    } catch (err: any) {
      setErrorMsg(err?.message || '제출에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const books = game.books ?? [];
  const activeBook = books[game.albumBookIdx];
  const visibleEntries = activeBook
    ? activeBook.entries.slice(0, game.albumStepIdx + 1)
    : [];
  const isAtAlbumEnd =
    books.length > 0 &&
    game.albumBookIdx >= books.length - 1 &&
    Boolean(activeBook) &&
    game.albumStepIdx >= activeBook.entries.length - 1;
  const isAtAlbumStart = game.albumBookIdx === 0 && game.albumStepIdx === 0;

  const phaseTitle =
    game.phase === 'PROMPT'
      ? '1단계 · 비밀 제시어 작성'
      : game.phase === 'DRAW'
      ? `${game.step + 1}단계 · 릴레이 그림 그리기`
      : game.phase === 'GUESS'
      ? `${game.step + 1}단계 · 그림 보고 문장 추측하기`
      : '📖 갈틱폰 결과 앨범 공개';

  return (
    <div className="flex flex-col h-full bg-[#14151a] overflow-y-auto">
      {/* Top HUD */}
      <div className="px-5 py-3 border-b border-white/7 bg-[#181920] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold text-zinc-100">
            📞 갈틱폰 릴레이 · <span className="text-amber-300">{phaseTitle}</span>
          </span>
          {game.phase !== 'ALBUM' && (
            <span className="font-mono-tabular text-xs text-zinc-300">
              단계 {game.step + 1}/{game.totalSteps} · 완료 {submittedCount}/{totalCount}명
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <RulesBadge
            title="갈틱폰 릴레이 — 4단계 공식 룰"
            rules={[
              '1단계(30초): 각자 재미있는 제시어 문장을 비밀리에 작성해 "✅ 작성 완료"를 누릅니다.',
              '2단계(60초): 다른 사람이 쓴 문장을 받아 그림으로 표현한 뒤 "✅ 그리기 완료"를 누릅니다.',
              '3단계(30초): 다른 사람이 그린 그림만 보고 무슨 문장인지 추측해 "✅ 추측 완료"를 누릅니다.',
              '4단계(결과 앨범): 처음 제시어가 그림과 추측을 거치며 어떻게 변했는지 "다음 단계 ▶"로 함께 감상합니다!',
            ]}
          />
          {game.phase !== 'ALBUM' && (
            <span
              className={`font-mono-tabular text-xs px-2.5 py-1 rounded-lg bg-[#111216] border border-white/8 ${
                secondsLeft <= 7 ? 'text-rose-400 font-bold' : 'text-zinc-200'
              }`}
            >
              {secondsLeft}s
            </span>
          )}
          {isHost && (
            <button
              type="button"
              onClick={onEndGame}
              className="h-8 px-3 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              대기실로
            </button>
          )}
        </div>
      </div>

      {/* Participant Completion Strip */}
      {game.phase !== 'ALBUM' && (
        <div className="px-4 py-2 border-b border-white/6 bg-[#111217] flex items-center gap-2 overflow-x-auto shrink-0">
          <span className="text-[11px] font-semibold text-zinc-500 shrink-0">진행 현황:</span>
          {game.playerOrder.map((pid) => {
            const p = players.find((x) => x.id === pid);
            const done = game.submittedPlayerIds.includes(pid);
            return (
              <div
                key={pid}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs shrink-0 ${
                  done
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-[#1a1c24] border-white/8 text-zinc-300'
                }`}
              >
                <span>{p?.avatarEmoji ?? '🙂'}</span>
                <span className="font-medium">{p?.nickname ?? '참여자'}</span>
                <span className="text-[11px]">{done ? '✅' : '⏳'}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Main Stage */}
      <div className="flex-1 p-4 sm:p-6 flex flex-col items-center justify-center">
        {!isParticipant && game.phase !== 'ALBUM' ? (
          <div className="max-w-md w-full rounded-2xl bg-[#1a1c24] border border-white/10 p-6 text-center space-y-2">
            <div className="text-3xl">👀</div>
            <h3 className="text-base font-bold text-zinc-100">현재 관전 중입니다</h3>
            <p className="text-xs text-zinc-400">
              참여자들이 갈틱폰 릴레이를 진행하고 있습니다. 모든 단계가 끝나면 결과 앨범을 함께 볼 수 있습니다!
            </p>
          </div>
        ) : game.phase === 'PROMPT' ? (
          /* STEP 1: SECRET PROMPT INPUT */
          <div className="w-full max-w-lg rounded-3xl bg-[#1a1c24] border border-white/10 p-6 shadow-2xl space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center mx-auto text-amber-300">
                <Sparkles className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-zinc-100">
                친구들이 그릴 기발한 제시어를 적어주세요!
              </h3>
              <p className="text-xs text-zinc-400">
                예: &ldquo;라면 먹는 외계인&rdquo;, &ldquo;선글라스 낀 고양이&rdquo;, &ldquo;우산 쓰고 날아가는 펭귄&rdquo;
              </p>
            </div>

            {myTask?.submitted ? (
              <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/30 p-5 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto" />
                <div className="text-sm font-bold text-emerald-200">
                  제시어 작성 완료! ({submittedCount}/{totalCount}명)
                </div>
                <div className="text-xs text-zinc-300">
                  내 제시어: &ldquo;{myTask.myText ?? textInput}&rdquo;
                </div>
                <div className="text-[11px] text-zinc-400">
                  모두가 완료하면 자동으로 그리기 단계로 넘어갑니다.
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitPromptOrGuess} className="space-y-3">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  maxLength={60}
                  autoFocus
                  placeholder="재미있는 상황이나 문장을 입력하세요..."
                  className="w-full h-12 px-4 rounded-xl bg-[#111216] border border-white/12 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                />
                {errorMsg && (
                  <div className="text-xs text-rose-400 font-medium">{errorMsg}</div>
                )}
                <button
                  type="submit"
                  disabled={!textInput.trim() || submitting}
                  className="w-full h-11 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  ✅ 작성 완료
                </button>
              </form>
            )}
          </div>
        ) : game.phase === 'DRAW' ? (
          /* STEP 2: DRAWING CANVAS */
          <div className="w-full max-w-3xl space-y-3">
            <div className="rounded-2xl bg-[#1a1c24] border border-amber-400/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PenTool className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs text-zinc-400">그려야 할 문장:</span>
                <span className="text-base font-extrabold text-amber-300">
                  &ldquo;{myTask?.sourcePrompt ?? '...'}&rdquo;
                </span>
              </div>
              <button
                type="button"
                disabled={Boolean(myTask?.submitted) || submitting}
                onClick={handleSubmitDraw}
                className="h-9 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-zinc-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {myTask?.submitted ? '제출 완료됨' : '✅ 그리기 완료'}
              </button>
            </div>

            {myTask?.submitted ? (
              <div className="rounded-2xl bg-emerald-500/12 border border-emerald-400/30 p-6 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-300 mx-auto" />
                <div className="text-sm font-bold text-emerald-200">
                  그림 제출 완료! ({submittedCount}/{totalCount}명)
                </div>
                <p className="text-xs text-zinc-400">
                  다른 플레이어들이 그림을 마칠 때까지 잠시 기다려주세요.
                </p>
                <div className="max-w-md mx-auto">
                  <StrokePreviewCanvas strokes={myTask.myStrokes ?? localStrokes} />
                </div>
              </div>
            ) : (
              <>
                {/* Canvas */}
                <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#fafaf9] shadow-2xl">
                  <canvas
                    ref={drawCanvasRef}
                    width={800}
                    height={500}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishStroke}
                    onPointerCancel={finishStroke}
                    className="w-full aspect-[16/10] block touch-none cursor-crosshair"
                  />
                </div>

                {/* Drawing Toolbar */}
                <div className="rounded-2xl bg-[#1a1c24] border border-white/8 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Palette className="w-4 h-4 text-zinc-400 mr-1" />
                    {BRUSH_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setBrushColor(c);
                          setIsEraser(false);
                        }}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          !isEraser && brushColor === c
                            ? 'border-amber-400 scale-110'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`색상 ${c}`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {[4, 8, 14].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setBrushSize(sz)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
                          brushSize === sz
                            ? 'bg-amber-500/20 border border-amber-400'
                            : 'bg-white/5'
                        }`}
                        aria-label={`브러시 크기 ${sz}`}
                      >
                        <span
                          className="rounded-full bg-zinc-100"
                          style={{ width: sz + 2, height: sz + 2 }}
                        />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsEraser((v) => !v)}
                      className={`h-8 px-2.5 rounded-lg text-xs flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                        isEraser
                          ? 'bg-amber-500 text-zinc-950 font-semibold'
                          : 'bg-white/6 text-zinc-200'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5" /> 지우개
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = localStrokes.slice(0, -1);
                        setLocalStrokes(next);
                        syncStrokesDraft(next);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs text-zinc-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" /> 되돌리기
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalStrokes([]);
                        syncStrokesDraft([]);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs text-rose-300 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 전체 지우기
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : game.phase === 'GUESS' ? (
          /* STEP 3: GUESS FROM DRAWING */
          <div className="w-full max-w-2xl space-y-4">
            <div className="rounded-2xl bg-[#1a1c24] border border-white/10 p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-zinc-100">
                  🔍 이 그림은 무슨 문장을 표현한 걸까요?
                </h3>
                <span className="text-xs text-zinc-400 font-mono-tabular">
                  {secondsLeft}s 남음
                </span>
              </div>

              <StrokePreviewCanvas strokes={myTask?.sourceStrokes ?? []} />

              {myTask?.submitted ? (
                <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/30 p-4 text-center space-y-1">
                  <div className="text-sm font-bold text-emerald-200">
                    ✅ 추측 제출 완료! ({submittedCount}/{totalCount}명)
                  </div>
                  <div className="text-xs text-zinc-300">
                    내 추측: &ldquo;{myTask.myText ?? textInput}&rdquo;
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitPromptOrGuess} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    maxLength={60}
                    autoFocus
                    placeholder="그림을 보고 떠오르는 문장을 적어주세요..."
                    className="flex-1 h-11 px-4 rounded-xl bg-[#111216] border border-white/12 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={!textInput.trim() || submitting}
                    className="h-11 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-zinc-950 font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    ✅ 추측 완료
                  </button>
                </form>
              )}
              {errorMsg && (
                <div className="text-xs text-rose-400 font-medium">{errorMsg}</div>
              )}
            </div>
          </div>
        ) : (
          /* STEP 4: STORYBOARD RESULT ALBUM */
          <div className="w-full max-w-3xl space-y-4">
            <div className="rounded-2xl bg-[#1a1c24] border border-amber-400/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="text-base font-bold text-zinc-100">
                    📖 갈틱폰 결과 앨범 공개
                  </h3>
                  <p className="text-xs text-zinc-400">
                    &ldquo;다음 단계 ▶&rdquo; 버튼을 눌러 제시어가 어떻게 변했는지 순서대로 확인하세요!
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onRematch}
                  className="h-9 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 다시 하기
                </button>
                {isHost && (
                  <button
                    type="button"
                    onClick={onEndGame}
                    className="h-9 px-3.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    대기실로
                  </button>
                )}
              </div>
            </div>

            {/* Book Owner Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {books.map((bk, idx) => {
                const selected = idx === game.albumBookIdx;
                return (
                  <button
                    key={bk.ownerId}
                    type="button"
                    onClick={() => onAction('albumSelectBook', { bookIdx: idx })}
                    className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      selected
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#1a1c24] border-white/8 text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    <span>{bk.ownerEmoji}</span>
                    <span>{bk.ownerName}의 앨범</span>
                  </button>
                );
              })}
            </div>

            {/* Storyboard Timeline */}
            {activeBook && (
              <div className="rounded-3xl bg-[#181922] border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-white/7 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center text-base"
                      style={{ backgroundColor: activeBook.ownerColor }}
                    >
                      {activeBook.ownerEmoji}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-zinc-100">
                        {activeBook.ownerName}님의 스케치북
                      </div>
                      <div className="text-[11px] text-zinc-400 font-mono-tabular">
                        공개 단계 {Math.min(game.albumStepIdx + 1, activeBook.entries.length)} /{' '}
                        {activeBook.entries.length}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  {visibleEntries.map((entry, idx) => (
                    <div
                      key={`${entry.authorId}_${idx}`}
                      className="rounded-2xl bg-[#12131a] border border-white/8 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-base">{entry.authorEmoji}</span>
                          <span className="text-xs font-bold text-zinc-200">
                            {entry.authorName}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] font-semibold ${
                            entry.kind === 'prompt'
                              ? 'text-amber-300'
                              : entry.kind === 'draw'
                              ? 'text-sky-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {entry.kind === 'prompt'
                            ? '📝 최초 제시어'
                            : entry.kind === 'draw'
                            ? '🎨 그림'
                            : '🔍 추측 문장'}
                        </span>
                      </div>

                      {entry.kind === 'draw' ? (
                        <div className="max-w-lg">
                          <StrokePreviewCanvas strokes={entry.strokes ?? []} />
                        </div>
                      ) : (
                        <div className="px-4 py-3 rounded-xl bg-[#1a1c24] border border-white/8 text-base font-bold text-zinc-100">
                          &ldquo;{entry.text}&rdquo;
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Step-by-Step Navigation Controls */}
                <div className="flex items-center justify-between pt-2 border-t border-white/7">
                  <button
                    type="button"
                    disabled={isAtAlbumStart}
                    onClick={() => onAction('albumPrev')}
                    className="h-10 px-4 rounded-xl bg-white/6 hover:bg-white/12 disabled:opacity-35 text-xs font-semibold text-zinc-200 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" /> 이전 단계
                  </button>

                  <span className="text-xs text-zinc-400 font-mono-tabular">
                    앨범 {game.albumBookIdx + 1}/{books.length}
                  </span>

                  <button
                    type="button"
                    disabled={isAtAlbumEnd}
                    onClick={() => {
                      soundFX.playPop();
                      onAction('albumNext');
                    }}
                    className="h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-zinc-950 font-bold text-xs flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    다음 단계 ▶
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

import type { BombPromptKind, DrawStroke } from '../../src/types/game';
import { KOREAN_DICT_SET, KOREAN_NOUN_SET, registerKnownDictionaryWords } from './koreanDict';

export interface CatchMindWordItem {
  word: string;
  category: string;
  templateId: string;
}

export const CATCHMIND_WORDS: CatchMindWordItem[] = [
  { word: '사과', category: '음식', templateId: 'apple' },
  { word: '피자', category: '음식', templateId: 'pizza' },
  { word: '집', category: '장소', templateId: 'house' },
  { word: '자동차', category: '사물', templateId: 'car' },
  { word: '우산', category: '사물', templateId: 'umbrella' },
  { word: '고양이', category: '동물', templateId: 'cat' },
  { word: '태양', category: '자연', templateId: 'sun' },
  { word: '로켓', category: '우주', templateId: 'rocket' },
  { word: '왕관', category: '사물', templateId: 'crown' },
  { word: '나무', category: '자연', templateId: 'tree' },
  { word: '눈사람', category: '겨울', templateId: 'snowman' },
  { word: '물고기', category: '동물', templateId: 'fish' },
  { word: '별', category: '자연', templateId: 'star' },
  { word: '하트', category: '기호', templateId: 'heart' },
  { word: '컵', category: '사물', templateId: 'cup' },
  { word: '시계', category: '사물', templateId: 'clock' },
];

export const GARTIC_FALLBACK_PROMPTS: string[] = [
  '라면 먹는 외계인',
  '선글라스 낀 고양이',
  '우산 쓰고 날아가는 펭귄',
  '피자 배달하는 로켓',
  '왕관 쓴 사과',
  '춤추는 눈사람',
  '무지개 위 자동차',
  '커피 마시는 호랑이',
  '태양 아래 낮잠 자는 강아지',
  '우주에서 기타 치는 곰',
  '비 오는 날 떡볶이 먹는 사람',
  '스케이트 타는 문어',
];

export const GARTIC_BOT_GUESSES: string[] = [
  '외계인 라면 먹방',
  '선글라스 고양이',
  '하늘을 나는 집',
  '불타는 피자 조각',
  '왕관을 쓴 고양이',
  '우주 로켓 발사',
  '비 오는 날 우산',
  '웃고 있는 태양',
  '사과나무와 벌레',
  '신나게 달리는 동물',
];

export function buildBotDrawingStrokes(templateId: string): DrawStroke[] {
  const mk = (
    id: string,
    color: string,
    size: number,
    points: Array<[number, number]>
  ): DrawStroke => ({
    id,
    color,
    size,
    points: points.map(([x, y]) => ({ x, y })),
  });

  switch (templateId) {
    case 'apple':
      return [
        mk('s1', '#ef4444', 8, [
          [0.5, 0.3], [0.35, 0.28], [0.28, 0.45], [0.33, 0.68], [0.46, 0.75],
          [0.54, 0.75], [0.67, 0.68], [0.72, 0.45], [0.65, 0.28], [0.5, 0.3],
        ]),
        mk('s2', '#92400e', 6, [[0.5, 0.3], [0.52, 0.18]]),
        mk('s3', '#22c55e', 7, [[0.52, 0.2], [0.64, 0.16], [0.58, 0.25], [0.52, 0.2]]),
      ];
    case 'house':
      return [
        mk('s1', '#ef4444', 7, [[0.24, 0.46], [0.5, 0.2], [0.76, 0.46], [0.24, 0.46]]),
        mk('s2', '#f59e0b', 6, [[0.3, 0.46], [0.3, 0.78], [0.7, 0.78], [0.7, 0.46]]),
        mk('s3', '#92400e', 6, [[0.45, 0.78], [0.45, 0.58], [0.55, 0.58], [0.55, 0.78]]),
      ];
    case 'sun':
      return [
        mk('s1', '#facc15', 8, [
          [0.5, 0.32], [0.62, 0.38], [0.68, 0.5], [0.62, 0.62],
          [0.5, 0.68], [0.38, 0.62], [0.32, 0.5], [0.38, 0.38], [0.5, 0.32],
        ]),
        mk('s2', '#f97316', 5, [[0.5, 0.14], [0.5, 0.25]]),
        mk('s3', '#f97316', 5, [[0.5, 0.75], [0.5, 0.86]]),
        mk('s4', '#f97316', 5, [[0.14, 0.5], [0.25, 0.5]]),
        mk('s5', '#f97316', 5, [[0.75, 0.5], [0.86, 0.5]]),
      ];
    case 'umbrella':
      return [
        mk('s1', '#3b82f6', 8, [[0.22, 0.48], [0.32, 0.28], [0.5, 0.22], [0.68, 0.28], [0.78, 0.48], [0.22, 0.48]]),
        mk('s2', '#e4e4e7', 6, [[0.5, 0.22], [0.5, 0.74], [0.56, 0.8], [0.62, 0.74]]),
      ];
    case 'crown':
      return [
        mk('s1', '#f59e0b', 8, [
          [0.24, 0.68], [0.22, 0.34], [0.38, 0.52], [0.5, 0.26],
          [0.62, 0.52], [0.78, 0.34], [0.76, 0.68], [0.24, 0.68],
        ]),
        mk('s2', '#ef4444', 9, [[0.5, 0.56], [0.51, 0.56]]),
      ];
    case 'cat':
      return [
        mk('s1', '#e4e4e7', 6, [
          [0.34, 0.42], [0.32, 0.24], [0.44, 0.35], [0.56, 0.35], [0.68, 0.24], [0.66, 0.42],
          [0.7, 0.6], [0.58, 0.72], [0.42, 0.72], [0.3, 0.6], [0.34, 0.42],
        ]),
        mk('s2', '#38bdf8', 7, [[0.42, 0.5], [0.43, 0.5]]),
        mk('s3', '#38bdf8', 7, [[0.58, 0.5], [0.59, 0.5]]),
        mk('s4', '#f472b6', 5, [[0.22, 0.54], [0.34, 0.56]]),
        mk('s5', '#f472b6', 5, [[0.66, 0.56], [0.78, 0.54]]),
      ];
    case 'pizza':
      return [
        mk('s1', '#f59e0b', 8, [[0.5, 0.2], [0.26, 0.74], [0.74, 0.74], [0.5, 0.2]]),
        mk('s2', '#ef4444', 10, [[0.46, 0.48], [0.47, 0.48]]),
        mk('s3', '#ef4444', 10, [[0.56, 0.6], [0.57, 0.6]]),
        mk('s4', '#ef4444', 10, [[0.4, 0.64], [0.41, 0.64]]),
      ];
    case 'rocket':
      return [
        mk('s1', '#e4e4e7', 7, [[0.5, 0.16], [0.62, 0.36], [0.6, 0.68], [0.4, 0.68], [0.38, 0.36], [0.5, 0.16]]),
        mk('s2', '#ef4444', 7, [[0.38, 0.56], [0.26, 0.72], [0.4, 0.68]]),
        mk('s3', '#ef4444', 7, [[0.62, 0.56], [0.74, 0.72], [0.6, 0.68]]),
        mk('s4', '#f97316', 8, [[0.45, 0.72], [0.5, 0.86], [0.55, 0.72]]),
      ];
    default:
      return [
        mk('s1', '#f59e0b', 7, [
          [0.5, 0.22], [0.66, 0.36], [0.68, 0.58], [0.5, 0.74], [0.32, 0.58], [0.34, 0.36], [0.5, 0.22],
        ]),
        mk('s2', '#38bdf8', 6, [[0.42, 0.46], [0.58, 0.46], [0.5, 0.6], [0.42, 0.46]]),
      ];
  }
}

export interface BombPrompt {
  kind: BombPromptKind;
  display: string;
  subtext: string;
  answerCheck: (input: string) => boolean;
  sampleAnswers: string[];
}

const PREFIX_PROMPTS: Array<{ prefix: string; samples: string[] }> = [
  { prefix: '사', samples: ['사과', '사자', '사랑', '사전', '사탕', '사진'] },
  { prefix: '바', samples: ['바다', '바나나', '바람', '바지', '바위'] },
  { prefix: '고', samples: ['고양이', '고구마', '고래', '고민', '고추'] },
  { prefix: '마', samples: ['마음', '마법', '마을', '마스크', '마피아'] },
  { prefix: '하', samples: ['하늘', '하마', '하루', '하트', '하교'] },
  { prefix: '우', samples: ['우주', '우산', '우유', '우정', '우리'] },
  { prefix: '카', samples: ['카메라', '카드', '카페', '카레', '카카오'] },
  { prefix: '기', samples: ['기차', '기린', '기억', '기분', '기타'] },
  { prefix: '도', samples: ['도시', '도서관', '도넛', '도움', '도장'] },
  { prefix: '수', samples: ['수박', '수영', '수학', '수업', '수저'] },
];

const CHOSUNG_MAP: Record<string, string[]> = {
  ㄱ: ['ㄱ', 'ㄲ'],
  ㄴ: ['ㄴ'],
  ㄷ: ['ㄷ', 'ㄸ'],
  ㄹ: ['ㄹ'],
  ㅁ: ['ㅁ'],
  ㅂ: ['ㅂ', 'ㅃ'],
  ㅅ: ['ㅅ', 'ㅆ'],
  ㅇ: ['ㅇ'],
  ㅈ: ['ㅈ', 'ㅉ'],
  ㅊ: ['ㅊ'],
  ㅋ: ['ㅋ'],
  ㅌ: ['ㅌ'],
  ㅍ: ['ㅍ'],
  ㅎ: ['ㅎ'],
};

const CHOSUNG_LIST = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

function getChosung(word: string): string {
  let out = '';
  for (const ch of word) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = Math.floor((code - 0xac00) / 588);
      out += CHOSUNG_LIST[idx];
    } else {
      out += ch;
    }
  }
  return out;
}

const CHOSUNG_PROMPTS: Array<{ chosung: string; samples: string[] }> = [
  { chosung: 'ㄱㅈ', samples: ['감자', '과자', '가족', '김장', '구조', '공주', '거짓'] },
  { chosung: 'ㅅㄱ', samples: ['사과', '시간', '세계', '소금', '수건', '선물', '성공'] },
  { chosung: 'ㅂㄴ', samples: ['비누', '분노', '바늘', '배낭', '봄날'] },
  { chosung: 'ㅎㄱ', samples: ['한국', '학교', '한강', '황금', '해골'] },
  { chosung: 'ㅇㄹ', samples: ['오리', '우리', '유리', '여름', '얼음', '요리'] },
  { chosung: 'ㅁㅈ', samples: ['모자', '문자', '문제', '먼지', '맥주'] },
];

export function generateBombPrompt(): {
  kind: BombPromptKind;
  display: string;
  subtext: string;
  expectedTarget: string; // serialized validator token
  sampleAnswers: string[];
} {
  const roll = Math.random();
  if (roll < 0.38) {
    const a = Math.floor(Math.random() * 45) + 12;
    const b = Math.floor(Math.random() * 35) + 8;
    const isMul = Math.random() < 0.35;
    if (isMul) {
      const m1 = Math.floor(Math.random() * 11) + 4;
      const m2 = Math.floor(Math.random() * 9) + 3;
      return {
        kind: 'math',
        display: `${m1} × ${m2}`,
        subtext: '정답 숫자를 입력하세요!',
        expectedTarget: `math:${m1 * m2}`,
        sampleAnswers: [String(m1 * m2)],
      };
    }
    return {
      kind: 'math',
      display: `${a} + ${b}`,
      subtext: '정답 숫자를 입력하세요!',
      expectedTarget: `math:${a + b}`,
      sampleAnswers: [String(a + b)],
    };
  }

  if (roll < 0.72) {
    const pick = PREFIX_PROMPTS[Math.floor(Math.random() * PREFIX_PROMPTS.length)];
    return {
      kind: 'prefix',
      display: `"${pick.prefix}" 시작 단어`,
      subtext: `'${pick.prefix}'(으)로 시작하는 2글자 이상 단어`,
      expectedTarget: `prefix:${pick.prefix}`,
      sampleAnswers: pick.samples,
    };
  }

  const pick = CHOSUNG_PROMPTS[Math.floor(Math.random() * CHOSUNG_PROMPTS.length)];
  return {
    kind: 'chosung',
    display: `초성 "${pick.chosung}"`,
    subtext: '초성에 맞는 2글자 단어를 입력하세요!',
    expectedTarget: `chosung:${pick.chosung}`,
    sampleAnswers: pick.samples,
  };
}

export function validateBombAnswer(expectedTarget: string, rawInput: string): boolean {
  const input = rawInput.trim();
  if (!input) return false;
  const [kind, target] = expectedTarget.split(':');
  if (kind === 'math') {
    return input === target;
  }
  if (kind === 'prefix') {
    return input.length >= 2 && input.startsWith(target) && /^[가-힣]+$/.test(input);
  }
  if (kind === 'chosung') {
    if (input.length !== target.length || !/^[가-힣]+$/.test(input)) return false;
    const cs = getChosung(input);
    for (let i = 0; i < target.length; i++) {
      const allowed = CHOSUNG_MAP[target[i]] ?? [target[i]];
      if (!allowed.includes(cs[i])) return false;
    }
    return true;
  }
  return false;
}

/* ==================== KOREAN WORD CHAIN (끝말잇기 & 두음법칙) ==================== */

export const DUEUM_MAP: Record<string, string> = {
  // ㄴ -> ㅇ
  녀: '여', 뇨: '요', 뉴: '유', 니: '이',
  년: '연', 념: '염', 녕: '영',
  // ㄹ -> ㅇ
  랴: '야', 려: '여', 례: '예', 료: '요', 류: '유', 리: '이',
  량: '양', 력: '역', 련: '연', 렬: '열', 렴: '염', 렵: '엽', 령: '영',
  립: '입', 린: '인', 림: '임', 릴: '일', 릭: '익', 릿: '잇', 링: '잉',
  륭: '융',
  // ㄹ -> ㄴ
  라: '나', 락: '낙', 란: '난', 랄: '날', 람: '남', 랍: '납', 랑: '낭', 래: '내', 랭: '냉',
  로: '노', 록: '녹', 론: '논', 롱: '농', 뇌: '뇌', 뢰: '뇌',
  루: '누', 룩: '눅', 룬: '눈', 룰: '눌',
  르: '느', 륵: '늑', 른: '는', 를: '늘', 름: '늠', 릉: '능',
};

export function getAllowedWordChainStarts(lastChar: string): string[] {
  const code = lastChar.charCodeAt(0);
  let dueum = DUEUM_MAP[lastChar];

  if (code >= 0xac00 && code <= 0xd7a3) {
    const offset = code - 0xac00;
    const cho = Math.floor(offset / 588);
    const jung = Math.floor((offset % 588) / 28);
    const jong = offset % 28;

    // ㄴ + (ㅕ, ㅛ, ㅠ, ㅣ) -> ㅇ
    if (cho === 2 && (jung === 6 || jung === 12 || jung === 17 || jung === 20)) {
      dueum = String.fromCharCode(0xac00 + (11 * 21 + jung) * 28 + jong);
    }
    // ㄹ + (ㅑ, ㅕ, ㅖ, ㅛ, ㅠ, ㅣ) -> ㅇ
    else if (
      cho === 5 &&
      (jung === 2 || jung === 6 || jung === 7 || jung === 12 || jung === 17 || jung === 20)
    ) {
      dueum = String.fromCharCode(0xac00 + (11 * 21 + jung) * 28 + jong);
    }
    // ㄹ + (ㅏ, ㅐ, ㅗ, ㅚ, ㅜ, ㅡ) -> ㄴ
    else if (
      cho === 5 &&
      (jung === 0 || jung === 1 || jung === 8 || jung === 11 || jung === 13 || jung === 18)
    ) {
      dueum = String.fromCharCode(0xac00 + (2 * 21 + jung) * 28 + jong);
    }
  }

  return dueum && dueum !== lastChar ? [lastChar, dueum] : [lastChar];
}

export const WORDCHAIN_STARTERS: string[] = [
  '사과', '바나나', '고양이', '컴퓨터', '도서관', '자동차', '비행기',
  '무지개', '자전거', '카메라', '피아노', '하늘', '우주선', '초콜릿',
  '선물', '노트북', '호랑이', '수박', '도토리', '거울', '소나무', '사다리',
  '바다', '바람', '기차',
];

export const MANNER_DEAD_END_SYLLABLES = new Set<string>([
  '녘', '늄', '듐', '뮴', '븀', '슘', '튬', '픔', '릇', '렁', '릎', '꾼',
  '쭝', '갹', '겍', '켁', '퀙', '괵', '끅', '늣', '듁', '띡', '룟', '뮷',
  '븟', '슙', '읗', '쥑', '찎', '튁', '픗', '흣', '슭', '읔', '튐', '낏',
  '랃', '븨', '슳', '짯', '킃', '퓐', '숌', '쓔', '씅', '얖', '옘', '왐',
  '윱', '쟘', '좍', '줴', '쭴', '쯩', '챰', '촙', '췹', '큿', '턺', '텤',
  '퇘', '팃', '퍈', '펲', '퐈', '푤', '퓔', '흴',
]);

export function isMannerDeadEndChar(ch: string): boolean {
  return MANNER_DEAD_END_SYLLABLES.has(ch);
}

export function getWordChainPoints(wordLength: number): number {
  if (wordLength >= 6) return 150;
  if (wordLength === 5) return 90;
  if (wordLength === 4) return 50;
  if (wordLength === 3) return 25;
  return 10;
}

export const WORDCHAIN_BOT_POOL: string[] = [
  '사과', '과자', '자전거', '거울', '울타리', '리본', '이발소', '소나무', '무지개', '개구리',
  '바나나', '나비', '비행기', '기차', '차표', '표범', '범고래', '래퍼', '퍼즐', '즐거움',
  '고양이', '이야기', '기린', '인형', '형광등', '등대', '대나무', '무궁화', '화분', '분수',
  '컴퓨터', '터널', '널뛰기', '기억', '억새', '새우', '우산', '산책', '책상', '상어',
  '도서관', '관람차', '차고', '고구마', '마음', '음악', '악기', '기타', '타이어', '어묵',
  '자동차', '동화', '화요일', '일기', '기분', '분필', '필통', '통나무', '무대', '대통령',
  '하늘', '늘보', '보물', '물고기', '기상청', '청소기', '기적', '적금', '금요일', '일출',
  '피아노', '노래', '래디시', '시계', '계단', '단추', '추억', '억양', '양말', '말풍선',
  '선물', '물감', '감자', '자두', '두부', '부채', '채소', '소라', '라디오', '오리',
  '나팔', '팔찌', '찌개', '개미', '미술관', '관객', '객실', '실수', '수박', '박수',
  '수영', '영화', '화산', '산소', '소금', '금붕어', '어린이', '이불', '불꽃', '꽃병',
  '우주선', '선풍기', '기둥', '둥지', '지구', '구름', '음식', '식당', '당근',
  '근육', '육교', '교실', '실내화', '화장실', '실크', '크림', '임금', '금반지',
  '여우', '우유', '유리', '이유', '유치원', '원숭이', '이모', '모자', '자석', '석양',
  '양파', '파도', '도시', '시장', '장미', '미소', '소설', '설탕', '탕수육', '육지',
  '지우개', '개나리', '나침반', '반지', '지도', '도넛', '키위', '위성',
  '성공', '공책', '책방', '방패', '패션', '인삼', '삼겹살', '살구', '구두',
  '누나', '나무', '무게', '게임', '임무', '무용', '용기', '기적', '낙타', '낙엽',
  '엽서', '서울', '울음', '음료수', '수건', '건물', '물병', '병원', '원반', '반찬',
  '찬물', '물방울', '울산', '산타', '타조', '조개', '개선', '선생님', '자갈',
  '갈매기', '기쁨', '이슬', '슬리퍼', '퍼레이드', '드럼', '주스', '스웨터',
  '예의', '의자', '자신감', '감기', '기름', '능력', '역사', '사전', '전구',
  '구슬', '슬픔', '음성', '성적', '적도', '도장', '장갑', '갑옷', '옷장', '장난감',
  '노트북', '북극', '극장', '장어', '어깨', '깨달음', '음표', '표지판', '판다', '다람쥐',
  '쥐포', '포도', '도토리', '리모컨', '컨버스', '버스', '스케이트', '트럭', '럭비', '비누',
  '누룽지', '지갑', '갑판', '판사', '사자', '자물쇠', '쇠고기', '기차표', '표정', '정원',
  '원피스', '스피커', '커피', '피자', '두루미', '미역', '역전', '전차', '차선',
  '선인장', '장독대', '대문', '문어', '어머니', '니트', '트리', '이상형', '형제', '제비',
  '비둘기', '기념일', '일요일', '요리', '리더', '더위', '위험', '험로', '노을', '을지로',
  '노루', '누리', '이웃', '웃음', '음정', '정답', '답장', '장군', '군고구마', '마법사',
  '사탕', '탕약', '약속', '속도', '도마', '마스크', '크기', '남자', '남산',
  '산호', '호랑이', '이글루', '루비', '비빔밥', '밥상', '상추', '추석', '석류', '유성',
  '농구', '농장', '녹차', '논리', '눈사람', '눈물', '내일', '냄비', '냉면', '면도기',
  '아이스크림', '대한민국', '우주정거장', '피겨스케이팅', '프로그래머', '고속도로', '도깨비방망이',
  // ㄱ~ㅎ 및 쌍자음 전 음절(가~하) 봇 어휘 확장
  '각도', '간식', '감동', '강물', '강아지', '개울', '거북이', '건물', '검정', '겨울',
  '격려', '견과류', '결론', '경치', '고래', '고무줄', '곡선', '곤충', '골목', '공기',
  '과학', '관찰', '광장', '교과서', '구름', '국수', '군인', '굴뚝', '궁전', '권투',
  '귀걸이', '규칙', '균형', '그네', '극장', '근거', '글자', '금속', '기계', '김치',
  '까치', '깨달음', '꼬리', '꽃밭', '꿈나라', '끝말잇기',
  '나물', '낙원', '난로', '날개', '남극', '납품', '낭만', '내리막', '냉장고', '너구리',
  '네트워크', '노래', '녹음', '논밭', '놀이공원', '농부', '뇌물', '누나', '눈꽃', '뉴턴',
  '느낌', '능력', '니트',
  '다람쥐', '단추', '달력', '담요', '답변', '당근', '대나무', '더위', '덕분', '도서관',
  '독수리', '돈까스', '돌고래', '동물원', '두부', '둥지', '뒤뜰', '드라마', '등대', '디자인',
  '따뜻함', '땅콩', '때깔', '떡볶이', '뚜껑',
  '라일락', '락음악', '란제리', '람보르기니', '랑데부', '래퍼', '랭킹', '러시아', '레몬',
  '려권', '력사', '련습', '령감', '로봇', '록밴드', '론리', '롱패딩', '뢰물', '루비',
  '류트', '르네상스', '리본', '린스', '림프', '립스틱',
  '마법', '막걸리', '만두', '말풍선', '망원경', '매미', '맥주', '맹수', '머리띠', '먹구름',
  '먼지', '멍게', '메아리', '멘토', '면접', '멸치', '명함', '모래', '목걸이', '몰입',
  '몸무게', '몽당연필', '묘목', '무지개', '묵은지', '문어', '물고기', '미소', '민들레', '밀가루',
  '바나나', '박물관', '반지', '발자국', '밤하늘', '밥상', '방울', '배낭', '백조', '버섯',
  '번개', '벌레', '범고래', '법원', '베개', '변호사', '별빛', '병원', '보석', '복숭아',
  '본능', '볼펜', '봄날', '봉투', '부엉이', '북극곰', '분수', '불꽃', '비행기', '빈대떡',
  '빌딩', '빙하', '빠름', '빨래', '빨대', '빵집', '뻐꾸기', '뼈다귀', '뽀뽀', '뿌리',
  '사과', '산소', '살구', '삼촌', '상어', '새벽', '색연필', '생강', '서점', '석양',
  '선물', '설탕', '섬유', '성공', '세계', '소나무', '속도', '손수건', '솔방울', '송편',
  '수박', '숙제', '순대', '숟가락', '숨바꼭질', '숭례문', '스웨터', '슬픔', '습관', '승리',
  '시계', '식빵', '신문', '실수', '심장', '십자가', '쌍둥이', '싸움', '써커스', '쓰레기', '씨앗',
  '아기', '악기', '안경', '알약', '암호', '압력', '앙금', '애플', '액자', '야구',
  '약국', '양말', '어묵', '억새', '언덕', '얼음', '엄마', '업적', '에어컨', '여우',
  '역사', '연필', '열쇠', '염소', '엽서', '영웅', '예술', '오리', '옥수수', '온천',
  '올빼미', '옹달샘', '와플', '완두콩', '왕관', '왜가리', '외투', '요리', '욕조', '용기',
  '우산', '운동화', '울타리', '웅덩이', '원숭이', '월요일', '위성', '유리', '육교', '윤리',
  '율무차', '은행', '을지로', '음식', '응원', '의자', '이빨', '이슬', '익숙함', '인형',
  '일기', '임금', '입술', '잉어',
  '자전거', '작품', '잔디', '잠자리', '잡채', '장미', '재주', '저녁', '적금', '전구',
  '절벽', '점심', '접시', '정원', '제목', '조개', '족발', '존경', '졸업', '종이',
  '좌석', '주전자', '죽순', '준비', '줄넘기', '중심', '즉석', '증거', '지우개', '직업',
  '진달래', '질문', '짐승', '집게', '징검다리', '짜장면', '짝꿍', '찌개',
  '차표', '착각', '찬물', '참새', '창문', '채소', '책상', '처방전', '척추', '천둥',
  '철도', '첨탑', '청소기', '체스', '초밥', '촉감', '촌락', '총알', '최고', '추억',
  '축구', '춘천', '출발', '충전', '취미', '측면', '층계', '치즈', '친구', '칠판',
  '침대', '칭찬',
  '카메라', '칸막이', '칼국수', '캠핑', '커피', '컴퓨터', '컵라면', '케이크', '코끼리', '콘서트',
  '콜라', '콩나물', '쾌감', '쿠키', '퀴즈', '큐브', '크림', '클립', '키보드',
  '타조', '탁구', '탄산수', '탈춤', '탐정', '탑승', '탕수육', '태양', '택배', '터널',
  '테니스', '토마토', '톤업', '톱니', '통나무', '퇴근', '투수', '트럭', '특기', '티셔츠',
  '파도', '판다', '팔찌', '패션', '팽이', '퍼즐', '페인트', '편지', '평화', '폐품',
  '포도', '폭포', '표범', '푸딩', '품격', '풍선', '프린터', '피아노', '필통',
  '하늘', '학교', '한국', '할머니', '함박눈', '합창', '항공', '해바라기', '핵심', '행성',
  '향수', '허수아비', '헌법', '험담', '헤드폰', '혁신', '현미경', '혈압', '협동', '형광등',
  '혜성', '호랑이', '혹성', '혼자', '홀수', '홍수', '화산', '확신', '환경', '활동',
  '황금', '회오리', '획득', '횡단보도', '효도', '후추', '훈제', '훌라후프', '휘파람', '휴지',
  '흉내', '흐름', '흑백', '흔적', '흘림', '흥미', '희망', '흰눈', '히터',
];

registerKnownDictionaryWords([...WORDCHAIN_STARTERS, ...WORDCHAIN_BOT_POOL]);

export function pickWordChainBotWord(
  requiredChars: string[],
  usedWords: Set<string>,
  mannerMode = true
): string | null {
  const candidates = WORDCHAIN_BOT_POOL.filter(
    (w) =>
      w.length >= 2 &&
      !usedWords.has(w) &&
      requiredChars.some((ch) => w.startsWith(ch)) &&
      (!mannerMode || !isMannerDeadEndChar(w[w.length - 1]))
  );
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  const fallback: string[] = [];
  for (const w of KOREAN_DICT_SET) {
    if (
      w.length >= 2 &&
      !usedWords.has(w) &&
      requiredChars.some((ch) => w.startsWith(ch)) &&
      (!mannerMode || !isMannerDeadEndChar(w[w.length - 1]))
    ) {
      fallback.push(w);
      if (fallback.length >= 40) break;
    }
  }
  if (fallback.length === 0) return null;
  return fallback[Math.floor(Math.random() * fallback.length)];
}

export function findWordChainExampleWord(
  requiredChars: string[],
  usedWords: Set<string>,
  mannerMode = true
): { char: string; word: string } | null {
  if (!requiredChars || requiredChars.length === 0) return null;

  const pickFromPool = (pool: Iterable<string>, startChar: string, enforceManner: boolean): string | null => {
    const matches: string[] = [];
    for (const w of pool) {
      if (
        w.length >= 2 &&
        !usedWords.has(w) &&
        w.startsWith(startChar) &&
        (!enforceManner || !isMannerDeadEndChar(w[w.length - 1]))
      ) {
        matches.push(w);
        if (matches.length >= 50) break;
      }
    }
    if (matches.length === 0) return null;
    return matches[Math.floor(Math.random() * matches.length)];
  };

  // 1. Prefer curated everyday nouns (all registered in KOREAN_NOUN_SET), prioritizing direct syllable then Dueum
  for (const ch of requiredChars) {
    const picked = pickFromPool(WORDCHAIN_BOT_POOL, ch, mannerMode);
    if (picked) return { char: picked[0], word: picked };
  }

  // 2. Fallback to full built-in KOREAN_NOUN_SET (with manner filter first, then without)
  for (const ch of requiredChars) {
    const picked = pickFromPool(KOREAN_NOUN_SET, ch, mannerMode);
    if (picked) return { char: picked[0], word: picked };
  }
  if (mannerMode) {
    for (const ch of requiredChars) {
      const picked = pickFromPool(KOREAN_NOUN_SET, ch, false);
      if (picked) return { char: picked[0], word: picked };
    }
  }

  return null;
}

/* ==================== LIAR GAME (라이어 게임) ==================== */

export interface LiarCategoryItem {
  category: string;
  words: string[];
  citizenHints: Record<string, string[]>;
  vagueHints: string[];
}

export const LIAR_CATEGORIES: LiarCategoryItem[] = [
  {
    category: '음식',
    words: ['김치찌개', '떡볶이', '삼겹살', '초밥', '치킨', '파스타', '비빔밥', '피자', '라면', '붕어빵'],
    citizenHints: {
      김치찌개: ['보글보글 끓여서 밥이랑 먹으면 최고예요.', '빨간 국물이 포인트인 한국 대표 메뉴입니다.'],
      떡볶이: ['매콤달콤한 소스에 어묵이 잘 어울려요.', '분식집에서 절대 빠질 수 없는 메뉴입니다.'],
      삼겹살: ['불판 위에서 지글지글 구워 먹어요.', '상추쌈이랑 마늘이 꼭 필요해요.'],
      초밥: ['밥 위에 신선한 재료가 올라가요.', '간장에 살짝 찍어 먹으면 맛있습니다.'],
      치킨: ['바삭한 껍질에 콜라나 맥주랑 잘 어울려요.', '배달로 야식 시킬 때 1순위로 떠올라요.'],
      파스타: ['포크로 돌돌 말아 먹는 면 요리예요.', '크림이나 토마토 소스를 자주 씁니다.'],
      비빔밥: ['여러 나물을 넣고 쓱쓱 비벼 먹어요.', '고추장이랑 참기름 향이 좋습니다.'],
      피자: ['동그란 판을 조각내서 나눠 먹어요.', '치즈가 쭉 늘어나는 게 매력이에요.'],
      라면: ['물 끓이고 3~4분이면 금방 완성돼요.', '밤에 먹으면 유독 더 맛있게 느껴져요.'],
      붕어빵: ['겨울 길거리에서 종이봉투에 담아 팔아요.', '머리부터 먹을지 꼬리부터 먹을지 갈리죠.'],
    },
    vagueHints: ['따뜻할 때 먹으면 정말 맛있고 인기 많은 음식이에요.', '친구들과 모여서 먹기 딱 좋은 메뉴입니다.'],
  },
  {
    category: '동물',
    words: ['펭귄', '기린', '코끼리', '고래', '사자', '판다', '고슴도치', '카멜레온', '치타', '돌고래'],
    citizenHints: {
      펭귄: ['뒤뚱뒤뚱 걷는 모습이 아주 귀여워요.', '추운 곳에 살지만 수영 실력이 대단합니다.'],
      기린: ['높은 나뭇잎도 거뜬히 먹을 수 있어요.', '특유의 무늬와 긴 실루엣이 특징입니다.'],
      코끼리: ['몸집이 아주 크고 물을 뿜을 수도 있어요.', '긴 부분을 손처럼 자유자재로 씁니다.'],
      고래: ['바다에서 살지만 물고기가 아니라 포유류예요.', '엄청나게 큰 몸집으로 물을 뿜어 올려요.'],
      사자: ['초원의 왕으로 불리는 맹수예요.', '수컷은 풍성한 갈기가 멋집니다.'],
      판다: ['흑백 무늬가 매력적이고 대나무를 좋아해요.', '느긋하게 뒹구는 모습이 인기 만점입니다.'],
      고슴도치: ['등 쪽이 아주 뾰족해서 조심해야 해요.', '위험하면 몸을 동그랗게 말아버립니다.'],
      카멜레온: ['주변 환경에 따라 색깔을 바꿀 수 있어요.', '눈이 양쪽 따로 움직이는 게 신기합니다.'],
      치타: ['육지 동물 중에서 달리기 속도가 최고예요.', '눈 밑에 검은 줄무늬가 있어요.'],
      돌고래: ['지능이 높고 바다 위로 점프를 잘해요.', '초음파로 소통하며 무리 지어 다닙니다.'],
    },
    vagueHints: ['동물원이나 다큐멘터리에서 자주 볼 수 있는 동물이에요.', '특징이 뚜렷해서 아이들이 정말 좋아합니다.'],
  },
  {
    category: '직업',
    words: ['소방관', '요리사', '우주비행사', '탐정', '변호사', '수의사', '파일럿', '프로그래머', '마술사', '고고학자'],
    citizenHints: {
      소방관: ['위급한 현장에 가장 먼저 달려가요.', '불과 사투를 벌이며 생명을 구합니다.'],
      요리사: ['주방에서 칼과 불을 능숙하게 다뤄요.', '사람들에게 맛있는 한 끼를 선물합니다.'],
      우주비행사: ['무중력 환경에서도 생활하고 훈련해요.', '특수 헬멧과 두꺼운 보호복을 입습니다.'],
      탐정: ['단서를 모아 숨겨진 비밀을 파헤쳐요.', '돋보기나 추리 노트가 잘 어울립니다.'],
      변호사: ['법정에서 논리적으로 누군가를 대변해요.', '법전을 늘 가까이 두고 일합니다.'],
      수의사: ['말 못 하는 반려동물들의 건강을 돌봐요.', '동물병원에서 청진기를 사용합니다.'],
      파일럿: ['수많은 계기판 앞에서 하늘길을 안내해요.', '관제탑과 교신하며 안전하게 착륙합니다.'],
      프로그래머: ['키보드를 두드리며 논리적인 코드를 짜요.', '버그를 찾으면 하루가 뿌듯해집니다.'],
      마술사: ['눈앞에서 믿기 힘든 장면을 연출해요.', '카드나 모자를 소품으로 자주 씁니다.'],
      고고학자: ['오래된 유적지를 발굴하며 과거를 연구해요.', '붓으로 흙을 조심조심 털어냅니다.'],
    },
    vagueHints: ['전문 지식과 훈련이 필요한 멋진 직업이에요.', '어릴 때 장래희망으로 한 번쯤 꿈꿔볼 만해요.'],
  },
  {
    category: '스포츠',
    words: ['축구', '야구', '수영', '배드민턴', '피겨스케이팅', '양궁', '농구', '테니스', '태권도', '볼링'],
    citizenHints: {
      축구: ['손을 쓰지 않고 골대 안으로 넣어야 해요.', '전반전과 후반전으로 나뉘어 진행됩니다.'],
      야구: ['9회까지 이어지며 홈으로 들어와야 득점해요.', '투수와 타자의 수 싸움이 치열합니다.'],
      수영: ['물속에서 호흡을 맞춰 앞으로 나아가요.', '자유형이나 접영 같은 영법이 있어요.'],
      배드민턴: ['깃털 달린 공을 라켓으로 쳐 넘겨요.', '약수터나 체육관에서 가볍게 즐기기 좋아요.'],
      피겨스케이팅: ['빙판 위에서 음악에 맞춰 회전하고 점프해요.', '화려한 의상과 우아한 연기가 돋보입니다.'],
      양궁: ['바람을 읽고 과녁 한가운데를 겨눠요.', '대한민국이 세계 최강으로 꼽히는 종목이죠.'],
      농구: ['높이 있는 링에 공을 통과시켜야 해요.', '드리블과 리바운드가 아주 중요합니다.'],
      테니스: ['노란 공을 네트 너머 코트로 주고받아요.', '랠리가 길어지면 체력 소모가 큽니다.'],
      태권도: ['발차기와 품새가 멋있는 무술이에요.', '흰 도복에 띠를 매고 수련합니다.'],
      볼링: ['무거운 공을 굴려 10개의 핀을 쓰러뜨려요.', '스트라이크를 치면 기분이 정말 좋습니다.'],
    },
    vagueHints: ['올림픽이나 TV 중계로 보면 손에 땀을 쥐게 해요.', '직접 해보면 운동 효과가 꽤 큰 종목입니다.'],
  },
  {
    category: '영화/드라마',
    words: ['기생충', '오징어 게임', '어벤져스', '해리 포터', '타이타닉', '토이 스토리', '겨울왕국', '인터스텔라', '범죄도시', '슬램덩크'],
    citizenHints: {
      기생충: ['반지하 가족과 대저택 가족의 이야기가 얽혀요.', '아카데미 시상식에서 큰 상을 받았습니다.'],
      '오징어 게임': ['초록색 체육복을 입고 서바이벌에 참가해요.', '달고나나 무궁화 꽃이 피었습니다가 나와요.'],
      어벤져스: ['각자 초능력을 가진 영웅들이 한 팀으로 모여요.', '거대한 보스 타노스와 맞서 싸웁니다.'],
      '해리 포터': ['기숙사를 배정받는 마법 학교 이야기예요.', '지팡이를 휘두르고 빗자루를 타고 날아다녀요.'],
      타이타닉: ['거대한 배 위에서 펼쳐지는 애절한 로맨스예요.', '빙산과의 충돌 장면이 아주 유명합니다.'],
      '토이 스토리': ['사람들이 안 볼 때 장난감들이 살아 움직여요.', '카우보이 인형과 우주비행사 인형이 단짝이죠.'],
      겨울왕국: ['얼음 마법을 쓰는 자매의 이야기예요.', 'OST가 전 세계적으로 엄청난 유행을 탔어요.'],
      인터스텔라: ['인류를 구하기 위해 블랙홀 너머 우주로 떠나요.', '아버지와 딸의 시간 차이가 감동적입니다.'],
      범죄도시: ['강력한 주먹 한 방으로 악당을 제압해요.', '시원시원한 액션과 유행어가 가득합니다.'],
      슬램덩크: ['붉은 머리의 소년이 스포츠에 빠져드는 명작이에요.', '왼손은 거들 뿐이라는 명대사가 유명합니다.'],
    },
    vagueHints: ['전 세계적으로 많은 팬이 있는 유명 작품이에요.', '한 번 보면 명장면이 오랫동안 기억에 남습니다.'],
  },
  {
    category: '장소',
    words: ['놀이공원', '도서관', '우주정거장', '해수욕장', '영화관', '편의점', '찜질방', '동물원', '미술관', '공항'],
    citizenHints: {
      놀이공원: ['스릴 넘치는 기구와 퍼레이드를 즐길 수 있어요.', '주말이면 사람들로 북적이는 곳입니다.'],
      도서관: ['조용히 책을 읽고 자료를 찾을 수 있어요.', '대출증을 찍고 원하는 책을 빌려 갑니다.'],
      우주정거장: ['지구 밖 궤도를 돌며 연구를 진행하는 곳이에요.', '모든 것이 둥둥 떠다니는 환경입니다.'],
      해수욕장: ['파라솔 아래서 쉬다가 바다로 뛰어들어요.', '모래사장과 파도 소리가 어우러집니다.'],
      영화관: ['어두운 공간에서 커다란 스크린을 바라봐요.', '입장 전에 팝콘이랑 콜라를 꼭 사게 되죠.'],
      편의점: ['24시간 불이 켜져 있고 급한 물건을 사기 좋아요.', '삼각김밥이나 도시락 코너가 인기입니다.'],
      찜질방: ['따뜻한 방에서 땀을 빼며 휴식을 취해요.', '식혜랑 구운 달걀, 양머리 수건이 국룰이죠.'],
      동물원: ['다양한 야생 생물들을 가까이서 구경해요.', '가족 나들이 코스로 항상 손꼽힙니다.'],
      미술관: ['액자 속 작품들을 감상하며 여유를 즐겨요.', '조용한 분위기 속에서 영감을 얻습니다.'],
      공항: ['설레는 마음을 안고 출국 수속을 밟는 곳이에요.', '커다란 캐리어를 끌고 다니는 사람이 많아요.'],
    },
    vagueHints: ['특정한 목적을 가지고 많은 사람들이 방문하는 공간이에요.', '분위기가 독특해서 가면 기분 전환이 됩니다.'],
  },
  {
    category: '사물',
    words: ['스마트폰', '우산', '망원경', '모래시계', '선풍기', '체스판', '드론', '가습기', '전자레인지', '여권'],
    citizenHints: {
      스마트폰: ['손바닥 안에 들어가지만 온갖 기능을 다 해요.', '배터리가 없으면 불안해지곤 합니다.'],
      우산: ['비가 오거나 햇볕이 강할 때 펼쳐서 써요.', '가끔 지하철이나 카페에 깜빡 두고 내립니다.'],
      망원경: ['멀리 있는 풍경이나 밤하늘 별을 크게 보여줘요.', '렌즈의 초점을 맞춰가며 관찰합니다.'],
      모래시계: ['위아래를 뒤집으면 일정한 시간이 흘러가요.', '보드게임이나 요리 타이머로 쓰기도 해요.'],
      선풍기: ['날개가 빠르게 돌면서 시원한 바람을 보내줘요.', '여름에 회전 버튼을 켜놓고 자주 씁니다.'],
      체스판: ['64개의 흑백 칸이 번갈아 배치되어 있어요.', '말들을 움직이며 치열한 두뇌 싸움을 합니다.'],
      드론: ['여러 개의 프로펠러로 하늘을 날아다녀요.', '공중 촬영이나 배송에도 자주 활용됩니다.'],
      가습기: ['건조한 실내 공기를 촉촉하게 만들어 줘요.', '물통을 채워두면 하얀 수증기가 나옵니다.'],
      전자레인지: ['버튼 몇 번만 누르면 식은 음식을 데워줘요.', '안쪽 접시가 빙글빙글 돌아갑니다.'],
      여권: ['다른 나라로 떠날 때 신분을 증명하는 작은 책자예요.', '출입국 도장이 하나씩 쌓이는 재미가 있어요.'],
    },
    vagueHints: ['생활 속에서 특정 역할을 톡톡히 해내는 물건이에요.', '생김새와 쓰임새가 꽤 특징적입니다.'],
  },
];

export function pickLiarPrompt(excludeWords: string[] = []): {
  category: string;
  secretWord: string;
  item: LiarCategoryItem;
} {
  const excluded = new Set(excludeWords);
  const availablePairs: Array<{ item: LiarCategoryItem; word: string }> = [];
  for (const item of LIAR_CATEGORIES) {
    for (const word of item.words) {
      if (!excluded.has(word)) {
        availablePairs.push({ item, word });
      }
    }
  }
  if (availablePairs.length > 0) {
    const pick = availablePairs[Math.floor(Math.random() * availablePairs.length)];
    return { category: pick.item.category, secretWord: pick.word, item: pick.item };
  }
  const item = LIAR_CATEGORIES[Math.floor(Math.random() * LIAR_CATEGORIES.length)];
  const secretWord = item.words[Math.floor(Math.random() * item.words.length)];
  return { category: item.category, secretWord, item };
}

export function pickLiarBotHint(category: string, secretWord: string, isLiar: boolean): string {
  const cat = LIAR_CATEGORIES.find((c) => c.category === category);
  if (!cat) return '잘 생각해보면 익숙한 키워드입니다.';
  if (isLiar) {
    return cat.vagueHints[Math.floor(Math.random() * cat.vagueHints.length)];
  }
  const hints = cat.citizenHints[secretWord];
  if (hints && hints.length > 0) {
    return hints[Math.floor(Math.random() * hints.length)];
  }
  return cat.vagueHints[0];
}


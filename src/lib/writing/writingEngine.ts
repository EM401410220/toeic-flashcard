import type {
  ToeicLevel,
  VocabItem,
  WritingDifficulty,
  WritingEvaluation,
  WritingHistoryEntry,
  WritingIssue,
  WritingIssueCategory,
  WritingPrompt,
  WritingRubricScores,
  WritingWordUsage,
} from '../../types/vocab';
import { containsTargetWord } from '../../utils/textMatch';
import { levenshteinDistance } from '../study/activeStages';

export const WRITING_HISTORY_KEY = 'toeic_writing_history_v1';
export const WRITING_GEMINI_KEY_STORAGE = 'toeic_writing_gemini_key_v1';
const MAX_HISTORY_ENTRIES = 20;

export interface WritingDifficultyMeta {
  label: string;
  toeicBand: string;
  taskName: string;
  targetWordCount: number;
  minWords: number;
  maxWords: number;
  preferredLevels: readonly ToeicLevel[];
}

export const WRITING_DIFFICULTY_META: Record<
  WritingDifficulty,
  WritingDifficultyMeta
> = {
  basic: {
    label: 'Cơ bản',
    toeicBand: '450–600',
    taskName: 'Đặt câu công sở',
    targetWordCount: 2,
    minWords: 12,
    maxWords: 35,
    preferredLevels: [450, 600],
  },
  intermediate: {
    label: 'Trung cấp',
    toeicBand: '750',
    taskName: 'Email công việc',
    targetWordCount: 3,
    minWords: 45,
    maxWords: 90,
    preferredLevels: [600, 750],
  },
  advanced: {
    label: 'Nâng cao',
    toeicBand: '900+',
    taskName: 'Đoạn lập luận',
    targetWordCount: 5,
    minWords: 90,
    maxWords: 160,
    preferredLevels: [750, 900],
  },
};

const TOPIC_SCENARIOS: Record<
  string,
  Record<WritingDifficulty, { title: string; instruction: string }>
> = {
  'Finance, Banking & Accounting': {
    basic: {
      title: 'Cập nhật nhanh về chi phí & thanh toán',
      instruction:
        'Viết 1–2 câu tiếng Anh thông báo với đồng nghiệp về khoản thanh toán, ngân sách hoặc hoàn phí, sử dụng đủ các từ đã học bên dưới.',
    },
    intermediate: {
      title: 'Email phản hồi phòng Kế toán về báo cáo chi phí',
      instruction:
        'Viết email ngắn (45–90 từ, có lời chào & kết thư) trao đổi với bộ phận tài chính về hóa đơn, ngân sách hoặc đề nghị hoàn chi phí.',
    },
    advanced: {
      title: 'Đề xuất siết chặt kiểm soát ngân sách quý tới',
      instruction:
        'Viết 1 đoạn lập luận công sở (90–160 từ) nêu quan điểm và giải pháp quản trị dòng tiền minh bạch hơn cho doanh nghiệp.',
    },
  },
  'Contracts & Legal': {
    basic: {
      title: 'Xác nhận điều khoản hợp đồng',
      instruction:
        'Viết 1–2 câu công sở nhắc đối tác kiểm tra điều khoản hoặc tiến độ ký kết hợp đồng.',
    },
    intermediate: {
      title: 'Email rà soát và điều chỉnh điều khoản hợp đồng',
      instruction:
        'Viết email chuyên nghiệp (45–90 từ) phản hồi bộ phận pháp chế hoặc đối tác về một điều khoản cần bổ sung trước khi ký.',
    },
    advanced: {
      title: 'Phân tích rủi ro pháp lý khi mở rộng hợp tác',
      instruction:
        'Viết đoạn phân tích (90–160 từ) trình bày vì sao doanh nghiệp cần quy trình rà soát hợp đồng và tuân thủ pháp lý chặt chẽ.',
    },
  },
  'Marketing & Sales': {
    basic: {
      title: 'Cập nhật chiến dịch bán hàng',
      instruction:
        'Viết 1–2 câu báo cáo ngắn về chương trình khuyến mãi hoặc phản hồi của khách hàng.',
    },
    intermediate: {
      title: 'Email đề xuất điều chỉnh chiến dịch ra mắt sản phẩm',
      instruction:
        'Viết email (45–90 từ) gửi quản lý Marketing đề xuất tối ưu thông điệp quảng bá và mục tiêu doanh số tháng này.',
    },
    advanced: {
      title: 'Đánh giá hiệu quả chiến lược giữ chân khách hàng',
      instruction:
        'Viết đoạn lập luận (90–160 từ) phân tích ưu nhược điểm giữa quảng cáo mở rộng tệp mới và chăm sóc khách hàng hiện hữu.',
    },
  },
  'Office & Administration': {
    basic: {
      title: 'Thông báo nội bộ văn phòng',
      instruction:
        'Viết 1–2 câu nhắc lịch làm việc, hồ sơ hoặc quy định nội bộ cho các thành viên trong nhóm.',
    },
    intermediate: {
      title: 'Email điều phối lịch trình và tài liệu cuộc họp',
      instruction:
        'Viết email nội bộ (45–90 từ) thông báo thay đổi lịch trình hoặc hướng dẫn quy trình xử lý chứng từ văn phòng.',
    },
    advanced: {
      title: 'Cải tiến quy trình vận hành văn phòng linh hoạt',
      instruction:
        'Viết đoạn đề xuất (90–160 từ) nêu lợi ích của việc số hóa quy trình hành chính và giảm thủ tục giấy tờ.',
    },
  },
  'Human Resources & Recruitment': {
    basic: {
      title: 'Tin nhắn trao đổi tuyển dụng & nhân sự',
      instruction:
        'Viết 1–2 câu cập nhật lịch phỏng vấn, đào tạo hoặc chính sách phúc lợi nhân viên.',
    },
    intermediate: {
      title: 'Email gửi ứng viên hoặc thông báo đào tạo nhân sự',
      instruction:
        'Viết email chuyên nghiệp (45–90 từ) mời ứng viên phỏng vấn hoặc hướng dẫn nhân viên mới tham gia chương trình hội nhập.',
    },
    advanced: {
      title: 'Quan điểm về giữ chân nhân tài trong môi trường hiện đại',
      instruction:
        'Viết đoạn lập luận (90–160 từ) bàn về các yếu tố cốt lõi giúp doanh nghiệp thu hút và phát triển đội ngũ lâu dài.',
    },
  },
  'Business Meetings & Negotiations': {
    basic: {
      title: 'Chốt nội dung sau cuộc họp',
      instruction:
        'Viết 1–2 câu tóm tắt thỏa thuận hoặc đề xuất phương án tiếp theo sau buổi trao đổi.',
    },
    intermediate: {
      title: 'Email tổng hợp biên bản và bước tiếp theo sau đàm phán',
      instruction:
        'Viết email (45–90 từ) gửi đối tác xác nhận các điểm đã thống nhất và lịch họp chốt phương án cuối.',
    },
    advanced: {
      title: 'Yếu tố quyết định thành công trong đàm phán B2B',
      instruction:
        'Viết đoạn lập luận (90–160 từ) phân tích tầm quan trọng của việc chuẩn bị dữ liệu và nhượng bộ có chiến lược khi đàm phán.',
    },
  },
  'Corporate Travel & Hospitality': {
    basic: {
      title: 'Xác nhận lịch trình công tác',
      instruction:
        'Viết 1–2 câu xác nhận đặt phòng, chuyến bay hoặc kế hoạch đón tiếp đối tác.',
    },
    intermediate: {
      title: 'Email điều chỉnh đặt chỗ cho chuyến công tác',
      instruction:
        'Viết email (45–90 từ) gửi khách sạn hoặc bộ phận hành chính đề nghị đổi lịch trình công tác và xác nhận hóa đơn.',
    },
    advanced: {
      title: 'Cân bằng giữa công tác trực tiếp và họp trực tuyến',
      instruction:
        'Viết đoạn lập luận (90–160 từ) đánh giá khi nào doanh nghiệp nên đầu tư ngân sách cho chuyến công tác gặp mặt trực tiếp.',
    },
  },
  'Logistics, Shipping & Supply Chain': {
    basic: {
      title: 'Cập nhật tình trạng giao hàng',
      instruction:
        'Viết 1–2 câu thông báo tiến độ vận chuyển hoặc kiểm kho cho đối tác.',
    },
    intermediate: {
      title: 'Email xử lý sự cố chậm giao hàng cho khách',
      instruction:
        'Viết email (45–90 từ) thông báo nguyên nhân giao hàng chậm, phương án khắc phục và thời điểm nhận hàng dự kiến.',
    },
    advanced: {
      title: 'Xây dựng chuỗi cung ứng bền vững trước biến động',
      instruction:
        'Viết đoạn phân tích (90–160 từ) đề xuất giải pháp đa dạng hóa nhà cung cấp và tối ưu tồn kho cho doanh nghiệp.',
    },
  },
  'Manufacturing & Operations': {
    basic: {
      title: 'Thông báo kiểm tra sản xuất & bảo trì',
      instruction:
        'Viết 1–2 câu ghi chú về tiêu chuẩn chất lượng, dây chuyền hoặc lịch bảo dưỡng thiết bị.',
    },
    intermediate: {
      title: 'Email báo cáo kiểm định chất lượng và kế hoạch bảo trì',
      instruction:
        'Viết email (45–90 từ) gửi quản đốc xưởng cập nhật kết quả kiểm tra sản phẩm và đề xuất điều chỉnh ca vận hành.',
    },
    advanced: {
      title: 'Tự động hóa và kiểm soát chất lượng trong nhà máy',
      instruction:
        'Viết đoạn lập luận (90–160 từ) phân tích lợi ích dài hạn khi đầu tư nâng cấp quy trình kiểm soát chất lượng sản xuất.',
    },
  },
  'Technology & IT Workplace': {
    basic: {
      title: 'Thông báo cập nhật hệ thống IT',
      instruction:
        'Viết 1–2 câu thông báo bảo trì phần mềm, khắc phục lỗi hoặc hướng dẫn bảo mật tài khoản.',
    },
    intermediate: {
      title: 'Email hỗ trợ kỹ thuật và kế hoạch nâng cấp hệ thống',
      instruction:
        'Viết email (45–90 từ) gửi toàn công ty thông báo lịch nâng cấp phần mềm và các lưu ý sao lưu dữ liệu quan trọng.',
    },
    advanced: {
      title: 'Tác động của chuyển đổi số và an toàn dữ liệu',
      instruction:
        'Viết đoạn lập luận (90–160 từ) trình bày cách doanh nghiệp vừa ứng dụng công nghệ mới vừa đảm bảo an ninh thông tin.',
    },
  },
  'Customer Service & Retail': {
    basic: {
      title: 'Phản hồi nhanh yêu cầu khách hàng',
      instruction:
        'Viết 1–2 câu lịch sự hỗ trợ đổi trả, bảo hành hoặc giải đáp thắc mắc cho khách.',
    },
    intermediate: {
      title: 'Email xin lỗi và đề xuất hướng xử lý khiếu nại khách hàng',
      instruction:
        'Viết email CSKH (45–90 từ) phản hồi khách hàng không hài lòng về đơn hàng và đưa ra phương án bù đắp thuyết phục.',
    },
    advanced: {
      title: 'Trải nghiệm khách hàng là lợi thế cạnh tranh cốt lõi',
      instruction:
        'Viết đoạn lập luận (90–160 từ) giải thích vì sao đầu tư vào chất lượng dịch vụ hậu mãi mang lại giá trị lâu dài.',
    },
  },
  'Real Estate & Facilities': {
    basic: {
      title: 'Thông báo về mặt bằng & cơ sở vật chất',
      instruction:
        'Viết 1–2 câu trao đổi về hợp đồng thuê văn phòng, sửa chữa hoặc sắp xếp không gian làm việc.',
    },
    intermediate: {
      title: 'Email làm việc với ban quản lý tòa nhà về sửa chữa văn phòng',
      instruction:
        'Viết email (45–90 từ) yêu cầu kiểm tra cơ sở vật chất hoặc thương lượng gia hạn hợp đồng thuê mặt bằng.',
    },
    advanced: {
      title: 'Thiết kế không gian làm việc tối ưu năng suất đội ngũ',
      instruction:
        'Viết đoạn lập luận (90–160 từ) đánh giá tác động của môi trường văn phòng hiện đại đến hiệu quả cộng tác của nhân viên.',
    },
  },
};

const FALLBACK_SCENARIO: Record<
  WritingDifficulty,
  { title: string; instruction: string }
> = {
  basic: {
    title: 'Đặt câu giao tiếp công sở TOEIC',
    instruction:
      'Viết 1–2 câu tiếng Anh tự nhiên trong bối cảnh công việc, lồng ghép đầy đủ các từ đã học bên dưới.',
  },
  intermediate: {
    title: 'Email trao đổi công việc chuyên nghiệp',
    instruction:
      'Viết một email công sở ngắn (45–90 từ, có lời chào và lời kết) sử dụng tự nhiên tất cả các từ mục tiêu.',
  },
  advanced: {
    title: 'Đoạn lập luận TOEIC Writing nâng cao',
    instruction:
      'Viết 1 đoạn văn mạch lạc (90–160 từ) có câu chủ đề, dẫn chứng và từ nối học thuật, vận dụng trọn vẹn các từ mục tiêu.',
  },
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function pickDefaultWritingDifficulty(
  learnedCards: readonly VocabItem[],
): WritingDifficulty {
  if (learnedCards.length < 3) {
    return 'basic';
  }
  return 'intermediate';
}

export function generateWritingPrompt(params: {
  difficulty: WritingDifficulty;
  learnedCards: readonly VocabItem[];
  allVocab: readonly VocabItem[];
  excludeWordIds?: readonly string[];
  rng?: () => number;
}): WritingPrompt {
  const {
    difficulty,
    learnedCards,
    allVocab,
    excludeWordIds = [],
    rng = Math.random,
  } = params;
  const meta = WRITING_DIFFICULTY_META[difficulty];
  const excludeSet = new Set(excludeWordIds);
  const desiredCount =
    difficulty === 'intermediate' && learnedCards.length >= 6
      ? 4
      : meta.targetWordCount;

  const usableLearned = learnedCards.filter((c) => !excludeSet.has(c.id));
  const baseLearned = usableLearned.length > 0 ? usableLearned : learnedCards;
  const usedFallbackPool = baseLearned.length === 0;

  // Prefer learned words matching difficulty's TOEIC levels, then other learned words, then allVocab top-up
  const preferredLearned = shuffle(
    baseLearned.filter((c) => meta.preferredLevels.includes(c.level)),
    rng,
  );
  const otherLearned = shuffle(
    baseLearned.filter((c) => !meta.preferredLevels.includes(c.level)),
    rng,
  );

  // Try to anchor on a shared topic among available learned words for coherent writing prompts
  const orderedLearned = [...preferredLearned, ...otherLearned];
  const picked: VocabItem[] = [];
  const seenIds = new Set<string>();

  if (orderedLearned.length > 0) {
    const anchor = orderedLearned[0]!;
    picked.push(anchor);
    seenIds.add(anchor.id);

    const sameTopic = orderedLearned.filter(
      (c) => !seenIds.has(c.id) && c.topic === anchor.topic,
    );
    for (const c of sameTopic) {
      if (picked.length >= desiredCount) {
        break;
      }
      picked.push(c);
      seenIds.add(c.id);
    }
    for (const c of orderedLearned) {
      if (picked.length >= desiredCount) {
        break;
      }
      if (!seenIds.has(c.id)) {
        picked.push(c);
        seenIds.add(c.id);
      }
    }
  }

  // Top up from allVocab if learner hasn't accumulated enough words yet
  if (picked.length < desiredCount) {
    const anchorTopic = picked[0]?.topic;
    const fallbackPool = shuffle(
      allVocab.filter(
        (c) =>
          !seenIds.has(c.id) &&
          !excludeSet.has(c.id) &&
          meta.preferredLevels.includes(c.level),
      ),
      rng,
    );
    const sameTopicFallback = anchorTopic
      ? fallbackPool.filter((c) => c.topic === anchorTopic)
      : fallbackPool;

    for (const c of [...sameTopicFallback, ...fallbackPool, ...allVocab]) {
      if (picked.length >= desiredCount) {
        break;
      }
      if (!seenIds.has(c.id)) {
        picked.push(c);
        seenIds.add(c.id);
      }
    }
  }

  // Determine dominant topic for realistic workplace prompt framing
  const topicFreq = new Map<string, number>();
  for (const card of picked) {
    topicFreq.set(card.topic, (topicFreq.get(card.topic) ?? 0) + 1);
  }
  let dominantTopic = picked[0]?.topic ?? 'Office & Administration';
  let bestCount = 0;
  for (const [topic, count] of topicFreq.entries()) {
    if (count > bestCount) {
      bestCount = count;
      dominantTopic = topic;
    }
  }

  const scenario =
    TOPIC_SCENARIOS[dominantTopic]?.[difficulty] ??
    FALLBACK_SCENARIO[difficulty];

  return {
    id: `wp-${difficulty}-${Date.now()}-${Math.floor(rng() * 10000)}`,
    difficulty,
    topic: dominantTopic,
    titleVi: scenario.title,
    instructionVi: scenario.instruction,
    minWords: meta.minWords,
    maxWords: meta.maxWords,
    targetCards: picked,
    usedFallbackPool,
  };
}

export function countEnglishWords(text: string): number {
  const matches = text.trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return matches ? matches.length : 0;
}

const A_VOWEL_SOUND_EXCEPTIONS = new Set([
  'university',
  'universities',
  'user',
  'users',
  'unit',
  'units',
  'uniform',
  'uniforms',
  'unique',
  'useful',
  'utility',
  'utilities',
  'european',
  'one',
  'once',
  'union',
  'unions',
  'usage',
]);

const AN_CONSONANT_SOUND_EXCEPTIONS = new Set([
  'hour',
  'hours',
  'hourly',
  'honest',
  'honestly',
  'honor',
  'honour',
  'heir',
  'hr',
  'mba',
]);

const INFORMAL_MAP: Record<string, string> = {
  u: 'you',
  ur: 'your',
  pls: 'please',
  plz: 'please',
  thx: 'thank you',
  gonna: 'going to',
  wanna: 'want to',
  kinda: 'somewhat',
  dont: 'do not',
  cant: 'cannot',
  wont: 'will not',
  didnt: 'did not',
  isnt: 'is not',
  arent: 'are not',
};

const DISCOURSE_CONNECTORS = [
  'however',
  'therefore',
  'furthermore',
  'moreover',
  'in addition',
  'consequently',
  'firstly',
  'secondly',
  'finally',
  'for example',
  'for instance',
  'in conclusion',
  'as a result',
  'on the other hand',
  'nevertheless',
  'although',
  'because',
  'while',
  'whereas',
] as const;

interface SpanFix {
  offset: number;
  length: number;
  replacement: string;
}

function findNearMissInText(
  text: string,
  targetWord: string,
): { token: string; offset: number; length: number } | null {
  const cleanTarget = targetWord.trim().toLowerCase();
  if (!cleanTarget || cleanTarget.includes(' ') || cleanTarget.length < 4) {
    return null;
  }
  const maxDist = cleanTarget.length >= 7 ? 2 : 1;
  const regex = /\b[A-Za-z][A-Za-z'-]{2,}\b/g;
  let match: RegExpExecArray | null;
  let best: {
    token: string;
    offset: number;
    length: number;
    dist: number;
  } | null = null;

  while ((match = regex.exec(text)) !== null) {
    const token = match[0];
    const lower = token.toLowerCase();
    if (lower === cleanTarget) {
      return null;
    }
    const dist = levenshteinDistance(lower, cleanTarget);
    if (dist > 0 && dist <= maxDist && (!best || dist < best.dist)) {
      best = { token, offset: match.index, length: token.length, dist };
    }
  }

  return best
    ? { token: best.token, offset: best.offset, length: best.length }
    : null;
}

function applySpanFixes(text: string, fixes: readonly SpanFix[]): string {
  const valid = fixes
    .filter(
      (f) =>
        Number.isFinite(f.offset) &&
        Number.isFinite(f.length) &&
        f.offset >= 0 &&
        f.length > 0 &&
        f.offset + f.length <= text.length,
    )
    .sort((a, b) => a.offset - b.offset);

  // Deduplicate overlapping spans (keep earliest)
  const nonOverlapping: SpanFix[] = [];
  let cursor = 0;
  for (const fix of valid) {
    if (fix.offset >= cursor) {
      nonOverlapping.push(fix);
      cursor = fix.offset + fix.length;
    }
  }

  let result = text;
  for (let i = nonOverlapping.length - 1; i >= 0; i -= 1) {
    const fix = nonOverlapping[i]!;
    result =
      result.slice(0, fix.offset) +
      fix.replacement +
      result.slice(fix.offset + fix.length);
  }
  return result;
}

function computeBandAndEstimate(score: number): {
  band: 'A' | 'B' | 'C' | 'D';
  toeicEstimate: number;
} {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const toeicEstimate = Math.round((clamped / 100) * 20) * 10; // 0..200 step 10
  if (clamped >= 85) {
    return { band: 'A', toeicEstimate };
  }
  if (clamped >= 70) {
    return { band: 'B', toeicEstimate };
  }
  if (clamped >= 50) {
    return { band: 'C', toeicEstimate };
  }
  return { band: 'D', toeicEstimate };
}

function buildOverallFeedback(
  score: number,
  usedCount: number,
  totalTargets: number,
  grammarErrorCount: number,
): string {
  if (score >= 85) {
    return `Xuất sắc! Bạn đã vận dụng ${usedCount}/${totalTargets} từ mục tiêu tự nhiên, đúng cấu trúc công sở TOEIC.`;
  }
  if (score >= 70) {
    return `Khá tốt! Bạn đã dùng ${usedCount}/${totalTargets} từ đã học. Chỉ cần chỉnh thêm ${grammarErrorCount > 0 ? `${grammarErrorCount} lỗi nhỏ` : 'một chút sắc thái/bố cục'} để đạt mức 900+.`;
  }
  if (score >= 50) {
    return `Đạt mức cơ bản (${usedCount}/${totalTargets} từ). Hãy xem từng lỗi được đánh dấu bên dưới và thử áp dụng bản sửa gợi ý để cải thiện ngay.`;
  }
  return `Bài viết còn ngắn hoặc thiếu nhiều từ mục tiêu (${usedCount}/${totalTargets} từ). Xem gợi ý câu mẫu và viết lại trọn ý nhé.`;
}

export function evaluateWritingLocally(
  rawText: string,
  prompt: WritingPrompt,
): WritingEvaluation {
  const text = rawText.trim();
  const wordCount = countEnglishWords(text);
  const issues: WritingIssue[] = [];
  const spanFixes: SpanFix[] = [];
  let issueSeq = 0;

  const pushIssue = (
    item: Omit<WritingIssue, 'id' | 'source' | 'autoFix'>,
    autoFix?: string,
  ) => {
    issueSeq += 1;
    issues.push({
      id: `loc-${issueSeq}`,
      source: 'local',
      autoFix,
      ...item,
    });
    if (
      autoFix !== undefined &&
      item.offset !== undefined &&
      item.length !== undefined
    ) {
      spanFixes.push({
        offset: item.offset,
        length: item.length,
        replacement: autoFix,
      });
    }
  };

  // 1. Vocabulary & Collocation Check (max 35)
  const wordUsage: WritingWordUsage[] = [];
  let usedTargets = 0;
  let collocationHits = 0;
  let nearMissCount = 0;

  for (const card of prompt.targetCards) {
    const used = containsTargetWord(text, card.word);
    let matchedCollocation: string | null = null;
    if (used) {
      usedTargets += 1;
      for (const coll of card.collocations) {
        if (
          coll.trim().toLowerCase() !== card.word.trim().toLowerCase() &&
          containsTargetWord(text, coll)
        ) {
          matchedCollocation = coll;
          collocationHits += 1;
          break;
        }
      }
      wordUsage.push({
        card,
        used: true,
        matchedCollocation,
        nearMissWord: null,
        confusedWith: null,
      });
      continue;
    }

    const nearMiss = findNearMissInText(text, card.word);
    let confusedWith: string | null = null;
    for (const pair of card.confusing_pairs ?? []) {
      const cleanPair = pair.replace(/\([^)]*\)/g, '').trim();
      if (cleanPair && containsTargetWord(text, cleanPair)) {
        confusedWith = cleanPair;
        break;
      }
    }

    if (nearMiss) {
      nearMissCount += 1;
      pushIssue(
        {
          category: 'spelling',
          severity: 'error',
          excerpt: nearMiss.token,
          suggestion: card.word,
          explanationVi: `Bạn gõ gần đúng từ mục tiêu "${card.word}" (${card.meaning_vi}) nhưng bị sai chính tả.`,
          offset: nearMiss.offset,
          length: nearMiss.length,
        },
        card.word,
      );
    } else if (confusedWith) {
      pushIssue({
        category: 'vocabulary',
        severity: 'warning',
        excerpt: confusedWith,
        suggestion: card.word,
        explanationVi: `Bạn dùng "${confusedWith}" (từ dễ nhầm) thay vì từ mục tiêu "${card.word}" (${card.meaning_vi}).`,
      });
    } else {
      const tipColl = card.collocations[0] ?? card.word;
      pushIssue({
        category: 'vocabulary',
        severity: 'error',
        excerpt: `Thiếu từ "${card.word}"`,
        suggestion: `Ví dụ: ${card.example_en}`,
        explanationVi: `Bài viết chưa dùng từ đã học "${card.word}" (${card.meaning_vi}). Cụm hay dùng: "${tipColl}".`,
      });
    }

    wordUsage.push({
      card,
      used: false,
      matchedCollocation: null,
      nearMissWord: nearMiss?.token ?? null,
      confusedWith,
    });
  }

  const totalTargets = Math.max(1, prompt.targetCards.length);
  const baseVocabScore = Math.round((usedTargets / totalTargets) * 30);
  const collocationBonus = Math.min(
    5,
    collocationHits * 2 + (usedTargets === totalTargets ? 2 : 0),
  );
  const vocabScore = Math.max(
    0,
    Math.min(35, baseVocabScore + collocationBonus - nearMissCount * 2),
  );

  // 2. Grammar & TOEIC Mechanics Rules (max 30)
  let grammarPenalty = 0;

  // 2a. Missing capitalization at start of text or after sentence boundary
  const capRegex = /(?:^|[.!?]\s+|\n\s*)([a-z])/g;
  let capMatch: RegExpExecArray | null;
  while ((capMatch = capRegex.exec(text)) !== null) {
    const ch = capMatch[1]!;
    const charOffset = capMatch.index + capMatch[0].length - 1;
    // Skip standalone lowercase "i" here since rule 2b already handles pronoun "I" cleanly
    const nextChar = text[charOffset + 1] ?? '';
    if (ch === 'i' && !/[a-zA-Z]/.test(nextChar)) {
      continue;
    }
    pushIssue(
      {
        category: 'grammar',
        severity: 'warning',
        excerpt: text.slice(charOffset, Math.min(text.length, charOffset + 14)),
        suggestion:
          ch.toUpperCase() +
          text.slice(charOffset + 1, Math.min(text.length, charOffset + 14)),
        explanationVi: 'Cần viết hoa chữ cái đầu câu.',
        offset: charOffset,
        length: 1,
      },
      ch.toUpperCase(),
    );
    grammarPenalty += 2;
  }

  // 2b. Lowercase standalone "i"
  const pronounIRegex = /\bi\b/g;
  let iMatch: RegExpExecArray | null;
  while ((iMatch = pronounIRegex.exec(text)) !== null) {
    pushIssue(
      {
        category: 'grammar',
        severity: 'error',
        excerpt: 'i',
        suggestion: 'I',
        explanationVi:
          'Đại từ ngôi thứ nhất "I" trong tiếng Anh luôn viết hoa.',
        offset: iMatch.index,
        length: 1,
      },
      'I',
    );
    grammarPenalty += 3;
  }

  // 2c. Duplicate consecutive words (e.g., "the the")
  const dupRegex = /\b([A-Za-z]+)\s+\1\b/gi;
  let dupMatch: RegExpExecArray | null;
  while ((dupMatch = dupRegex.exec(text)) !== null) {
    pushIssue(
      {
        category: 'spelling',
        severity: 'error',
        excerpt: dupMatch[0],
        suggestion: dupMatch[1]!,
        explanationVi: `Lặp từ liên tiếp "${dupMatch[0]}". Xóa bớt một từ.`,
        offset: dupMatch.index,
        length: dupMatch[0].length,
      },
      dupMatch[1]!,
    );
    grammarPenalty += 3;
  }

  // 2d. Indefinite article a/an mismatch
  const articleRegex = /\b(a|an)\s+([A-Za-z]+)\b/gi;
  let artMatch: RegExpExecArray | null;
  while ((artMatch = articleRegex.exec(text)) !== null) {
    const art = artMatch[1]!;
    const nextWord = artMatch[2]!;
    const lowerArt = art.toLowerCase();
    const lowerNext = nextWord.toLowerCase();
    const startsVowel = /^[aeiou]/.test(lowerNext);
    const shouldBeAn =
      (startsVowel && !A_VOWEL_SOUND_EXCEPTIONS.has(lowerNext)) ||
      AN_CONSONANT_SOUND_EXCEPTIONS.has(lowerNext);

    if (lowerArt === 'a' && shouldBeAn) {
      const fixedArt = art === 'A' ? 'An' : 'an';
      pushIssue(
        {
          category: 'grammar',
          severity: 'error',
          excerpt: artMatch[0],
          suggestion: `${fixedArt} ${nextWord}`,
          explanationVi: `Trước âm nguyên âm "${nextWord}" cần dùng mạo từ "an" thay vì "a".`,
          offset: artMatch.index,
          length: art.length,
        },
        fixedArt,
      );
      grammarPenalty += 3;
    } else if (lowerArt === 'an' && !shouldBeAn) {
      const fixedArt = art === 'An' ? 'A' : 'a';
      pushIssue(
        {
          category: 'grammar',
          severity: 'error',
          excerpt: artMatch[0],
          suggestion: `${fixedArt} ${nextWord}`,
          explanationVi: `Trước âm phụ âm "${nextWord}" cần dùng mạo từ "a" thay vì "an".`,
          offset: artMatch.index,
          length: art.length,
        },
        fixedArt,
      );
      grammarPenalty += 3;
    }
  }

  // 2e. Classic TOEIC grammar & preposition traps
  const patternRules: Array<{
    regex: RegExp;
    category: WritingIssueCategory;
    severity: 'error' | 'warning';
    penalty: number;
    fix: (m: RegExpExecArray) => string;
    explain: (m: RegExpExecArray) => string;
  }> = [
    {
      regex: /\b(discuss(?:es|ed|ing)?)\s+about\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => m[1]!,
      explain: () =>
        'Động từ "discuss" là ngoại động từ, đi thẳng với tân ngữ (không dùng "discuss about").',
    },
    {
      regex: /\b(despite)\s+of\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => m[1]!,
      explain: () =>
        'Dùng "despite + N/V-ing" (không có "of") hoặc thay bằng "in spite of".',
    },
    {
      regex: /\b(depend(?:s|ed|ing)?)\s+of\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => `${m[1]} on`,
      explain: () => 'Động từ "depend" luôn đi với giới từ "on" (depend on).',
    },
    {
      regex: /\b(must|can|should|will|would|may|might)\s+to\s+([a-z]+)\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => `${m[1]} ${m[2]}`,
      explain: (m) =>
        `Sau động từ khuyết thiếu "${m[1]}" dùng động từ nguyên mẫu không "to".`,
    },
    {
      regex: /\b(suggest(?:s|ed)?)\s+to\s+([a-z]+)\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => `${m[1]} ${m[2]}ing`,
      explain: () =>
        'Cấu trúc chuẩn: "suggest + V-ing" hoặc "suggest that + S + V nguyên mẫu", không dùng "suggest to + V".',
    },
    {
      regex: /\b(return(?:s|ed|ing)?)\s+back\b/gi,
      category: 'style',
      severity: 'warning',
      penalty: 2,
      fix: (m) => m[1]!,
      explain: () =>
        '"return" đã mang nghĩa "quay lại / trả lại", bỏ từ thừa "back".',
    },
    {
      regex: /\bmore\s+better\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: () => 'much better',
      explain: () =>
        '"better" đã là dạng so sánh hơn; dùng "much better" thay vì "more better".',
    },
    {
      regex: /\bin\s+the\s+other\s+hand\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 3,
      fix: () => 'on the other hand',
      explain: () =>
        'Cụm chuyển ý chuẩn là "on the other hand" (giới từ "on").',
    },
    {
      regex: /\baccording\s+to\s+me\b/gi,
      category: 'style',
      severity: 'warning',
      penalty: 3,
      fix: () => 'in my opinion',
      explain: () =>
        'Trong văn phong tiếng Anh tự nhiên dùng "in my opinion" thay vì "according to me".',
    },
    {
      regex:
        /\b(company|department|manager|employee|client|customer|report|contract|invoice|he|she|it)\s+have\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => `${m[1]} has`,
      explain: (m) =>
        `Chủ ngữ số ít "${m[1]}" cần chia động từ "has" thay vì "have".`,
    },
    {
      regex:
        /\b(company|department|manager|employee|client|customer|report|contract|invoice|he|she|it)\s+are\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => `${m[1]} is`,
      explain: (m) => `Chủ ngữ số ít "${m[1]}" cần dùng "is" thay vì "are".`,
    },
    {
      regex:
        /\b(employees|customers|clients|companies|departments|we|they)\s+is\b/gi,
      category: 'grammar',
      severity: 'error',
      penalty: 4,
      fix: (m) => `${m[1]} are`,
      explain: (m) => `Chủ ngữ số nhiều "${m[1]}" cần dùng "are" thay vì "is".`,
    },
  ];

  for (const rule of patternRules) {
    let m: RegExpExecArray | null;
    while ((m = rule.regex.exec(text)) !== null) {
      const replacement = rule.fix(m);
      pushIssue(
        {
          category: rule.category,
          severity: rule.severity,
          excerpt: m[0],
          suggestion: replacement,
          explanationVi: rule.explain(m),
          offset: m.index,
          length: m[0].length,
        },
        replacement,
      );
      grammarPenalty += rule.penalty;
    }
  }

  // 2f. "Although ... but ..." clause clash
  const althoughButRegex = /\balthough\b[^.!?\n]{2,100}\b(but)\b/gi;
  let abMatch: RegExpExecArray | null;
  while ((abMatch = althoughButRegex.exec(text)) !== null) {
    pushIssue({
      category: 'grammar',
      severity: 'error',
      excerpt: abMatch[0],
      suggestion: abMatch[0].replace(/,?\s*\bbut\b/i, ','),
      explanationVi:
        'Không dùng đồng thời "although" và "but" trong cùng một câu — hãy bỏ "but".',
    });
    grammarPenalty += 4;
  }

  // 2g. Informal abbreviations in TOEIC business writing
  const informalRegex =
    /\b(u|ur|pls|plz|thx|gonna|wanna|kinda|dont|cant|wont|didnt|isnt|arent)\b/gi;
  let infMatch: RegExpExecArray | null;
  while ((infMatch = informalRegex.exec(text)) !== null) {
    const raw = infMatch[0];
    const formal = INFORMAL_MAP[raw.toLowerCase()];
    if (formal) {
      const casedFormal =
        raw[0] === raw[0]?.toUpperCase()
          ? formal.charAt(0).toUpperCase() + formal.slice(1)
          : formal;
      pushIssue(
        {
          category: 'style',
          severity: 'warning',
          excerpt: raw,
          suggestion: casedFormal,
          explanationVi: `Từ "${raw}" quá suồng sã hoặc thiếu dấu nháy cho TOEIC Writing. Nên viết "${casedFormal}".`,
          offset: infMatch.index,
          length: raw.length,
        },
        casedFormal,
      );
      grammarPenalty += 2;
    }
  }

  // 2h. Missing terminal punctuation
  const missingEndPunct = text.length > 0 && !/[.!?]$/.test(text);
  if (missingEndPunct) {
    pushIssue({
      category: 'grammar',
      severity: 'warning',
      excerpt: text.slice(Math.max(0, text.length - 20)),
      suggestion: `${text.slice(Math.max(0, text.length - 20))}.`,
      explanationVi: 'Thiếu dấu chấm kết thúc câu.',
    });
    grammarPenalty += 2;
  }

  const grammarScore =
    wordCount === 0 ? 0 : Math.max(4, Math.min(30, 30 - grammarPenalty));

  // 3. Structure & Length by Difficulty (max 20)
  let structureScore = 20;
  if (wordCount < prompt.minWords) {
    const ratio = wordCount / Math.max(1, prompt.minWords);
    structureScore = Math.max(4, Math.round(ratio * 15));
    pushIssue({
      category: 'structure',
      severity: 'warning',
      excerpt: `${wordCount} từ`,
      suggestion: `Mở rộng lên khoảng ${prompt.minWords}–${prompt.maxWords} từ`,
      explanationVi: `Bài viết hơi ngắn so với mức ${WRITING_DIFFICULTY_META[prompt.difficulty].label} (khuyến nghị ${prompt.minWords}–${prompt.maxWords} từ). Hãy bổ sung lý do, mốc thời gian hoặc hành động tiếp theo.`,
    });
  } else if (wordCount > prompt.maxWords + 35) {
    structureScore -= 3;
    pushIssue({
      category: 'structure',
      severity: 'tip',
      excerpt: `${wordCount} từ`,
      suggestion: `Cô đọng quanh ${prompt.minWords}–${prompt.maxWords} từ`,
      explanationVi:
        'Bài viết khá dài; trong TOEIC Writing nên diễn đạt súc tích, đúng trọng tâm để giảm rủi ro sai ngữ pháp.',
    });
  }

  let needsEmailGreeting = false;
  let needsEmailClosing = false;
  if (prompt.difficulty === 'intermediate' && wordCount >= 10) {
    const hasGreeting =
      /^(?:dear|hi|hello|good\s+(?:morning|afternoon|evening))\b/i.test(text);
    const hasClosing =
      /\b(?:best\s+regards|kind\s+regards|warm\s+regards|regards|sincerely|thank\s+you|thanks|best)\b[.,!\s\w-]*$/i.test(
        text,
      );
    if (!hasGreeting) {
      needsEmailGreeting = true;
      structureScore = Math.max(4, structureScore - 4);
      pushIssue({
        category: 'structure',
        severity: 'warning',
        excerpt: 'Thiếu lời chào mở đầu email',
        suggestion: 'Dear Team, / Dear Ms. Nguyen,',
        explanationVi:
          'Mức Trung cấp (Email công việc) cần lời chào mở đầu lịch sự (VD: "Dear Team,").',
      });
    }
    if (!hasClosing) {
      needsEmailClosing = true;
      structureScore = Math.max(4, structureScore - 4);
      pushIssue({
        category: 'structure',
        severity: 'warning',
        excerpt: 'Thiếu lời kết thư',
        suggestion: 'Best regards, / Sincerely,',
        explanationVi:
          'Nên thêm lời kết thư chuyên nghiệp ở cuối email (VD: "Best regards,").',
      });
    }
  }

  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => countEnglishWords(s) > 0);

  if (prompt.difficulty === 'advanced' && wordCount >= 20) {
    const lowerText = text.toLowerCase();
    const connectorCount = DISCOURSE_CONNECTORS.filter((c) =>
      lowerText.includes(c),
    ).length;
    if (connectorCount === 0) {
      structureScore = Math.max(4, structureScore - 5);
      pushIssue({
        category: 'structure',
        severity: 'warning',
        excerpt: 'Thiếu từ nối lập luận',
        suggestion: 'However, / Furthermore, / Therefore, / For example,',
        explanationVi:
          'Mức Nâng cao (900+) cần từ nối học thuật để liên kết mạch ý giữa câu chủ đề, luận cứ và kết luận.',
      });
    }
    if (sentences.length < 3) {
      structureScore = Math.max(4, structureScore - 4);
      pushIssue({
        category: 'structure',
        severity: 'warning',
        excerpt: `${sentences.length} câu`,
        suggestion: 'Chia thành 3–6 câu rõ ý (mở ý – giải thích – kết luận)',
        explanationVi:
          'Đoạn lập luận nên gồm ít nhất 3 câu hoàn chỉnh để phân tách rõ ý chính và ví dụ.',
      });
    }
  }

  // 4. Business Style & Fluency (max 15)
  let styleScore = wordCount === 0 ? 0 : 15;
  const rawTokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const uniqueTokens = new Set(rawTokens);
  const diversity =
    rawTokens.length > 0 ? uniqueTokens.size / rawTokens.length : 0;

  if (rawTokens.length >= 25 && diversity < 0.45) {
    styleScore -= 4;
    pushIssue({
      category: 'style',
      severity: 'tip',
      excerpt: 'Lặp từ vựng khá nhiều',
      suggestion: 'Thay thế bằng từ đồng nghĩa hoặc đại từ thay thế',
      explanationVi:
        'Tỷ lệ từ vựng lặp lại hơi cao; hãy đa dạng hóa cách diễn đạt để tăng điểm văn phong.',
    });
  }

  for (const sentence of sentences) {
    const len = countEnglishWords(sentence);
    if (len > 38) {
      styleScore -= 3;
      pushIssue({
        category: 'style',
        severity: 'warning',
        excerpt: `${sentence.slice(0, 65)}...`,
        suggestion: 'Tách thành 2 câu ngắn gọn (15–22 từ/câu)',
        explanationVi: `Câu này dài ${len} từ, dễ gây rối ý (run-on sentence). Tách làm hai câu sẽ rõ và chuyên nghiệp hơn.`,
      });
    }
  }

  styleScore = Math.max(0, Math.min(15, styleScore));

  // Build clean suggested revision by applying safe span fixes
  let suggestedRevision = applySpanFixes(text, spanFixes);
  if (suggestedRevision && !/[.!?]$/.test(suggestedRevision)) {
    suggestedRevision = `${suggestedRevision}.`;
  }
  if (needsEmailGreeting) {
    suggestedRevision = `Dear Team,\n\n${suggestedRevision}`;
  }
  if (needsEmailClosing) {
    suggestedRevision = `${suggestedRevision}\n\nBest regards,`;
  }

  const rubric: WritingRubricScores = {
    vocabulary: vocabScore,
    grammar: grammarScore,
    structure: Math.max(0, Math.min(20, structureScore)),
    style: styleScore,
  };
  const totalScore =
    wordCount === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            100,
            rubric.vocabulary +
              rubric.grammar +
              rubric.structure +
              rubric.style,
          ),
        );
  const { band, toeicEstimate } = computeBandAndEstimate(totalScore);
  const grammarIssueCount = issues.filter(
    (i) => i.category === 'grammar' || i.category === 'spelling',
  ).length;

  return {
    score: totalScore,
    toeicEstimate,
    band,
    wordCount,
    rubric,
    wordUsage,
    issues,
    suggestedRevision,
    overallFeedbackVi: buildOverallFeedback(
      totalScore,
      usedTargets,
      prompt.targetCards.length,
      grammarIssueCount,
    ),
    engineUsed: 'local',
  };
}

interface LanguageToolMatch {
  message: string;
  shortMessage?: string;
  offset: number;
  length: number;
  replacements?: Array<{ value: string }>;
  rule?: {
    id?: string;
    issueType?: string;
    category?: { id?: string; name?: string };
  };
}

function mapLtCategory(match: LanguageToolMatch): WritingIssueCategory {
  const issueType = (match.rule?.issueType ?? '').toLowerCase();
  const catId = (match.rule?.category?.id ?? '').toLowerCase();
  if (issueType === 'misspelling' || catId.includes('typo')) {
    return 'spelling';
  }
  if (issueType === 'style' || catId.includes('style')) {
    return 'style';
  }
  return 'grammar';
}

function translateLtHintVi(match: LanguageToolMatch): string {
  const cat = mapLtCategory(match);
  const prefix =
    cat === 'spelling'
      ? 'Lỗi chính tả'
      : cat === 'style'
        ? 'Gợi ý diễn đạt'
        : 'Lỗi ngữ pháp';
  const detail = match.shortMessage?.trim() || match.message.trim();
  return `${prefix} (LanguageTool): ${detail}`;
}

export interface EvaluateWritingOptions {
  useLanguageTool?: boolean;
  geminiApiKey?: string;
  fetchFn?: typeof fetch;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function enhanceWithLanguageTool(
  rawText: string,
  localResult: WritingEvaluation,
  fetchImpl: typeof fetch,
): Promise<WritingEvaluation | null> {
  const text = rawText.trim();
  if (!text) {
    return null;
  }

  const body = new URLSearchParams({
    text,
    language: 'en-US',
    enabledOnly: 'false',
  });

  const resp = await fetchWithTimeout(
    fetchImpl,
    'https://api.languagetool.org/v2/check',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
    },
    4500,
  );

  if (!resp.ok) {
    return null;
  }

  const data = (await resp.json()) as { matches?: LanguageToolMatch[] };
  const matches = Array.isArray(data.matches) ? data.matches : [];
  if (matches.length === 0) {
    return { ...localResult, engineUsed: 'languagetool' };
  }

  const existingSpans = localResult.issues
    .filter((i) => i.offset !== undefined && i.length !== undefined)
    .map((i) => ({ start: i.offset!, end: i.offset! + i.length! }));

  const mergedIssues: WritingIssue[] = [...localResult.issues];
  const extraFixes: SpanFix[] = [];
  let extraPenalty = 0;
  let seq = 0;

  for (const m of matches.slice(0, 12)) {
    const start = m.offset;
    const end = m.offset + m.length;
    const overlapsExisting = existingSpans.some(
      (s) => start < s.end && end > s.start,
    );
    if (overlapsExisting) {
      continue;
    }

    const excerpt = text.slice(start, end);
    const topSuggestion = m.replacements?.[0]?.value ?? '';
    const category = mapLtCategory(m);

    seq += 1;
    mergedIssues.push({
      id: `lt-${seq}`,
      category,
      severity: category === 'style' ? 'tip' : 'error',
      excerpt: excerpt || text.slice(Math.max(0, start - 5), end + 5),
      suggestion: topSuggestion || 'Kiểm tra lại cấu trúc cụm này',
      explanationVi: translateLtHintVi(m),
      offset: start,
      length: m.length,
      source: 'languagetool',
    });

    if (topSuggestion) {
      extraFixes.push({
        offset: start,
        length: m.length,
        replacement: topSuggestion,
      });
    }
    extraPenalty += category === 'style' ? 1 : 3;
  }

  const nextGrammar = Math.max(
    4,
    Math.min(30, localResult.rubric.grammar - extraPenalty),
  );
  const nextRubric: WritingRubricScores = {
    ...localResult.rubric,
    grammar: nextGrammar,
  };
  const nextScore = Math.max(
    0,
    Math.min(
      100,
      nextRubric.vocabulary +
        nextRubric.grammar +
        nextRubric.structure +
        nextRubric.style,
    ),
  );
  const { band, toeicEstimate } = computeBandAndEstimate(nextScore);

  // Re-apply all local + LanguageTool exact span fixes cleanly on raw text
  const allFixes: SpanFix[] = [
    ...localResult.issues
      .filter(
        (i) =>
          i.offset !== undefined &&
          i.length !== undefined &&
          i.autoFix !== undefined,
      )
      .map((i) => ({
        offset: i.offset!,
        length: i.length!,
        replacement: i.autoFix!,
      })),
    ...extraFixes,
  ];
  let revision = applySpanFixes(text, allFixes);
  if (revision && !/[.!?]$/.test(revision)) {
    revision = `${revision}.`;
  }
  if (localResult.suggestedRevision.startsWith('Dear Team,\n\n')) {
    revision = `Dear Team,\n\n${revision}`;
  }
  if (localResult.suggestedRevision.endsWith('\n\nBest regards,')) {
    revision = `${revision}\n\nBest regards,`;
  }

  const usedCount = localResult.wordUsage.filter((w) => w.used).length;
  const grammarErrs = mergedIssues.filter(
    (i) => i.category === 'grammar' || i.category === 'spelling',
  ).length;

  return {
    ...localResult,
    score: nextScore,
    band,
    toeicEstimate,
    rubric: nextRubric,
    issues: mergedIssues,
    suggestedRevision: revision,
    overallFeedbackVi: buildOverallFeedback(
      nextScore,
      usedCount,
      localResult.wordUsage.length,
      grammarErrs,
    ),
    engineUsed: 'languagetool',
  };
}

interface GeminiWritingResponse {
  score?: number;
  overall_feedback_vi?: string;
  improved_version?: string;
  issues?: Array<{
    category?: string;
    severity?: string;
    excerpt?: string;
    suggestion?: string;
    explanation_vi?: string;
  }>;
}

async function enhanceWithGemini(
  rawText: string,
  prompt: WritingPrompt,
  localResult: WritingEvaluation,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<WritingEvaluation | null> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return null;
  }

  const targets = prompt.targetCards
    .map((c) => `${c.word} (${c.meaning_vi})`)
    .join(', ');
  const instruction = [
    'You are a strict TOEIC Writing examiner for Vietnamese learners.',
    `Difficulty: ${prompt.difficulty} (${WRITING_DIFFICULTY_META[prompt.difficulty].toeicBand}).`,
    `Target vocabulary: ${targets}.`,
    'Grade the learner text and return ONLY valid JSON with keys:',
    '{"score": 0-100, "overall_feedback_vi": "short Vietnamese summary", "improved_version": "polished natural TOEIC rewrite preserving learner intent and using target words", "issues": [{"category": "grammar|vocabulary|spelling|structure|style", "severity": "error|warning|tip", "excerpt": "exact wrong phrase", "suggestion": "corrected phrase", "explanation_vi": "concise Vietnamese explanation"}]}.',
    `Learner text:\n"""\n${rawText.trim()}\n"""`,
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(cleanKey)}`;
  const resp = await fetchWithTimeout(
    fetchImpl,
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: instruction }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    },
    10000,
  );

  if (!resp.ok) {
    return null;
  }

  const json = (await resp.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawContent = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawContent) {
    return null;
  }

  const parsed = JSON.parse(rawContent) as GeminiWritingResponse;
  const aiIssues: WritingIssue[] = (parsed.issues ?? [])
    .filter((i) => i.excerpt && i.explanation_vi)
    .slice(0, 12)
    .map((i, idx) => {
      const cat = i.category as WritingIssueCategory;
      const validCat: WritingIssueCategory = [
        'grammar',
        'vocabulary',
        'spelling',
        'structure',
        'style',
      ].includes(cat)
        ? cat
        : 'grammar';
      const sev =
        i.severity === 'error' ||
        i.severity === 'warning' ||
        i.severity === 'tip'
          ? i.severity
          : 'error';
      return {
        id: `gem-${idx + 1}`,
        category: validCat,
        severity: sev,
        excerpt: String(i.excerpt),
        suggestion: String(i.suggestion ?? ''),
        explanationVi: String(i.explanation_vi),
        source: 'gemini',
      };
    });

  // Keep deterministic missing target-word issues so AI never overlooks an unused target word
  const missingTargetIssues = localResult.issues.filter(
    (i) => i.category === 'vocabulary' && i.excerpt.startsWith('Thiếu từ'),
  );
  const score =
    typeof parsed.score === 'number' && Number.isFinite(parsed.score)
      ? Math.max(0, Math.min(100, Math.round(parsed.score)))
      : localResult.score;
  const { band, toeicEstimate } = computeBandAndEstimate(score);

  return {
    ...localResult,
    score,
    band,
    toeicEstimate,
    issues: [...missingTargetIssues, ...aiIssues],
    suggestedRevision:
      parsed.improved_version?.trim() || localResult.suggestedRevision,
    overallFeedbackVi:
      parsed.overall_feedback_vi?.trim() || localResult.overallFeedbackVi,
    engineUsed: 'gemini',
  };
}

export async function evaluateWriting(
  rawText: string,
  prompt: WritingPrompt,
  options: EvaluateWritingOptions = {},
): Promise<WritingEvaluation> {
  const localResult = evaluateWritingLocally(rawText, prompt);
  if (localResult.wordCount === 0) {
    return localResult;
  }

  const isOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    return localResult;
  }

  const fetchImpl = options.fetchFn ?? fetch;

  if (options.geminiApiKey?.trim()) {
    try {
      const gemini = await enhanceWithGemini(
        rawText,
        prompt,
        localResult,
        options.geminiApiKey,
        fetchImpl,
      );
      if (gemini) {
        return gemini;
      }
    } catch {
      // Fall through cleanly to LanguageTool or local evaluator
    }
  }

  if (options.useLanguageTool !== false) {
    try {
      const lt = await enhanceWithLanguageTool(rawText, localResult, fetchImpl);
      if (lt) {
        return lt;
      }
    } catch {
      // Offline / CORS / rate-limit fallback silently returns local result
    }
  }

  return localResult;
}

export function loadWritingHistory(): WritingHistoryEntry[] {
  try {
    const raw = localStorage.getItem(WRITING_HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WritingHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveWritingHistoryEntry(
  entry: WritingHistoryEntry,
): WritingHistoryEntry[] {
  const existing = loadWritingHistory();
  const next = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES);
  try {
    localStorage.setItem(WRITING_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function loadWritingGeminiKey(): string {
  try {
    return localStorage.getItem(WRITING_GEMINI_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveWritingGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      localStorage.removeItem(WRITING_GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(WRITING_GEMINI_KEY_STORAGE, trimmed);
    }
  } catch {
    // Ignore storage errors
  }
}

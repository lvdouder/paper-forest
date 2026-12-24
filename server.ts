import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mammoth from 'mammoth';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

class ApiKeyError extends Error {
  status: number;
  code: 'MISSING_API_KEY' | 'INVALID_API_KEY';

  constructor(code: 'MISSING_API_KEY' | 'INVALID_API_KEY', status: number, message: string) {
    super(message);
    this.name = 'ApiKeyError';
    this.code = code;
    this.status = status;
  }
}

function getAiClient(req: express.Request, isEn = false): GoogleGenAI {
  const rawHeader = req.header('x-gemini-api-key');
  const apiKey = typeof rawHeader === 'string' ? rawHeader.trim() : '';

  if (!apiKey) {
    throw new ApiKeyError(
      'MISSING_API_KEY',
      401,
      isEn
        ? 'Please enter your own free Gemini API Key first to enable AI features.'
        : '请先填入您自己的免费 Gemini API Key 以启用 AI 选刊功能。'
    );
  }

  if (apiKey.length < 10 || apiKey.length > 256 || !/^[\x21-\x7E]+$/.test(apiKey)) {
    throw new ApiKeyError(
      'INVALID_API_KEY',
      401,
      isEn
        ? 'The provided Gemini API Key format is invalid. Please check it in API Key settings.'
        : '您填写的 Gemini API Key 格式无效，请在右上角「API 设置」中检查后重试。'
    );
  }

  // Strictly use the caller's transient key in memory for this request only;
  // never fall back to process.env.GEMINI_API_KEY and never store or log the key.
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sendAiRouteError(
  res: express.Response,
  err: unknown,
  fallbackMessage: string,
  isEn = false
) {
  if (err instanceof ApiKeyError) {
    return res.status(err.status).json({
      code: err.code,
      error: err.message,
    });
  }

  const rawMessage = err instanceof Error ? err.message : fallbackMessage;
  const isInvalidKey =
    /API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED|401|403/i.test(
      rawMessage
    );

  if (isInvalidKey) {
    return res.status(401).json({
      code: 'INVALID_API_KEY',
      error: isEn
        ? 'Your Gemini API Key appears invalid or lacks permission. Please verify it in API Key settings.'
        : '您的 Gemini API Key 无效或无调用权限，请在右上角「API 设置」中检查后重试。',
    });
  }

  return res.status(500).json({ error: rawMessage || fallbackMessage });
}

function normalizeJournalName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9\u4e00-\u9fa5]/g, '')
    .trim();
}

const JOURNAL_ABBREV_STOPWORDS = new Set([
  'of',
  'the',
  'and',
  'in',
  'for',
  'on',
  'to',
  'a',
  'an',
  'with',
  'at',
  'by',
  'from',
  'de',
  'et',
  'la',
  'le',
]);

function extractJournalAcronyms(name: string): string[] {
  const cleaned = name
    .replace(/&/g, ' and ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  if (!cleaned) return [];
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return [];
  const allInitials = tokens.map((t) => t[0].toLowerCase()).join('');
  const majorInitials = tokens
    .filter((t) => !JOURNAL_ABBREV_STOPWORDS.has(t.toLowerCase()))
    .map((t) => t[0].toLowerCase())
    .join('');
  const results = new Set<string>();
  if (allInitials.length >= 2) results.add(allInitials);
  if (majorInitials.length >= 2) results.add(majorInitials);
  return Array.from(results);
}

function matchesExcludedJournal(
  candidateName: string,
  excludedNames: string[],
  excludedNormalizedSet: Set<string>
): boolean {
  const normCandidate = normalizeJournalName(candidateName);
  if (!normCandidate) return false;
  if (excludedNormalizedSet.has(normCandidate)) return true;

  const candidateAcronyms = extractJournalAcronyms(candidateName);
  const candidateIsShortCode = /^[a-z]{2,10}$/.test(normCandidate);

  for (const excluded of excludedNames) {
    const normExcluded = normalizeJournalName(excluded);
    if (!normExcluded) continue;

    // Match acronym/initialism against full journal title (e.g., GRL <-> Geophysical Research Letters)
    if (/^[a-z]{2,10}$/.test(normExcluded) && candidateAcronyms.includes(normExcluded)) {
      return true;
    }
    if (candidateIsShortCode && extractJournalAcronyms(excluded).includes(normCandidate)) {
      return true;
    }

    // Match ISO/JCR dotted short titles (e.g., "Geophys. Res. Lett." <-> "Geophysical Research Letters")
    const exWords = excluded
      .toLowerCase()
      .replace(/&/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w && !JOURNAL_ABBREV_STOPWORDS.has(w));
    const candWords = candidateName
      .toLowerCase()
      .replace(/&/g, ' ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w && !JOURNAL_ABBREV_STOPWORDS.has(w));
    if (exWords.length >= 2 && exWords.length === candWords.length) {
      const allPrefixMatch = exWords.every(
        (ew, idx) => candWords[idx].startsWith(ew) || ew.startsWith(candWords[idx])
      );
      if (allPrefixMatch) return true;
    }
  }
  return false;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

function sanitizeOfficialUrl(raw?: string): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || /\s/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (
      !host.includes('.') ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === 'example.com' ||
      host.endsWith('.example.com') ||
      host === 'www.google.com' ||
      host === 'google.com' ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function getTierSortRank(tier?: string): number {
  const raw = (tier || '').trim();
  if (/冲刺|顶刊|reach|stretch/i.test(raw)) return 0;
  if (/保底|safe|backup/i.test(raw)) return 2;
  return 1;
}

function normalizeRecommendCount(raw?: unknown): 6 | 9 | 12 {
  const num = Number(raw);
  if (num === 6 || num === 12) return num;
  return 9;
}

interface SubmissionHistoryItem {
  journalName: string;
  isSpecialIssue?: boolean;
  specialIssueName?: string;
  latestStatus: string;
  rejectionTags?: string[];
  notes?: string;
}

const RECOMMEND_SCHEMA = {
  type: 'object',
  properties: {
    strategySummary: {
      type: 'string',
      description:
        '结合论文主学科、交叉方向、目标索引库偏好与历史拒稿教训（如有）的整体选刊与避坑策略总结（120-240字）。',
    },
    inferredDisciplines: {
      type: 'object',
      description: '从论文标题与摘要推断或确认的1-2个主学科标签和2-4个交叉/细分方向标签。',
      properties: {
        primaryDisciplines: {
          type: 'array',
          items: { type: 'string' },
          description: '1-2个标准中文一级/主学科名称，如 环境科学与工程、计算机科学',
        },
        interdisciplinaryFocus: {
          type: 'array',
          items: { type: 'string' },
          description: '2-4个中文交叉或细分研究方向标签，如 城市计算、时空图神经网络',
        },
      },
      required: ['primaryDisciplines', 'interdisciplinaryFocus'],
    },
    journals: {
      type: 'array',
      description:
        '按「从高到低投稿梯队」严格排序的常规目标期刊（前1/3冲刺顶刊、中1/3精准匹配、后1/3稳妥保底），严格遵守用户目标数量、目标索引库与是否排除纯ESCI要求，严禁包含任何历史已投、被拒或已推荐过的期刊。',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '期刊英文全称' },
          publisher: {
            type: 'string',
            description: '出版社名称，如 Elsevier, Springer Nature, IEEE, Wiley',
          },
          issn: { type: 'string', description: 'ISSN编号' },
          indexType: {
            type: 'string',
            description:
              '期刊所属索引库类型，必须精确取以下值之一：SCIE、SSCI、SCIE+SSCI、ESCI、EI、Scopus、EI+Scopus',
          },
          isPureEsci: {
            type: 'boolean',
            description: '是否仅为 ESCI 收录（未被 SCIE 或 SSCI 收录）',
          },
          journalPositioning: {
            type: 'string',
            description: '期刊定位：主学科传统权威 或 交叉/综合高契合',
          },
          submissionTier: {
            type: 'string',
            description: '投稿梯队标签，必须严格取值：冲刺顶刊、精准匹配 或 稳妥保底（英文模式：Reach / Top、Best Fit 或 Safe Choice）',
          },
          coveredDisciplines: {
            type: 'array',
            items: { type: 'string' },
            description: '该期刊所覆盖的用户主学科与交叉方向标签列表（2-4个）',
          },
          impactFactor: { type: 'string', description: '最新参考影响因子数值字符串，如 8.4' },
          casQuartile: {
            type: 'string',
            description: '中科院分区，严格格式如：中科院1区 Top / 中科院1区 / 中科院2区 Top / 中科院2区 / 中科院3区 / 中科院4区',
          },
          jcrQuartile: {
            type: 'string',
            description: 'JCR分区，严格格式如：Q1 / Q2 / Q3 / Q4',
          },
          reviewSpeed: { type: 'string', description: '预估一审周期，如 4-6 周' },
          openAccess: {
            type: 'string',
            description: '出版模式，如 Hybrid (支持免费订阅) / Gold OA',
          },
          apcEstimate: { type: 'string', description: '版面费参考，如 订阅免费 / OA约 $3,400' },
          matchScore: { type: 'integer', description: '匹配度百分制评分（70-98）' },
          matchReason: {
            type: 'string',
            description: '详细的范围契合度与推荐理由，必须明确写出该期刊覆盖了哪些主学科与交叉方向标签',
          },
          rejectionMitigation: {
            type: 'string',
            description:
              '若历史投稿记录存在拒稿原因，明确说明本期刊如何规避上一轮拒稿痛点；若无历史拒稿，则说明降低初审拒稿风险的关键切入点。',
          },
          submissionTips: {
            type: 'string',
            description: '投稿实操建议（如 Cover Letter 强调重点）',
          },
          officialUrl: {
            type: 'string',
            description:
              '该期刊真实、准确的出版社官网主页 URL（如 ScienceDirect / Springer Nature / Wiley / Taylor & Francis / AGU / IEEE / ACS / MDPI / Frontiers 等官方域名）。若无法 100% 确定准确官网链接，必须返回空字符串 ""，严禁编造或猜测。',
          },
        },
        required: [
          'name',
          'publisher',
          'issn',
          'indexType',
          'isPureEsci',
          'journalPositioning',
          'submissionTier',
          'coveredDisciplines',
          'impactFactor',
          'casQuartile',
          'jcrQuartile',
          'reviewSpeed',
          'openAccess',
          'apcEstimate',
          'matchScore',
          'matchReason',
          'rejectionMitigation',
          'submissionTips',
          'officialUrl',
        ],
      },
    },
    specialIssues: {
      type: 'array',
      description: '3-4个高度相关的期刊特刊（Special Issue / Collection）征稿方向推荐，避开已投/被拒期刊。',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '特刊英文主题名称' },
          journalName: { type: 'string', description: '所属期刊名称' },
          publisher: { type: 'string', description: '出版社' },
          indexType: {
            type: 'string',
            description: '所属期刊索引库类型：SCIE、SSCI、SCIE+SSCI、ESCI、EI、Scopus、EI+Scopus',
          },
          impactFactor: { type: 'string', description: '所属期刊影响因子' },
          casQuartile: { type: 'string', description: '所属期刊中科院分区，如 中科院1区 Top / 中科院2区' },
          jcrQuartile: { type: 'string', description: '所属期刊JCR分区，严格格式如 Q1 / Q2 / Q3 / Q4' },
          deadline: {
            type: 'string',
            description: '参考截稿时间窗口，如 2027-06-30 或 Rolling / 滚动征稿',
          },
          guestEditors: { type: 'string', description: '客座编辑团队或领域方向说明' },
          fitReason: { type: 'string', description: '论文与该特刊征稿主题的契合点' },
          rejectionMitigation: {
            type: 'string',
            description: '如何借力该特刊主题规避上一轮常规投稿的拒稿问题或加速审稿。',
          },
          officialUrl: {
            type: 'string',
            description:
              '所属期刊真实、准确的出版社官网主页 URL（如 ScienceDirect / Springer Nature / Wiley / Taylor & Francis / AGU 等官方域名）。若无法 100% 确定准确官网链接，必须返回空字符串 ""，严禁编造或猜测。',
          },
        },
        required: [
          'title',
          'journalName',
          'publisher',
          'indexType',
          'impactFactor',
          'casQuartile',
          'jcrQuartile',
          'deadline',
          'guestEditors',
          'fitReason',
          'rejectionMitigation',
          'officialUrl',
        ],
      },
    },
    referenceInsights: {
      type: 'array',
      description: '基于用户提供的参考文献列表反推出的高频引用期刊统计与投稿价值分析（5-8本）。',
      items: {
        type: 'object',
        properties: {
          journalName: { type: 'string', description: '期刊标准英文全称' },
          citationCount: {
            type: 'integer',
            description: '在参考文献中出现频次（若参考文献较少则给出合理推断频次）',
          },
          sharePercent: { type: 'integer', description: '占比百分比整数（如 25）' },
          avgImpactFactor: { type: 'string', description: '期刊参考影响因子' },
          casQuartile: { type: 'string', description: '中科院分区' },
          jcrQuartile: { type: 'string', description: 'JCR分区，如 Q1 / Q2 / Q3 / Q4' },
          editorialNote: { type: 'string', description: '从参考文献引文脉络得出的该刊偏好洞察' },
          officialUrl: {
            type: 'string',
            description:
              '该期刊真实、准确的出版社官网主页 URL（如 ScienceDirect / Springer Nature / Wiley / Taylor & Francis / AGU 等官方域名）。若无法 100% 确定准确官网链接，必须返回空字符串 ""，严禁编造或猜测。',
          },
        },
        required: [
          'journalName',
          'citationCount',
          'sharePercent',
          'avgImpactFactor',
          'casQuartile',
          'jcrQuartile',
          'editorialNote',
          'officialUrl',
        ],
      },
    },
  },
  required: [
    'strategySummary',
    'inferredDisciplines',
    'journals',
    'specialIssues',
    'referenceInsights',
  ],
};

const DETECT_DISCIPLINES_SCHEMA = {
  type: 'object',
  properties: {
    primaryDisciplines: {
      type: 'array',
      items: { type: 'string' },
      description: '1-2个准确、规范的中文主学科标签（例如：环境科学与工程、计算机科学、临床医学）',
    },
    interdisciplinaryFocus: {
      type: 'array',
      items: { type: 'string' },
      description: '2-4个凝练的中文交叉/细分研究方向标签（例如：城市计算、时空图神经网络、医疗影像AI）',
    },
  },
  required: ['primaryDisciplines', 'interdisciplinaryFocus'],
};

const REMINDER_SCHEMA = {
  type: 'object',
  properties: {
    subject: { type: 'string', description: '英文邮件主题行（含稿件编号）' },
    body: { type: 'string', description: '完整、礼貌、符合国际学术规范的英文催稿信正文' },
    chineseSummary: { type: 'string', description: '邮件核心要点中文翻译与语气说明' },
    tips: {
      type: 'array',
      items: { type: 'string' },
      description: '发送催稿信的2-3条实操注意事项',
    },
  },
  required: ['subject', 'body', 'chineseSummary', 'tips'],
};

const PARSE_SUBMISSION_SCHEMA = {
  type: 'object',
  properties: {
    journalName: {
      type: 'string',
      description: '期刊英文或中文全称（如原文为常见缩写请尽量还原全称，无法确认则保留原样；未识别则为空字符串）',
    },
    manuscriptId: {
      type: 'string',
      description: '稿件编号（如 GRL-2026-XXXX、BAE-D-26-04182 等；未找到则为空字符串）',
    },
    status: {
      type: 'string',
      description:
        '最新投稿状态，必须严格映射为以下之一：Submitted、With Editor、Under Review、Major Revision、Minor Revision、Accepted、Desk Reject、Rejected、Transferred',
    },
    date: {
      type: 'string',
      description: '最新状态对应的日期，严格标准化为 YYYY-MM-DD 格式；若无法确定日期则为空字符串',
    },
    events: {
      type: 'array',
      description:
        '若文件或截图中包含多条按时间排列的状态记录（例如投稿系统状态历史表），请按时间从早到晚提取全部节点；若只有单一状态，则返回包含该节点的单元素数组或空数组。',
      items: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            description:
              '状态枚举值：Submitted、With Editor、Under Review、Major Revision、Minor Revision、Accepted、Desk Reject、Rejected、Transferred',
          },
          date: {
            type: 'string',
            description: 'YYYY-MM-DD 格式日期',
          },
          note: {
            type: 'string',
            description: '该节点的简短中文备注（选填）',
          },
        },
        required: ['status', 'date'],
      },
    },
    isSpecialIssue: {
      type: 'boolean',
      description: '该次投稿或决定书是否涉及特刊（Special Issue / Collection / Virtual Special Issue）',
    },
    specialIssueName: {
      type: 'string',
      description: '若涉及特刊，提取特刊名称；否则为空字符串',
    },
    tags: {
      type: 'array',
      items: { type: 'string' },
      description:
        '若为拒稿或大修/小修文件，匹配原因标签（仅允许取值：Scope不符、创新性不足、审稿周期过长、数据/方法质疑、其他）；非拒稿/修回可返回空数组',
    },
    summary: {
      type: 'string',
      description: '对来信、截图或审稿决定书核心内容的简明中文总结（50-160字），重点提炼编辑/审稿人核心观点或下一步动作。',
    },
  },
  required: [
    'journalName',
    'manuscriptId',
    'status',
    'date',
    'events',
    'isSpecialIssue',
    'specialIssueName',
    'tags',
    'summary',
  ],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/parse-submission', async (req, res) => {
    try {
      const { sourceType, mimeType, base64Data, textContent, fileName, lang } = req.body as {
        sourceType?: 'image' | 'pdf' | 'docx' | 'text';
        mimeType?: string;
        base64Data?: string;
        textContent?: string;
        fileName?: string;
        lang?: 'zh' | 'en';
      };
      const isEn = lang === 'en';

      if (!sourceType) {
        return res.status(400).json({
          error: isEn ? 'Missing payload type to parse.' : '缺少待解析的数据类型。',
        });
      }

      const validStatuses = new Set([
        'Submitted',
        'With Editor',
        'Under Review',
        'Major Revision',
        'Minor Revision',
        'Accepted',
        'Desk Reject',
        'Rejected',
        'Transferred',
      ]);
      const validTags = new Set([
        'Scope不符',
        '创新性不足',
        '审稿周期过长',
        '数据/方法质疑',
        '其他',
      ]);

      const parsePrompt = `请仔细阅读所提供的学术期刊投稿系统截图、投稿确认函、审稿状态邮件或编辑决定书（文件名参考：${fileName || 'Untitled'}），精准提取结构化投稿信息。

状态映射规则（严格遵守）：
- "Submitted to Journal" / "Manuscript Submitted" / "Submission Received" -> "Submitted"
- "With Editor" / "Editor Assigned" / "Editorial Assessment" / "Awaiting Admin Processing" -> "With Editor"
- "Under Review" / "Peer Review" / "Reviewers Invited" / "Required Reviews Completed" / "Decision in Process" -> "Under Review"
- "Major Revision" / "Revise and Resubmit" -> "Major Revision"
- "Minor Revision" -> "Minor Revision"
- "Accept" / "Accepted" / "Accept as is" -> "Accepted"
- "Decline without external review" / "Reject without review" / "Desk Reject" / "Out of scope" (未送外审直接拒稿) -> "Desk Reject"
- "Reject" / "Rejected" / "Declined" (经外审后拒稿) -> "Rejected"
- "Transfer" / "Transferred" / "Withdrawn" -> "Transferred"

提取要点：
1. journalName：尽量识别并还原期刊标准全称（例如把 GRL 还原为 Geophysical Research Letters，BAE 还原为 Building and Environment，RSE 还原为 Remote Sensing of Environment；不确定时保留原文）。
2. manuscriptId：准确提取稿件编号（Manuscript ID / Reference Number / Submission ID）。
3. date：必须格式化为 YYYY-MM-DD（例如 "18 Nov 2026" -> "2026-11-18"）；若有多条历史状态行，请将全部状态行按时间从早到晚写入 events 数组，并将最新一条的状态与日期填入顶层 status 和 date。
4. isSpecialIssue & specialIssueName：检查是否提及 Special Issue / VSI / Collection。
5. tags：如果是拒稿信或审稿修改意见，准确归纳原因标签（严格仅限以下枚举值：Scope不符、创新性不足、审稿周期过长、数据/方法质疑、其他）。
6. 【输出语言强制要求】：${
        isEn
          ? 'The user interface is in ENGLISH. You MUST write the "summary" field and every "events[].note" field in concise, natural, professional English (50-120 words for summary).'
          : '当前用户界面为中文，请务必使用简明、专业的简体中文撰写 summary（50-160字）与 events[].note 字段。'
      }`;

      let inputPayload:
        | string
        | Array<
            | { type: 'text'; text: string }
            | { type: 'image'; mime_type: string; data: string }
            | { type: 'document'; mime_type: string; data: string }
          >;

      if (sourceType === 'image') {
        if (!base64Data) {
          return res.status(400).json({ error: '缺少截图数据，请重新上传或粘贴图片。' });
        }
        inputPayload = [
          {
            type: 'image',
            mime_type: mimeType || 'image/png',
            data: base64Data,
          },
          {
            type: 'text',
            text: parsePrompt,
          },
        ];
      } else if (sourceType === 'pdf') {
        if (!base64Data) {
          return res.status(400).json({ error: '缺少 PDF 文件数据，请重新上传。' });
        }
        inputPayload = [
          {
            type: 'document',
            mime_type: 'application/pdf',
            data: base64Data,
          },
          {
            type: 'text',
            text: parsePrompt,
          },
        ];
      } else if (sourceType === 'docx') {
        if (!base64Data) {
          return res.status(400).json({ error: '缺少 Word 文档数据，请重新上传。' });
        }
        const buffer = Buffer.from(base64Data, 'base64');
        const extracted = await mammoth.extractRawText({ buffer });
        const docText = extracted.value?.trim();
        if (!docText) {
          return res.status(400).json({ error: '未能从该 Word 文档中提取到有效文本内容。' });
        }
        inputPayload = `${parsePrompt}\n\n【Word 文档内容如下】\n${docText.slice(0, 30000)}`;
      } else {
        const cleanText = textContent?.trim();
        if (!cleanText) {
          return res.status(400).json({ error: '待解析的文本内容为空，请上传有效文件或粘贴邮件正文。' });
        }
        inputPayload = `${parsePrompt}\n\n【文件/邮件正文如下】\n${cleanText.slice(0, 30000)}`;
      }

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputPayload,
        system_instruction:
          '你是严谨的学术期刊投稿状态解析引擎，擅长从各种出版社（Elsevier、Springer Nature、Wiley、IEEE、Taylor & Francis、MDPI、ACS 等）的投稿系统截图、PDF 决定书与 EML/文本邮件中精准提取结构化字段。所有输出严格符合 JSON Schema。',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PARSE_SUBMISSION_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({ error: 'AI 未返回有效解析结果，请更换清晰截图或重试。' });
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        journalName?: string;
        manuscriptId?: string;
        status?: string;
        date?: string;
        events?: Array<{ status?: string; date?: string; note?: string }>;
        isSpecialIssue?: boolean;
        specialIssueName?: string;
        tags?: string[];
        summary?: string;
      };

      const sanitizeDate = (d?: string) => {
        if (!d) return '';
        const match = d.trim().match(/\d{4}-\d{2}-\d{2}/);
        return match ? match[0] : '';
      };

      const normalizedEvents = Array.isArray(parsed.events)
        ? parsed.events
            .filter((ev) => ev && validStatuses.has(ev.status || '') && sanitizeDate(ev.date))
            .map((ev) => ({
              status: ev.status!,
              date: sanitizeDate(ev.date),
              note: ev.note?.trim() || undefined,
            }))
        : [];

      const safeStatus = validStatuses.has(parsed.status || '')
        ? parsed.status!
        : normalizedEvents[normalizedEvents.length - 1]?.status || 'Submitted';
      const safeDate =
        sanitizeDate(parsed.date) ||
        normalizedEvents[normalizedEvents.length - 1]?.date ||
        '';
      const safeTags = Array.isArray(parsed.tags)
        ? parsed.tags.filter((t) => validTags.has(t))
        : [];

      return res.json({
        journalName: parsed.journalName?.trim() || '',
        manuscriptId: parsed.manuscriptId?.trim() || '',
        status: safeStatus,
        date: safeDate,
        events: normalizedEvents,
        isSpecialIssue: Boolean(parsed.isSpecialIssue),
        specialIssueName: parsed.specialIssueName?.trim() || '',
        tags: safeTags,
        summary: parsed.summary?.trim() || '',
      });
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error('Error in /api/parse-submission:', err instanceof Error ? err.message : 'Unknown error');
      }
      return sendAiRouteError(
        res,
        err,
        isEn ? 'Failed to parse file or screenshot.' : '智能解析文件或截图失败，请检查格式后重试。',
        isEn
      );
    }
  });

  app.post('/api/detect-disciplines', async (req, res) => {
    try {
      const { title, abstract, keywords, lang } = req.body as {
        title?: string;
        abstract?: string;
        keywords?: string;
        lang?: 'zh' | 'en';
      };
      const isEn = lang === 'en';

      if (!title?.trim() && !abstract?.trim()) {
        return res.status(400).json({
          error: isEn
            ? 'Please enter a manuscript title or abstract before auto-detecting disciplines.'
            : '请先填写论文标题或摘要后再进行学科自动识别。',
        });
      }

      const prompt = isEn
        ? `Analyze the following academic manuscript title, abstract, and keywords to identify its Primary Discipline(s) and Interdisciplinary Focus tags.

Title: ${title || 'N/A'}
Keywords: ${keywords || 'N/A'}
Abstract:
${abstract || 'N/A'}

Requirements:
1. primaryDisciplines: Return 1-2 standard, concise English primary discipline names (e.g., Environmental Science & Engineering, Computer Science, Remote Sensing & GIS, Biomedical Engineering).
2. interdisciplinaryFocus: Return 2-4 crisp English interdisciplinary/sub-field tags (e.g., Urban Computing, Spatio-Temporal Graph Neural Networks, Medical Multimodal AI).
3. Strictly avoid duplicates or vague terms, and follow the JSON Schema.`
        : `请根据以下学术论文的标题、摘要与关键词，精准识别其所属的“主学科”与“交叉/细分方向”标签。

论文标题：${title || '未填写'}
关键词：${keywords || '未填写'}
论文摘要：
${abstract || '未填写'}

要求：
1. primaryDisciplines：返回 1-2 个标准、规范的中文主学科名称（如：环境科学与工程、计算机科学、遥感与地理信息科学、生物医学工程等）。
2. interdisciplinaryFocus：返回 2-4 个高度凝练的中文交叉/细分方向标签（每个标签 3-10 个字，如：城市计算、时空图神经网络、医学多模态大模型等）。
3. 严禁重复或泛泛而谈，严格按 JSON Schema 输出。`;

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: isEn
          ? 'You are an expert academic taxonomy specialist skilled at extracting concise English primary discipline and interdisciplinary focus tags.'
          : '你是权威学术分类专家，擅长基于题目与摘要精准抽取中文主学科与交叉细分方向标签。',
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DETECT_DISCIPLINES_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({
          error: isEn ? 'Failed to detect disciplines. Please try again.' : '未能识别学科方向，请重试。',
        });
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        primaryDisciplines?: string[];
        interdisciplinaryFocus?: string[];
      };

      return res.json({
        primaryDisciplines: (parsed.primaryDisciplines ?? []).slice(0, 2),
        interdisciplinaryFocus: (parsed.interdisciplinaryFocus ?? []).slice(0, 4),
      });
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error('Error in /api/detect-disciplines:', err instanceof Error ? err.message : 'Unknown error');
      }
      return sendAiRouteError(
        res,
        err,
        isEn ? 'Failed to detect disciplines.' : '自动识别学科方向失败，请稍后重试。',
        isEn
      );
    }
  });

  app.post('/api/recommend', async (req, res) => {
    try {
      const {
        input,
        submissionHistory,
        excludedJournals,
        autoExcludeSubmitted,
        lang,
        showCasMetrics,
        recommendCount,
      } = req.body as {
        input?: {
          title?: string;
          abstract?: string;
          keywords?: string;
          references?: string;
          discipline?: string;
          primaryDisciplines?: string[];
          interdisciplinaryFocus?: string[];
          targetIndexes?: string[];
          excludePureEsci?: boolean;
          casPartitions?: string[];
          jcrPartitions?: string[];
          preferCasTop?: boolean;
          avoidWarningJournals?: boolean;
          targetPartition?: string;
          oaPreference?: string;
          speedPriority?: string;
          recommendCount?: number;
        };
        submissionHistory?: SubmissionHistoryItem[];
        excludedJournals?: string[];
        autoExcludeSubmitted?: boolean;
        lang?: 'zh' | 'en';
        showCasMetrics?: boolean;
        recommendCount?: number;
      };
      const isEn = lang === 'en';
      const useCasConstraints = !isEn || Boolean(showCasMetrics);
      const targetJournalCount = normalizeRecommendCount(recommendCount ?? input?.recommendCount);
      const tierQuota = Math.floor(targetJournalCount / 3);

      if (!input?.title?.trim() && !input?.abstract?.trim()) {
        return res.status(400).json({
          error: isEn
            ? 'Please enter at least a manuscript title or abstract before running journal matching.'
            : '请至少填写论文标题或摘要后再启动智能选刊。',
        });
      }

      const historyList = Array.isArray(submissionHistory) ? submissionHistory : [];
      const submittedNames = historyList
        .map((h) => h.journalName?.trim())
        .filter((n): n is string => Boolean(n));

      const rawExcludedList = Array.isArray(excludedJournals)
        ? excludedJournals
            .map((n) => (typeof n === 'string' ? n.trim() : ''))
            .filter(Boolean)
        : autoExcludeSubmitted !== false
          ? submittedNames
          : [];

      const seenExcludedNorm = new Set<string>();
      const excludedNames: string[] = [];
      for (const name of rawExcludedList) {
        const norm = normalizeJournalName(name);
        if (norm && !seenExcludedNorm.has(norm)) {
          seenExcludedNorm.add(norm);
          excludedNames.push(name);
        }
      }

      const primaryList = Array.isArray(input.primaryDisciplines)
        ? input.primaryDisciplines.filter(Boolean)
        : [];
      const interList = Array.isArray(input.interdisciplinaryFocus)
        ? input.interdisciplinaryFocus.filter(Boolean)
        : [];
      const targetIndexes = Array.isArray(input.targetIndexes)
        ? input.targetIndexes.filter(Boolean)
        : [];
      const excludePureEsci = Boolean(input.excludePureEsci);
      const casPartitions = Array.isArray(input.casPartitions)
        ? input.casPartitions.filter(Boolean)
        : [];
      const jcrPartitions = Array.isArray(input.jcrPartitions)
        ? input.jcrPartitions.filter(Boolean)
        : [];
      const preferCasTop = Boolean(input.preferCasTop);
      const avoidWarningJournals = Boolean(input.avoidWarningJournals);

      // Detect whether user selected a wide multi-tier partition span
      const distinctCasTiers = new Set(
        casPartitions.map((p) => {
          if (p.includes('一区')) return 1;
          if (p.includes('二区')) return 2;
          if (p.includes('三区')) return 3;
          if (p.includes('四区')) return 4;
          return 0;
        })
      );
      const hasWidePartitionSpan =
        (useCasConstraints && distinctCasTiers.size >= 2) || jcrPartitions.length >= 2;

      const partitionPromptSection = useCasConstraints
        ? `- 中科院分区（CAS）强约束：${casPartitions.length > 0 ? casPartitions.join('、') : '不限'}
- JCR 分区强约束：${jcrPartitions.length > 0 ? jcrPartitions.join('、') : '不限'}
- 优先中科院 Top 期刊：${preferCasTop ? '【已开启】在满足分区要求的前提下，优先发掘中科院1区 Top / 2区 Top 期刊' : '未开启'}
- 尽量规避中科院预警期刊：${avoidWarningJournals ? '【已开启】严禁或尽量避免推荐近年来曾进入中科院《国际期刊预警名单》的高风险期刊，并在推荐理由中保持客观严谨，优先推荐口碑稳健、长期稳定的主流期刊' : '未开启'}
- 分区梯度分配要求：${
            hasWidePartitionSpan
              ? '用户勾选了跨度较大的多个分区，请严格优先满足所选分区组合，并明确按「冲刺（高分区）→ 稳妥（中分区）→ 保底（低分区）」进行梯度分配，在每本期刊的 submissionTier 字段中准确标注对应梯队！'
              : '请严格优先推荐符合上述中科院分区与 JCR 分区组合的期刊，并在 submissionTier 中客观标注该刊在当前筛选范围中的定位。'
          }`
        : `- JCR Quartile Strong Constraint: ${jcrPartitions.length > 0 ? jcrPartitions.join(', ') : 'Any (Q1-Q4)'}
- Regional Focus: International JCR Quartile & Web of Science indexing primary (still populate casQuartile accurately in the JSON schema for compatibility, while keeping all narrative rationales centered on JCR Quartiles, Impact Factor, and indexing databases).
- Tiered Gradient Requirement: ${
            hasWidePartitionSpan
              ? 'The user selected multiple JCR quartiles; allocate recommended journals across a Reach -> Target -> Safe gradient and label submissionTier as "Reach", "Target", or "Safe".'
              : 'Prioritize journals matching the selected JCR quartiles and label submissionTier objectively as "Reach", "Target", or "Safe".'
          }`;

      const disciplinePromptSection =
        primaryList.length > 0 || interList.length > 0
          ? `- 主学科（Primary Discipline）：${primaryList.length > 0 ? primaryList.join('、') : 'Auto-infer 1-2 primary disciplines'}
- 交叉/细分方向（Interdisciplinary Focus）：${interList.length > 0 ? interList.join('、') : 'Auto-infer 2-4 interdisciplinary focus tags'}
- 学科平衡策略：${
              interList.length >= 2
                ? '当前存在多个交叉方向，候选期刊池必须明确兼顾【主学科传统权威期刊】与【高契合度交叉/综合类期刊】，并在每本期刊的 coveredDisciplines 字段和 matchReason 正文中显式标注覆盖了上述哪些学科/交叉标签！'
                : '请在每本期刊的 coveredDisciplines 字段和 matchReason 正文中显式标注覆盖了哪些主学科与细分方向标签。'
            }`
          : `- 主学科与交叉方向：用户尚未手动填写。请你在 inferredDisciplines 字段中自动精准推断 1-2 个主学科（primaryDisciplines）和 2-4 个交叉/细分方向（interdisciplinaryFocus），并据此在候选期刊池中兼顾【主学科传统权威期刊】与【高契合度交叉/综合类期刊】，在每本期刊的 coveredDisciplines 和 matchReason 中显式标注所覆盖的学科标签！`;

      const indexPromptSection = `- 目标索引库偏好：${targetIndexes.length > 0 ? targetIndexes.join('、') : '不限（默认优先 SCIE / SSCI 核心刊）'}
- 严格排除纯 ESCI 期刊：${excludePureEsci ? '【已开启 — 绝对禁止在 journals 和 specialIssues 中推荐任何仅被 ESCI 收录（纯 ESCI）的期刊，所有推荐刊必须已被 SCIE / SSCI / EI / Scopus 正式收录】' : '未开启（若与方向极度契合可酌情推荐 ESCI 新锐刊，但必须如实将 indexType 标为 ESCI 并将 isPureEsci 设为 true）'}
- 索引库准确标注要求：每本推荐期刊的 indexType 必须准确反映其真实检索库（仅限 SCIE / SSCI / SCIE+SSCI / ESCI / EI / Scopus / EI+Scopus），若用户勾选了“双检索优先（SCIE + SSCI）”，请优先发掘 SCIE+SSCI 双检索期刊。`;

      const exclusionPromptSection =
        excludedNames.length > 0
          ? `
【已排除期刊黑名单（最高优先级，绝对严禁再次推荐）】
以下期刊由用户标记为“已投过 / 不再推荐”或来自当前论文的投稿追踪记录：
${excludedNames.map((name, idx) => `${idx + 1}. ${name}`).join('\n')}

硬性排除要求：
1. 【绝对禁止推荐名单内任何期刊及其缩写/变体】：以上名单中的任何期刊（${excludedNames.join('；')}），包括它们的常见英文缩写、首字母缩略词（如 GRL / RSE / STOTEN 等）、ISO/JCR 简称或拼写变体，均绝对禁止出现在 journals（常规期刊推荐）和 specialIssues（特刊推荐所属期刊）中！
2. 注意：在 referenceInsights（参考文献反推洞察）中，仍应忠实统计用户参考文献里真实高频出现的期刊（即使该期刊已在排除名单中）。`
          : '';

      const historyPromptSection =
        historyList.length > 0
          ? `
【历史投稿与拒稿避坑参考】
当前论文项目已存在以下投稿记录：
${historyList
  .map((item, idx) => {
    const tags = item.rejectionTags?.length ? item.rejectionTags.join('、') : 'None';
    const siInfo = item.isSpecialIssue
      ? ` (Special Issue: ${item.specialIssueName || 'N/A'})`
      : '';
    return `${idx + 1}. Journal: ${item.journalName}${siInfo} | Status: ${item.latestStatus} | Rejection Tags: ${tags} | Notes: ${item.notes || 'None'}`;
  })
  .join('\n')}

避坑要求：
- 【显式规避历史拒稿原因】：请仔细分析上述历史记录中的拒稿标签与备注。在 strategySummary 以及每一本新推荐期刊/特刊的 rejectionMitigation 字段中，必须明确、具体地说明推荐该刊如何针对性规避上一轮的拒稿问题。`
          : `
【历史投稿约束】
当前论文尚无历史投稿记录，请按首轮投稿梯度（Reach / Target / Safe）给出均衡推荐。`;

      const tierOrderingRule = isEn
        ? `STRICT TOP-TO-BOTTOM TIER ORDERING & COUNT (MANDATORY):
You MUST recommend EXACTLY ${targetJournalCount} regular journals in "journals", strictly ordered from highest tier to safest tier:
- First ${tierQuota} journal(s) (#1–#${tierQuota}, top 1/3): "Reach / Top" (high-impact flagship / Q1 top-tier journals) -> set submissionTier strictly to "Reach / Top"
- Middle ${tierQuota} journal(s) (#${tierQuota + 1}–#${tierQuota * 2}, middle 1/3): "Best Fit" (highest thematic alignment & balanced acceptance difficulty) -> set submissionTier strictly to "Best Fit"
- Last ${tierQuota} journal(s) (#${tierQuota * 2 + 1}–#${targetJournalCount}, bottom 1/3): "Safe Choice" (higher acceptance rate / author-friendly review) -> set submissionTier strictly to "Safe Choice"
Every journal must be unique (zero duplicates).`
        : `【推荐数量与从上到下梯队排序硬性规则（必须严格遵守）】
你必须在 journals 数组中严格返回 ${targetJournalCount} 本互不重复的常规推荐期刊，并严格按照“从高到低的投稿梯队”从上到下依次排列：
- 前 1/3（第 1~${tierQuota} 本）：「冲刺顶刊」（高影响力 / 一区或高 IF 顶刊）→ submissionTier 字段必须严格填为 "冲刺顶刊"
- 中 1/3（第 ${tierQuota + 1}~${tierQuota * 2} 本）：「精准匹配」（主题最契合、投稿难度适中）→ submissionTier 字段必须严格填为 "精准匹配"
- 后 1/3（第 ${tierQuota * 2 + 1}~${targetJournalCount} 本）：「稳妥保底」（录用率较高 / 审稿友好）→ submissionTier 字段必须严格填为 "稳妥保底"`;

      const languageOutputRule = isEn
        ? `CRITICAL OUTPUT LANGUAGE REQUIREMENT (ENGLISH):
The user interface is set to ENGLISH. You MUST write ALL narrative, descriptive, and label fields in crisp, idiomatic academic ENGLISH:
- strategySummary (100-180 words in English)
- inferredDisciplines.primaryDisciplines & interdisciplinaryFocus (in English)
- journalPositioning (e.g., "Core Flagship" or "Interdisciplinary Fit")
- submissionTier (strictly one of: "Reach / Top", "Best Fit", "Safe Choice")
- coveredDisciplines (in English)
- reviewSpeed (e.g., "4-6 weeks"), openAccess (e.g., "Hybrid (Free Subscription Option)" or "Gold OA"), apcEstimate (e.g., "Free subscription / ~$3,400 OA")
- matchReason, rejectionMitigation, submissionTips (all in English)
- specialIssues[].guestEditors, fitReason, rejectionMitigation, deadline (in English, e.g., "2027-06-30" or "Rolling")
- referenceInsights[].editorialNote (in English)
- Keep casQuartile in standard format ("中科院1区 Top" / "中科院2区" etc. or "CAS T1 Top") and jcrQuartile strictly as "Q1" / "Q2" / "Q3" / "Q4".`
        : `【输出语言强制要求（简体中文）】：
当前用户界面为中文，请严格使用简洁专业的简体中文输出所有分析说明与标签（期刊英文全称、特刊英文标题保持标准英文）：
- submissionTier 必须严格取值：冲刺顶刊、精准匹配 或 稳妥保底
- journalPositioning 取值：主学科传统权威 或 交叉/综合高契合
- casQuartile 严格格式如：中科院1区 Top / 中科院1区 / 中科院2区 Top / 中科院2区 / 中科院3区 / 中科院4区
- jcrQuartile 严格格式如：Q1 / Q2 / Q3 / Q4`;

      const prompt = `你是一位资深国际学术期刊主编兼科研发表策略顾问。请根据以下论文信息、学科交叉标签、分区约束、目标索引库约束与历史投稿记录，为作者提供精准的智能选刊、特刊检索与参考文献反推洞察。

【论文基本信息】
- 论文标题：${input.title || 'N/A'}
- 关键词：${input.keywords || 'N/A'}
- 摘要：
${input.abstract || 'N/A'}

【学科与交叉方向定位】
${disciplinePromptSection}

【目标分区约束】
${partitionPromptSection}

【目标索引库与投稿偏好】
${indexPromptSection}
- 开放获取偏好：${input.oaPreference || 'Any'}
- 审稿周期偏好：${input.speedPriority || 'Balanced'}

【参考文献列表】
${input.references?.trim() || '(No references provided; infer the 5 most frequently cited core journals in this sub-field based on title and abstract.)'}
${exclusionPromptSection}
${historyPromptSection}

${tierOrderingRule}

${languageOutputRule}

【期刊官网链接（officialUrl）准确性硬性规则】
- 请为 journals、specialIssues、referenceInsights 中的每一本期刊填写 officialUrl 字段，优先返回真实、准确的出版社官网主页链接（例如 ScienceDirect、Springer Nature、Wiley、Taylor & Francis、AGU、IEEE、ACS、Nature Portfolio、MDPI、Frontiers、Oxford Academic 等官方域名）。
- 如果你无法 100% 确定某本期刊准确无误的官网主页 URL（例如不确定具体期刊 slug 或数字 ID），请务必将 officialUrl 设为空字符串 ""，严禁编造、拼接或猜测任何可能 404 的链接！

请严格按照 JSON Schema 输出，确保推荐 ${targetJournalCount} 本按三梯队严格排序的常规期刊、3-4 个特刊方向、5-8 本参考文献高频期刊洞察，并为每条特刊与参考文献洞察准确填写 jcrQuartile（Q1-Q4）、casQuartile 与 officialUrl。`;

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: isEn
          ? 'You are a senior international academic publishing advisor (SCIE/SSCI/ESCI/Scopus/EI). Strictly obey target indexing and quartile constraints, NEVER recommend any journal on the excluded list or any of its abbreviations/acronyms/ISO short titles, never fabricate publishers or officialUrl links (leave officialUrl as "" unless 100% certain of the exact publisher homepage URL), and output all narrative fields in professional English strictly matching the JSON Schema.'
          : '你是严谨的国际 SCI/SCIE/SSCI/ESCI/EI 学术出版顾问，严格遵守用户的目标索引库筛选（包括严格排除纯ESCI要求），绝对严禁推荐用户排除名单中的任何期刊及其常见英文缩写、首字母缩略词或简称变体，严禁编造不存在的虚假出版社名称或官网 URL（对 officialUrl 无法 100% 确定时必须留空字符串 ""），所有输出严格遵循 JSON Schema。',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECOMMEND_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({ error: '模型未返回有效选刊结果，请重试。' });
      }

      const parsed = JSON.parse(extractJsonText(rawText));

      // Server-side hard exclusion safeguards (submitted/manual excluded journals incl. abbreviations + strict pure ESCI exclusion)
      const excludedSet = new Set(excludedNames.map(normalizeJournalName));
      const isPureEsciEntry = (item: { indexType?: string; isPureEsci?: boolean }) => {
        if (item.isPureEsci === true) return true;
        const normalizedIdx = (item.indexType || '').toUpperCase().replace(/\s+/g, '');
        return normalizedIdx === 'ESCI';
      };

      if (Array.isArray(parsed.journals)) {
        const seenJournalKeys = new Set<string>();
        parsed.journals = parsed.journals
          .filter((j: { name?: string }) => {
            if (!j.name) return false;
            const norm = normalizeJournalName(j.name);
            if (
              !norm ||
              matchesExcludedJournal(j.name, excludedNames, excludedSet) ||
              seenJournalKeys.has(norm)
            ) {
              return false;
            }
            seenJournalKeys.add(norm);
            return true;
          })
          .filter((j: { indexType?: string; isPureEsci?: boolean }) =>
            excludePureEsci ? !isPureEsciEntry(j) : true
          )
          .map((j: { officialUrl?: string }) => ({
            ...j,
            officialUrl: sanitizeOfficialUrl(j.officialUrl),
          }))
          .sort(
            (a: { submissionTier?: string }, b: { submissionTier?: string }) =>
              getTierSortRank(a.submissionTier) - getTierSortRank(b.submissionTier)
          );
      }
      if (Array.isArray(parsed.specialIssues)) {
        parsed.specialIssues = parsed.specialIssues
          .filter(
            (s: { journalName?: string }) =>
              !s.journalName || !matchesExcludedJournal(s.journalName, excludedNames, excludedSet)
          )
          .filter((s: { indexType?: string }) =>
            excludePureEsci ? !isPureEsciEntry(s) : true
          )
          .map((s: { officialUrl?: string }) => ({
            ...s,
            officialUrl: sanitizeOfficialUrl(s.officialUrl),
          }));
      }
      if (Array.isArray(parsed.referenceInsights)) {
        parsed.referenceInsights = parsed.referenceInsights.map(
          (r: { officialUrl?: string }) => ({
            ...r,
            officialUrl: sanitizeOfficialUrl(r.officialUrl),
          })
        );
      }

      return res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
        excludedJournals: excludedNames,
      });
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error('Error in /api/recommend:', err instanceof Error ? err.message : 'Unknown error');
      }
      return sendAiRouteError(
        res,
        err,
        isEn ? 'Journal matching failed. Please retry.' : '智能选刊服务请求失败，请稍后重试。',
        isEn
      );
    }
  });

  app.post('/api/recommend-more', async (req, res) => {
    try {
      const {
        input,
        submissionHistory,
        excludedJournals,
        autoExcludeSubmitted,
        existingJournalNames,
        lang,
        showCasMetrics,
      } = req.body as {
        input?: {
          title?: string;
          abstract?: string;
          keywords?: string;
          primaryDisciplines?: string[];
          interdisciplinaryFocus?: string[];
          targetIndexes?: string[];
          excludePureEsci?: boolean;
          casPartitions?: string[];
          jcrPartitions?: string[];
          preferCasTop?: boolean;
          avoidWarningJournals?: boolean;
          oaPreference?: string;
          speedPriority?: string;
        };
        submissionHistory?: SubmissionHistoryItem[];
        excludedJournals?: string[];
        autoExcludeSubmitted?: boolean;
        existingJournalNames?: string[];
        lang?: 'zh' | 'en';
        showCasMetrics?: boolean;
      };
      const isEn = lang === 'en';
      const useCasConstraints = !isEn || Boolean(showCasMetrics);

      if (!input?.title?.trim() && !input?.abstract?.trim()) {
        return res.status(400).json({
          error: isEn
            ? 'Please enter at least a manuscript title or abstract first.'
            : '请先填写论文标题或摘要后再加载更多推荐。',
        });
      }

      const historyList = Array.isArray(submissionHistory) ? submissionHistory : [];
      const submittedNames = historyList
        .map((h) => h.journalName?.trim())
        .filter((n): n is string => Boolean(n));
      const userExcludedNames = Array.isArray(excludedJournals)
        ? excludedJournals
            .map((n) => (typeof n === 'string' ? n.trim() : ''))
            .filter(Boolean)
        : autoExcludeSubmitted !== false
          ? submittedNames
          : [];
      const existingNames = Array.isArray(existingJournalNames)
        ? existingJournalNames.map((n) => (typeof n === 'string' ? n.trim() : '')).filter(Boolean)
        : [];
      const seenExcludedNorm = new Set<string>();
      const allExcludedNames: string[] = [];
      for (const name of [...userExcludedNames, ...existingNames]) {
        const norm = normalizeJournalName(name);
        if (norm && !seenExcludedNorm.has(norm)) {
          seenExcludedNorm.add(norm);
          allExcludedNames.push(name);
        }
      }
      const excludedSet = new Set(allExcludedNames.map(normalizeJournalName));

      const primaryList = Array.isArray(input.primaryDisciplines)
        ? input.primaryDisciplines.filter(Boolean)
        : [];
      const interList = Array.isArray(input.interdisciplinaryFocus)
        ? input.interdisciplinaryFocus.filter(Boolean)
        : [];
      const targetIndexes = Array.isArray(input.targetIndexes)
        ? input.targetIndexes.filter(Boolean)
        : [];
      const excludePureEsci = Boolean(input.excludePureEsci);
      const casPartitions = Array.isArray(input.casPartitions)
        ? input.casPartitions.filter(Boolean)
        : [];
      const jcrPartitions = Array.isArray(input.jcrPartitions)
        ? input.jcrPartitions.filter(Boolean)
        : [];
      const preferCasTop = Boolean(input.preferCasTop);
      const avoidWarningJournals = Boolean(input.avoidWarningJournals);

      const batchCount = 6;
      const tierQuota = 2;

      const moreJournalsSchema = {
        type: 'object',
        properties: {
          journals: RECOMMEND_SCHEMA.properties.journals,
        },
        required: ['journals'],
      };

      const partitionLine = useCasConstraints
        ? `- 中科院分区（CAS）：${casPartitions.length > 0 ? casPartitions.join('、') : '不限'}\n- JCR 分区：${jcrPartitions.length > 0 ? jcrPartitions.join('、') : '不限'}\n- 优先中科院 Top 期刊：${preferCasTop ? '开启' : '未开启'}\n- 尽量规避中科院预警期刊：${avoidWarningJournals ? '开启（避免近年预警期刊）' : '未开启'}`
        : `- JCR Quartile: ${jcrPartitions.length > 0 ? jcrPartitions.join(', ') : 'Any (Q1-Q4)'}`;

      const prompt = `你是一位资深国际学术期刊主编兼科研发表策略顾问。请基于以下论文信息，在【严格排除所有已推荐期刊和历史已投期刊】的基础上，补充推荐 ${batchCount} 本全新、高质量的候选目标期刊。

【论文信息】
- 标题：${input.title || 'N/A'}
- 关键词：${input.keywords || 'N/A'}
- 摘要：
${input.abstract || 'N/A'}
- 主学科：${primaryList.length > 0 ? primaryList.join('、') : '根据摘要推断'}
- 交叉/细分方向：${interList.length > 0 ? interList.join('、') : '根据摘要推断'}

【检索与分区约束】
${partitionLine}
- 目标索引库：${targetIndexes.length > 0 ? targetIndexes.join('、') : '不限（优先 SCIE/SSCI）'}
- 严格排除纯 ESCI：${excludePureEsci ? '【已开启 — 绝对禁止推荐纯 ESCI 期刊】' : '未开启'}
- OA 偏好：${input.oaPreference || 'Any'}
- 审稿节奏偏好：${input.speedPriority || 'Balanced'}

【严禁重复推荐名单（最高优先级，含常见缩写与简称变体）】
以下期刊已推荐过、已投递过或被用户手动排除，绝对禁止再次出现在本次推荐结果中（包括它们的常见英文缩写、首字母缩略词、ISO/JCR 简称或拼写变体）：
${allExcludedNames.length > 0 ? allExcludedNames.join('；') : '（无）'}

【补充推荐数量与严格三梯队顺序】
必须严格返回 ${batchCount} 本全新的、互不重复的期刊，并按从高到低梯队依次排列：
- 第 1~${tierQuota} 本：${isEn ? '"Reach / Top" (high-impact flagship journals)' : '"冲刺顶刊"（高影响力 / 一区顶刊）'}
- 第 ${tierQuota + 1}~${tierQuota * 2} 本：${isEn ? '"Best Fit" (highest thematic alignment & balanced difficulty)' : '"精准匹配"（主题最契合、难度适中）'}
- 第 ${tierQuota * 2 + 1}~${batchCount} 本：${isEn ? '"Safe Choice" (higher acceptance rate / author-friendly review)' : '"稳妥保底"（录用率较高 / 审稿友好）'}

【officialUrl 准确性规则】
- 优先返回真实、准确的出版社官网主页 URL；若无法 100% 确定，请返回空字符串 ""，严禁编造或猜测。

${
  isEn
    ? 'LANGUAGE: Write ALL narrative fields in crisp academic English. submissionTier must strictly be one of "Reach / Top", "Best Fit", or "Safe Choice".'
    : '语言要求：所有分析理由与标签使用简体中文（期刊英文全称保留英文），submissionTier 必须严格取值 "冲刺顶刊"、"精准匹配" 或 "稳妥保底"。'
}`;

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: isEn
          ? 'You are a senior international academic publishing advisor. Recommend 6 brand-new journals strictly excluding every listed journal as well as any of its common abbreviations, acronyms, or ISO short titles, ordered Reach / Top -> Best Fit -> Safe Choice, never fabricating officialUrl links, matching the JSON Schema.'
          : '你是严谨的国际 SCI/SCIE/SSCI/ESCI/EI 学术出版顾问。严格排除名单中所有已投/已推荐/手动排除的期刊及其常见英文缩写、首字母缩略词或简称变体，按「冲刺顶刊 -> 精准匹配 -> 稳妥保底」顺序补充推荐 6 本全新期刊，严禁编造官网链接，输出严格遵循 JSON Schema。',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: moreJournalsSchema,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({
          error: isEn ? 'Failed to load more journals. Please retry.' : '未能加载更多期刊推荐，请重试。',
        });
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        journals?: Array<{
          name?: string;
          indexType?: string;
          isPureEsci?: boolean;
          officialUrl?: string;
          submissionTier?: string;
        }>;
      };

      const isPureEsciEntry = (item: { indexType?: string; isPureEsci?: boolean }) => {
        if (item.isPureEsci === true) return true;
        const normalizedIdx = (item.indexType || '').toUpperCase().replace(/\s+/g, '');
        return normalizedIdx === 'ESCI';
      };

      const seenBatchKeys = new Set<string>();
      const newJournals = (Array.isArray(parsed.journals) ? parsed.journals : [])
        .filter((j) => {
          if (!j.name) return false;
          const norm = normalizeJournalName(j.name);
          if (
            !norm ||
            matchesExcludedJournal(j.name, allExcludedNames, excludedSet) ||
            seenBatchKeys.has(norm)
          ) {
            return false;
          }
          seenBatchKeys.add(norm);
          return true;
        })
        .filter((j) => (excludePureEsci ? !isPureEsciEntry(j) : true))
        .map((j) => ({
          ...j,
          officialUrl: sanitizeOfficialUrl(j.officialUrl),
        }))
        .sort((a, b) => getTierSortRank(a.submissionTier) - getTierSortRank(b.submissionTier));

      return res.json({
        journals: newJournals,
      });
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error('Error in /api/recommend-more:', err instanceof Error ? err.message : 'Unknown error');
      }
      return sendAiRouteError(
        res,
        err,
        isEn ? 'Failed to load more journal recommendations.' : '加载更多期刊推荐失败，请稍后重试。',
        isEn
      );
    }
  });

  app.post('/api/reminder-letter', async (req, res) => {
    try {
      const {
        manuscriptTitle,
        journalName,
        specialIssueName,
        manuscriptId,
        currentStatus,
        statusDate,
        daysStalled,
        authorName,
        tone,
        lang,
      } = req.body as {
        manuscriptTitle?: string;
        journalName?: string;
        specialIssueName?: string;
        manuscriptId?: string;
        currentStatus?: string;
        statusDate?: string;
        daysStalled?: number;
        authorName?: string;
        tone?: string;
        lang?: 'zh' | 'en';
      };
      const isEn = lang === 'en';

      if (!journalName?.trim()) {
        return res.status(400).json({
          error: isEn ? 'Journal name is required.' : '缺少期刊名称，无法生成催稿信。',
        });
      }

      const toneDesc =
        tone === 'formal'
          ? 'Formal & dignified (suitable for flagship/top journals or first gentle status inquiry)'
          : tone === 'urgent-polite'
            ? 'Polite while tactfully noting an upcoming graduation/grant deadline without pressuring the editor'
            : 'Warm, humble, appreciative of editorial and reviewer workload';

      const prompt = `Draft a polished, polite Status Inquiry Email (催稿信) to an international academic journal editorial office.

Manuscript Details:
- Title: ${manuscriptTitle || '[Manuscript Title]'}
- Journal: ${journalName}${specialIssueName ? ` (Special Issue: ${specialIssueName})` : ''}
- Manuscript ID: ${manuscriptId || '[Manuscript ID]'}
- Current Status: ${currentStatus || 'Under Review'}
- Status Since: ${statusDate || 'Recent'}
- Days Elapsed in Current Stage: ${daysStalled ?? 30} days
- Corresponding Author: ${authorName?.trim() || '[Corresponding Author Name]'}
- Desired Tone: ${toneDesc}

Requirements:
1. "subject" and "body" MUST ALWAYS be written in idiomatic, respectful, publication-ready ACADEMIC ENGLISH (regardless of UI language).
2. Clearly include the Manuscript ID, manuscript title, duration in current status, and politely offer to supply any additional information or reviewer suggestions.
3. Write "chineseSummary" (concise guidance/tone overview) and "tips" (2-3 actionable tips) in ${isEn ? 'ENGLISH' : 'SIMPLIFIED CHINESE'}.
4. Strictly follow the JSON Schema.`;

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a senior scientific manuscript editor skilled in drafting courteous, high-response-rate English correspondence with international journal editors.',
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: REMINDER_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({
          error: isEn ? 'Failed to generate status inquiry draft.' : '未能生成催稿信内容，请重试。',
        });
      }

      const parsed = JSON.parse(extractJsonText(rawText));
      return res.json(parsed);
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error('Error in /api/reminder-letter:', err instanceof Error ? err.message : 'Unknown error');
      }
      return sendAiRouteError(
        res,
        err,
        isEn ? 'Failed to generate reminder letter.' : '生成催稿信失败，请稍后重试。',
        isEn
      );
    }
  });

  app.post('/api/draft-letter', async (req, res) => {
    try {
      const {
        letterType,
        manuscriptTitle,
        abstract,
        keywords,
        journalName,
        specialIssueName,
        matchReason,
        submissionTips,
        authorName,
        affiliation,
        lang,
      } = req.body as {
        letterType?: 'cover-letter' | 'pre-submission';
        manuscriptTitle?: string;
        abstract?: string;
        keywords?: string;
        journalName?: string;
        specialIssueName?: string;
        matchReason?: string;
        submissionTips?: string;
        authorName?: string;
        affiliation?: string;
        lang?: 'zh' | 'en';
      };
      const isEn = lang === 'en';
      const type = letterType === 'pre-submission' ? 'pre-submission' : 'cover-letter';

      if (!journalName?.trim()) {
        return res.status(400).json({
          error: isEn ? 'Journal name is required.' : '缺少目标期刊名称。',
        });
      }

      const typeInstructions =
        type === 'cover-letter'
          ? `Draft a formal, persuasive academic COVER LETTER for submitting the manuscript to ${journalName}${specialIssueName ? ` (Special Issue: "${specialIssueName}")` : ''}.
- Open by addressing the Editor-in-Chief and stating the manuscript title and article type (Original Research Article).
- Concisely highlight 2-3 core methodological innovations and empirical findings grounded in the abstract.
- Explicitly explain why this study fits the aims & scope of ${journalName} and appeals to its readership.
- Include standard publication ethics declarations (original work, not under consideration elsewhere, all authors approved, no conflicts of interest).
- Close professionally with the corresponding author's name and affiliation.`
          : `Draft a concise, high-signal PRE-SUBMISSION INQUIRY EMAIL to the Editorial Office / Editor-in-Chief of ${journalName}${specialIssueName ? ` (regarding Special Issue: "${specialIssueName}")` : ''}.
- Keep it brief and easy for a busy editor to skim (under 280 words).
- Introduce the manuscript title, core problem, methodology, and main quantitative takeaway in 1 tight paragraph.
- Explicitly ask whether the manuscript falls within the journal's current scope and editorial interest before formal submission.
- Offer to send the full abstract or manuscript upon request.`;

      const prompt = `${typeInstructions}

Manuscript Information:
- Title: ${manuscriptTitle?.trim() || '[Manuscript Title]'}
- Keywords: ${keywords?.trim() || 'N/A'}
- Abstract: ${abstract?.trim() || 'N/A'}
- Fit Context: ${matchReason || 'N/A'}
- Key Submission Angle: ${submissionTips || 'N/A'}
- Corresponding Author: ${authorName?.trim() || '[Corresponding Author Name]'}
- Affiliation: ${affiliation?.trim() || '[Department, University/Institution]'}

CRITICAL LANGUAGE RULES:
1. "subject" and "body" MUST ALWAYS be written in publication-ready, idiomatic ACADEMIC ENGLISH, regardless of the user's interface language.
2. Write "chineseSummary" (a brief 1-2 sentence summary of the letter strategy) and "tips" (2-3 actionable customization reminders before sending) in ${isEn ? 'ENGLISH' : 'SIMPLIFIED CHINESE'}.
3. Strictly follow the JSON Schema.`;

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are an experienced Nature/Elsevier/IEEE editorial advisor who crafts crisp, persuasive academic English Cover Letters and Pre-submission Inquiries.',
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: REMINDER_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({
          error: isEn ? 'Failed to draft letter. Please try again.' : '未能生成英文草稿，请重试。',
        });
      }

      const parsed = JSON.parse(extractJsonText(rawText));
      return res.json(parsed);
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error('Error in /api/draft-letter:', err instanceof Error ? err.message : 'Unknown error');
      }
      return sendAiRouteError(
        res,
        err,
        isEn ? 'Failed to generate academic letter.' : '生成英文草稿失败，请稍后重试。',
        isEn
      );
    }
  });

  app.post('/api/submission-checklist', async (req, res) => {
    try {
      const { journalName, guideText, manuscriptTitle, lang } = req.body as {
        journalName?: string;
        guideText?: string;
        manuscriptTitle?: string;
        lang?: 'zh' | 'en';
      };

      const isEn = lang === 'en';
      const cleanedJournal = (journalName || '').trim();
      const cleanedGuide = (guideText || '').trim().slice(0, 28000);
      const hasGuide = cleanedGuide.length >= 20;

      if (!cleanedJournal) {
        return res.status(400).json({
          error: isEn
            ? 'Please enter a target journal name first.'
            : '请先输入目标期刊名称。',
        });
      }

      const VALID_CATEGORIES = new Set([
        'structure',
        'blinding',
        'formatting',
        'figures',
        'references',
        'attachments',
      ]);

      const CHECKLIST_SCHEMA = {
        type: 'object',
        properties: {
          summaryNote: {
            type: 'string',
            description:
              'Brief 1-2 sentence overview of key submission formatting priorities or reminders for this journal.',
          },
          officialGuideUrl: {
            type: 'string',
            description:
              'Verified official journal homepage or Guide for Authors URL if 100% certain; otherwise empty string "".',
          },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                categoryId: {
                  type: 'string',
                  description:
                    'Strictly one of: structure, blinding, formatting, figures, references, attachments',
                },
                title: {
                  type: 'string',
                  description: 'Concise actionable checklist item title (1 short line).',
                },
                detail: {
                  type: 'string',
                  description:
                    'Specific actionable explanation. Never invent uncertain numbers or fees.',
                },
                sourceTag: {
                  type: 'string',
                  description:
                    'Strictly "official_guide" ONLY if directly stated in the pasted Guide for Authors text; otherwise "verify_official".',
                },
              },
              required: ['categoryId', 'title', 'detail', 'sourceTag'],
            },
          },
        },
        required: ['summaryNote', 'officialGuideUrl', 'items'],
      };

      const sourceIntegrityRule = hasGuide
        ? isEn
          ? `SOURCE INTEGRITY & ANTI-HALLUCINATION RULES (OFFICIAL GUIDE PROVIDED):
1. The user pasted official Guide for Authors text below. Extract concrete requirements STRICTLY from the pasted text wherever present, and set their sourceTag to "official_guide".
2. Do NOT fabricate numbers, word limits, DPI values, or templates that are NOT in the pasted text.
3. Cover all 6 categories. If a category is not mentioned in the pasted excerpt, still include 1-2 practical standard checks for that category, explicitly note that it was not stated in the pasted excerpt, and set sourceTag to "verify_official".`
          : `【严谨性防幻觉规则（用户已粘贴官网 Guide for Authors 原文）】：
1. 请严格依据用户粘贴的官网投稿指南原文逐条提取具体要求，凡是原文明确提及的条目，sourceTag 必须设为 "official_guide"。
2. 严禁编造原文中未提及的具体数字（如字数上限、费用、DPI 数值或具体模板名称）。
3. 必须覆盖全部 6 大分类；若某个分类在所贴原文中未涉及，可补充 1-2 条常见必核项，并明确说明“所贴指南未提及”，其 sourceTag 必须设为 "verify_official"。`
        : isEn
          ? `SOURCE INTEGRITY & ANTI-HALLUCINATION RULES (JOURNAL NAME ONLY — NO GUIDE TEXT):
1. The user did NOT paste the Guide for Authors text. Generate a practical reference checklist based on common editorial norms for "${cleanedJournal}" and its publisher.
2. STRICTLY FORBID fabricating uncertain specific numbers (exact word limits, exact APC fees, exact reference caps, or specific template links). Use careful phrasing like "Check the journal's exact word limit (typically...)" or "Confirm single- vs double-blind policy on the submission portal".
3. EVERY item MUST have sourceTag set to "verify_official" since no official guide excerpt was provided.`
          : `【严谨性防幻觉规则（仅提供期刊名，未粘贴官网指南）】：
1. 用户未粘贴 Guide for Authors 原文，请基于「${cleanedJournal}」及其出版社常见投稿规范生成实用参考核对清单。
2. 严禁编造不确定的具体数字或硬性指标（如不确定的精确字数上限、最新费用、具体模板要求或引用数量上限），应使用严谨稳妥的表述提示作者核实。
3. 由于未提供官网原文，每一条的 sourceTag 必须严格设为 "verify_official"。`;

      const categoryInstructions = isEn
        ? `REQUIRED 6 CATEGORIES (provide 2-4 concise, non-redundant actionable items per category, ~14-20 items total):
1. "structure" — Manuscript Structure & Word Limits (main text/abstract word limit, title style, Highlights/Key Points, keyword count)
2. "blinding" — Blinding & Anonymization (single-blind vs double-blind, separate Title Page, removing author/funding/acknowledgment identifiers from main text)
3. "formatting" — Formatting & File Types (Word/LaTeX format, font & line spacing, line numbers, section ordering)
4. "figures" — Figures, Tables & Supplementary (TIFF/EPS/PDF image format, DPI resolution, captions placement, table formatting, supplementary files)
5. "references" — References & Citation Style (APA / numbered / author-year style, DOI & reference count norms)
6. "attachments" — Required Additional Files & Declarations (Cover Letter, CRediT author contributions, Data Availability Statement, Conflict of Interest, AI-use disclosure, Ethics approval if applicable)`
        : `【必须完整覆盖的 6 大分类（每类 2~4 条简洁可执行的核对项，总计约 14~20 条）】：
1. "structure"（稿件结构与字数）：正文/摘要字数上限、标题格式要求、Highlights / Key Points、关键词数量
2. "blinding"（盲审与匿名要求）：单盲/双盲模式、是否需拆分独立的 Title Page、正文隐匿作者及基金/致谢信息
3. "formatting"（排版与文件格式）：Word/LaTeX 文件格式、字体行距、连续行号/页码、标准章节顺序
4. "figures"（图表与补充材料）：图片格式 TIFF/EPS/PDF、分辨率 DPI 要求、图注/表注位置、三线表规范、Supplementary 文件要求
5. "references"（参考文献与引用风格）：APA / 编号制 / 著者-出版年制、DOI 与文献数量规范、格式一致性
6. "attachments"（必备附加文件与声明）：Cover Letter、CRediT 作者贡献声明、数据可用性声明（Data Availability）、利益冲突声明、AI 使用声明等`;

      const prompt = `Target Journal: ${cleanedJournal}
${manuscriptTitle?.trim() ? `Manuscript Title (for context): ${manuscriptTitle.trim()}` : ''}

${
  hasGuide
    ? `--- PASTED GUIDE FOR AUTHORS TEXT ---\n${cleanedGuide}\n--- END OF GUIDE TEXT ---`
    : '(No Guide for Authors text pasted; generate a careful reference checklist based on common conventions for this journal.)'
}

${sourceIntegrityRule}

${categoryInstructions}

OFFICIAL URL RULE:
- Only fill "officialGuideUrl" if you are 100% certain of the exact, valid official publisher homepage or Guide for Authors URL for "${cleanedJournal}". Otherwise set it to "".

OUTPUT LANGUAGE:
- Write ALL titles, details, and summaryNote in crisp, clear ${isEn ? 'ACADEMIC ENGLISH' : 'SIMPLIFIED CHINESE (keep standard English academic terms like Title Page, Highlights, CRediT, TIFF, DPI, Cover Letter naturally where appropriate)'}.
- Strictly follow the JSON Schema.`;

      const ai = getAiClient(req, isEn);
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction: isEn
          ? 'You are a meticulous academic publishing & journal production editor. Generate accurate, structured pre-submission formatting checklists across the 6 required categories. Never hallucinate uncertain word limits, fees, or URLs. Strictly adhere to the JSON Schema.'
          : '你是严谨细致的国际学术期刊出版编辑与投稿合规顾问，擅长按 6 大类生成清晰可执行的投前格式核对清单。严禁编造不确定的具体字数上限、费用、模板或官网链接，严格遵循 JSON Schema。',
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CHECKLIST_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        return res.status(502).json({
          error: isEn
            ? 'Failed to generate submission checklist. Please retry.'
            : '未能生成投稿核对清单，请重试。',
        });
      }

      const parsed = JSON.parse(extractJsonText(rawText)) as {
        summaryNote?: string;
        officialGuideUrl?: string;
        items?: Array<{
          categoryId?: string;
          title?: string;
          detail?: string;
          sourceTag?: string;
        }>;
      };

      const sanitizedItems = (Array.isArray(parsed.items) ? parsed.items : [])
        .filter((item) => item && typeof item.title === 'string' && item.title.trim())
        .map((item, idx) => {
          const categoryId = VALID_CATEGORIES.has(item.categoryId || '')
            ? (item.categoryId as string)
            : 'attachments';
          // Hard server-side anti-hallucination guard: only allow "official_guide" when user actually pasted Guide text
          const sourceTag =
            hasGuide && item.sourceTag === 'official_guide'
              ? 'official_guide'
              : 'verify_official';
          return {
            id: `chk_${Date.now()}_${idx}`,
            categoryId,
            title: item.title!.trim(),
            detail: (item.detail || '').trim(),
            sourceTag,
            checked: false,
          };
        });

      return res.json({
        journalName: cleanedJournal,
        usedOfficialGuide: hasGuide,
        summaryNote: (parsed.summaryNote || '').trim(),
        officialGuideUrl: sanitizeOfficialUrl(parsed.officialGuideUrl),
        items: sanitizedItems,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const isEn = req.body?.lang === 'en';
      if (!(err instanceof ApiKeyError)) {
        console.error(
          'Error in /api/submission-checklist:',
          err instanceof Error ? err.message : 'Unknown error'
        );
      }
      return sendAiRouteError(
        res,
        err,
        isEn
          ? 'Failed to generate submission checklist. Please retry.'
          : '生成投稿核对清单失败，请稍后重试。',
        isEn
      );
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Paper Forest server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

import {
  AppLanguage,
  CasPartitionOption,
  IndexDatabasePreference,
  JcrPartitionOption,
  JournalIndexType,
  JournalRecommendation,
  RecommendationResult,
  RejectionTag,
  StatusEvent,
  SubmissionRecord,
  SubmissionStatus,
} from '../types';

export const INDEX_DATABASE_OPTIONS: IndexDatabasePreference[] = [
  'SCIE（含原SCI）',
  'SSCI',
  'ESCI',
  'EI / Scopus',
  '双检索优先（SCIE + SSCI）',
];

export const CAS_PARTITION_OPTIONS: CasPartitionOption[] = [
  '一区 Top',
  '一区',
  '二区 Top',
  '二区',
  '三区',
  '四区',
];

export const JCR_PARTITION_OPTIONS: JcrPartitionOption[] = ['Q1', 'Q2', 'Q3', 'Q4'];

export function getCasBadgeMeta(
  casQuartile?: string,
  lang: 'zh' | 'en' = 'zh'
): {
  label: string;
  badgeClass: string;
} {
  const raw = (casQuartile || '').trim();
  const isTop = /top/i.test(raw);
  if (/1区|一区|tier\s*1|\bt1\b/i.test(raw)) {
    return {
      label:
        lang === 'en'
          ? isTop
            ? 'CAS T1 Top'
            : 'CAS T1'
          : isTop
            ? '中科院1区 Top'
            : '中科院1区',
      badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
    };
  }
  if (/2区|二区|tier\s*2|\bt2\b/i.test(raw)) {
    return {
      label:
        lang === 'en'
          ? isTop
            ? 'CAS T2 Top'
            : 'CAS T2'
          : isTop
            ? '中科院2区 Top'
            : '中科院2区',
      badgeClass: isTop
        ? 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]'
        : 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    };
  }
  if (/3区|三区|tier\s*3|\bt3\b/i.test(raw)) {
    return {
      label: lang === 'en' ? 'CAS T3' : '中科院3区',
      badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    };
  }
  if (/4区|四区|tier\s*4|\bt4\b/i.test(raw)) {
    return {
      label: lang === 'en' ? 'CAS T4' : '中科院4区',
      badgeClass: 'bg-[#EFEAE0] text-[#49584B] border-[#E2D9C5]',
    };
  }
  return {
    label: raw || (lang === 'en' ? 'CAS N/A' : '中科院待查'),
    badgeClass: 'bg-[#EFEAE0] text-[#636E5E] border-[#E2D9C5]',
  };
}

export function getJcrBadgeMeta(
  jcrQuartile?: string,
  lang: 'zh' | 'en' = 'zh'
): {
  label: string;
  badgeClass: string;
} {
  const raw = (jcrQuartile || '').trim().toUpperCase();
  if (raw.includes('Q1')) {
    return {
      label: 'JCR Q1',
      badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
    };
  }
  if (raw.includes('Q2')) {
    return {
      label: 'JCR Q2',
      badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    };
  }
  if (raw.includes('Q3')) {
    return {
      label: 'JCR Q3',
      badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    };
  }
  if (raw.includes('Q4')) {
    return {
      label: 'JCR Q4',
      badgeClass: 'bg-[#EFEAE0] text-[#49584B] border-[#E2D9C5]',
    };
  }
  return {
    label: raw
      ? raw.startsWith('JCR')
        ? raw
        : `JCR ${raw}`
      : lang === 'en'
        ? 'JCR N/A'
        : 'JCR 待查',
    badgeClass: 'bg-[#EFEAE0] text-[#636E5E] border-[#E2D9C5]',
  };
}

export function buildRecommendationMarkdown(
  projectName: string,
  recommendation: RecommendationResult,
  journals: JournalRecommendation[],
  lang: 'zh' | 'en' = 'zh',
  showCas = true
): string {
  const lines: string[] = [];

  if (lang === 'en') {
    lines.push(`# Journal Recommendation Report: ${projectName}`);
    lines.push('');
    lines.push(`> Generated on: ${recommendation.generatedAt.slice(0, 10)}`);
    lines.push('');
    lines.push('## 1. Overall Publication Strategy & Risk Mitigation');
    lines.push('');
    lines.push(recommendation.strategySummary);
    lines.push('');
    lines.push('## 2. Target Journal Comparison Table');
    lines.push('');
    if (showCas) {
      lines.push(
        '| Journal | Index | Impact Factor | CAS Partition | JCR Quartile | Tier / Positioning | First Decision | Access Model | Match |'
      );
      lines.push('| --- | --- | ---: | --- | --- | --- | --- | --- | ---: |');
    } else {
      lines.push(
        '| Journal | Index | Impact Factor | JCR Quartile | Tier / Positioning | First Decision | Access Model | Match |'
      );
      lines.push('| --- | --- | ---: | --- | --- | --- | --- | ---: |');
    }

    for (const j of journals) {
      const casLabel = getCasBadgeMeta(j.casQuartile, 'en').label;
      const jcrLabel = getJcrBadgeMeta(j.jcrQuartile, 'en').label;
      const tierPos = [j.submissionTier, j.journalPositioning].filter(Boolean).join(' · ') || '-';
      const safeName = j.name.replace(/\|/g, '\\|');
      if (showCas) {
        lines.push(
          `| ${safeName} | ${j.indexType || 'SCIE'} | ${j.impactFactor} | ${casLabel} | ${jcrLabel} | ${tierPos} | ${j.reviewSpeed} | ${j.openAccess} | ${j.matchScore}% |`
        );
      } else {
        lines.push(
          `| ${safeName} | ${j.indexType || 'SCIE'} | ${j.impactFactor} | ${jcrLabel} | ${tierPos} | ${j.reviewSpeed} | ${j.openAccess} | ${j.matchScore}% |`
        );
      }
    }

    lines.push('');
    lines.push('## 3. Detailed Rationale & Submission Tips');
    lines.push('');
    journals.forEach((j, idx) => {
      const casLabel = getCasBadgeMeta(j.casQuartile, 'en').label;
      const jcrLabel = getJcrBadgeMeta(j.jcrQuartile, 'en').label;
      lines.push(`### ${idx + 1}. ${j.name}`);
      lines.push(
        `- **Key Metrics**: ${j.publisher} | ISSN ${j.issn} | Index: ${j.indexType || 'SCIE'} | IF ${j.impactFactor}${showCas ? ` | ${casLabel}` : ''} | ${jcrLabel} | Review: ${j.reviewSpeed}`
      );
      if (j.coveredDisciplines && j.coveredDisciplines.length > 0) {
        lines.push(`- **Covered Disciplines**: ${j.coveredDisciplines.join(', ')}`);
      }
      if (isJournalPureEsci(j)) {
        lines.push(
          '- **Note**: ESCI-indexed journal (some institutions may not count ESCI toward SCI graduation requirements; please verify beforehand).'
        );
      }
      lines.push(`- **Fit Rationale**: ${j.matchReason}`);
      lines.push(`- **Rejection Mitigation**: ${j.rejectionMitigation}`);
      lines.push(`- **Submission Tips**: ${j.submissionTips}`);
      lines.push('');
    });

    lines.push('---');
    lines.push(
      showCas
        ? '*Note: Quartile and partition data are AI-generated estimates. Please verify official Clarivate JCR quartiles and CAS rankings/early warning lists for the current year.*'
        : '*Note: Impact factor and JCR quartile data are AI-generated estimates. Please verify the latest official Clarivate Journal Citation Reports (JCR) data.*'
    );
    return lines.join('\n');
  }

  lines.push(`# 选刊推荐报告：${projectName}`);
  lines.push('');
  lines.push(`> 生成时间：${recommendation.generatedAt.slice(0, 10)}`);
  lines.push('');
  lines.push('## 一、整体选刊策略与避坑摘要');
  lines.push('');
  lines.push(recommendation.strategySummary);
  lines.push('');
  lines.push('## 二、目标期刊对比表格');
  lines.push('');
  lines.push(
    '| 期刊名称 | 索引库 | 影响因子 | 中科院分区 | JCR 分区 | 梯度/定位 | 预估一审周期 | 出版模式 | 契合度 |'
  );
  lines.push('| --- | --- | ---: | --- | --- | --- | --- | --- | ---: |');
  for (const j of journals) {
    const casLabel = getCasBadgeMeta(j.casQuartile, 'zh').label;
    const jcrLabel = getJcrBadgeMeta(j.jcrQuartile, 'zh').label;
    const tierPos = [j.submissionTier, j.journalPositioning].filter(Boolean).join(' · ') || '-';
    const safeName = j.name.replace(/\|/g, '\\|');
    lines.push(
      `| ${safeName} | ${j.indexType || 'SCIE'} | ${j.impactFactor} | ${casLabel} | ${jcrLabel} | ${tierPos} | ${j.reviewSpeed} | ${j.openAccess} | ${j.matchScore}% |`
    );
  }
  lines.push('');
  lines.push('## 三、各期刊详细推荐理由与规避策略');
  lines.push('');
  journals.forEach((j, idx) => {
    const casLabel = getCasBadgeMeta(j.casQuartile, 'zh').label;
    const jcrLabel = getJcrBadgeMeta(j.jcrQuartile, 'zh').label;
    lines.push(`### ${idx + 1}. ${j.name}`);
    lines.push(
      `- **基础指标**：${j.publisher} | ISSN ${j.issn} | 索引库：${j.indexType || 'SCIE'} | IF ${j.impactFactor} | ${casLabel} | ${jcrLabel} | 一审 ${j.reviewSpeed}`
    );
    if (j.coveredDisciplines && j.coveredDisciplines.length > 0) {
      lines.push(`- **覆盖学科标签**：${j.coveredDisciplines.join('、')}`);
    }
    if (isJournalPureEsci(j)) {
      lines.push('- **特别提示**：ESCI 期刊（部分单位毕业要求不计入 SCI，请提前核实）');
    }
    lines.push(`- **推荐理由**：${j.matchReason}`);
    lines.push(`- **规避拒稿策略**：${j.rejectionMitigation}`);
    lines.push(`- **投稿实操建议**：${j.submissionTips}`);
    lines.push('');
  });

  lines.push('---');
  lines.push(
    '*提示：分区数据为 AI 参考值，最新分区与预警状态请以中科院文献情报中心及 Clarivate JCR 官方当年发布为准。*'
  );
  return lines.join('\n');
}

export function getIndexBadgeMeta(indexType?: JournalIndexType | string): {
  label: string;
  badgeClass: string;
} {
  const normalized = (indexType || 'SCIE').toUpperCase().replace(/\s+/g, '');
  if (normalized === 'SCIE+SSCI' || normalized === 'SSCI+SCIE') {
    return {
      label: 'SCIE+SSCI',
      badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    };
  }
  if (normalized === 'SCIE' || normalized === 'SCI') {
    return {
      label: 'SCIE',
      badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
    };
  }
  if (normalized === 'SSCI') {
    return {
      label: 'SSCI',
      badgeClass: 'bg-[#F3E8FF] text-[#7E22CE] border-[#E9D5FF]',
    };
  }
  if (normalized === 'ESCI') {
    return {
      label: 'ESCI',
      badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
    };
  }
  if (normalized === 'EI+SCOPUS' || normalized === 'EI' || normalized === 'SCOPUS') {
    return {
      label: indexType || 'EI / Scopus',
      badgeClass: 'bg-[#EFEAE0] text-[#49584B] border-[#E2D9C5]',
    };
  }
  return {
    label: indexType || 'SCIE',
    badgeClass: 'bg-[#EFEAE0] text-[#49584B] border-[#E2D9C5]',
  };
}

export function isJournalPureEsci(
  journal: Pick<JournalRecommendation, 'indexType' | 'isPureEsci'>
): boolean {
  if (journal.isPureEsci === true) return true;
  const normalized = (journal.indexType || '').toUpperCase().replace(/\s+/g, '');
  return normalized === 'ESCI';
}

export const SUBMISSION_STATUS_OPTIONS: Array<{
  value: SubmissionStatus;
  emoji: string;
  labelCn: string;
  shortLabel: string;
  category: 'active' | 'accepted' | 'rejected' | 'transferred';
  barColor: string;
  badgeClass: string;
}> = [
  {
    value: 'Submitted',
    emoji: '🌱',
    labelCn: '已投稿',
    shortLabel: '已投稿 Submitted',
    category: 'active',
    barColor: '#76B98B',
    badgeClass: 'bg-[#EAEFE6] text-[#2A523E] border-[#CBD6C5]',
  },
  {
    value: 'With Editor',
    emoji: '🌤️',
    labelCn: '编辑处理中',
    shortLabel: '编辑处理中 With Editor',
    category: 'active',
    barColor: '#60B3E8',
    badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
  },
  {
    value: 'Under Review',
    emoji: '💧',
    labelCn: '外审中',
    shortLabel: '外审中 Under Review',
    category: 'active',
    barColor: '#38A3D9',
    badgeClass: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
  },
  {
    value: 'Major Revision',
    emoji: '✂️',
    labelCn: '大修',
    shortLabel: '大修 Major Revision',
    category: 'active',
    barColor: '#E5A93C',
    badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
  },
  {
    value: 'Minor Revision',
    emoji: '✂️',
    labelCn: '小修',
    shortLabel: '小修 Minor Revision',
    category: 'active',
    barColor: '#63BA8D',
    badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
  },
  {
    value: 'Accepted',
    emoji: '🌸',
    labelCn: '已接收',
    shortLabel: '已接收 Accepted',
    category: 'accepted',
    barColor: '#2F5D46',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  },
  {
    value: 'Published',
    emoji: '🌳',
    labelCn: '已发表',
    shortLabel: '已发表 Published',
    category: 'accepted',
    barColor: '#2F5D46',
    badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
  },
  {
    value: 'Desk Reject',
    emoji: '🍂',
    labelCn: '初审拒稿',
    shortLabel: '初审拒稿 Desk Reject',
    category: 'rejected',
    barColor: '#F1798D',
    badgeClass: 'bg-[#FBEAE8] text-[#A83834] border-[#ECC4C0]',
  },
  {
    value: 'Rejected',
    emoji: '🍂',
    labelCn: '外审拒稿',
    shortLabel: '外审拒稿 Rejected',
    category: 'rejected',
    barColor: '#E85D75',
    badgeClass: 'bg-[#FBEAE8] text-[#A83834] border-[#ECC4C0]',
  },
  {
    value: 'Transferred',
    emoji: '🍃',
    labelCn: '转投/撤稿',
    shortLabel: '转投/撤稿 Transferred',
    category: 'transferred',
    barColor: '#8FB99C',
    badgeClass: 'bg-[#EAEFE6] text-[#2A523E] border-[#CBD6C5]',
  },
];

export const REJECTION_TAG_OPTIONS: RejectionTag[] = [
  'Scope不符',
  '创新性不足',
  '审稿周期过长',
  '数据/方法质疑',
  '其他',
];

export const TERMINAL_STATUSES: Set<SubmissionStatus> = new Set([
  'Accepted',
  'Published',
  'Desk Reject',
  'Rejected',
  'Transferred',
]);

export function getStatusMeta(status: SubmissionStatus) {
  return (
    SUBMISSION_STATUS_OPTIONS.find((opt) => opt.value === status) ??
    SUBMISSION_STATUS_OPTIONS[0]
  );
}

export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO(): string {
  return formatDateISO(new Date());
}

export function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatDateISO(d);
}

export function diffDays(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 0;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}

export function sortEventsChronologically(events: StatusEvent[]): StatusEvent[] {
  return [...events].sort((a, b) => a.date.localeCompare(b.date));
}

export function sortSubmissionsByRound(submissions: SubmissionRecord[]): SubmissionRecord[] {
  return [...submissions].sort((a, b) => {
    const aFirst = sortEventsChronologically(a.events)[0]?.date ?? a.createdAt;
    const bFirst = sortEventsChronologically(b.events)[0]?.date ?? b.createdAt;
    return aFirst.localeCompare(bFirst);
  });
}

export function getLatestEvent(record: SubmissionRecord): StatusEvent | null {
  const sorted = sortEventsChronologically(record.events);
  return sorted.length > 0 ? sorted[sorted.length - 1] : null;
}

export function isRecordTerminal(record: SubmissionRecord): boolean {
  const latest = getLatestEvent(record);
  return latest ? TERMINAL_STATUSES.has(latest.status) : false;
}

export interface TimelineSegment {
  eventId: string;
  status: SubmissionStatus;
  emoji: string;
  labelCn: string;
  startDate: string;
  endDate: string;
  days: number;
  color: string;
  note?: string;
  isOngoing: boolean;
  isTerminalMarker: boolean;
}

export function computeRecordSegments(record: SubmissionRecord): {
  segments: TimelineSegment[];
  totalDays: number;
  startDate: string;
  endDate: string;
  isOngoing: boolean;
} {
  const sorted = sortEventsChronologically(record.events);
  const today = getTodayISO();

  if (sorted.length === 0) {
    return {
      segments: [],
      totalDays: 0,
      startDate: today,
      endDate: today,
      isOngoing: false,
    };
  }

  const segments: TimelineSegment[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    const next = sorted[i + 1];
    const meta = getStatusMeta(curr.status);
    const isLast = i === sorted.length - 1;
    const isTerminal = TERMINAL_STATUSES.has(curr.status);

    if (next) {
      const days = diffDays(curr.date, next.date);
      segments.push({
        eventId: curr.id,
        status: curr.status,
        emoji: meta.emoji,
        labelCn: meta.labelCn,
        startDate: curr.date,
        endDate: next.date,
        days,
        color: meta.barColor,
        note: curr.note,
        isOngoing: false,
        isTerminalMarker: false,
      });
    } else if (isLast && !isTerminal) {
      const days = diffDays(curr.date, today);
      segments.push({
        eventId: curr.id,
        status: curr.status,
        emoji: meta.emoji,
        labelCn: meta.labelCn,
        startDate: curr.date,
        endDate: today,
        days,
        color: meta.barColor,
        note: curr.note,
        isOngoing: true,
        isTerminalMarker: false,
      });
    } else if (isLast && isTerminal) {
      // Terminal outcome milestone (e.g., Desk Reject / Rejected / Accepted)
      segments.push({
        eventId: curr.id,
        status: curr.status,
        emoji: meta.emoji,
        labelCn: meta.labelCn,
        startDate: curr.date,
        endDate: curr.date,
        days: 0,
        color: meta.barColor,
        note: curr.note,
        isOngoing: false,
        isTerminalMarker: true,
      });
    }
  }

  const startDate = sorted[0].date;
  const lastEvent = sorted[sorted.length - 1];
  const isOngoing = !TERMINAL_STATUSES.has(lastEvent.status);
  const endDate = isOngoing ? today : lastEvent.date;
  const totalDays = diffDays(startDate, endDate);

  return {
    segments,
    totalDays,
    startDate,
    endDate,
    isOngoing,
  };
}

export function normalizeJournalKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9\u4e00-\u9fa5]/g, '')
    .trim();
}

export function findMatchingSubmission(
  journalName: string,
  submissions: SubmissionRecord[]
): SubmissionRecord | undefined {
  const target = normalizeJournalKey(journalName);
  if (!target) return undefined;
  return submissions.find((sub) => {
    const subKey = normalizeJournalKey(sub.journalName);
    return subKey === target || (target.length > 6 && (subKey.includes(target) || target.includes(subKey)));
  });
}

export interface ProjectTrackingStats {
  totalSubmittedCount: number;
  cumulativeDays: number;
  latestRound: SubmissionRecord | null;
  latestEvent: StatusEvent | null;
  daysInLatestStatus: number;
  isStalledOver30Days: boolean;
}

export function computeProjectStats(submissions: SubmissionRecord[]): ProjectTrackingStats {
  if (submissions.length === 0) {
    return {
      totalSubmittedCount: 0,
      cumulativeDays: 0,
      latestRound: null,
      latestEvent: null,
      daysInLatestStatus: 0,
      isStalledOver30Days: false,
    };
  }

  const sortedRounds = sortSubmissionsByRound(submissions);
  const today = getTodayISO();

  // Compute cumulative days from earliest first submission to either today (if any active) or latest terminal date
  let earliestDate = today;
  let latestDate = '';
  let hasActiveRound = false;

  for (const round of sortedRounds) {
    const sortedEvents = sortEventsChronologically(round.events);
    if (sortedEvents.length === 0) continue;
    if (sortedEvents[0].date < earliestDate) {
      earliestDate = sortedEvents[0].date;
    }
    const lastEv = sortedEvents[sortedEvents.length - 1];
    if (!TERMINAL_STATUSES.has(lastEv.status)) {
      hasActiveRound = true;
    }
    if (lastEv.date > latestDate) {
      latestDate = lastEv.date;
    }
  }

  const effectiveEnd = hasActiveRound ? today : latestDate || today;
  const cumulativeDays = diffDays(earliestDate, effectiveEnd);

  const latestRound = sortedRounds[sortedRounds.length - 1];
  const latestEvent = getLatestEvent(latestRound);
  const isTerminal = latestEvent ? TERMINAL_STATUSES.has(latestEvent.status) : true;
  const daysInLatestStatus = latestEvent
    ? isTerminal
      ? 0
      : diffDays(latestEvent.date, today)
    : 0;

  return {
    totalSubmittedCount: submissions.length,
    cumulativeDays,
    latestRound,
    latestEvent,
    daysInLatestStatus,
    isStalledOver30Days: !isTerminal && daysInLatestStatus > 30,
  };
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Resolves a user-entered DOI (e.g. 10.1038/...) or URL into a safe https/http link.
 * Returns null for empty or unsafe protocols (e.g. javascript:).
 */
export function resolveDoiOrUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  const cleanedDoi = trimmed.replace(/^doi:\s*/i, '');
  if (/^10\.\d{4,9}\/\S+$/i.test(cleanedDoi)) {
    return `https://doi.org/${cleanedDoi}`;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Normalizes a flexible publication date string ("2026", "2025-08", "2025-08-15")
 * into a sortable YYYY-MM-DD ISO string for timeline storage.
 */
export function normalizePublishedDateToISO(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}$/.test(trimmed)) return `${trimmed}-01`;
  if (/^\d{4}$/.test(trimmed)) return `${trimmed}-01-01`;
  return getTodayISO();
}

/**
 * Resolves a journal's official homepage URL safely.
 * Returns the validated publisher homepage URL when available; otherwise falls back
 * to a Google Search query for the journal's official homepage to prevent 404 dead links.
 */
export function resolveJournalOfficialUrl(
  journalName: string,
  officialUrl?: string
): { href: string; isDirectOfficial: boolean } {
  const trimmed = (officialUrl || '').trim();
  if (trimmed && !/\s/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      const isSafeProtocol = parsed.protocol === 'https:' || parsed.protocol === 'http:';
      const isPublicHost =
        host.includes('.') &&
        host !== 'localhost' &&
        !host.endsWith('.local') &&
        host !== 'example.com' &&
        !host.endsWith('.example.com') &&
        !/^\d{1,3}(\.\d{1,3}){3}$/.test(host);

      if (isSafeProtocol && isPublicHost) {
        return {
          href: parsed.toString(),
          isDirectOfficial: true,
        };
      }
    } catch {
      // Fall through to Google Search fallback
    }
  }

  const query = encodeURIComponent(`${journalName.trim()} official journal homepage`);
  return {
    href: `https://www.google.com/search?q=${query}`,
    isDirectOfficial: false,
  };
}

export interface TierBadgeMeta {
  rank: 0 | 1 | 2;
  emoji: string;
  label: string;
  fullLabel: string;
  badgeClass: string;
}

/**
 * Classifies a journal's submissionTier into the 3-level publishing gradient:
 * 0 = 🏆 冲刺顶刊 (Reach / Top)
 * 1 = 🎯 精准匹配 (Best Fit)
 * 2 = 🛡️ 稳妥保底 (Safe Choice)
 */
export function getTierBadgeMeta(
  tier: string | undefined,
  lang: AppLanguage = 'zh'
): TierBadgeMeta {
  const raw = (tier || '').trim();
  const isEn = lang === 'en';

  if (/冲刺|顶刊|reach|stretch/i.test(raw)) {
    const label = isEn ? 'Reach / Top' : '冲刺顶刊';
    return {
      rank: 0,
      emoji: '🏆',
      label,
      fullLabel: `🏆 ${label}`,
      badgeClass: 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]',
    };
  }

  if (/保底|safe|backup/i.test(raw)) {
    const label = isEn ? 'Safe Choice' : '稳妥保底';
    return {
      rank: 2,
      emoji: '🛡️',
      label,
      fullLabel: `🛡️ ${label}`,
      badgeClass: 'bg-[#E6F2FA] text-[#175B82] border-[#BDD9EC]',
    };
  }

  const label = isEn ? 'Best Fit' : '精准匹配';
  return {
    rank: 1,
    emoji: '🎯',
    label,
    fullLabel: `🎯 ${label}`,
    badgeClass: 'bg-[#E7F3EA] text-[#23573B] border-[#B4D4BE]',
  };
}

/**
 * Extracts a numeric Impact Factor from strings like "8.4", "~12.6", or "N/A".
 * Returns -1 when no numeric value is present so missing values sort last.
 */
export function parseImpactFactorNumber(raw?: string): number {
  if (!raw) return -1;
  const match = raw.match(/\d+(?:\.\d+)?/);
  if (!match) return -1;
  const parsed = Number.parseFloat(match[0]);
  return Number.isFinite(parsed) ? parsed : -1;
}

export interface ExcludedJournalEntry {
  name: string;
  normalizedKey: string;
  source: 'submitted' | 'manual';
  statusEmoji?: string;
}

/**
 * Computes the deduplicated list of excluded journals for a single manuscript project:
 * - Auto-excluded journals from `submissions` (when `autoExcludeSubmitted !== false` and not individually un-excluded)
 * - Manually excluded journals from `input.excludedJournals` (from card quick-exclude or manual tag input)
 */
export function computeEffectiveExcludedJournals(
  input: {
    autoExcludeSubmitted?: boolean;
    excludedJournals?: string[];
    unexcludedSubmittedJournals?: string[];
  },
  submissions: SubmissionRecord[]
): ExcludedJournalEntry[] {
  const autoEnabled = input.autoExcludeSubmitted !== false;
  const unexcludedKeys = new Set(
    (input.unexcludedSubmittedJournals ?? []).map((n) => normalizeJournalKey(n)).filter(Boolean)
  );
  const entries: ExcludedJournalEntry[] = [];
  const seenKeys = new Set<string>();

  if (autoEnabled) {
    for (const sub of submissions) {
      const name = sub.journalName?.trim();
      if (!name) continue;
      const key = normalizeJournalKey(name);
      if (!key || unexcludedKeys.has(key) || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const latest = getLatestEvent(sub);
      const meta = latest ? getStatusMeta(latest.status) : null;
      entries.push({
        name,
        normalizedKey: key,
        source: 'submitted',
        statusEmoji: meta?.emoji ?? '🌱',
      });
    }
  }

  for (const rawName of input.excludedJournals ?? []) {
    const name = rawName.trim();
    if (!name) continue;
    const key = normalizeJournalKey(name);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    entries.push({
      name,
      normalizedKey: key,
      source: 'manual',
    });
  }

  return entries;
}




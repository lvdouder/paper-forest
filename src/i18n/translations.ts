import {
  AppLanguage,
  CasPartitionOption,
  IndexDatabasePreference,
  RejectionTag,
  SubmissionStatus,
} from '../types';

export const INDEX_OPTION_LABELS: Record<IndexDatabasePreference, { zh: string; en: string }> = {
  'SCIE（含原SCI）': { zh: 'SCIE（含原SCI）', en: 'SCIE (incl. SCI)' },
  SSCI: { zh: 'SSCI', en: 'SSCI' },
  ESCI: { zh: 'ESCI', en: 'ESCI' },
  'EI / Scopus': { zh: 'EI / Scopus', en: 'EI / Scopus' },
  '双检索优先（SCIE + SSCI）': {
    zh: '双检索优先（SCIE + SSCI）',
    en: 'Dual-Indexed (SCIE + SSCI)',
  },
};

export const CAS_OPTION_LABELS: Record<CasPartitionOption, { zh: string; en: string }> = {
  '一区 Top': { zh: '一区 Top', en: 'CAS Tier 1 Top' },
  一区: { zh: '一区', en: 'CAS Tier 1' },
  '二区 Top': { zh: '二区 Top', en: 'CAS Tier 2 Top' },
  二区: { zh: '二区', en: 'CAS Tier 2' },
  三区: { zh: '三区', en: 'CAS Tier 3' },
  四区: { zh: '四区', en: 'CAS Tier 4' },
};

export const REJECTION_TAG_LABELS: Record<RejectionTag, { zh: string; en: string }> = {
  Scope不符: { zh: 'Scope不符', en: 'Out of Scope' },
  创新性不足: { zh: '创新性不足', en: 'Limited Novelty' },
  审稿周期过长: { zh: '审稿周期过长', en: 'Long Review Cycle' },
  '数据/方法质疑': { zh: '数据/方法质疑', en: 'Data / Method Concerns' },
  其他: { zh: '其他', en: 'Other' },
};

export const OA_PREF_OPTIONS = [
  {
    value: '不限（传统/OA均可）',
    zh: '不限（传统/OA均可）',
    en: 'Any (Subscription / OA)',
  },
  {
    value: '传统订阅优先（接受 Hybrid）',
    zh: '传统订阅优先（Hybrid）',
    en: 'Subscription / Hybrid Preferred',
  },
  {
    value: '接受高口碑 Gold OA',
    zh: '接受高口碑 Gold OA',
    en: 'Reputable Gold OA Accepted',
  },
] as const;

export const SPEED_PREF_OPTIONS = [
  {
    value: '均衡（影响力与速度兼顾）',
    zh: '均衡兼顾',
    en: 'Balanced (Impact & Speed)',
  },
  {
    value: '审稿周期优先（2个月内一审）',
    zh: '速度优先（快审）',
    en: 'Fast Review (< 2 Months)',
  },
  {
    value: '影响力优先（冲刺高IF顶刊）',
    zh: '冲刺顶刊',
    en: 'High Impact Priority',
  },
] as const;

export function getIndexOptionLabel(opt: IndexDatabasePreference, lang: AppLanguage): string {
  return INDEX_OPTION_LABELS[opt]?.[lang] ?? opt;
}

export function getCasOptionLabel(opt: CasPartitionOption, lang: AppLanguage): string {
  return CAS_OPTION_LABELS[opt]?.[lang] ?? opt;
}

export function getRejectionTagLabel(tag: RejectionTag, lang: AppLanguage): string {
  return REJECTION_TAG_LABELS[tag]?.[lang] ?? tag;
}

export function getLocalizedTierLabel(tier: string | undefined, lang: AppLanguage): string {
  if (!tier) return '';
  const trimmed = tier.trim();
  if (lang === 'en') {
    if (/冲刺|顶刊|reach|stretch/i.test(trimmed)) return 'Reach / Top';
    if (/精准|匹配|稳妥(?!保底)|target|best\s*fit|match/i.test(trimmed)) return 'Best Fit';
    if (/保底|safe|backup/i.test(trimmed)) return 'Safe Choice';
    return trimmed;
  }
  if (/冲刺|顶刊|reach|stretch/i.test(trimmed)) return '冲刺顶刊';
  if (/精准|匹配|target|best\s*fit|match/i.test(trimmed)) return '精准匹配';
  if (/保底|safe|backup/i.test(trimmed)) return '稳妥保底';
  if (trimmed === '稳妥') return '精准匹配';
  return trimmed;
}

export function getLocalizedStatusText(
  status: SubmissionStatus,
  labelCn: string,
  shortLabel: string,
  lang: AppLanguage,
  variant: 'short' | 'full' = 'short'
): string {
  if (lang === 'en') return status;
  return variant === 'full' ? shortLabel : labelCn;
}

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  BookmarkPlus,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSignature,
  Info,
  Layers,
  LayoutGrid,
  RefreshCw,
  ShieldAlert,
  Table2,
  X,
} from 'lucide-react';
import { getLocalizedStatusText } from '../i18n/translations';
import {
  AppLanguage,
  RecommendationResult,
  SubmissionRecord,
} from '../types';
import {
  buildRecommendationMarkdown,
  findMatchingSubmission,
  getCasBadgeMeta,
  getIndexBadgeMeta,
  getJcrBadgeMeta,
  getLatestEvent,
  getStatusMeta,
  getTierBadgeMeta,
  getTodayISO,
  isJournalPureEsci,
  normalizeJournalKey,
  parseImpactFactorNumber,
  resolveJournalOfficialUrl,
} from '../utils/submissionUtils';
import { NatureEmptyIllustration, SproutLoader } from './CuteNatureUI';
import { DraftLetterTarget } from './DraftLetterModal';

interface PrefillSubmissionPayload {
  journalName: string;
  isSpecialIssue: boolean;
  specialIssueName?: string;
}

interface RecommendationPanelsProps {
  lang: AppLanguage;
  showCasMetrics: boolean;
  onToggleShowCasInEn: () => void;
  projectName: string;
  activeSubTab: 'journals' | 'special-issues' | 'references';
  recommendation: RecommendationResult | null;
  submissions: SubmissionRecord[];
  excludedJournalKeys: Set<string>;
  excludePureEsci: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  onAddSubmission: (prefill: PrefillSubmissionPayload) => void;
  onEditSubmission: (record: SubmissionRecord) => void;
  onExcludeJournal: (journalName: string) => void;
  onOpenChecklist: (target: { journalName: string; officialUrl?: string }) => void;
  onDraftLetter: (target: DraftLetterTarget) => void;
  onSwitchToTracking: () => void;
  onRunRecommend: () => void;
  onLoadMoreJournals: () => void;
  isDemoMode?: boolean;
  onClearDemo?: () => void;
  onPreviewDemo?: () => void;
  onCopyRecommendPrompt?: () => void;
}

type JournalSortMode = 'tier' | 'matchScore' | 'impactFactor';

export const RecommendationPanels: React.FC<RecommendationPanelsProps> = ({
  lang,
  showCasMetrics,
  onToggleShowCasInEn,
  projectName,
  activeSubTab,
  recommendation,
  submissions,
  excludedJournalKeys,
  excludePureEsci,
  isLoading,
  isLoadingMore,
  onAddSubmission,
  onEditSubmission,
  onExcludeJournal,
  onOpenChecklist,
  onDraftLetter,
  onSwitchToTracking,
  onRunRecommend,
  onLoadMoreJournals,
  isDemoMode = false,
  onClearDemo,
  onPreviewDemo,
  onCopyRecommendPrompt,
}) => {
  const [quartileFilter, setQuartileFilter] = useState<'all' | 'q1' | 'q2' | 'non-oa'>('all');
  const [sortBy, setSortBy] = useState<JournalSortMode>('tier');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [mdExported, setMdExported] = useState(false);
  const [dismissingKeys, setDismissingKeys] = useState<Set<string>>(new Set());

  const isEn = lang === 'en';

  const triggerExcludeWithAnimation = (journalName: string) => {
    const key = normalizeJournalKey(journalName);
    if (!key) {
      onExcludeJournal(journalName);
      return;
    }
    setDismissingKeys((prev) => new Set(prev).add(key));
    window.setTimeout(() => {
      onExcludeJournal(journalName);
      setDismissingKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }, 220);
  };

  const esciFilteredOutCount = useMemo(() => {
    if (!recommendation || !excludePureEsci) return 0;
    return recommendation.journals.filter((j) => isJournalPureEsci(j)).length;
  }, [recommendation, excludePureEsci]);

  const excludedInCurrentResultsCount = useMemo(() => {
    if (!recommendation) return 0;
    return recommendation.journals.filter((j) =>
      excludedJournalKeys.has(normalizeJournalKey(j.name))
    ).length;
  }, [recommendation, excludedJournalKeys]);

  const filteredJournals = useMemo(() => {
    if (!recommendation) return [];
    const filtered = recommendation.journals
      .filter((j) => !excludedJournalKeys.has(normalizeJournalKey(j.name)))
      .filter((j) => (excludePureEsci ? !isJournalPureEsci(j) : true))
      .filter((j) => {
        if (quartileFilter === 'q1') {
          return showCasMetrics
            ? /1区|一区|tier\s*1|\bt1\b/i.test(j.casQuartile)
            : /Q1/i.test(j.jcrQuartile);
        }
        if (quartileFilter === 'q2') {
          return showCasMetrics
            ? /2区|二区|tier\s*2|\bt2\b/i.test(j.casQuartile)
            : /Q2/i.test(j.jcrQuartile);
        }
        if (quartileFilter === 'non-oa') {
          return !j.openAccess.toLowerCase().includes('gold oa');
        }
        return true;
      });

    return filtered
      .map((item, index) => ({ item, index }))
      .sort((a, b) => {
        if (sortBy === 'matchScore') {
          const diff = (b.item.matchScore ?? 0) - (a.item.matchScore ?? 0);
          if (diff !== 0) return diff;
          return (
            parseImpactFactorNumber(b.item.impactFactor) -
            parseImpactFactorNumber(a.item.impactFactor)
          );
        }
        if (sortBy === 'impactFactor') {
          const diff =
            parseImpactFactorNumber(b.item.impactFactor) -
            parseImpactFactorNumber(a.item.impactFactor);
          if (diff !== 0) return diff;
          return (b.item.matchScore ?? 0) - (a.item.matchScore ?? 0);
        }
        // Default tier order: 🏆 冲刺顶刊 (0) -> 🎯 精准匹配 (1) -> 🛡️ 稳妥保底 (2)
        const rankDiff =
          getTierBadgeMeta(a.item.submissionTier, lang).rank -
          getTierBadgeMeta(b.item.submissionTier, lang).rank;
        if (rankDiff !== 0) return rankDiff;
        return a.index - b.index;
      })
      .map((entry) => entry.item);
  }, [
    recommendation,
    quartileFilter,
    excludePureEsci,
    showCasMetrics,
    sortBy,
    lang,
    excludedJournalKeys,
  ]);

  const visibleSpecialIssues = useMemo(() => {
    if (!recommendation) return [];
    return recommendation.specialIssues
      .filter((si) => !excludedJournalKeys.has(normalizeJournalKey(si.journalName)))
      .filter((si) =>
        excludePureEsci
          ? (si.indexType || '').toUpperCase().replace(/\s+/g, '') !== 'ESCI'
          : true
      );
  }, [recommendation, excludePureEsci, excludedJournalKeys]);

  const handleExportMarkdown = () => {
    if (!recommendation) return;
    const md = buildRecommendationMarkdown(
      projectName,
      recommendation,
      filteredJournals,
      lang,
      showCasMetrics
    );
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeProject = projectName.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
    link.download = isEn
      ? `journal-recommendations-${safeProject}-${getTodayISO()}.md`
      : `选刊对比报告-${safeProject}-${getTodayISO()}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setMdExported(true);
    setTimeout(() => setMdExported(false), 2200);
  };

  const disclaimerText = isEn
    ? showCasMetrics
      ? 'Note: Quartile and CAS partition data are AI-generated estimates. Please verify official Clarivate JCR quartiles and CAS rankings/early warning lists for the current year.'
      : 'Note: Impact factor and JCR quartile data are AI-generated estimates. Please verify the latest official Clarivate Journal Citation Reports (JCR) data.'
    : '提示：分区数据为 AI 参考值，最新分区与预警状态请以中科院文献情报中心及 Clarivate JCR 官方当年发布为准。';

  if (isLoading) {
    return (
      <div className="nature-card rounded-3xl p-8 sm:p-12 flex flex-col items-center justify-center min-h-[380px]">
        <SproutLoader
          label={
            isEn
              ? 'Nurturing your journal shortlist & special issue radar...'
              : '小芽正在为您培育定制选刊清单与特刊推荐...'
          }
          sublabel={
            isEn
              ? 'Cross-checking disciplines, quartiles, indexing databases, and past submission history.'
              : '正在结合学科方向、分区偏好、索引库与历史投稿记录，为您匹配最合适的新去处。'
          }
        />
      </div>
    );
  }

  if (!recommendation) {
    return (
      <div className="nature-card rounded-3xl p-8 sm:p-10 text-center flex flex-col items-center justify-center min-h-[380px]">
        <NatureEmptyIllustration variant="journals" />
        <h3 className="text-base font-bold text-[#233026]">
          {isEn
            ? 'Ready to Grow Your Journal Shortlist'
            : '准备好为这篇论文寻找理想归宿了吗？'}
        </h3>
        <p className="text-sm text-[#636E5E] mt-2 max-w-md leading-relaxed">
          {isEn
            ? 'Enter your title, abstract, disciplines, and target JCR quartiles or indexing databases on the left, then run matching. Previously submitted journals are automatically excluded.'
            : '在左侧填好论文标题、摘要、学科交叉方向与目标分区/索引库后，点击下方按钮即可开启智能选刊。若暂未配置 API Key，也可以直接免 Key 复制提示词或预览示例效果。'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onRunRecommend}
            className="h-11 px-6 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-sm font-bold nature-btn nature-primary-shadow cursor-pointer"
          >
            {isEn ? '🌱 Run Journal Matching Now' : '🌱 立即开始智能选刊'}
          </button>
          {onCopyRecommendPrompt && (
            <button
              type="button"
              onClick={onCopyRecommendPrompt}
              className="h-11 px-5 rounded-full bg-[#F7FAF7] hover:bg-[#EAF2EC] text-[#2A523E] border border-[#2F5D46]/45 hover:border-[#2F5D46] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 nature-btn cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#2F5D46]" />
              <span>{isEn ? '📋 Copy Prompt (No Key)' : '📋 免 Key 复制提示词'}</span>
            </button>
          )}
        </div>
        {onPreviewDemo && (
          <button
            type="button"
            onClick={onPreviewDemo}
            className="mt-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F5D46] hover:text-[#1D3E2D] px-3 py-1.5 rounded-full hover:bg-[#EEF5F0] transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{isEn ? '👀 Preview Interactive Demo First' : '👀 先看示例效果（零消耗体验）'}</span>
          </button>
        )}
      </div>
    );
  }

  const demoBanner = isDemoMode ? (
    <div className="rounded-2xl border border-[#C6DCCB] bg-[#EEF5F0] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#264D39]">
      <div className="flex items-center gap-2 min-w-0">
        <span aria-hidden="true" className="text-sm shrink-0">
          👀
        </span>
        <span className="font-semibold leading-snug">
          {isEn
            ? 'Demo preview data — does not affect your real manuscript records.'
            : '当前为示例预览数据，不会影响您的真实论文记录'}
        </span>
      </div>
      {onClearDemo && (
        <button
          type="button"
          onClick={onClearDemo}
          className="nature-btn h-7 px-3 rounded-full bg-white hover:bg-[#F6FBF7] text-[#2A523E] border border-[#B7D0BC] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <X className="w-3 h-3" />
          <span>{isEn ? 'Clear Demo' : '清空示例'}</span>
        </button>
      )}
    </div>
  ) : null;

  if (activeSubTab === 'journals') {
    const baseVisibleCount = recommendation.journals
      .filter((j) => !excludedJournalKeys.has(normalizeJournalKey(j.name)))
      .filter((j) => (excludePureEsci ? !isJournalPureEsci(j) : true)).length;

    const filterOptions = [
      {
        key: 'all' as const,
        label: isEn ? `All (${baseVisibleCount})` : `全部推荐 (${baseVisibleCount})`,
      },
      {
        key: 'q1' as const,
        label: isEn ? (showCasMetrics ? 'CAS T1' : 'JCR Q1') : '中科院1区',
      },
      {
        key: 'q2' as const,
        label: isEn ? (showCasMetrics ? 'CAS T2' : 'JCR Q2') : '中科院2区',
      },
      {
        key: 'non-oa' as const,
        label: isEn ? 'Free Subscription / Hybrid' : '支持免费订阅',
      },
    ];

    return (
      <div className="space-y-4">
        {demoBanner}
        {/* Strategy & Rejection Avoidance Summary */}
        <section className="nature-card rounded-3xl bg-[#FAF7F0] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-[#233026] flex items-center gap-1.5">
              <span aria-hidden="true">🌿</span>
              <span>
                {isEn
                  ? 'Publication Strategy & Rejection Risk Summary'
                  : '选刊策略与历史拒稿避坑摘要'}
              </span>
            </h3>
            <span className="text-xs font-mono-tabular text-[#636E5E]">
              {isEn
                ? `Generated: ${recommendation.generatedAt.slice(0, 10)}`
                : `生成时间：${recommendation.generatedAt.slice(0, 10)}`}
              {recommendation.excludedJournals && recommendation.excludedJournals.length > 0
                ? isEn
                  ? ` · ${recommendation.excludedJournals.length} submitted excluded`
                  : ` · 已屏蔽 ${recommendation.excludedJournals.length} 本已投期刊`
                : ''}
            </span>
          </div>
          <p className="text-sm text-[#3B4A3E] leading-relaxed">
            {recommendation.strategySummary}
          </p>
          {esciFilteredOutCount > 0 && (
            <div className="mt-2.5 text-xs text-[#2A523E] font-semibold">
              {isEn
                ? `"Strictly Exclude ESCI-Only Journals" is enabled — ${esciFilteredOutCount} ESCI-only journal(s) hidden.`
                : `已启用「严格排除纯 ESCI 期刊」开关，当前视图已自动隐藏 ${esciFilteredOutCount} 本纯 ESCI 期刊。`}
            </div>
          )}
          {excludedInCurrentResultsCount > 0 && (
            <div className="mt-1.5 text-xs text-[#636E5E] font-medium">
              {isEn
                ? `${excludedInCurrentResultsCount} journal(s) hidden via your exclusion list (manage tags in the left panel).`
                : `已根据排除列表自动隐藏 ${excludedInCurrentResultsCount} 本期刊（可在左侧排除标签区随时恢复）。`}
            </div>
          )}
        </section>

        {/* Interactive Filter Segmented Control + Cards / Comparison Table Switcher + Export Markdown */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EAEFE6] rounded-full border border-[#CBD6C5]">
            {filterOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setQuartileFilter(opt.key)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 nature-btn ${
                  quartileFilter === opt.key
                    ? 'bg-white text-[#233026] shadow-xs'
                    : 'text-[#2A523E] hover:text-[#1E3D2E]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact Show CAS Partition toggle in EN mode right on the results bar */}
            {isEn && (
              <button
                type="button"
                onClick={onToggleShowCasInEn}
                aria-pressed={showCasMetrics}
                className={`h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold rounded-full border transition-all whitespace-nowrap shrink-0 nature-btn ${
                  showCasMetrics
                    ? 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]'
                    : 'bg-white text-[#636E5E] border-[#E2D9C5] hover:bg-[#FAF7F0]'
                }`}
              >
                <span>{showCasMetrics ? '✓ CAS Partition' : 'Show CAS Partition'}</span>
              </button>
            )}

            <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFE6] rounded-full border border-[#CBD6C5]">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 transition-all whitespace-nowrap nature-btn ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#233026] shadow-xs'
                    : 'text-[#2A523E] hover:text-[#1E3D2E]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{isEn ? 'Cards' : '卡片视图'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full inline-flex items-center gap-1.5 transition-all whitespace-nowrap nature-btn ${
                  viewMode === 'table'
                    ? 'bg-white text-[#233026] shadow-xs'
                    : 'text-[#2A523E] hover:text-[#1E3D2E]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Compare Table' : '对比表格'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportMarkdown}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full transition-all whitespace-nowrap shrink-0 nature-btn"
            >
              {mdExported ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  <span className="text-[#15803D]">
                    {isEn ? 'Exported .md' : '已导出 .md'}
                  </span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#2F5D46]" />
                  <span>{isEn ? 'Export Markdown' : '导出 Markdown'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Lightweight Frontend Quick-Sort Switcher Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#636E5E]">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#2F5D46]" />
              <span>{isEn ? 'Sort:' : '排序：'}</span>
            </span>
            <div
              role="group"
              aria-label={isEn ? 'Sort recommended journals' : '推荐期刊排序方式'}
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#FAF7F0] rounded-full border border-[#E2D9C5]"
            >
              {(
                [
                  {
                    key: 'tier' as const,
                    label: isEn ? 'Default Tier' : '默认梯队',
                  },
                  {
                    key: 'matchScore' as const,
                    label: isEn ? 'Match Score ↓' : '匹配度从高到低',
                  },
                  {
                    key: 'impactFactor' as const,
                    label: isEn ? 'Impact Factor ↓' : '影响因子从高到低',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortBy(opt.key)}
                  aria-pressed={sortBy === opt.key}
                  className={`nature-btn px-3 py-1 text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer ${
                    sortBy === opt.key
                      ? 'bg-[#2F5D46] text-white shadow-xs'
                      : 'text-[#636E5E] hover:text-[#233026] hover:bg-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#636E5E]">
            <span>🏆 {isEn ? 'Reach' : '冲刺顶刊'}</span>
            <span aria-hidden="true" className="text-[#CBD6C5]">→</span>
            <span>🎯 {isEn ? 'Best Fit' : '精准匹配'}</span>
            <span aria-hidden="true" className="text-[#CBD6C5]">→</span>
            <span>🛡️ {isEn ? 'Safe' : '稳妥保底'}</span>
          </div>
        </div>

        {/* Empty Filtered State */}
        {filteredJournals.length === 0 ? (
          <div className="nature-card rounded-3xl p-8 text-center text-sm text-[#636E5E]">
            {isEn
              ? 'No matched journals under the current filter. Switch filters or re-run journal matching.'
              : '当前筛选条件下暂无匹配期刊，请切换筛选条件或重新运行智能选刊。'}
          </div>
        ) : viewMode === 'table' ? (
          /* Comparison Table View with Dynamic CAS + JCR Columns */
          <div className="nature-card rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2D9C5] bg-[#FAF7F0] text-xs font-bold text-[#636E5E]">
                    <th className="py-3.5 px-4 min-w-[220px]">
                      {isEn ? 'Journal & Disciplines' : '期刊名称与覆盖学科'}
                    </th>
                    <th className="py-3.5 px-3 whitespace-nowrap">
                      {isEn ? 'Index' : '索引库'}
                    </th>
                    {showCasMetrics && (
                      <th className="py-3.5 px-3 whitespace-nowrap">
                        {isEn ? 'CAS Partition' : '中科院分区'}
                      </th>
                    )}
                    <th className="py-3.5 px-3 whitespace-nowrap">
                      {isEn ? 'JCR Quartile' : 'JCR 分区'}
                    </th>
                    <th className="py-3.5 px-3 whitespace-nowrap text-right">
                      {isEn ? 'IF' : '影响因子'}
                    </th>
                    <th className="py-3.5 px-3 whitespace-nowrap">
                      {isEn ? 'Review / Access' : '周期 / 模式'}
                    </th>
                    <th className="py-3.5 px-3 whitespace-nowrap text-right">
                      {isEn ? 'Match' : '契合度'}
                    </th>
                    <th className="py-3.5 px-4 whitespace-nowrap text-right">
                      {isEn ? 'Actions' : '投稿操作'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE2D2] text-xs">
                  {filteredJournals.map((journal, idx) => {
                    const matchedSub = findMatchingSubmission(journal.name, submissions);
                    const latestEv = matchedSub ? getLatestEvent(matchedSub) : null;
                    const statusMeta = latestEv ? getStatusMeta(latestEv.status) : null;
                    const indexMeta = getIndexBadgeMeta(journal.indexType);
                    const casMeta = getCasBadgeMeta(journal.casQuartile, lang);
                    const jcrMeta = getJcrBadgeMeta(journal.jcrQuartile, lang);
                    const tierMeta = getTierBadgeMeta(journal.submissionTier, lang);
                    const pureEsci = isJournalPureEsci(journal);

                    return (
                      <tr
                        key={`${journal.name}-${idx}`}
                        className="hover:bg-[#FAF7F0]/80 transition-colors align-top"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full border whitespace-nowrap ${tierMeta.badgeClass}`}
                            >
                              {tierMeta.fullLabel}
                            </span>
                            <span className="text-sm font-bold text-[#233026]">
                              {journal.name}
                            </span>
                            {matchedSub && statusMeta && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-full border ${statusMeta.badgeClass}`}
                              >
                                <span aria-hidden="true">{statusMeta.emoji}</span>
                                <span>
                                  {isEn
                                    ? `Submitted (${statusMeta.value})`
                                    : `已投（${statusMeta.labelCn}）`}
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#636E5E] mt-0.5 flex flex-wrap items-center gap-x-1.5">
                            <span>{journal.publisher}</span>
                            {journal.journalPositioning && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#4C5B4E]">
                                  {journal.journalPositioning}
                                </span>
                              </>
                            )}
                          </div>
                          {journal.coveredDisciplines && journal.coveredDisciplines.length > 0 && (
                            <div className="text-[11px] text-[#2A523E] font-medium mt-1">
                              {isEn ? 'Covers: ' : '覆盖：'}
                              {journal.coveredDisciplines.join(' · ')}
                            </div>
                          )}
                          {pureEsci && (
                            <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#94631A] bg-[#FBF2DA] border border-[#E5C989] rounded-full px-2.5 py-0.5">
                              <AlertTriangle className="w-3 h-3 text-[#94631A] shrink-0" />
                              <span>
                                {isEn
                                  ? 'ESCI journal (verify institutional SCI policy before submitting)'
                                  : 'ESCI 期刊（部分单位毕业要求不计入 SCI，请提前核实）'}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold font-mono-tabular rounded-full border ${indexMeta.badgeClass}`}
                          >
                            {indexMeta.label}
                          </span>
                        </td>

                        {showCasMetrics && (
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold rounded-full border ${casMeta.badgeClass}`}
                            >
                              {casMeta.label}
                            </span>
                          </td>
                        )}

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold font-mono-tabular rounded-full border ${jcrMeta.badgeClass}`}
                          >
                            {jcrMeta.label}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap font-mono-tabular">
                          <span className="font-bold text-[#233026]">
                            {journal.impactFactor}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="text-[#233026] font-semibold">{journal.reviewSpeed}</div>
                          <div className="text-[11px] text-[#636E5E] mt-0.5">
                            {journal.openAccess}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <span className="text-sm font-extrabold font-mono-tabular text-[#2F5D46]">
                            {journal.matchScore}%
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {(() => {
                              const siteLink = resolveJournalOfficialUrl(
                                journal.name,
                                journal.officialUrl
                              );
                              return (
                                <a
                                  href={siteLink.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={
                                    siteLink.isDirectOfficial
                                      ? isEn
                                        ? 'Open official journal homepage'
                                        : '直达期刊出版社官网主页'
                                      : isEn
                                        ? 'Search official journal homepage on Google'
                                        : '通过 Google 检索该期刊官网主页'
                                  }
                                  className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-[#EFF6EE] hover:bg-[#E0EFE0] border border-[#BFD5C2] rounded-full transition-all whitespace-nowrap nature-btn"
                                >
                                  {isEn ? (
                                    <span>Official Site ↗</span>
                                  ) : (
                                    <>
                                      <span aria-hidden="true">🔗</span>
                                      <span>期刊官网</span>
                                    </>
                                  )}
                                </a>
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenChecklist({
                                  journalName: journal.name,
                                  officialUrl: journal.officialUrl,
                                })
                              }
                              title={
                                isEn
                                  ? 'Open pre-submission format checklist for this journal'
                                  : '打开该期刊的投稿格式核对清单'
                              }
                              className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-[#F4F8F2] hover:bg-[#E7F0E5] border border-[#C6D8C8] rounded-full nature-btn cursor-pointer"
                            >
                              <span aria-hidden="true">📋</span>
                              <span>{isEn ? 'Checklist' : '投稿清单'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDraftLetter({
                                  journalName: journal.name,
                                  matchReason: journal.matchReason,
                                  submissionTips: journal.submissionTips,
                                  initialType: 'cover-letter',
                                })
                              }
                              title={isEn ? 'Draft Cover Letter / Inquiry' : '生成英文投稿信 / 问询函'}
                              className="h-8 px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#FAF7F0] rounded-full nature-btn"
                            >
                              <FileSignature className="w-3 h-3" />
                              <span>{isEn ? 'Letter' : '投稿信'}</span>
                            </button>
                            {matchedSub ? (
                              <button
                                type="button"
                                onClick={() => onEditSubmission(matchedSub)}
                                className="h-8 px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#FAF7F0] rounded-full nature-btn"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{isEn ? 'Edit' : '编辑记录'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onAddSubmission({
                                    journalName: journal.name,
                                    isSpecialIssue: false,
                                  })
                                }
                                className="h-8 px-3 inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full nature-btn"
                              >
                                <BookmarkPlus className="w-3 h-3" />
                                <span>{isEn ? 'Log' : '标记已投'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => triggerExcludeWithAnimation(journal.name)}
                              title={
                                isEn
                                  ? 'Already submitted / Exclude from future recommendations'
                                  : '已投过 / 不再推荐（加入当前论文排除列表）'
                              }
                              className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#636E5E] hover:text-[#A83834] bg-white hover:bg-[#FBEAE8] border border-[#E2D9C5] hover:border-[#ECC4C0] rounded-full nature-btn cursor-pointer"
                            >
                              <span aria-hidden="true">🚫</span>
                              <span>{isEn ? 'Exclude' : '排除'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Journal Cards View */
          <div className="space-y-4">
            {filteredJournals.map((journal, idx) => {
              const matchedSub = findMatchingSubmission(journal.name, submissions);
              const latestEv = matchedSub ? getLatestEvent(matchedSub) : null;
              const statusMeta = latestEv ? getStatusMeta(latestEv.status) : null;
              const indexMeta = getIndexBadgeMeta(journal.indexType);
              const casMeta = getCasBadgeMeta(journal.casQuartile, lang);
              const jcrMeta = getJcrBadgeMeta(journal.jcrQuartile, lang);
              const tierMeta = getTierBadgeMeta(journal.submissionTier, lang);
              const pureEsci = isJournalPureEsci(journal);
              const isDismissing = dismissingKeys.has(normalizeJournalKey(journal.name));

              return (
                <article
                  key={`${journal.name}-${idx}`}
                  className={`nature-card-interactive rounded-3xl p-5 sm:p-6 transition-all duration-200 ${
                    isDismissing ? 'opacity-0 scale-[0.98] pointer-events-none' : 'opacity-100 scale-100'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Prominent 3-Tier Gradient Badge */}
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 text-xs font-extrabold rounded-full border whitespace-nowrap ${tierMeta.badgeClass}`}
                        >
                          {tierMeta.fullLabel}
                        </span>
                        <h3 className="text-base font-extrabold text-[#233026] tracking-tight">
                          {journal.name}
                        </h3>
                        {/* Indexing Database Badge */}
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold font-mono-tabular rounded-full border ${indexMeta.badgeClass}`}
                        >
                          {indexMeta.label}
                        </span>
                        {/* Independent JCR Partition Badge (first in EN mode) */}
                        {isEn && (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold font-mono-tabular rounded-full border ${jcrMeta.badgeClass}`}
                          >
                            {jcrMeta.label}
                          </span>
                        )}
                        {/* Independent CAS Partition Badge (shown in ZH mode or when Show CAS Partition is enabled) */}
                        {showCasMetrics && (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold rounded-full border ${casMeta.badgeClass}`}
                          >
                            {casMeta.label}
                          </span>
                        )}
                        {/* Independent JCR Partition Badge (after CAS in ZH mode) */}
                        {!isEn && (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 text-xs font-bold font-mono-tabular rounded-full border ${jcrMeta.badgeClass}`}
                          >
                            {jcrMeta.label}
                          </span>
                        )}
                        {matchedSub && statusMeta && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full border ${statusMeta.badgeClass}`}
                          >
                            <span aria-hidden="true">{statusMeta.emoji}</span>
                            <span>
                              {isEn
                                ? `Submitted (${statusMeta.value})`
                                : `已投（${statusMeta.labelCn}）`}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#636E5E]">
                        <span>{journal.publisher}</span>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span className="font-mono-tabular">ISSN {journal.issn}</span>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span className="font-mono-tabular font-bold text-[#233026]">
                          IF {journal.impactFactor}
                        </span>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span>
                          {isEn ? `First decision ~${journal.reviewSpeed}` : `一审约 ${journal.reviewSpeed}`}
                        </span>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span>
                          {isEn
                            ? `${journal.openAccess} (${journal.apcEstimate})`
                            : `${journal.openAccess}（${journal.apcEstimate}）`}
                        </span>
                      </div>

                      {(journal.journalPositioning ||
                        (journal.coveredDisciplines && journal.coveredDisciplines.length > 0)) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#636E5E]">
                          {journal.journalPositioning && (
                            <span className="font-semibold text-[#3B4A3E]">
                              {isEn
                                ? `Role: ${journal.journalPositioning}`
                                : `定位：${journal.journalPositioning}`}
                            </span>
                          )}
                          {journal.journalPositioning &&
                            journal.coveredDisciplines &&
                            journal.coveredDisciplines.length > 0 && (
                              <span aria-hidden="true" className="text-[#CBD6C5]">
                                /
                              </span>
                            )}
                          {journal.coveredDisciplines && journal.coveredDisciplines.length > 0 && (
                            <span>
                              {isEn ? 'Matched Disciplines: ' : '覆盖学科标签：'}
                              <span className="font-semibold text-[#2A523E]">
                                {journal.coveredDisciplines.join(' · ')}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0 px-3 py-1.5 rounded-2xl bg-[#F6F2E8] border border-[#E2D9C5]">
                      <div className="text-[11px] font-semibold text-[#636E5E]">
                        {isEn ? 'Scope Match' : '主题契合度'}
                      </div>
                      <div className="text-lg font-extrabold font-mono-tabular text-[#2F5D46]">
                        {journal.matchScore}%
                      </div>
                    </div>
                  </div>

                  {/* Pure ESCI Policy Notice */}
                  {pureEsci && (
                    <div className="mt-3 rounded-2xl border border-[#E5C989] bg-[#FBF2DA]/75 px-3.5 py-2.5 text-xs text-[#94631A] flex items-center gap-2 font-medium">
                      <AlertTriangle className="w-4 h-4 text-[#94631A] shrink-0" />
                      <span>
                        {isEn
                          ? 'ESCI-indexed journal (some institutions do not count ESCI toward SCI graduation requirements; please verify).'
                          : 'ESCI 期刊（部分单位毕业要求不计入 SCI，请提前核实）'}
                      </span>
                    </div>
                  )}

                  <div className="mt-4 space-y-2.5 text-sm text-[#3B4A3E] leading-relaxed">
                    <p>
                      <span className="font-bold text-[#233026]">
                        {isEn ? 'Why It Fits: ' : '推荐理由：'}
                      </span>
                      {journal.matchReason}
                    </p>
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E5DDD0] px-4 py-3 text-xs sm:text-sm text-[#3B4A3E]">
                      <span className="font-bold text-[#233026] inline-flex items-center gap-1 mr-1">
                        <ShieldAlert className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
                        {isEn ? 'Rejection Mitigation: ' : '规避拒稿策略：'}
                      </span>
                      {journal.rejectionMitigation}
                    </div>
                    <p className="text-xs text-[#636E5E]">
                      <span className="font-bold text-[#233026]">
                        {isEn ? 'Submission Tips: ' : '投稿实操建议：'}
                      </span>
                      {journal.submissionTips}
                    </p>
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#EAE2D2] flex flex-wrap items-center justify-between gap-3">
                    {matchedSub && statusMeta ? (
                      <div className="flex items-center gap-2 text-xs text-[#2A523E] font-medium">
                        <CheckCircle2 className="w-4 h-4 text-[#2F5D46] shrink-0" />
                        <span>
                          {isEn
                            ? `Tracked in submissions (${statusMeta.emoji} ${statusMeta.value})`
                            : `已加入当前论文投稿记录（${statusMeta.emoji} ${statusMeta.shortLabel}）`}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-[#636E5E]">
                        {isEn
                          ? 'Draft an English Cover Letter / Pre-submission Inquiry or log submission'
                          : '支持一键生成英文 Cover Letter / 投前问询函，或直接加入投稿追踪'}
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const siteLink = resolveJournalOfficialUrl(
                          journal.name,
                          journal.officialUrl
                        );
                        return (
                          <a
                            href={siteLink.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={
                              siteLink.isDirectOfficial
                                ? isEn
                                  ? 'Open official journal homepage'
                                  : '直达期刊出版社官网主页'
                                : isEn
                                  ? 'Search official journal homepage on Google'
                                  : '通过 Google 检索该期刊官网主页'
                            }
                            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-[#EFF6EE] hover:bg-[#E0EFE0] border border-[#BFD5C2] rounded-full transition-all whitespace-nowrap nature-btn"
                          >
                            {isEn ? (
                              <span>Official Site ↗</span>
                            ) : (
                              <>
                                <span aria-hidden="true">🔗</span>
                                <span>期刊官网</span>
                              </>
                            )}
                          </a>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() =>
                          onOpenChecklist({
                            journalName: journal.name,
                            officialUrl: journal.officialUrl,
                          })
                        }
                        title={
                          isEn
                            ? 'Open pre-submission format checklist for this journal'
                            : '带入该期刊名称并打开投稿格式核对清单'
                        }
                        className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-[#F4F8F2] hover:bg-[#E7F0E5] border border-[#C6D8C8] rounded-full transition-all whitespace-nowrap nature-btn cursor-pointer"
                      >
                        <span aria-hidden="true">📋</span>
                        <span>{isEn ? 'Checklist' : '投稿清单'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onDraftLetter({
                            journalName: journal.name,
                            matchReason: journal.matchReason,
                            submissionTips: journal.submissionTips,
                            initialType: 'cover-letter',
                          })
                        }
                        className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#FAF7F0] rounded-full transition-all whitespace-nowrap nature-btn"
                      >
                        <FileSignature className="w-3.5 h-3.5 text-[#2F5D46]" />
                        <span>{isEn ? 'Cover Letter / Inquiry' : '投稿信 / 问询函'}</span>
                      </button>

                      {matchedSub ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditSubmission(matchedSub)}
                            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#FAF7F0] rounded-full transition-all whitespace-nowrap nature-btn"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit Record' : '编辑投稿记录'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={onSwitchToTracking}
                            className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full transition-all whitespace-nowrap nature-btn nature-primary-shadow"
                          >
                            <span>{isEn ? 'View Tracker' : '查看进度看板'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onAddSubmission({
                              journalName: journal.name,
                              isSpecialIssue: false,
                            })
                          }
                          className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full transition-all whitespace-nowrap nature-btn"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>
                            {isEn ? 'Mark as Submitted' : '标记为已投稿 / 加入投稿记录'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => triggerExcludeWithAnimation(journal.name)}
                        title={
                          isEn
                            ? 'Add to exclusion list so this journal will not be recommended again'
                            : '加入本论文排除列表，后续智能选刊与换一批不再推荐'
                        }
                        className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#636E5E] hover:text-[#A83834] bg-white hover:bg-[#FBEAE8] border border-[#E2D9C5] hover:border-[#ECC4C0] rounded-full transition-all whitespace-nowrap nature-btn cursor-pointer"
                      >
                        <span aria-hidden="true">🚫</span>
                        <span>
                          {isEn ? 'Already Submitted / Exclude' : '已投过 / 不再推荐'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Load More (+6 Unique Journals) Action Bar or Demo Prompt CTA */}
        {isDemoMode ? (
          <div className="nature-card rounded-3xl bg-[#F4F8F4] border border-[#C6DCCB] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-center sm:text-left">
              <p className="text-xs font-bold text-[#233026]">
                {isEn
                  ? 'Ready to match journals for your own manuscript?'
                  : '想为自己的论文生成专属选刊方案吗？'}
              </p>
              <p className="text-[11px] text-[#546758] mt-0.5">
                {isEn
                  ? 'Copy a tailored prompt for free external AI chats, or configure your own free Gemini API Key.'
                  : '在左侧填入标题与摘要后，可免 Key 一键复制专属提示词，或配置免费 Gemini API Key 站内直出。'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 shrink-0">
              {onCopyRecommendPrompt && (
                <button
                  type="button"
                  onClick={onCopyRecommendPrompt}
                  className="nature-btn h-9 px-4 rounded-full text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Copy Prompt (No Key)' : '📋 免 Key 复制提示词'}</span>
                </button>
              )}
              {onClearDemo && (
                <button
                  type="button"
                  onClick={onClearDemo}
                  className="nature-btn h-9 px-3.5 rounded-full text-xs font-semibold text-[#2A523E] bg-white hover:bg-[#EAEFE6] border border-[#CBD6C5] whitespace-nowrap cursor-pointer"
                >
                  {isEn ? 'Clear Demo' : '清空示例'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="nature-card rounded-3xl bg-[#FAF7F0] px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-center sm:text-left">
              <p className="text-xs font-bold text-[#233026]">
                {isEn
                  ? `Showing ${baseVisibleCount} recommended journal(s)`
                  : `当前已展示 ${baseVisibleCount} 本推荐期刊`}
              </p>
              <p className="text-[11px] text-[#636E5E] mt-0.5">
                {isEn
                  ? 'Need more options? Load 6 brand-new journals while excluding all listed & submitted venues.'
                  : '还想看更多备选去处？点击自动排除已推荐与已投期刊，再补充推荐 6 本新期刊。'}
              </p>
            </div>
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={onLoadMoreJournals}
              className="nature-btn h-10 px-5 rounded-full text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] disabled:opacity-65 border border-[#BBD4BF] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {isLoadingMore ? (
                <SproutLoader
                  inline
                  label={isEn ? 'Finding 6 more journals...' : '正在为您发掘 6 本新期刊...'}
                />
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-[#2F5D46]" />
                  <span>
                    {isEn
                      ? 'Load More Recommendations (+6)'
                      : '换一批 / 加载更多推荐（+6 本）'}
                  </span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Official Partition & Warning Reference Disclaimer */}
        <footer className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] px-4 py-3 text-xs text-[#636E5E] flex items-start sm:items-center gap-2">
          <Info className="w-4 h-4 text-[#2F5D46] shrink-0 mt-0.5 sm:mt-0" />
          <span>{disclaimerText}</span>
        </footer>
      </div>
    );
  }

  if (activeSubTab === 'special-issues') {
    return (
      <div className="space-y-4">
        {demoBanner}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-xs text-[#636E5E]">
            {isEn
              ? 'Special issues are handled directly by domain guest editors, helping reduce scope mismatch and accelerate first decisions.'
              : '特刊通常由细分方向客座编辑直审，能有效降低常规通道 Scope 误判风险并缩短初审周期。'}
          </p>
          <span className="text-xs font-mono-tabular font-semibold text-[#2A523E] bg-[#EAEFE6] border border-[#CBD6C5] px-2.5 py-0.5 rounded-full whitespace-nowrap">
            {isEn
              ? `${visibleSpecialIssues.length} special issue(s)`
              : `共 ${visibleSpecialIssues.length} 个特刊方向`}
          </span>
        </div>

        {visibleSpecialIssues.length === 0 ? (
          <div className="nature-card rounded-3xl p-8 text-center text-sm text-[#636E5E]">
            {isEn
              ? 'No special issues matched under the current indexing filter. Re-run matching to refresh.'
              : '暂无符合当前索引库条件的特刊推荐，请重新运行智能选刊检索。'}
          </div>
        ) : (
          visibleSpecialIssues.map((si, idx) => {
            const matchedSub = findMatchingSubmission(si.journalName, submissions);
            const latestEv = matchedSub ? getLatestEvent(matchedSub) : null;
            const statusMeta = latestEv ? getStatusMeta(latestEv.status) : null;
            const indexMeta = si.indexType ? getIndexBadgeMeta(si.indexType) : null;
            const casMeta = getCasBadgeMeta(si.casQuartile, lang);
            const jcrMeta = si.jcrQuartile ? getJcrBadgeMeta(si.jcrQuartile, lang) : null;

            return (
              <article
                key={`${si.journalName}-${si.title}-${idx}`}
                className="nature-card-interactive rounded-3xl p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold rounded-full bg-[#FBF2DA] text-[#94631A] border border-[#E5C989]">
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>Special Issue · {si.journalName}</span>
                      </span>
                      {indexMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold font-mono-tabular rounded-full border ${indexMeta.badgeClass}`}
                        >
                          {indexMeta.label}
                        </span>
                      )}
                      {jcrMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold font-mono-tabular rounded-full border ${jcrMeta.badgeClass}`}
                        >
                          {jcrMeta.label}
                        </span>
                      )}
                      {showCasMetrics && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full border ${casMeta.badgeClass}`}
                        >
                          {casMeta.label}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-[#233026] leading-snug">
                      {si.title}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#636E5E]">
                      <span>{si.publisher}</span>
                      <span aria-hidden="true" className="text-[#CBD6C5]">
                        ·
                      </span>
                      <span className="font-mono-tabular font-bold text-[#233026]">
                        IF {si.impactFactor}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD6C5]">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-tabular text-[#3B4A3E]">
                        <CalendarClock className="w-3.5 h-3.5 text-[#2F5D46]" />
                        {isEn ? `Deadline: ${si.deadline}` : `截稿：${si.deadline}`}
                      </span>
                      <span aria-hidden="true" className="text-[#CBD6C5]">
                        ·
                      </span>
                      <span>
                        {isEn ? `Guest Editors: ${si.guestEditors}` : `客座团队：${si.guestEditors}`}
                      </span>
                    </div>
                  </div>

                  {matchedSub && statusMeta && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full border shrink-0 ${statusMeta.badgeClass}`}
                    >
                      <span aria-hidden="true">{statusMeta.emoji}</span>
                      <span>
                        {isEn
                          ? `Journal Submitted (${statusMeta.value})`
                          : `该刊已投（${statusMeta.labelCn}）`}
                      </span>
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-2.5 text-sm text-[#3B4A3E] leading-relaxed">
                  <p>
                    <span className="font-bold text-[#233026]">
                      {isEn ? 'Thematic Fit: ' : '主题契合分析：'}
                    </span>
                    {si.fitReason}
                  </p>
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E5DDD0] px-4 py-3 text-xs sm:text-sm text-[#3B4A3E]">
                    <span className="font-bold text-[#233026]">
                      {isEn ? 'Special Issue Advantage: ' : '特刊避坑优势：'}
                    </span>
                    {si.rejectionMitigation}
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-[#EAE2D2] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#636E5E]">
                    {isEn
                      ? 'Auto-fills Special Issue checkbox & topic title when logged'
                      : '加入记录时将自动勾选“特刊投稿”并回填特刊主题名称'}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {(() => {
                      const siteLink = resolveJournalOfficialUrl(
                        si.journalName,
                        si.officialUrl
                      );
                      return (
                        <a
                          href={siteLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={
                            siteLink.isDirectOfficial
                              ? isEn
                                ? 'Open official journal homepage'
                                : '直达期刊出版社官网主页'
                              : isEn
                                ? 'Search official journal homepage on Google'
                                : '通过 Google 检索该期刊官网主页'
                          }
                          className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-[#EFF6EE] hover:bg-[#E0EFE0] border border-[#BFD5C2] rounded-full transition-all whitespace-nowrap nature-btn"
                        >
                          {isEn ? (
                            <span>Official Site ↗</span>
                          ) : (
                            <>
                              <span aria-hidden="true">🔗</span>
                              <span>期刊官网</span>
                            </>
                          )}
                        </a>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() =>
                        onDraftLetter({
                          journalName: si.journalName,
                          specialIssueName: si.title,
                          matchReason: si.fitReason,
                          initialType: 'pre-submission',
                        })
                      }
                      className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#FAF7F0] rounded-full transition-all whitespace-nowrap nature-btn"
                    >
                      <FileSignature className="w-3.5 h-3.5 text-[#2F5D46]" />
                      <span>{isEn ? 'Inquiry / Cover Letter' : '问询函 / 投稿信'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAddSubmission({
                          journalName: si.journalName,
                          isSpecialIssue: true,
                          specialIssueName: si.title,
                        })
                      }
                      className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full transition-all whitespace-nowrap nature-btn"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? 'Mark as Submitted' : '标记为已投稿 / 加入投稿记录'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerExcludeWithAnimation(si.journalName)}
                      className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#636E5E] hover:text-[#A83834] bg-white hover:bg-[#FBEAE8] border border-[#E2D9C5] hover:border-[#ECC4C0] rounded-full transition-all whitespace-nowrap nature-btn cursor-pointer"
                    >
                      <span aria-hidden="true">🚫</span>
                      <span>
                        {isEn ? 'Already Submitted / Exclude' : '已投过 / 不再推荐'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}

        <footer className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] px-4 py-3 text-xs text-[#636E5E] flex items-start sm:items-center gap-2">
          <Info className="w-4 h-4 text-[#2F5D46] shrink-0 mt-0.5 sm:mt-0" />
          <span>{disclaimerText}</span>
        </footer>
      </div>
    );
  }

  // Reference Reverse-Engineering Insights Tab
  const maxCitation = Math.max(
    1,
    ...recommendation.referenceInsights.map((r) => r.citationCount)
  );

  return (
    <div className="space-y-4">
      {demoBanner}
      <div className="nature-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EAE2D2]">
          <div>
            <h3 className="text-sm font-bold text-[#233026] flex items-center gap-1.5">
              <span aria-hidden="true">🍃</span>
              <span>
                {isEn
                  ? 'Reference Citation Reverse-Engineering Insights'
                  : '参考文献高频引用期刊反推洞察'}
              </span>
            </h3>
            <p className="text-xs text-[#636E5E] mt-0.5">
              {isEn
                ? 'Cross-referenced automatically with your submission history to badge already-submitted venues'
                : '自动与当前论文项目的投稿记录比对，已投递期刊实时标注最新状态'}
            </p>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-[#2A523E] bg-[#EAEFE6] border border-[#CBD6C5] px-2.5 py-0.5 rounded-full">
            {isEn
              ? `${recommendation.referenceInsights.length} cited venues`
              : `识别 ${recommendation.referenceInsights.length} 本高频引文期刊`}
          </span>
        </div>

        <div className="divide-y divide-[#EAE2D2]">
          {recommendation.referenceInsights.map((item, idx) => {
            const matchedSub = findMatchingSubmission(item.journalName, submissions);
            const latestEv = matchedSub ? getLatestEvent(matchedSub) : null;
            const statusMeta = latestEv ? getStatusMeta(latestEv.status) : null;
            const barWidth = Math.max(10, Math.round((item.citationCount / maxCitation) * 100));
            const casMeta = getCasBadgeMeta(item.casQuartile, lang);
            const jcrMeta = item.jcrQuartile ? getJcrBadgeMeta(item.jcrQuartile, lang) : null;

            return (
              <div key={`${item.journalName}-${idx}`} className="py-4 first:pt-4 last:pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-mono-tabular font-bold text-[#8B9282] w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-sm font-bold text-[#233026]">
                      {item.journalName}
                    </span>

                    {matchedSub && statusMeta && (
                      <button
                        type="button"
                        onClick={onSwitchToTracking}
                        title={
                          isEn
                            ? 'Click to inspect in Submission Tracker'
                            : '点击前往投稿追踪看板查看该刊详情'
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full border transition-all hover:opacity-85 whitespace-nowrap nature-btn ${statusMeta.badgeClass}`}
                      >
                        <span aria-hidden="true">{statusMeta.emoji}</span>
                        <span>
                          {isEn
                            ? `Submitted (${getLocalizedStatusText(statusMeta.value, statusMeta.labelCn, statusMeta.shortLabel, lang)})`
                            : `已投（${statusMeta.labelCn}）`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#636E5E] font-mono-tabular shrink-0">
                    <span>IF {item.avgImpactFactor}</span>
                    {jcrMeta && (
                      <>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span className="text-[#233026] font-bold">{jcrMeta.label}</span>
                      </>
                    )}
                    {showCasMetrics && (
                      <>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span className="font-sans font-semibold text-[#3B4A3E]">{casMeta.label}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#CBD6C5]">
                      ·
                    </span>
                    <span className="font-bold text-[#233026]">
                      {isEn
                        ? `${item.citationCount} cited (${item.sharePercent}%)`
                        : `引用 ${item.citationCount} 篇 (${item.sharePercent}%)`}
                    </span>
                  </div>
                </div>

                {/* Frequency bar + Official Site & Log actions */}
                <div className="mt-2.5 ml-7 flex flex-wrap items-center gap-2.5">
                  <div className="flex-1 min-w-[120px] h-2.5 bg-[#EFEAE0] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        matchedSub ? 'bg-[#A7C7B0]' : 'bg-[#2F5D46]'
                      }`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(() => {
                      const siteLink = resolveJournalOfficialUrl(
                        item.journalName,
                        item.officialUrl
                      );
                      return (
                        <a
                          href={siteLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={
                            siteLink.isDirectOfficial
                              ? isEn
                                ? 'Open official journal homepage'
                                : '直达期刊出版社官网主页'
                              : isEn
                                ? 'Search official journal homepage on Google'
                                : '通过 Google 检索该期刊官网主页'
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-[#EFF6EE] hover:bg-[#E0EFE0] border border-[#BFD5C2] px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 nature-btn"
                        >
                          {isEn ? (
                            <span>Official Site ↗</span>
                          ) : (
                            <>
                              <span aria-hidden="true">🔗</span>
                              <span>期刊官网</span>
                            </>
                          )}
                        </a>
                      );
                    })()}
                    {!matchedSub && (
                      <button
                        type="button"
                        onClick={() =>
                          onAddSubmission({
                            journalName: item.journalName,
                            isSpecialIssue: false,
                          })
                        }
                        className="text-xs font-bold text-[#2A523E] hover:text-[#1E3D2E] bg-[#EAEFE6] hover:bg-[#DCE5D7] px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 nature-btn"
                      >
                        {isEn ? '+ Log Submission' : '+ 加入投稿记录'}
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-2 ml-7 text-xs text-[#636E5E] leading-relaxed">
                  {item.editorialNote}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

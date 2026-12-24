import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CalendarClock,
  Edit3,
  ExternalLink,
  FileText,
  Filter,
  Hash,
  Layers,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { getLocalizedStatusText } from '../i18n/translations';
import { AppLanguage, PaperProject, SubmissionRecord } from '../types';
import {
  computeRecordSegments,
  getCasBadgeMeta,
  getIndexBadgeMeta,
  getJcrBadgeMeta,
  getLatestEvent,
  getStatusMeta,
  normalizeJournalKey,
  resolveDoiOrUrl,
  sortEventsChronologically,
  TimelineSegment,
} from '../utils/submissionUtils';
import {
  ForestPlantIllustration,
  getPlantGrowthStage,
  getPlantStageMeta,
  PlantGrowthStage,
  WaitingSeedIllustration,
} from './ForestPlants';
import {
  EditPublishedPaperTarget,
  PlantPublishedModal,
  PublishedPaperPayload,
} from './PlantPublishedModal';

interface AcademicForestViewProps {
  lang: AppLanguage;
  showCasMetrics: boolean;
  projects: PaperProject[];
  onClose: () => void;
  onJumpToTimeline: (projectId: string) => void;
  onPlantFirstSubmission: () => void;
  onCreateFirstPaper: () => void;
  onPlantPublishedPaper: (payload: PublishedPaperPayload) => string;
  onUpdatePublishedPaper: (
    projectId: string,
    recordId: string,
    payload: PublishedPaperPayload
  ) => void;
  onRemovePlant: (
    projectId: string,
    recordId: string,
    isDirectPublished?: boolean
  ) => void;
}

interface PlantedSubmissionItem {
  key: string;
  project: PaperProject;
  record: SubmissionRecord;
  roundNumber: number;
  stage: PlantGrowthStage;
  latestStatus: ReturnType<typeof getStatusMeta>;
  computed: {
    segments: TimelineSegment[];
    totalDays: number;
    startDate: string;
    endDate: string;
    isOngoing: boolean;
  };
  matchedMetrics: {
    casQuartile?: string;
    jcrQuartile?: string;
    indexType?: string;
  };
}

type StageFilter = 'all' | 'trees' | 'seedlings';

function lookupJournalMetrics(
  journalName: string,
  primaryProject: PaperProject,
  allProjects: PaperProject[]
): { casQuartile?: string; jcrQuartile?: string; indexType?: string } {
  const targetKey = normalizeJournalKey(journalName);
  if (!targetKey) return {};

  const orderedProjects = [
    primaryProject,
    ...allProjects.filter((p) => p.id !== primaryProject.id),
  ];

  const isNameMatch = (candidate?: string) => {
    const cKey = normalizeJournalKey(candidate || '');
    if (!cKey) return false;
    return (
      cKey === targetKey ||
      (targetKey.length > 6 && (cKey.includes(targetKey) || targetKey.includes(cKey)))
    );
  };

  for (const proj of orderedProjects) {
    const rec = proj.recommendation;
    if (!rec) continue;

    const foundJournal = rec.journals.find((j) => isNameMatch(j.name));
    if (foundJournal) {
      return {
        casQuartile: foundJournal.casQuartile,
        jcrQuartile: foundJournal.jcrQuartile,
        indexType: foundJournal.indexType,
      };
    }

    const foundSi = rec.specialIssues.find((si) => isNameMatch(si.journalName));
    if (foundSi) {
      return {
        casQuartile: foundSi.casQuartile,
        jcrQuartile: foundSi.jcrQuartile,
        indexType: foundSi.indexType,
      };
    }

    const foundRef = rec.referenceInsights.find((r) => isNameMatch(r.journalName));
    if (foundRef) {
      return {
        casQuartile: foundRef.casQuartile,
        jcrQuartile: foundRef.jcrQuartile,
      };
    }
  }

  return {};
}

export const AcademicForestView: React.FC<AcademicForestViewProps> = ({
  lang,
  showCasMetrics,
  projects,
  onClose,
  onJumpToTimeline,
  onPlantFirstSubmission,
  onCreateFirstPaper,
  onPlantPublishedPaper,
  onUpdatePublishedPaper,
  onRemovePlant,
}) => {
  const isEn = lang === 'en';
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [selectedPlantKey, setSelectedPlantKey] = useState<string | null>(null);
  const [publishedModalOpen, setPublishedModalOpen] = useState(false);
  const [editPublishedTarget, setEditPublishedTarget] =
    useState<EditPublishedPaperTarget | null>(null);
  const [recentlyPlantedKey, setRecentlyPlantedKey] = useState<string | null>(null);
  const [confirmRemovePlant, setConfirmRemovePlant] = useState(false);

  // Build global list of planted submissions across all paper projects
  const allPlanted = useMemo<PlantedSubmissionItem[]>(() => {
    const items: PlantedSubmissionItem[] = [];

    for (const proj of projects) {
      const sortedSubs = [...proj.submissions].sort((a, b) => {
        const aFirst = sortEventsChronologically(a.events)[0]?.date ?? a.createdAt;
        const bFirst = sortEventsChronologically(b.events)[0]?.date ?? b.createdAt;
        return aFirst.localeCompare(bFirst);
      });

      sortedSubs.forEach((rec, idx) => {
        const latestEv = getLatestEvent(rec);
        const statusValue = latestEv?.status ?? 'Submitted';
        const latestStatus = getStatusMeta(statusValue);
        const stage = getPlantGrowthStage(statusValue);
        const computed = computeRecordSegments(rec);
        const matchedMetrics = lookupJournalMetrics(rec.journalName, proj, projects);

        items.push({
          key: `${proj.id}__${rec.id}`,
          project: proj,
          record: rec,
          roundNumber: idx + 1,
          stage,
          latestStatus,
          computed,
          matchedMetrics,
        });
      });
    }

    // Order forest gracefully: blooming trees first, then young trees, then active seedlings, then repotted
    const stagePriority: Record<PlantGrowthStage, number> = {
      'blooming-tree': 0,
      'young-tree': 1,
      seedling: 2,
      sprout: 3,
      repotted: 4,
    };

    return items.sort((a, b) => {
      const pDiff = stagePriority[a.stage] - stagePriority[b.stage];
      if (pDiff !== 0) return pDiff;
      return b.computed.startDate.localeCompare(a.computed.startDate);
    });
  }, [projects]);

  // Reset project filter if selected project was deleted
  useEffect(() => {
    if (
      selectedProjectId !== 'all' &&
      !projects.some((p) => p.id === selectedProjectId)
    ) {
      setSelectedProjectId('all');
    }
  }, [projects, selectedProjectId]);

  // Close plant detail modal on Escape & reset inline delete confirmation
  useEffect(() => {
    setConfirmRemovePlant(false);
    if (!selectedPlantKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPlantKey(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPlantKey]);

  // Clear freshly-planted highlight glow after sprout animation settles
  useEffect(() => {
    if (!recentlyPlantedKey) return;
    const timer = setTimeout(() => setRecentlyPlantedKey(null), 2600);
    return () => clearTimeout(timer);
  }, [recentlyPlantedKey]);

  const handleOpenPlantPublished = () => {
    setEditPublishedTarget(null);
    setPublishedModalOpen(true);
  };

  const handleSubmitPublishedModal = (
    payload: PublishedPaperPayload,
    editTarget?: EditPublishedPaperTarget | null
  ) => {
    if (editTarget) {
      onUpdatePublishedPaper(editTarget.projectId, editTarget.recordId, payload);
      return;
    }
    const newKey = onPlantPublishedPaper(payload);
    setSelectedProjectId('all');
    setStageFilter('all');
    setRecentlyPlantedKey(newKey);
  };

  const projectScopedItems = useMemo(() => {
    if (selectedProjectId === 'all') return allPlanted;
    return allPlanted.filter((item) => item.project.id === selectedProjectId);
  }, [allPlanted, selectedProjectId]);

  // Ecological summary stats (within selected project scope)
  const ecoStats = useMemo(() => {
    let bloomingCount = 0;
    let growingTreeCount = 0;
    let seedlingCount = 0;

    for (const item of projectScopedItems) {
      if (item.stage === 'blooming-tree') bloomingCount += 1;
      else if (item.stage === 'young-tree') growingTreeCount += 1;
      else seedlingCount += 1;
    }

    return {
      total: projectScopedItems.length,
      blooming: bloomingCount,
      growingTrees: growingTreeCount,
      seedlings: seedlingCount,
      allTrees: bloomingCount + growingTreeCount,
    };
  }, [projectScopedItems]);

  const visibleItems = useMemo(() => {
    if (stageFilter === 'trees') {
      return projectScopedItems.filter(
        (item) => item.stage === 'blooming-tree' || item.stage === 'young-tree'
      );
    }
    if (stageFilter === 'seedlings') {
      return projectScopedItems.filter(
        (item) =>
          item.stage === 'sprout' ||
          item.stage === 'seedling' ||
          item.stage === 'repotted'
      );
    }
    return projectScopedItems;
  }, [projectScopedItems, stageFilter]);

  const selectedPlant = useMemo(
    () => allPlanted.find((item) => item.key === selectedPlantKey) ?? null,
    [allPlanted, selectedPlantKey]
  );

  const legendItems: Array<{ stage: PlantGrowthStage; zh: string; en: string }> = [
    { stage: 'sprout', zh: '已投/编辑处理 · 嫩绿小苗', en: 'Submitted / Editor · Sprout' },
    { stage: 'seedling', zh: '外审中 · 活力小苗', en: 'Under Review · Seedling' },
    { stage: 'young-tree', zh: '大修/小修 · 成长小树', en: 'Revision · Young Tree' },
    { stage: 'blooming-tree', zh: '已接收/已发表 · 开花大树', en: 'Accepted / Published · Blooming Tree' },
    { stage: 'repotted', zh: '拒稿/转投 · 换盆小苗', en: 'Rejected / Transferred · Repotted' },
  ];

  return (
    <div className="space-y-5">
      {/* Forest Top Header & Filter Controls */}
      <section className="nature-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <span
              className="w-12 h-12 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center text-2xl shrink-0 shadow-xs"
              aria-hidden="true"
            >
              🌳
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#233026] tracking-tight">
                  {isEn ? 'My Academic Forest' : '学术小森林'}
                </h1>
                <span className="text-xs font-semibold text-[#2A523E] bg-[#EAEFE6] border border-[#CBD6C5] px-2.5 py-0.5 rounded-full font-mono-tabular whitespace-nowrap">
                  {isEn
                    ? `${projects.length} paper(s) · ${allPlanted.length} planted`
                    : `汇总 ${projects.length} 篇论文 · 共种下 ${allPlanted.length} 棵`}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#636E5E] mt-1 leading-relaxed">
                {isEn
                  ? 'Every submission plants a sprout. Watch your manuscripts grow through peer review, revisions, and repotting into blooming forest trees.'
                  : '每一次投稿都会种下一棵小苗，记录它们从破土、抽枝、孕育花苞到盛开成林，或是换盆重新出发的治愈旅程。'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenPlantPublished}
              className="nature-btn h-10 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#784F14] bg-[#FBF2DA] hover:bg-[#F5E5BC] border border-[#E5C989] rounded-full whitespace-nowrap shrink-0 cursor-pointer shadow-[0_3px_10px_rgba(196,139,59,0.12)]"
            >
              <span aria-hidden="true">🌳</span>
              <span>{isEn ? 'Plant Published Paper' : '补种已发表论文'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="nature-btn h-10 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{isEn ? 'Back to Workspace' : '返回论文工作台'}</span>
            </button>
          </div>
        </div>

        {/* Filter Bar: Paper Scope Selector + Growth Stage Segmented Filter */}
        <div className="mt-5 pt-4 border-t border-[#EAE2D2] flex flex-wrap items-center justify-between gap-3">
          {/* Paper Filter */}
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial">
            <label
              htmlFor="forest-paper-filter"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#636E5E] whitespace-nowrap shrink-0"
            >
              <Filter className="w-3.5 h-3.5 text-[#2F5D46]" />
              <span>{isEn ? 'Paper:' : '论文范围：'}</span>
            </label>
            <select
              id="forest-paper-filter"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-9 px-3.5 text-xs font-bold text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46] max-w-[260px] sm:max-w-[340px] truncate cursor-pointer"
            >
              <option value="all">
                {isEn
                  ? `All Papers (${allPlanted.length} planted)`
                  : `全部论文（共 ${allPlanted.length} 棵）`}
              </option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name} ({proj.submissions.length})
                </option>
              ))}
            </select>
          </div>

          {/* Growth Stage Segmented Filter */}
          <div
            role="group"
            aria-label={isEn ? 'Filter by plant stage' : '按成长形态筛选'}
            className="inline-flex items-center gap-1 p-1 bg-[#EAEFE6] rounded-full border border-[#CBD6C5]"
          >
            {(
              [
                {
                  id: 'all' as const,
                  label: isEn ? `All (${ecoStats.total})` : `全部 (${ecoStats.total})`,
                },
                {
                  id: 'trees' as const,
                  label: isEn
                    ? `Trees (${ecoStats.allTrees})`
                    : `已成大树 (${ecoStats.allTrees})`,
                },
                {
                  id: 'seedlings' as const,
                  label: isEn
                    ? `Seedlings (${ecoStats.seedlings})`
                    : `成长小苗 (${ecoStats.seedlings})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStageFilter(opt.id)}
                className={`nature-btn h-8 px-3.5 text-xs font-bold rounded-full whitespace-nowrap cursor-pointer ${
                  stageFilter === opt.id
                    ? 'bg-white text-[#233026] shadow-xs'
                    : 'text-[#2A523E] hover:text-[#1E3D2E]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Top Ecological Statistics Strip (4 Rounded Milk-Green Capsule Cards) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-3xl bg-[#F4EFE2] border border-[#DFD6C0] px-5 py-4 shadow-[0_6px_18px_rgba(47,93,70,0.07)] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#636E5E]">
              {isEn ? 'Total Planted' : '累计种下'}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold font-mono-tabular text-[#233026]">
                {ecoStats.total}
              </span>
              <span className="text-xs text-[#636E5E]">
                {isEn ? 'submissions' : '本期刊'}
              </span>
            </div>
          </div>
          <span
            className="w-11 h-11 rounded-full bg-white border border-[#E2D9C5] flex items-center justify-center text-xl shrink-0"
            aria-hidden="true"
          >
            🪴
          </span>
        </div>

        <div className="rounded-3xl bg-[#FDF8EA] border border-[#E5C989] px-5 py-4 shadow-[0_6px_18px_rgba(196,139,59,0.08)] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#94631A]">
              {isEn ? 'Blooming Trees' : '开花大树'}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold font-mono-tabular text-[#784F14]">
                {ecoStats.blooming}
              </span>
              <span className="text-xs text-[#94631A]/85">
                {isEn ? 'accepted / published' : '已接收 / 已发表'}
              </span>
            </div>
          </div>
          <span
            className="w-11 h-11 rounded-full bg-white border border-[#E5C989] flex items-center justify-center text-xl shrink-0"
            aria-hidden="true"
          >
            🌸
          </span>
        </div>

        <div className="rounded-3xl bg-[#ECEFE6] border border-[#CBD6C5] px-5 py-4 shadow-[0_6px_18px_rgba(47,93,70,0.07)] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#2A523E]">
              {isEn ? 'Growing Trees' : '成长小树'}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold font-mono-tabular text-[#1E3D2E]">
                {ecoStats.growingTrees}
              </span>
              <span className="text-xs text-[#2A523E]/85">
                {isEn ? 'in revision' : '大修/小修中'}
              </span>
            </div>
          </div>
          <span
            className="w-11 h-11 rounded-full bg-white border border-[#CBD6C5] flex items-center justify-center text-xl shrink-0"
            aria-hidden="true"
          >
            🌳
          </span>
        </div>

        <div className="rounded-3xl bg-[#EEF8FD] border border-[#BAE6FD] px-5 py-4 shadow-[0_6px_18px_rgba(3,105,161,0.06)] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#0369A1]">
              {isEn ? 'Growing Seedlings' : '努力小苗'}
            </div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold font-mono-tabular text-[#0C4A6E]">
                {ecoStats.seedlings}
              </span>
              <span className="text-xs text-[#0369A1]/85">
                {isEn ? 'review & repotted' : '在审 + 换盆重种'}
              </span>
            </div>
          </div>
          <span
            className="w-11 h-11 rounded-full bg-white border border-[#BAE6FD] flex items-center justify-center text-xl shrink-0"
            aria-hidden="true"
          >
            🌱
          </span>
        </div>
      </section>

      {/* Main Forest Meadow Area */}
      <section className="rounded-3xl border border-[#DCD3BC] bg-gradient-to-b from-[#F2EFE3] via-[#F7F4EA] to-[#EAEFE5] p-5 sm:p-6 shadow-[0_10px_30px_rgba(47,93,70,0.08)]">
        {/* Compact Growth Metaphor Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-[#E4DCC8]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-[#4C5B4E]">
            {legendItems.map((leg) => (
              <span key={leg.stage} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <ForestPlantIllustration stage={leg.stage} size={22} />
                <span>{isEn ? leg.en : leg.zh}</span>
              </span>
            ))}
          </div>
          {visibleItems.length > 0 && (
            <span className="text-[11px] text-[#636E5E] whitespace-nowrap">
              {isEn
                ? 'Click any plant to inspect details'
                : '点击任意植物查看投稿详情'}
            </span>
          )}
        </div>

        {/* Empty State (Global Empty vs Filtered Empty) */}
        {allPlanted.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center">
            <WaitingSeedIllustration />
            <h2 className="text-base font-extrabold text-[#233026]">
              {isEn ? 'Your Academic Forest Awaits Its First Seed' : '你的学术小森林还是空的'}
            </h2>
            <p className="text-sm text-[#4C5B4E] mt-1.5 max-w-md leading-relaxed">
              {isEn
                ? 'Create your first manuscript or record a journal submission to plant your very first academic sprout!'
                : '快去新建第一篇论文或记录首次投稿，种下你的第一棵学术小苗吧！'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {projects.length === 0 && (
                <button
                  type="button"
                  onClick={onCreateFirstPaper}
                  className="h-11 px-5 rounded-full bg-white hover:bg-[#EAEFE6] text-[#2A523E] border border-[#CBD6C5] text-sm font-bold inline-flex items-center gap-1.5 nature-btn cursor-pointer"
                >
                  <span aria-hidden="true">📝</span>
                  <span>{isEn ? 'Create First Paper' : '新建第一篇论文'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenPlantPublished}
                className="h-11 px-5 rounded-full bg-[#FBF2DA] hover:bg-[#F5E5BC] text-[#784F14] border border-[#E5C989] text-sm font-bold inline-flex items-center gap-1.5 nature-btn cursor-pointer shadow-[0_3px_10px_rgba(196,139,59,0.14)]"
              >
                <span aria-hidden="true">🌳</span>
                <span>{isEn ? 'Plant Published Paper' : '补种已发表论文'}</span>
              </button>
              <button
                type="button"
                onClick={onPlantFirstSubmission}
                className="h-11 px-6 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-sm font-bold inline-flex items-center gap-1.5 nature-btn nature-primary-shadow cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {isEn ? 'Plant Your First Sprout' : '种下第一棵学术小苗'}
                </span>
              </button>
            </div>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center">
            <WaitingSeedIllustration />
            <h2 className="text-sm font-extrabold text-[#233026]">
              {isEn
                ? 'No plants match the current filter'
                : '当前筛选条件下还没有对应的植物'}
            </h2>
            <p className="text-xs text-[#636E5E] mt-1 max-w-sm leading-relaxed">
              {isEn
                ? 'Switch to All Papers or All growth stages to view the rest of your forest.'
                : '试试切换回「全部论文」或「全部」成长形态，看看草地上的其他小苗与大树吧。'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedProjectId('all');
                setStageFilter('all');
              }}
              className="mt-4 h-9 px-4 rounded-full bg-white border border-[#CBD6C5] text-[#2A523E] hover:bg-[#EAEFE6] text-xs font-bold inline-flex items-center gap-1.5 nature-btn cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{isEn ? 'Reset Filters' : '重置筛选查看全部'}</span>
            </button>
          </div>
        ) : (
          /* Responsive Forest Meadow Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {visibleItems.map((item, idx) => {
              const statusText = getLocalizedStatusText(
                item.latestStatus.value,
                item.latestStatus.labelCn,
                item.latestStatus.shortLabel,
                lang
              );

              const isPublishedTree =
                item.latestStatus.value === 'Published' ||
                Boolean(item.record.isDirectPublished);
              const isJustPlanted = item.key === recentlyPlantedKey;
              const publishedYearLabel =
                item.record.publishedDate?.trim() ||
                item.computed.startDate.slice(0, 4);

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedPlantKey(item.key)}
                  className={`forest-plot-card group text-left rounded-3xl bg-white/90 border p-4 flex flex-col items-center justify-between gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] ${
                    isJustPlanted
                      ? 'animate-forest-grow border-[#C48B3B] ring-2 ring-[#FBF2DA] shadow-[0_12px_28px_rgba(196,139,59,0.22)]'
                      : 'border-[#E2D9C5]'
                  }`}
                >
                  {/* Top subtle meta row (year for published / round & days for tracked) */}
                  <div className="w-full flex items-center justify-between gap-1 text-[11px] font-mono-tabular text-[#8B9282]">
                    {isPublishedTree ? (
                      <>
                        <span className="truncate font-semibold text-[#94631A]">
                          {publishedYearLabel}
                        </span>
                        <span className="shrink-0 truncate max-w-[110px] text-[#636E5E]">
                          {item.record.publishedTags?.[0] ||
                            (isEn ? 'Published' : '成果大树')}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="truncate">
                          {isEn ? `R${item.roundNumber}` : `第${item.roundNumber}轮`}
                        </span>
                        <span className="shrink-0">
                          {isEn
                            ? `${item.computed.totalDays}d`
                            : `${item.computed.totalDays}天`}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Animated Flat Vector Plant Illustration */}
                  <div className="my-0.5 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                    <ForestPlantIllustration
                      stage={item.stage}
                      size={112}
                      swayDelayMs={(idx % 6) * 420}
                    />
                  </div>

                  {/* Cute Wooden Plaque / Capsule Label at the base */}
                  <div className="w-full rounded-2xl bg-[#FFFDF6] border border-[#E7D8BE] px-3 py-2 text-center shadow-[0_3px_10px_rgba(166,116,78,0.08)] space-y-1.5">
                    <div
                      className="text-xs font-extrabold text-[#233026] truncate"
                      title={item.record.journalName}
                    >
                      {item.record.journalName}
                    </div>
                    <div className="flex items-center justify-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full border max-w-full truncate ${item.latestStatus.badgeClass}`}
                      >
                        <span aria-hidden="true">{item.latestStatus.emoji}</span>
                        <span className="truncate">{statusText}</span>
                      </span>
                    </div>
                    {(isPublishedTree || (selectedProjectId === 'all' && projects.length > 1)) && (
                      <div
                        className="text-[10px] text-[#8B9282] truncate"
                        title={item.project.input.title || item.project.name}
                      >
                        {item.project.input.title || item.project.name}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Plant Detail Popover Modal */}
      {selectedPlant && (() => {
        const stageMeta = getPlantStageMeta(
          selectedPlant.stage,
          lang,
          selectedPlant.latestStatus.value
        );
        const isDirectPublished =
          Boolean(selectedPlant.record.isDirectPublished) ||
          (selectedPlant.latestStatus.value === 'Published' &&
            selectedPlant.record.events.length <= 1);
        const safeDoiHref = resolveDoiOrUrl(selectedPlant.record.doiOrUrl);
        const publishedTags = selectedPlant.record.publishedTags ?? [];
        const casMeta = selectedPlant.matchedMetrics.casQuartile
          ? getCasBadgeMeta(selectedPlant.matchedMetrics.casQuartile, lang)
          : null;
        const jcrMeta = selectedPlant.matchedMetrics.jcrQuartile
          ? getJcrBadgeMeta(selectedPlant.matchedMetrics.jcrQuartile, lang)
          : null;
        const indexMeta = selectedPlant.matchedMetrics.indexType
          ? getIndexBadgeMeta(selectedPlant.matchedMetrics.indexType)
          : null;

        return (
          <div
            className="fixed inset-0 z-50 bg-[#233026]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="forest-plant-detail-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedPlantKey(null);
            }}
          >
            <div className="nature-card rounded-3xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
              {/* Popover Header with Plant Illustration */}
              <div className="px-6 py-5 bg-gradient-to-r from-[#F2EFE3] to-[#FAF7F0] border-b border-[#E2D9C5] flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-20 h-20 rounded-3xl bg-white border border-[#E2D9C5] flex items-center justify-center shrink-0 shadow-xs">
                    <ForestPlantIllustration stage={selectedPlant.stage} size={74} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full border ${selectedPlant.latestStatus.badgeClass}`}
                      >
                        <span aria-hidden="true">{selectedPlant.latestStatus.emoji}</span>
                        <span>
                          {getLocalizedStatusText(
                            selectedPlant.latestStatus.value,
                            selectedPlant.latestStatus.labelCn,
                            selectedPlant.latestStatus.shortLabel,
                            lang,
                            'full'
                          )}
                        </span>
                      </span>
                    </div>
                    <h3
                      id="forest-plant-detail-title"
                      className="text-base font-extrabold text-[#233026] mt-1.5 leading-snug"
                    >
                      {selectedPlant.record.journalName}
                    </h3>
                    <p className="text-xs text-[#636E5E] mt-0.5">
                      {stageMeta.title} · {stageMeta.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlantKey(null)}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-white shrink-0 self-start nature-btn cursor-pointer"
                  aria-label={isEn ? 'Close details' : '关闭详情'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Popover Body */}
              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {/* Paper Title */}
                <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#636E5E]">
                    <FileText className="w-3.5 h-3.5 text-[#2F5D46]" />
                    <span>{isEn ? 'Manuscript Title' : '所属论文题目'}</span>
                  </div>
                  <div className="text-sm font-bold text-[#233026] mt-1 leading-snug">
                    {selectedPlant.project.input.title || selectedPlant.project.name}
                  </div>
                  {selectedPlant.project.input.title &&
                    selectedPlant.project.input.title !== selectedPlant.project.name && (
                      <div className="text-[11px] text-[#636E5E] mt-1">
                        {isEn
                          ? `Project: ${selectedPlant.project.name}`
                          : `项目名称：${selectedPlant.project.name}`}
                      </div>
                    )}
                </div>

                {/* Special Issue Info if applicable */}
                {selectedPlant.record.isSpecialIssue && (
                  <div className="rounded-2xl bg-[#FDF8EA] border border-[#E5C989] px-3.5 py-2.5 text-xs text-[#94631A] flex items-center gap-2 font-semibold">
                    <Layers className="w-4 h-4 shrink-0" />
                    <span>
                      {isEn ? 'Special Issue: ' : '特刊投稿：'}
                      {selectedPlant.record.specialIssueName || 'Special Issue'}
                    </span>
                  </div>
                )}

                {/* Partition Badges / Tags & Manuscript ID or Publication Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] p-3.5">
                    <div className="text-[11px] font-bold text-[#636E5E] mb-2">
                      {publishedTags.length > 0
                        ? isEn
                          ? 'Partition & Achievement Tags'
                          : '期刊分区与标签'
                        : isEn
                          ? 'Journal Partition / Index'
                          : '中科院 / JCR 分区'}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {publishedTags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-bold rounded-full border bg-[#FBF2DA] text-[#94631A] border-[#E5C989]"
                        >
                          {tag}
                        </span>
                      ))}
                      {indexMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold font-mono-tabular rounded-full border ${indexMeta.badgeClass}`}
                        >
                          {indexMeta.label}
                        </span>
                      )}
                      {showCasMetrics && casMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold rounded-full border ${casMeta.badgeClass}`}
                        >
                          {casMeta.label}
                        </span>
                      )}
                      {jcrMeta && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[11px] font-bold font-mono-tabular rounded-full border ${jcrMeta.badgeClass}`}
                        >
                          {jcrMeta.label}
                        </span>
                      )}
                      {publishedTags.length === 0 &&
                        !indexMeta &&
                        !(showCasMetrics && casMeta) &&
                        !jcrMeta && (
                          <span className="text-xs text-[#8B9282]">
                            {isEn ? 'Not tagged yet' : '暂未设置分区/标签'}
                          </span>
                        )}
                    </div>
                  </div>

                  {isDirectPublished ? (
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] p-3.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#636E5E] mb-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#2F5D46]" />
                        <span>{isEn ? 'Publication Date' : '发表年份 / 日期'}</span>
                      </div>
                      <div className="text-sm font-mono-tabular font-extrabold text-[#233026]">
                        {selectedPlant.record.publishedDate ||
                          selectedPlant.computed.startDate.slice(0, 4)}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] p-3.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#636E5E] mb-1.5">
                        <Hash className="w-3.5 h-3.5 text-[#2F5D46]" />
                        <span>{isEn ? 'Manuscript ID' : '稿件编号'}</span>
                      </div>
                      <div className="text-xs font-mono font-bold text-[#233026] break-all">
                        {selectedPlant.record.manuscriptId || (
                          <span className="text-[#8B9282] font-sans font-normal">
                            {isEn ? 'Not recorded' : '暂未填写'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Clickable DOI / Paper Link */}
                {selectedPlant.record.doiOrUrl && (
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#636E5E]">
                        <Link2 className="w-3.5 h-3.5 text-[#2F5D46]" />
                        <span>{isEn ? 'DOI / Paper Link' : 'DOI / 论文链接'}</span>
                      </div>
                      <div className="text-xs font-mono text-[#233026] truncate mt-1">
                        {selectedPlant.record.doiOrUrl}
                      </div>
                    </div>
                    {safeDoiHref && (
                      <a
                        href={safeDoiHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nature-btn h-8 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap shrink-0"
                      >
                        <span>{isEn ? 'Open Paper' : '跳转查看'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}

                {/* Stage Durations (for tracked submissions) OR Direct Published Summary */}
                {!isDirectPublished && (
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#233026]">
                        <CalendarClock className="w-4 h-4 text-[#2F5D46]" />
                        <span>{isEn ? 'Turnaround & Stage Breakdown' : '各阶段耗时统计'}</span>
                      </div>
                      <span className="text-xs font-mono-tabular font-extrabold text-[#2A523E] bg-[#EAEFE6] border border-[#CBD6C5] px-2.5 py-0.5 rounded-full">
                        {isEn
                          ? `Total ${selectedPlant.computed.totalDays} days`
                          : `总耗时 ${selectedPlant.computed.totalDays} 天`}
                      </span>
                    </div>

                    <div className="text-[11px] font-mono-tabular text-[#636E5E]">
                      {selectedPlant.computed.startDate} ~{' '}
                      {selectedPlant.computed.isOngoing
                        ? isEn
                          ? 'Present'
                          : '至今'
                        : selectedPlant.computed.endDate}
                    </div>

                    <div className="space-y-1.5 pt-1">
                      {selectedPlant.computed.segments.map((seg) => (
                        <div
                          key={seg.eventId}
                          className="flex items-center justify-between gap-2 text-xs bg-white border border-[#EAE2D2] rounded-xl px-3 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: seg.color }}
                            />
                            <span aria-hidden="true">{seg.emoji}</span>
                            <span className="font-bold text-[#233026] truncate">
                              {isEn ? seg.status : seg.labelCn}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 font-mono-tabular text-[11px] shrink-0">
                            <span className="text-[#8B9282] hidden sm:inline">
                              {seg.isTerminalMarker
                                ? seg.startDate
                                : `${seg.startDate} → ${seg.endDate}`}
                            </span>
                            <span className="font-bold text-[#233026]">
                              {seg.isTerminalMarker
                                ? isEn
                                  ? 'Decision'
                                  : '终态'
                                : isEn
                                  ? `${seg.days}d`
                                  : `${seg.days} 天`}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedPlant.record.notes && (
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] px-3.5 py-2.5 text-xs text-[#4C5B4E] leading-relaxed">
                    <span className="font-bold text-[#233026]">
                      {isEn ? 'Notes: ' : '复盘备注：'}
                    </span>
                    {selectedPlant.record.notes}
                  </div>
                )}
              </div>

              {/* Popover Footer with Remove, Edit & Quick Jump */}
              <div className="px-6 py-4 border-t border-[#EAE2D2] bg-[#FAF7F0] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                {confirmRemovePlant ? (
                  <div className="flex items-center justify-between w-full gap-2">
                    <span className="text-xs font-bold text-[#A83834]">
                      {isEn
                        ? 'Remove this tree from your forest?'
                        : '确认将这棵树从学术森林中移除？'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const { project, record } = selectedPlant;
                          setSelectedPlantKey(null);
                          setConfirmRemovePlant(false);
                          onRemovePlant(project.id, record.id, isDirectPublished);
                        }}
                        className="nature-btn h-8 px-3.5 text-xs font-bold text-white bg-[#A83834] hover:bg-[#882B28] rounded-full whitespace-nowrap cursor-pointer"
                      >
                        {isEn ? 'Confirm Remove' : '确认移除'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemovePlant(false)}
                        className="nature-btn h-8 px-3 text-xs font-semibold text-[#636E5E] bg-white border border-[#E2D9C5] rounded-full cursor-pointer"
                      >
                        {isEn ? 'Cancel' : '取消'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRemovePlant(true)}
                        className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#A83834] bg-[#FBEAE8] hover:bg-[#F5D6D2] border border-[#ECC4C0] rounded-full nature-btn cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Remove' : '移除'}</span>
                      </button>

                      {isDirectPublished && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditPublishedTarget({
                              projectId: selectedPlant.project.id,
                              recordId: selectedPlant.record.id,
                              initial: {
                                title:
                                  selectedPlant.project.input.title ||
                                  selectedPlant.project.name,
                                journalName: selectedPlant.record.journalName,
                                publishedDate:
                                  selectedPlant.record.publishedDate ||
                                  selectedPlant.computed.startDate.slice(0, 4),
                                publishedTags: selectedPlant.record.publishedTags ?? [],
                                doiOrUrl: selectedPlant.record.doiOrUrl ?? '',
                              },
                            });
                            setSelectedPlantKey(null);
                            setPublishedModalOpen(true);
                          }}
                          className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-white hover:bg-[#EAEFE6] border border-[#CBD6C5] rounded-full nature-btn cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Edit' : '编辑信息'}</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const targetProjectId = selectedPlant.project.id;
                        setSelectedPlantKey(null);
                        onJumpToTimeline(targetProjectId);
                      }}
                      className="h-9 px-5 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full nature-btn nature-primary-shadow whitespace-nowrap cursor-pointer"
                    >
                      <span>
                        {isDirectPublished
                          ? isEn
                            ? 'Open Paper Project'
                            : '查看对应论文项目'
                          : isEn
                            ? 'View Paper Timeline'
                            : '查看该论文时间轴'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Quick Modal to Plant or Edit a Published Paper */}
      <PlantPublishedModal
        isOpen={publishedModalOpen}
        lang={lang}
        editTarget={editPublishedTarget}
        onClose={() => {
          setPublishedModalOpen(false);
          setEditPublishedTarget(null);
        }}
        onSubmit={handleSubmitPublishedModal}
      />
    </div>
  );
};

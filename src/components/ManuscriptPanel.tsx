import React, { useState } from 'react';
import {
  AlertCircle,
  Copy,
  Eye,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { SproutLoader } from './CuteNatureUI';
import {
  getCasOptionLabel,
  getIndexOptionLabel,
  getRejectionTagLabel,
  OA_PREF_OPTIONS,
  SPEED_PREF_OPTIONS,
} from '../i18n/translations';
import {
  AppLanguage,
  CasPartitionOption,
  IndexDatabasePreference,
  JcrPartitionOption,
  ManuscriptInput,
  SubmissionRecord,
} from '../types';
import {
  CAS_PARTITION_OPTIONS,
  computeEffectiveExcludedJournals,
  ExcludedJournalEntry,
  INDEX_DATABASE_OPTIONS,
  JCR_PARTITION_OPTIONS,
  normalizeJournalKey,
} from '../utils/submissionUtils';

interface ManuscriptPanelProps {
  lang: AppLanguage;
  showCasMetrics: boolean;
  onToggleShowCasInEn: () => void;
  input: ManuscriptInput;
  submissions: SubmissionRecord[];
  isLoading: boolean;
  isDetectingDisciplines: boolean;
  error: string | null;
  detectError: string | null;
  onChangeInput: (patch: Partial<ManuscriptInput>) => void;
  onDetectDisciplines: () => void;
  onRunRecommend: () => void;
  onCopyRecommendPrompt: () => void;
  onPreviewDemo: () => void;
  isDemoActive?: boolean;
}

export const ManuscriptPanel: React.FC<ManuscriptPanelProps> = ({
  lang,
  showCasMetrics,
  onToggleShowCasInEn,
  input,
  submissions,
  isLoading,
  isDetectingDisciplines,
  error,
  detectError,
  onChangeInput,
  onDetectDisciplines,
  onRunRecommend,
  onCopyRecommendPrompt,
  onPreviewDemo,
  isDemoActive = false,
}) => {
  const [primaryDraft, setPrimaryDraft] = useState('');
  const [interDraft, setInterDraft] = useState('');
  const [excludeDraft, setExcludeDraft] = useState('');

  const isEn = lang === 'en';

  const refLinesCount = input.references
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean).length;

  const uniqueRejectionTags = Array.from(
    new Set(submissions.flatMap((s) => s.rejectionTags))
  );

  const primaryList = input.primaryDisciplines ?? [];
  const interList = input.interdisciplinaryFocus ?? [];
  const targetIndexes = input.targetIndexes ?? [];
  const casPartitions = input.casPartitions ?? [];
  const jcrPartitions = input.jcrPartitions ?? [];
  const autoExcludeSubmitted = input.autoExcludeSubmitted !== false;
  const manualExcludedList = input.excludedJournals ?? [];
  const unexcludedSubmittedList = input.unexcludedSubmittedJournals ?? [];
  const effectiveExcludedEntries = computeEffectiveExcludedJournals(input, submissions);

  const handleToggleAutoExclude = () => {
    const nextValue = !autoExcludeSubmitted;
    onChangeInput({
      autoExcludeSubmitted: nextValue,
      // Re-enabling auto-exclude restores all submitted journals cleanly
      unexcludedSubmittedJournals: nextValue ? [] : unexcludedSubmittedList,
    });
  };

  const handleAddManualExcluded = () => {
    const cleaned = excludeDraft.trim();
    if (!cleaned) return;
    const key = normalizeJournalKey(cleaned);
    if (!key) return;
    const alreadyExists = effectiveExcludedEntries.some((e) => e.normalizedKey === key);
    if (!alreadyExists) {
      onChangeInput({
        excludedJournals: [...manualExcludedList, cleaned],
        unexcludedSubmittedJournals: unexcludedSubmittedList.filter(
          (n) => normalizeJournalKey(n) !== key
        ),
      });
    }
    setExcludeDraft('');
  };

  const handleRemoveExcludedEntry = (entry: ExcludedJournalEntry) => {
    if (entry.source === 'submitted') {
      const nextUnexcluded = unexcludedSubmittedList.some(
        (n) => normalizeJournalKey(n) === entry.normalizedKey
      )
        ? unexcludedSubmittedList
        : [...unexcludedSubmittedList, entry.name];
      onChangeInput({
        unexcludedSubmittedJournals: nextUnexcluded,
        excludedJournals: manualExcludedList.filter(
          (n) => normalizeJournalKey(n) !== entry.normalizedKey
        ),
      });
    } else {
      onChangeInput({
        excludedJournals: manualExcludedList.filter(
          (n) => normalizeJournalKey(n) !== entry.normalizedKey
        ),
      });
    }
  };

  const handleToggleCasPartition = (opt: CasPartitionOption) => {
    const exists = casPartitions.includes(opt);
    const next = exists
      ? casPartitions.filter((item) => item !== opt)
      : [...casPartitions, opt];
    onChangeInput({
      casPartitions: next,
      targetPartition: next.length > 0 ? `中科院 ${next.join(' / ')}` : '不限分区',
    });
  };

  const handleToggleJcrPartition = (opt: JcrPartitionOption) => {
    const exists = jcrPartitions.includes(opt);
    const next = exists
      ? jcrPartitions.filter((item) => item !== opt)
      : [...jcrPartitions, opt];
    onChangeInput({ jcrPartitions: next });
  };

  const handleAddPrimary = () => {
    const val = primaryDraft.trim();
    if (!val) return;
    if (!primaryList.includes(val)) {
      const next = [...primaryList, val];
      onChangeInput({
        primaryDisciplines: next,
        discipline: [...next, ...interList].join(' / '),
      });
    }
    setPrimaryDraft('');
  };

  const handleRemovePrimary = (tag: string) => {
    const next = primaryList.filter((t) => t !== tag);
    onChangeInput({
      primaryDisciplines: next,
      discipline: [...next, ...interList].join(' / '),
    });
  };

  const handleAddInter = () => {
    const val = interDraft.trim();
    if (!val) return;
    if (!interList.includes(val)) {
      const next = [...interList, val];
      onChangeInput({
        interdisciplinaryFocus: next,
        discipline: [...primaryList, ...next].join(' / '),
      });
    }
    setInterDraft('');
  };

  const handleRemoveInter = (tag: string) => {
    const next = interList.filter((t) => t !== tag);
    onChangeInput({
      interdisciplinaryFocus: next,
      discipline: [...primaryList, ...next].join(' / '),
    });
  };

  const handleToggleIndex = (idxPref: IndexDatabasePreference) => {
    const exists = targetIndexes.includes(idxPref);
    const next = exists
      ? targetIndexes.filter((item) => item !== idxPref)
      : [...targetIndexes, idxPref];
    onChangeInput({ targetIndexes: next });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRunRecommend();
  };

  const casFilterBlock = (
    <>
      {/* CAS Partition Multi-Select Chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-[#233026]">
            {isEn ? 'CAS Partition (Multi-select)' : '中科院分区（CAS，多选）'}
          </label>
          <span className="text-[11px] text-[#636E5E]">
            {casPartitions.length === 0
              ? isEn
                ? 'Current: Any'
                : '当前：不限'
              : isEn
                ? `${casPartitions.length} selected`
                : `已选 ${casPartitions.length} 项`}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() =>
              onChangeInput({ casPartitions: [], targetPartition: '不限分区' })
            }
            className={`nature-btn h-8 px-3.5 text-xs font-bold rounded-full border whitespace-nowrap cursor-pointer ${
              casPartitions.length === 0
                ? 'bg-[#2A523E] text-white border-[#2A523E]'
                : 'bg-white text-[#636E5E] border-[#E2D9C5] hover:border-[#CBBF9F] hover:bg-[#F6F2E8]'
            }`}
          >
            {isEn ? 'Any' : '不限'}
          </button>
          {CAS_PARTITION_OPTIONS.map((opt) => {
            const active = casPartitions.includes(opt);
            const label = getCasOptionLabel(opt, lang);
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleToggleCasPartition(opt)}
                className={`nature-btn h-8 px-3.5 text-xs font-semibold rounded-full border whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#2F5D46] text-white border-[#2F5D46]'
                    : 'bg-white text-[#233026] border-[#E2D9C5] hover:border-[#CBBF9F] hover:bg-[#F6F2E8]'
                }`}
              >
                {active ? `✓ ${label}` : label}
              </button>
            );
          })}
        </div>
      </div>

      {/* CAS Top & CAS Warning Switches */}
      <div className="pt-3 border-t border-[#EAE2D2] space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#233026]">
              {isEn ? 'Prioritize CAS Top Journals' : '优先中科院 Top 期刊'}
            </div>
            <div className="text-[11px] text-[#636E5E] mt-0.5">
              {isEn
                ? 'Favor CAS Tier 1 / Tier 2 Top flagship journals when matched'
                : '同等条件下优先推荐中科院 1 区 / 2 区 Top 权威期刊'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={input.preferCasTop}
            aria-label={isEn ? 'Prioritize CAS Top Journals' : '优先中科院 Top 期刊'}
            onClick={() => onChangeInput({ preferCasTop: !input.preferCasTop })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] focus-visible:ring-offset-2 ${
              input.preferCasTop ? 'bg-[#2F5D46]' : 'bg-[#D4CCB8]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                input.preferCasTop ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#233026]">
              {isEn ? 'Avoid CAS Early Warning Journals' : '尽量规避中科院预警期刊'}
            </div>
            <div className="text-[11px] text-[#636E5E] mt-0.5">
              {isEn
                ? 'Exclude journals recently placed on the CAS Early Warning List'
                : '避免推荐近年列入《国际期刊预警名单》的高风险刊物'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={input.avoidWarningJournals}
            aria-label={isEn ? 'Avoid CAS Early Warning Journals' : '尽量规避中科院预警期刊'}
            onClick={() =>
              onChangeInput({ avoidWarningJournals: !input.avoidWarningJournals })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] focus-visible:ring-offset-2 ${
              input.avoidWarningJournals ? 'bg-[#2F5D46]' : 'bg-[#D4CCB8]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                input.avoidWarningJournals ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </>
  );

  const jcrFilterBlock = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-[#233026]">
          {isEn ? 'JCR Quartile (Q1–Q4, Multi-select)' : 'JCR 分区（多选）'}
        </label>
        <span className="text-[11px] text-[#636E5E]">
          {jcrPartitions.length === 0
            ? isEn
              ? 'Current: Any'
              : '当前：不限'
            : isEn
              ? `${jcrPartitions.length} selected`
              : `已选 ${jcrPartitions.length} 项`}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChangeInput({ jcrPartitions: [] })}
          className={`nature-btn h-8 px-3.5 text-xs font-bold rounded-full border whitespace-nowrap cursor-pointer ${
            jcrPartitions.length === 0
              ? 'bg-[#2A523E] text-white border-[#2A523E]'
              : 'bg-white text-[#636E5E] border-[#E2D9C5] hover:border-[#CBBF9F] hover:bg-[#F6F2E8]'
          }`}
        >
          {isEn ? 'Any' : '不限'}
        </button>
        {JCR_PARTITION_OPTIONS.map((opt) => {
          const active = jcrPartitions.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => handleToggleJcrPartition(opt)}
              className={`nature-btn h-8 px-3.5 text-xs font-bold font-mono-tabular rounded-full border whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#2F5D46] text-white border-[#2F5D46]'
                  : 'bg-white text-[#233026] border-[#E2D9C5] hover:border-[#CBBF9F] hover:bg-[#F6F2E8]'
              }`}
            >
              {active ? `✓ ${opt}` : opt}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside className="nature-card rounded-3xl p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2 border-b border-[#EAE2D2] pb-3.5">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#233026]">
            {isEn ? 'Manuscript & Target Criteria' : '论文元数据与选刊约束'}
          </h2>
          <p className="text-xs text-[#636E5E] mt-0.5">
            {isEn
              ? 'Auto-saved locally; automatically incorporates submission history to avoid repeats'
              : '修改即时自动保存至本地浏览器，选刊时自动读取投稿历史避坑'}
          </p>
        </div>
        <button
          type="button"
          onClick={onPreviewDemo}
          className={`shrink-0 text-xs font-semibold inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
            isDemoActive
              ? 'bg-[#EAF2EC] text-[#234735] border border-[#C6DCCB]'
              : 'text-[#2F5D46] hover:text-[#1D3E2D] hover:bg-[#EEF5F0]'
          }`}
          title={
            isEn
              ? 'Load zero-cost static demo data (does not affect your real records)'
              : '零消耗预览示例推荐结果（不会影响您的真实论文记录）'
          }
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>{isEn ? 'Preview Demo' : '查看示例效果'}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <label
            htmlFor="ms-title"
            className="block text-xs font-bold text-[#233026] mb-1.5"
          >
            {isEn ? 'Manuscript Title' : '论文标题（中/英文）'}
          </label>
          <input
            id="ms-title"
            type="text"
            value={input.title}
            onChange={(e) => onChangeInput({ title: e.target.value })}
            placeholder={
              isEn
                ? 'Enter your manuscript title (English or Chinese)...'
                : '请输入论文标题（支持中/英文）...'
            }
            className="w-full px-3.5 py-2.5 text-sm text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] focus:border-transparent placeholder:text-[#8B9282]"
          />
        </div>

        <div>
          <label
            htmlFor="ms-abstract"
            className="block text-xs font-bold text-[#233026] mb-1.5"
          >
            {isEn ? 'Abstract' : '论文摘要（Abstract）'}
          </label>
          <textarea
            id="ms-abstract"
            rows={4}
            value={input.abstract}
            onChange={(e) => onChangeInput({ abstract: e.target.value })}
            placeholder={
              isEn
                ? 'Paste research background, core methodology, dataset/validation, and key findings...'
                : '粘贴研究背景、核心方法、数据集/实验验证与主要创新结论...'
            }
            className="w-full px-3.5 py-2.5 text-sm leading-relaxed text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] focus:border-transparent placeholder:text-[#8B9282] resize-y"
          />
        </div>

        {/* Discipline & Interdisciplinary Focus Module */}
        <section className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#233026]">
                {isEn ? 'Disciplines & Interdisciplinary Focus' : '学科与交叉方向'}
              </h3>
              <p className="text-[11px] text-[#636E5E] mt-0.5">
                {isEn
                  ? 'Auto-detected via AI or edited manually; inferred automatically if left blank'
                  : 'AI 识别后可自由增删；未填写时选刊将自动推断回填'}
              </p>
            </div>
            <button
              type="button"
              disabled={isDetectingDisciplines}
              onClick={onDetectDisciplines}
              className="nature-btn h-8 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] border border-[#CBD6C5] hover:bg-[#DCE5D7] disabled:opacity-60 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDetectingDisciplines ? (
                <SproutLoader
                  inline
                  label={isEn ? 'Detecting...' : '正在识别...'}
                />
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-[#2F5D46]" />
                  <span>{isEn ? 'Auto-Detect from Title/Abstract' : '根据题目/摘要自动识别'}</span>
                </>
              )}
            </button>
          </div>

          {detectError && (
            <div className="rounded-2xl border border-[#ECC4C0] bg-[#FBEAE8] px-3 py-2 text-xs text-[#A83834]">
              {detectError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Column 1: Primary Discipline */}
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-3 flex flex-col justify-between gap-2.5">
              <div>
                <div className="text-[11px] font-bold text-[#233026] mb-2">
                  {isEn ? 'Primary Discipline' : '主学科（Primary Discipline）'}
                </div>
                {primaryList.length === 0 ? (
                  <p className="text-[11px] text-[#8B9282] py-1">
                    {isEn ? 'Not set (1–2 recommended)' : '暂未设置（建议 1-2 个主学科）'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {primaryList.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 text-xs font-semibold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] rounded-full"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemovePrimary(tag)}
                          aria-label={isEn ? `Remove ${tag}` : `移除主学科 ${tag}`}
                          className="w-4 h-4 inline-flex items-center justify-center rounded-full text-[#15803D] hover:bg-[#BBF7D0] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-1.5 border-t border-[#ECE4D3]">
                <input
                  type="text"
                  value={primaryDraft}
                  onChange={(e) => setPrimaryDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPrimary();
                    }
                  }}
                  placeholder={isEn ? 'Add discipline & press Enter' : '输入主学科后回车'}
                  className="flex-1 min-w-0 h-8 px-3 text-xs text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                />
                <button
                  type="button"
                  onClick={handleAddPrimary}
                  className="nature-btn h-8 px-2.5 inline-flex items-center gap-0.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isEn ? 'Add' : '添加'}</span>
                </button>
              </div>
            </div>

            {/* Column 2: Interdisciplinary Focus */}
            <div className="bg-white border border-[#E5DDD0] rounded-2xl p-3 flex flex-col justify-between gap-2.5">
              <div>
                <div className="text-[11px] font-bold text-[#233026] mb-2">
                  {isEn ? 'Interdisciplinary Focus' : '交叉/细分方向（Interdisciplinary Focus）'}
                </div>
                {interList.length === 0 ? (
                  <p className="text-[11px] text-[#8B9282] py-1">
                    {isEn ? 'Not set (2–4 recommended)' : '暂未设置（建议 2-4 个交叉方向）'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {interList.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 text-xs font-semibold bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] rounded-full"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveInter(tag)}
                          aria-label={isEn ? `Remove ${tag}` : `移除交叉方向 ${tag}`}
                          className="w-4 h-4 inline-flex items-center justify-center rounded-full text-[#0369A1] hover:bg-[#BAE6FD] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-1.5 border-t border-[#ECE4D3]">
                <input
                  type="text"
                  value={interDraft}
                  onChange={(e) => setInterDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddInter();
                    }
                  }}
                  placeholder={isEn ? 'Add focus tag & press Enter' : '输入交叉方向后回车'}
                  className="flex-1 min-w-0 h-8 px-3 text-xs text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                />
                <button
                  type="button"
                  onClick={handleAddInter}
                  className="nature-btn h-8 px-2.5 inline-flex items-center gap-0.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isEn ? 'Add' : '添加'}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        <div>
          <label
            htmlFor="ms-keywords"
            className="block text-xs font-bold text-[#233026] mb-1.5"
          >
            {isEn ? 'Keywords' : '关键词（Keywords）'}
          </label>
          <input
            id="ms-keywords"
            type="text"
            value={input.keywords}
            onChange={(e) => onChangeInput({ keywords: e.target.value })}
            placeholder={
              isEn
                ? 'Comma-separated keywords, e.g., Deep Learning, Clinical Prediction...'
                : '逗号分隔关键词，如 Deep Learning, Clinical Prediction...'
            }
            className="w-full px-3.5 py-2.5 text-sm text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] focus:border-transparent placeholder:text-[#8B9282]"
          />
        </div>

        {/* Target Index Database Multi-Select & Strict ESCI Exclusion Switch */}
        <section className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#233026]">
              {isEn ? 'Target Indexing Databases (Multi-select)' : '目标索引库（多选）'}
            </label>
            <span className="text-[11px] text-[#636E5E]">
              {targetIndexes.length > 0
                ? isEn
                  ? `${targetIndexes.length} selected`
                  : `已选 ${targetIndexes.length} 项`
                : isEn
                  ? 'Any if unselected'
                  : '未勾选则默认不限'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {INDEX_DATABASE_OPTIONS.map((idxOpt) => {
              const isSelected = targetIndexes.includes(idxOpt);
              const isDisabledByEsciRule = idxOpt === 'ESCI' && input.excludePureEsci;
              const label = getIndexOptionLabel(idxOpt, lang);
              return (
                <button
                  key={idxOpt}
                  type="button"
                  disabled={isDisabledByEsciRule}
                  onClick={() => handleToggleIndex(idxOpt)}
                  className={`nature-btn h-8 px-3.5 text-xs font-semibold rounded-full border whitespace-nowrap ${
                    isDisabledByEsciRule
                      ? 'bg-[#EFEAE0] text-[#9CA193] border-[#E2D9C5] line-through cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#2F5D46] text-white border-[#2F5D46] cursor-pointer'
                        : 'bg-white text-[#233026] border-[#E2D9C5] hover:border-[#CBBF9F] hover:bg-[#F6F2E8] cursor-pointer'
                  }`}
                >
                  {isSelected && !isDisabledByEsciRule ? `✓ ${label}` : label}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#EAE2D2] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#233026]">
                {isEn ? 'Strictly Exclude ESCI-Only Journals' : '严格排除纯 ESCI 期刊'}
              </div>
              <div className="text-[11px] text-[#636E5E] mt-0.5">
                {isEn
                  ? 'Hide journals indexed exclusively in ESCI (not SCIE/SSCI)'
                  : '开启后推荐结果与对比表中不出现纯 ESCI 收录期刊'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={input.excludePureEsci}
              aria-label={isEn ? 'Strictly Exclude ESCI-Only Journals' : '严格排除纯 ESCI 期刊'}
              onClick={() => {
                const nextExclude = !input.excludePureEsci;
                onChangeInput({
                  excludePureEsci: nextExclude,
                  targetIndexes: nextExclude
                    ? targetIndexes.filter((t) => t !== 'ESCI')
                    : targetIndexes,
                });
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] focus-visible:ring-offset-2 ${
                input.excludePureEsci ? 'bg-[#2F5D46]' : 'bg-[#D4CCB8]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  input.excludePureEsci ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Regional Metrics Smart Linkage */}
        <section className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 space-y-3.5">
          {isEn ? (
            <>
              {jcrFilterBlock}

              <div className="pt-3 border-t border-[#EAE2D2] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#233026]">
                    Show CAS Partition
                  </div>
                  <div className="text-[11px] text-[#636E5E] mt-0.5">
                    Optional Chinese Academy of Sciences (CAS) Tiers 1–4, Top & Warning filters
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showCasMetrics}
                  aria-label="Show CAS Partition"
                  onClick={onToggleShowCasInEn}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] focus-visible:ring-offset-2 ${
                    showCasMetrics ? 'bg-[#2F5D46]' : 'bg-[#D4CCB8]'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      showCasMetrics ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {showCasMetrics && (
                <div className="pt-3 border-t border-[#EAE2D2] space-y-3.5">
                  {casFilterBlock}
                </div>
              )}
            </>
          ) : (
            <>
              {casFilterBlock}
              <div className="pt-3 border-t border-[#EAE2D2]">{jcrFilterBlock}</div>
            </>
          )}
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="ms-oa"
              className="block text-xs font-bold text-[#233026] mb-1.5"
            >
              {isEn ? 'Access Model' : 'OA 出版偏好'}
            </label>
            <select
              id="ms-oa"
              value={input.oaPreference}
              onChange={(e) => onChangeInput({ oaPreference: e.target.value })}
              className="w-full h-10 px-3 text-xs font-medium text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
            >
              {OA_PREF_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isEn ? opt.en : opt.zh}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="ms-speed"
              className="block text-xs font-bold text-[#233026] mb-1.5"
            >
              {isEn ? 'Review Speed Priority' : '审稿节奏偏好'}
            </label>
            <select
              id="ms-speed"
              value={input.speedPriority}
              onChange={(e) => onChangeInput({ speedPriority: e.target.value })}
              className="w-full h-10 px-3 text-xs font-medium text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
            >
              {SPEED_PREF_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isEn ? opt.en : opt.zh}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Recommendation Count Selector (6 / 9 / 12, default 9) */}
        <div className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#233026]">
              {isEn ? 'Target Journal Count' : '单次推荐期刊数量'}
            </div>
            <div className="text-[11px] text-[#636E5E] mt-0.5">
              {isEn
                ? 'Balanced across Reach · Best Fit · Safe tiers'
                : '按 冲刺顶刊 / 精准匹配 / 稳妥保底 三梯队均衡分配'}
            </div>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFE6] rounded-full border border-[#CBD6C5]">
            {([6, 9, 12] as const).map((cnt) => {
              const selected = (input.recommendCount ?? 9) === cnt;
              return (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChangeInput({ recommendCount: cnt })}
                  aria-pressed={selected}
                  className={`nature-btn h-7 px-3 text-xs font-bold rounded-full whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-[#2F5D46] text-white shadow-xs'
                      : 'text-[#2A523E] hover:bg-white/70'
                  }`}
                >
                  {isEn ? `${cnt}` : `${cnt} 本`}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="ms-references"
              className="block text-xs font-bold text-[#233026]"
            >
              {isEn
                ? 'Key References (for Reverse Citation Analysis)'
                : '核心参考文献列表（用于反推高频目标期刊）'}
            </label>
            <span className="text-xs font-mono-tabular text-[#636E5E]">
              {isEn ? `${refLinesCount} refs` : `已输入 ${refLinesCount} 条`}
            </span>
          </div>
          <textarea
            id="ms-references"
            rows={4}
            value={input.references}
            onChange={(e) => onChangeInput({ references: e.target.value })}
            placeholder={
              isEn
                ? 'Paste one reference per line to identify frequently cited target journals and cross-link with your submission history...'
                : '每行粘贴一条参考文献，系统将自动统计高频被引期刊并与当前投稿记录联动标注...'
            }
            className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] focus:bg-white placeholder:text-[#8B9282] resize-y"
          />
        </div>

        {/* Per-Project Excluded Journals Manager (Auto-sync submitted + Manual tags) */}
        <section className="rounded-2xl border border-[#CBD6C5] bg-[#EAEFE6]/50 px-4 py-3.5 text-xs text-[#233026] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <label className="inline-flex items-start gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoExcludeSubmitted}
                onChange={handleToggleAutoExclude}
                className="mt-0.5 h-4 w-4 rounded border-[#B4C6B0] text-[#2F5D46] focus:ring-[#2F5D46] accent-[#2F5D46] cursor-pointer shrink-0"
              />
              <span className="leading-snug">
                <span className="font-bold text-[#2A523E] block">
                  {isEn
                    ? 'Auto-exclude submitted / rejected journals for this paper'
                    : '自动排除本论文已投稿 / 被拒的期刊'}
                </span>
                <span className="text-[11px] text-[#636E5E] font-normal">
                  {submissions.length > 0
                    ? isEn
                      ? `Linked with ${submissions.length} submission record(s) in this project`
                      : `已自动读取当前论文的 ${submissions.length} 条投稿追踪记录`
                    : isEn
                      ? 'Automatically syncs with this manuscript’s submission tracker'
                      : '将自动读取本论文投稿追踪中的期刊，不同论文互不干扰'}
                </span>
              </span>
            </label>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold font-mono-tabular rounded-full bg-white text-[#2A523E] border border-[#CBD6C5] whitespace-nowrap shrink-0">
              <ShieldCheck className="w-3 h-3 text-[#2F5D46]" />
              <span>
                {isEn
                  ? `${effectiveExcludedEntries.length} excluded`
                  : `已排除 ${effectiveExcludedEntries.length} 本`}
              </span>
            </span>
          </div>

          {/* Active Excluded Journal Tags */}
          {effectiveExcludedEntries.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {effectiveExcludedEntries.map((entry) => (
                <span
                  key={entry.normalizedKey}
                  className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 text-[11px] font-semibold rounded-full border ${
                    entry.source === 'submitted'
                      ? 'bg-white text-[#2A523E] border-[#CBD6C5]'
                      : 'bg-[#FBEAE8]/85 text-[#A83834] border-[#ECC4C0]'
                  }`}
                  title={
                    entry.source === 'submitted'
                      ? isEn
                        ? 'Auto-excluded from submission history (click × to allow again)'
                        : '来自投稿追踪记录（点击 × 可取消排除）'
                      : isEn
                        ? 'Manually excluded (click × to remove)'
                        : '手动标记不再推荐（点击 × 可取消排除）'
                  }
                >
                  <span aria-hidden="true">
                    {entry.source === 'submitted' ? entry.statusEmoji ?? '🌱' : '🚫'}
                  </span>
                  <span className="max-w-[190px] truncate">{entry.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveExcludedEntry(entry)}
                    aria-label={
                      isEn ? `Remove ${entry.name} from exclusion list` : `取消排除 ${entry.name}`
                    }
                    className={`w-4 h-4 inline-flex items-center justify-center rounded-full cursor-pointer transition-colors ${
                      entry.source === 'submitted'
                        ? 'text-[#636E5E] hover:bg-[#EAEFE6] hover:text-[#233026]'
                        : 'text-[#A83834] hover:bg-[#F3D1CD]'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[#636E5E] leading-relaxed">
              {isEn
                ? 'No excluded journals yet. Add one below or click "Already Submitted / Exclude" on any recommendation card.'
                : '暂无已排除期刊。可在下方手动添加，或在右侧推荐卡片上点击「🚫 已投过 / 不再推荐」。'}
            </p>
          )}

          {/* Manual Exclude Input */}
          <div className="flex items-center gap-1.5 pt-2 border-t border-[#D7E3D4]">
            <input
              type="text"
              value={excludeDraft}
              onChange={(e) => setExcludeDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddManualExcluded();
                }
              }}
              placeholder={
                isEn
                  ? 'Add journal to exclude (e.g., Nature Communications)...'
                  : '输入不想再推荐的期刊名后回车，如 Nature Communications...'
              }
              className="flex-1 min-w-0 h-8 px-3 text-xs text-[#233026] bg-white border border-[#D4DFCF] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
            />
            <button
              type="button"
              onClick={handleAddManualExcluded}
              className="nature-btn h-8 px-3 inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] bg-white hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>{isEn ? 'Exclude' : '添加排除'}</span>
            </button>
          </div>

          {uniqueRejectionTags.length > 0 && (
            <p className="text-[11px] text-[#636E5E] leading-relaxed pt-1 border-t border-[#D7E3D4]">
              {isEn ? 'Past rejection risks to mitigate: ' : '历史拒稿避坑重点：'}
              <span className="font-bold text-[#A83834]">
                {uniqueRejectionTags
                  .map((t) => getRejectionTagLabel(t, lang))
                  .join(' · ')}
              </span>
              {isEn
                ? ' (addressed in new rationales).'
                : '（新推荐理由将逐一回应如何规避）。'}
            </p>
          )}
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-[#ECC4C0] bg-[#FBEAE8] px-4 py-3 text-xs text-[#A83834] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[#A83834] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="submit"
            disabled={isLoading}
            className="nature-btn nature-primary-shadow w-full h-11 px-5 rounded-full bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#7C9C89] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2F5D46]"
          >
            {isLoading ? (
              <SproutLoader
                inline
                label={
                  isEn
                    ? 'Matching journals, special issues & citation patterns...'
                    : '正在结合索引库、学科标签与投稿历史智能选刊...'
                }
              />
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>
                  {isEn ? 'Find Target Journals & Special Issues' : '开始智能选刊与特刊检索'}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onCopyRecommendPrompt}
            className="nature-btn w-full h-10 px-4 rounded-full bg-[#F7FAF7] hover:bg-[#EAF2EC] text-[#2A523E] border border-[#2F5D46]/45 hover:border-[#2F5D46] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            title={
              isEn
                ? 'Copy tailored Markdown prompt for DeepSeek / Kimi / ChatGPT / Gemini Web (no API key required)'
                : '免 Key 一键复制专属提示词，直接粘贴到 DeepSeek / Kimi / ChatGPT / Gemini 网页版使用'
            }
          >
            <Copy className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
            <span>
              {isEn ? '📋 Copy Prompt (No Key)' : '📋 免 Key 复制提示词'}
            </span>
          </button>
        </div>
      </form>
    </aside>
  );
};

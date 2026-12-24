import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Plus,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react';
import {
  getLocalizedStatusText,
  getRejectionTagLabel,
} from '../i18n/translations';
import {
  AppLanguage,
  JournalCredential,
  StatusEvent,
  SubmissionRecord,
  SubmissionStatus,
} from '../types';
import {
  computeProjectStats,
  computeRecordSegments,
  createId,
  getLatestEvent,
  getStatusMeta,
  getTodayISO,
  sortSubmissionsByRound,
  SUBMISSION_STATUS_OPTIONS,
  TimelineSegment,
} from '../utils/submissionUtils';
import {
  findMatchingCredential,
  getPlatformLabel,
  sanitizeExternalUrl,
} from '../utils/vaultCrypto';
import { NatureEmptyIllustration } from './CuteNatureUI';

interface TrackingDashboardProps {
  lang: AppLanguage;
  submissions: SubmissionRecord[];
  vaultEntries: JournalCredential[];
  vaultLocked: boolean;
  onAddNew: () => void;
  onEditRecord: (record: SubmissionRecord) => void;
  onDeleteRecord: (recordId: string) => void;
  onAppendEvent: (recordId: string, event: StatusEvent) => void;
  onOpenReminderLetter: (record: SubmissionRecord, daysStalled: number) => void;
  onOpenVaultPrefill: (journalName: string) => void;
  onOpenVaultEdit: (entryId: string) => void;
  onUnlockVault: (passphrase: string) => Promise<boolean>;
  onOpenChecklist: (journalName?: string) => void;
}

interface HoveredSegmentState {
  recordId: string;
  segment: TimelineSegment;
  journalName: string;
  recordNotes: string;
}

export const TrackingDashboard: React.FC<TrackingDashboardProps> = ({
  lang,
  submissions,
  vaultEntries,
  vaultLocked,
  onAddNew,
  onEditRecord,
  onDeleteRecord,
  onAppendEvent,
  onOpenReminderLetter,
  onOpenVaultPrefill,
  onOpenVaultEdit,
  onUnlockVault,
  onOpenChecklist,
}) => {
  const [scaleMode, setScaleMode] = useState<'proportional' | 'normalized'>('proportional');
  const [hoveredSeg, setHoveredSeg] = useState<HoveredSegmentState | null>(null);
  const [quickAppendRecordId, setQuickAppendRecordId] = useState<string | null>(null);
  const [quickStatus, setQuickStatus] = useState<SubmissionStatus>('Under Review');
  const [quickDate, setQuickDate] = useState<string>(getTodayISO());
  const [quickNote, setQuickNote] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Quick Portal Login popover state
  const [loginPopoverId, setLoginPopoverId] = useState<string | null>(null);
  const [popoverRevealPass, setPopoverRevealPass] = useState(false);
  const [popoverCopied, setPopoverCopied] = useState<'user' | 'pass' | null>(null);
  const [popoverPassphrase, setPopoverPassphrase] = useState('');
  const [popoverUnlockError, setPopoverUnlockError] = useState<string | null>(null);
  const [popoverUnlocking, setPopoverUnlocking] = useState(false);

  const isEn = lang === 'en';

  const activePopoverCred = useMemo(
    () => (loginPopoverId ? vaultEntries.find((e) => e.id === loginPopoverId) ?? null : null),
    [loginPopoverId, vaultEntries]
  );

  useEffect(() => {
    if (!loginPopoverId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLoginPopoverId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loginPopoverId]);

  const openLoginPopover = (credId: string) => {
    setLoginPopoverId(credId);
    setPopoverRevealPass(false);
    setPopoverCopied(null);
    setPopoverPassphrase('');
    setPopoverUnlockError(null);
  };

  const handlePopoverCopy = async (text: string, kind: 'user' | 'pass') => {
    try {
      await navigator.clipboard.writeText(text);
      setPopoverCopied(kind);
      setTimeout(() => setPopoverCopied(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handlePopoverUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!popoverPassphrase) return;
    setPopoverUnlocking(true);
    setPopoverUnlockError(null);
    try {
      const ok = await onUnlockVault(popoverPassphrase);
      if (ok) {
        setPopoverPassphrase('');
      } else {
        setPopoverUnlockError(
          isEn ? 'Incorrect passphrase. Please try again.' : '保险箱主密码错误，请重试。'
        );
      }
    } finally {
      setPopoverUnlocking(false);
    }
  };

  const sortedRounds = useMemo(() => sortSubmissionsByRound(submissions), [submissions]);
  const stats = useMemo(() => computeProjectStats(submissions), [submissions]);

  const roundTimelines = useMemo(() => {
    return sortedRounds.map((rec) => ({
      record: rec,
      computed: computeRecordSegments(rec),
    }));
  }, [sortedRounds]);

  const maxRoundDays = useMemo(() => {
    return Math.max(1, ...roundTimelines.map((r) => r.computed.totalDays));
  }, [roundTimelines]);

  const openQuickAppend = (rec: SubmissionRecord) => {
    const latest = getLatestEvent(rec);
    const suggestedMap: Partial<Record<SubmissionStatus, SubmissionStatus>> = {
      Submitted: 'With Editor',
      'With Editor': 'Under Review',
      'Under Review': 'Major Revision',
      'Major Revision': 'Minor Revision',
      'Minor Revision': 'Accepted',
    };
    setQuickAppendRecordId(rec.id);
    setQuickStatus((latest && suggestedMap[latest.status]) || 'With Editor');
    setQuickDate(getTodayISO());
    setQuickNote('');
  };

  const handleSaveQuickAppend = (e: React.FormEvent, recordId: string) => {
    e.preventDefault();
    if (!quickDate.trim()) return;
    onAppendEvent(recordId, {
      id: createId('ev'),
      status: quickStatus,
      date: quickDate,
      note: quickNote.trim() || undefined,
    });
    setQuickAppendRecordId(null);
    setQuickNote('');
  };

  if (sortedRounds.length === 0) {
    return (
      <div className="nature-card rounded-3xl p-10 text-center flex flex-col items-center justify-center min-h-[380px]">
        <NatureEmptyIllustration variant="tracking" />
        <h3 className="text-base font-bold text-[#233026]">
          {isEn ? 'Plant Your First Submission Milestone' : '种下这篇论文的第一颗投稿小芽吧'}
        </h3>
        <p className="text-sm text-[#636E5E] mt-2 max-w-md leading-relaxed">
          {isEn
            ? 'Click "Mark as Submitted" on any journal or special issue card, or add a record manually / via screenshot & PDF parsing to visualize your multi-round submission journey.'
            : '您可以在“期刊推荐”或“特刊检索”卡片底部点击「标记为已投稿」，或点击下方按钮通过文件、截图或手动方式录入投稿记录，静待花开。'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onAddNew}
            className="h-11 px-6 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-sm font-bold inline-flex items-center gap-1.5 nature-btn nature-primary-shadow cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Add / Update First Submission' : '新增 / 更新第一条投稿记录'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenChecklist()}
            className="h-11 px-5 rounded-full bg-[#F4F8F2] hover:bg-[#E7F0E5] text-[#2A523E] border border-[#C6D8C8] text-sm font-bold inline-flex items-center gap-1.5 nature-btn cursor-pointer"
          >
            <span aria-hidden="true">📋</span>
            <span>{isEn ? 'Format Checklist' : '投稿格式核对'}</span>
          </button>
        </div>
      </div>
    );
  }

  const latestStatusMeta = stats.latestEvent ? getStatusMeta(stats.latestEvent.status) : null;

  return (
    <div className="space-y-5">
      {/* AREA 1: Top Summary KPI Strip + Stalled > 30 Days Alert */}
      <section className="nature-card rounded-3xl overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#EAE2D2]">
          <div className="p-4 sm:p-5">
            <div className="text-xs font-semibold text-[#636E5E]">
              {isEn ? 'Journals Submitted' : '已投期刊数'}
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold font-mono-tabular text-[#233026]">
                {stats.totalSubmittedCount}
              </span>
              <span className="text-xs text-[#636E5E]">
                {isEn ? 'rounds tracked' : '本（按投递轮次追踪）'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-semibold text-[#636E5E]">
              {isEn ? 'Total Elapsed Days' : '累计投稿总天数'}
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold font-mono-tabular text-[#233026]">
                {stats.cumulativeDays}
              </span>
              <span className="text-xs text-[#636E5E]">
                {isEn ? 'days since Round 1' : '天（自首轮投稿起算）'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#636E5E]">
                {isEn ? 'Latest Status' : '当前最新状态'}
              </span>
              {stats.latestRound && stats.daysInLatestStatus > 0 && (
                <span className="text-xs font-mono-tabular text-[#636E5E]">
                  {isEn
                    ? `${stats.daysInLatestStatus}d in stage`
                    : `当前阶段 ${stats.daysInLatestStatus} 天`}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {latestStatusMeta && (
                <span
                  className={`inline-flex items-center gap-1 px-3 py-0.5 text-xs font-bold rounded-full border ${latestStatusMeta.badgeClass}`}
                >
                  <span aria-hidden="true">{latestStatusMeta.emoji}</span>
                  <span>
                    {getLocalizedStatusText(
                      latestStatusMeta.value,
                      latestStatusMeta.labelCn,
                      latestStatusMeta.shortLabel,
                      lang,
                      'full'
                    )}
                  </span>
                </span>
              )}
            </div>
            {stats.latestRound && (
              <div className="mt-1.5 text-xs font-medium text-[#3B4A3E] truncate">
                {stats.latestRound.journalName}
              </div>
            )}
          </div>
        </div>

        {/* Highlight Banner when latest active status stalled > 30 days */}
        {stats.isStalledOver30Days && stats.latestRound && latestStatusMeta && (
          <div className="px-4 sm:px-5 py-3.5 bg-[#FBEAE8]/75 border-t border-[#ECC4C0] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-[#752522]">
              <AlertTriangle className="w-4 h-4 text-[#A83834] shrink-0 mt-0.5 sm:mt-0" />
              {isEn ? (
                <span>
                  Stall Alert: <strong>{stats.latestRound.journalName}</strong> has stayed in{' '}
                  <strong>
                    {latestStatusMeta.emoji} {latestStatusMeta.value}
                  </strong>{' '}
                  for{' '}
                  <strong className="font-mono-tabular text-[#A83834]">
                    {stats.daysInLatestStatus} days
                  </strong>{' '}
                  (&gt;30 days). Consider sending a polite status inquiry.
                </span>
              ) : (
                <span>
                  停滞预警：<strong>{stats.latestRound.journalName}</strong> 处于「
                  <strong>
                    {latestStatusMeta.emoji} {latestStatusMeta.labelCn}
                  </strong>
                  」状态已停滞{' '}
                  <strong className="font-mono-tabular text-[#A83834]">
                    {stats.daysInLatestStatus} 天
                  </strong>
                  （超过 30 天常规阈值），建议向编辑部发送礼貌状态问询。
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                onOpenReminderLetter(stats.latestRound!, stats.daysInLatestStatus)
              }
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#A83834] hover:bg-[#882B28] rounded-full transition-all whitespace-nowrap shrink-0 nature-btn"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{isEn ? 'Draft Status Inquiry' : '生成礼貌催稿信'}</span>
            </button>
          </div>
        )}
      </section>

      {/* AREA 2: Horizontal Submission Flow Path (Round 1 -> Round 2 -> ...) */}
      <section className="nature-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#233026] flex items-center gap-1.5">
              <span aria-hidden="true">🌿</span>
              <span>
                {isEn
                  ? 'Submission Transfer Path (Multi-Round Flow)'
                  : '投稿流转路径图（多轮转投轨迹）'}
              </span>
            </h3>
            <p className="text-xs text-[#636E5E] mt-0.5">
              {isEn
                ? 'Chronological round cards showing final outcome badges and total turnaround days'
                : '按首投时间顺序呈现每轮投稿最终状态与该轮总耗时'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChecklist(stats.latestRound?.journalName)}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#F4F8F2] hover:bg-[#E7F0E5] border border-[#C6D8C8] rounded-full transition-all whitespace-nowrap shrink-0 nature-btn cursor-pointer"
            >
              <span aria-hidden="true">📋</span>
              <span>{isEn ? 'Format Checklist' : '投稿格式核对'}</span>
            </button>
            {!stats.isStalledOver30Days &&
              stats.latestRound &&
              stats.daysInLatestStatus > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenReminderLetter(stats.latestRound!, stats.daysInLatestStatus)
                  }
                  className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap nature-btn"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Draft Inquiry Email' : '起草催稿信'}</span>
                </button>
              )}
            <button
              type="button"
              onClick={onAddNew}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full transition-all whitespace-nowrap nature-btn nature-primary-shadow"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isEn ? 'Add / Update Record' : '新增 / 更新投稿记录'}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <div className="flex items-stretch gap-3 min-w-max">
            {roundTimelines.map(({ record, computed }, idx) => {
              const latestEv = getLatestEvent(record);
              const meta = latestEv ? getStatusMeta(latestEv.status) : getStatusMeta('Submitted');
              const isConfirmDelete = confirmDeleteId === record.id;
              const matchedCredential = findMatchingCredential(record.journalName, vaultEntries);

              return (
                <React.Fragment key={record.id}>
                  <div className="w-[272px] shrink-0 rounded-3xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 flex flex-col justify-between gap-3 transition-all hover:border-[#C7BA99] hover:-translate-y-0.5">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-mono-tabular text-[#636E5E]">
                          {isEn ? `Round ${idx + 1}` : `第 ${idx + 1} 轮`}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold rounded-full border ${meta.badgeClass}`}
                        >
                          <span aria-hidden="true">{meta.emoji}</span>
                          <span>
                            {getLocalizedStatusText(meta.value, meta.labelCn, meta.shortLabel, lang)}
                          </span>
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-extrabold text-[#233026] leading-snug">
                          {record.journalName}
                        </h4>
                        {record.isSpecialIssue && (
                          <div className="text-xs font-medium text-[#94631A] mt-1 line-clamp-2">
                            {isEn ? 'SI: ' : '特刊：'}
                            {record.specialIssueName || 'Special Issue'}
                          </div>
                        )}
                      </div>

                      <div className="text-xs text-[#636E5E] font-mono-tabular flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          {isEn
                            ? computed.isOngoing
                              ? 'Elapsed '
                              : 'Total '
                            : computed.isOngoing
                              ? '已历时 '
                              : '总耗时 '}
                          <strong className="text-[#233026]">
                            {isEn ? `${computed.totalDays}d` : `${computed.totalDays} 天`}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-[#CBD6C5]">
                          ·
                        </span>
                        <span>{computed.startDate}</span>
                      </div>

                      {record.manuscriptId && (
                        <div className="text-xs font-mono text-[#636E5E]">
                          ID: {record.manuscriptId}
                        </div>
                      )}

                      {record.rejectionTags.length > 0 && (
                        <div className="text-xs text-[#A83834] leading-relaxed pt-1.5 border-t border-[#EAE2D2]">
                          {isEn ? 'Tags: ' : '复盘：'}
                          {record.rejectionTags
                            .map((t) => getRejectionTagLabel(t, lang))
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {/* Journal Vault Quick Login / Save Credential Linkage */}
                      <div>
                        {matchedCredential ? (
                          <button
                            type="button"
                            onClick={() => openLoginPopover(matchedCredential.id)}
                            className="w-full h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full transition-all whitespace-nowrap nature-btn"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
                            <span>{isEn ? 'Portal Login' : '查稿登录'}</span>
                            {vaultLocked && (
                              <Lock className="w-3 h-3 text-[#94631A] shrink-0" />
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenVaultPrefill(record.journalName)}
                            className="w-full h-8 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#636E5E] hover:text-[#2A523E] bg-white hover:bg-[#EAEFE6]/50 border border-dashed border-[#CBBF9F] hover:border-[#2F5D46] rounded-full transition-all whitespace-nowrap nature-btn"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" />
                            <span>{isEn ? 'Save Login' : '存账密'}</span>
                          </button>
                        )}
                      </div>

                      <div className="pt-2 border-t border-[#EAE2D2] flex items-center justify-between gap-2">
                        {isConfirmDelete ? (
                          <div className="flex items-center justify-between w-full gap-1.5">
                            <span className="text-xs text-[#A83834] font-semibold">
                              {isEn ? 'Delete?' : '确认删除？'}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteRecord(record.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-7 px-2.5 text-xs font-bold text-white bg-[#A83834] hover:bg-[#882B28] rounded-full nature-btn"
                              >
                                {isEn ? 'Delete' : '删除'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 px-2 text-xs font-medium text-[#636E5E] hover:text-[#233026]"
                              >
                                {isEn ? 'Cancel' : '取消'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditRecord(record)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#636E5E] hover:text-[#2A523E] transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Edit Details' : '编辑详情'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(record.id)}
                              className="inline-flex items-center gap-1 text-xs text-[#8B9282] hover:text-[#A83834] transition-colors"
                              aria-label={
                                isEn
                                  ? `Delete ${record.journalName} submission`
                                  : `删除 ${record.journalName} 投稿记录`
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {idx < roundTimelines.length - 1 && (
                    <div
                      className="flex items-center justify-center text-[#B8A885] shrink-0 px-0.5"
                      aria-hidden="true"
                    >
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </section>

      {/* AREA 3: Gantt-Style Segmented Stage Duration Timeline */}
      <section className="nature-card rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-[#233026] flex items-center gap-1.5">
              <span aria-hidden="true">🌱</span>
              <span>
                {isEn
                  ? 'Stage Duration Timeline (Gantt Progress Bars)'
                  : '阶段耗时时间轴（甘特图分段进度条）'}
              </span>
            </h3>
            <p className="text-xs text-[#636E5E] mt-0.5">
              {isEn
                ? 'Hover any segment to inspect exact dates, duration, and notes; click a bar to append a new status node'
                : '悬停色块查看精确起止日期、阶段耗时与备注；点击进度条可直接追加新状态节点'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFE6] rounded-full border border-[#CBD6C5]">
            <button
              type="button"
              onClick={() => setScaleMode('proportional')}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap nature-btn ${
                scaleMode === 'proportional'
                  ? 'bg-white text-[#233026] shadow-xs'
                  : 'text-[#2A523E] hover:text-[#1E3D2E]'
              }`}
            >
              {isEn ? 'Proportional Days' : '按天数等比对齐'}
            </button>
            <button
              type="button"
              onClick={() => setScaleMode('normalized')}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap nature-btn ${
                scaleMode === 'normalized'
                  ? 'bg-white text-[#233026] shadow-xs'
                  : 'text-[#2A523E] hover:text-[#1E3D2E]'
              }`}
            >
              {isEn ? 'Normalized 100%' : '单轮满宽占比'}
            </button>
          </div>
        </div>

        {/* Stage Color Legend with Botanical Emojis */}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pb-4 mb-4 border-b border-[#EAE2D2] text-xs text-[#4C5B4E]">
          {SUBMISSION_STATUS_OPTIONS.map((opt) => (
            <div key={opt.value} className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: opt.barColor }}
                aria-hidden="true"
              />
              <span aria-hidden="true">{opt.emoji}</span>
              <span>{isEn ? opt.value : opt.labelCn}</span>
            </div>
          ))}
        </div>

        {/* Hover Inspector Strip */}
        <div className="mb-4 min-h-[46px] rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          {hoveredSeg ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#233026]">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 inline-block"
                  style={{ backgroundColor: hoveredSeg.segment.color }}
                />
                <span className="font-bold">{hoveredSeg.journalName}</span>
                <span aria-hidden="true" className="text-[#CBD6C5]">
                  ·
                </span>
                <span className="font-bold text-[#2A523E]">
                  {hoveredSeg.segment.emoji}{' '}
                  {isEn
                    ? hoveredSeg.segment.status
                    : `${hoveredSeg.segment.labelCn} (${hoveredSeg.segment.status})`}
                </span>
                <span aria-hidden="true" className="text-[#CBD6C5]">
                  ·
                </span>
                <span className="font-mono-tabular text-[#3B4A3E]">
                  {hoveredSeg.segment.isTerminalMarker
                    ? isEn
                      ? `Decision ${hoveredSeg.segment.startDate}`
                      : `决定日期 ${hoveredSeg.segment.startDate}`
                    : `${hoveredSeg.segment.startDate} → ${hoveredSeg.segment.endDate}`}
                </span>
                <span aria-hidden="true" className="text-[#CBD6C5]">
                  ·
                </span>
                <span className="font-mono-tabular font-bold text-[#233026]">
                  {hoveredSeg.segment.isTerminalMarker
                    ? isEn
                      ? 'Final Decision'
                      : '终态节点'
                    : hoveredSeg.segment.isOngoing
                      ? isEn
                        ? `${hoveredSeg.segment.days}d (Ongoing)`
                        : `已持续 ${hoveredSeg.segment.days} 天（进行中）`
                      : isEn
                        ? `${hoveredSeg.segment.days} days`
                        : `耗时 ${hoveredSeg.segment.days} 天`}
                </span>
              </div>
              {(hoveredSeg.segment.note || hoveredSeg.recordNotes) && (
                <div className="text-[#636E5E] w-full sm:w-auto truncate max-w-full">
                  {isEn ? 'Note: ' : '备注：'}
                  {hoveredSeg.segment.note || hoveredSeg.recordNotes}
                </div>
              )}
            </>
          ) : (
            <span className="text-[#636E5E]">
              {isEn
                ? 'Hover any colored stage bar below to inspect dates, duration, and notes; click a timeline to append a new status.'
                : '将鼠标悬停在下方任意阶段色块上，可查看该阶段精确起止日期、耗时天数与审稿备注；点击进度条可直接追加新状态。'}
            </span>
          )}
        </div>

        {/* Gantt Rows */}
        <div className="space-y-5">
          {roundTimelines.map(({ record, computed }, idx) => {
            const durationSegments = computed.segments.filter((s) => !s.isTerminalMarker);
            const terminalSegment = computed.segments.find((s) => s.isTerminalMarker);
            const trackTotal = Math.max(1, computed.totalDays);
            const outerWidthPct =
              scaleMode === 'proportional'
                ? Math.max(16, Math.round((computed.totalDays / maxRoundDays) * 100))
                : 100;

            const isQuickAppendOpen = quickAppendRecordId === record.id;

            return (
              <div
                key={record.id}
                className="border-b border-[#EAE2D2] last:border-b-0 pb-4 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-xs font-bold font-mono-tabular text-[#636E5E]">
                      {isEn ? `Round ${idx + 1}` : `第 ${idx + 1} 轮`}
                    </span>
                    <span className="text-sm font-bold text-[#233026] truncate">
                      {record.journalName}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#636E5E]">
                      {computed.startDate} ~{' '}
                      {computed.isOngoing ? (isEn ? 'Present' : '至今') : computed.endDate}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono-tabular font-bold text-[#233026]">
                      {isEn ? `${computed.totalDays} days` : `共 ${computed.totalDays} 天`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        isQuickAppendOpen
                          ? setQuickAppendRecordId(null)
                          : openQuickAppend(record)
                      }
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] hover:text-[#1E3D2E] bg-[#EAEFE6] hover:bg-[#DCE5D7] px-2.5 py-1 rounded-full whitespace-nowrap nature-btn"
                    >
                      <PlusCircle className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Append Status' : '追加状态节点'}</span>
                    </button>
                  </div>
                </div>

                {/* Gantt Track Container */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openQuickAppend(record)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openQuickAppend(record);
                    }
                  }}
                  title={
                    isEn
                      ? 'Click timeline to append a new status node'
                      : '点击此时间轴直接追加新状态节点'
                  }
                  className="w-full bg-[#EFEAE0] rounded-full p-1.5 cursor-pointer hover:bg-[#E2F2E2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46]"
                >
                  <div
                    className="flex items-center h-8 gap-1 transition-all"
                    style={{ width: `${outerWidthPct}%` }}
                  >
                    {durationSegments.length === 0 && terminalSegment ? (
                      <div
                        onMouseEnter={() =>
                          setHoveredSeg({
                            recordId: record.id,
                            segment: terminalSegment,
                            journalName: record.journalName,
                            recordNotes: record.notes,
                          })
                        }
                        onMouseLeave={() => setHoveredSeg(null)}
                        className="h-full w-full rounded-full flex items-center justify-center px-3 text-xs font-bold text-white truncate"
                        style={{ backgroundColor: terminalSegment.color }}
                      >
                        {terminalSegment.emoji}{' '}
                        {isEn ? terminalSegment.status : terminalSegment.labelCn}
                      </div>
                    ) : (
                      <>
                        {durationSegments.map((seg) => {
                          const rawPct = (Math.max(seg.days, 0.5) / trackTotal) * 100;
                          const isHovered =
                            hoveredSeg?.recordId === record.id &&
                            hoveredSeg.segment.eventId === seg.eventId;
                          const segLabel = isEn ? seg.status : seg.labelCn;

                          return (
                            <div
                              key={seg.eventId}
                              onMouseEnter={() =>
                                setHoveredSeg({
                                  recordId: record.id,
                                  segment: seg,
                                  journalName: record.journalName,
                                  recordNotes: record.notes,
                                })
                              }
                              onMouseLeave={() => setHoveredSeg(null)}
                              style={{
                                width: `${rawPct}%`,
                                minWidth: '30px',
                                backgroundColor: seg.color,
                              }}
                              className={`relative h-full rounded-full flex items-center justify-center px-2 text-[11px] font-bold text-white overflow-hidden transition-all ${
                                isHovered
                                  ? 'ring-2 ring-[#233026] ring-offset-1 z-10'
                                  : 'hover:opacity-90'
                              }`}
                            >
                              <span className="truncate font-mono-tabular">
                                {seg.days >= 5
                                  ? `${seg.emoji} ${segLabel} ${seg.days}d`
                                  : `${seg.days}d`}
                              </span>
                            </div>
                          );
                        })}

                        {terminalSegment && (
                          <div
                            onMouseEnter={() =>
                              setHoveredSeg({
                                recordId: record.id,
                                segment: terminalSegment,
                                journalName: record.journalName,
                                recordNotes: record.notes,
                              })
                            }
                            onMouseLeave={() => setHoveredSeg(null)}
                            style={{ backgroundColor: terminalSegment.color }}
                            className="h-full px-2.5 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold text-white whitespace-nowrap"
                          >
                            {terminalSegment.emoji}{' '}
                            {isEn ? terminalSegment.status : terminalSegment.labelCn}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Compact Stage Breakdown Text Row */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#636E5E] font-mono-tabular">
                  {computed.segments.map((seg) => (
                    <span key={seg.eventId} className="inline-flex items-center gap-1">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span aria-hidden="true">{seg.emoji}</span>
                      <span className="font-sans font-medium text-[#3B4A3E]">
                        {isEn ? seg.status : seg.labelCn}
                      </span>
                      <span>
                        {seg.isTerminalMarker
                          ? `(${seg.startDate})`
                          : isEn
                            ? `${seg.days}d`
                            : `${seg.days}天`}
                      </span>
                    </span>
                  ))}
                </div>

                {/* Inline Quick-Append Status Node Form */}
                {isQuickAppendOpen && (
                  <form
                    onSubmit={(e) => handleSaveQuickAppend(e, record.id)}
                    className="mt-3 p-3.5 rounded-2xl border border-[#CBD6C5] bg-[#FAF7F0] grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <div className="sm:col-span-3">
                      <select
                        value={quickStatus}
                        onChange={(e) =>
                          setQuickStatus(e.target.value as SubmissionStatus)
                        }
                        aria-label={isEn ? 'New status' : '新状态'}
                        className="w-full h-9 px-3 text-xs font-semibold text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                      >
                        {SUBMISSION_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.emoji} {isEn ? opt.value : opt.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="date"
                        value={quickDate}
                        onChange={(e) => setQuickDate(e.target.value)}
                        aria-label={isEn ? 'Status date' : '状态日期'}
                        className="w-full h-9 px-3 text-xs font-mono-tabular text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={quickNote}
                        onChange={(e) => setQuickNote(e.target.value)}
                        placeholder={
                          isEn
                            ? 'Optional note (e.g., Major revision due in 30d)'
                            : '备注（如：收到大修意见，限期30天）'
                        }
                        className="w-full h-9 px-3 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="submit"
                        className="h-9 px-4 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full whitespace-nowrap nature-btn"
                      >
                        {isEn ? 'Save' : '保存'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickAppendRecordId(null)}
                        className="h-9 w-8 inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026] rounded-full hover:bg-[#EAEFE6]"
                        aria-label={isEn ? 'Cancel append' : '取消追加'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Portal Login Floating Popover */}
      {activePopoverCred && (
        <div
          className="fixed inset-0 z-50 bg-[#233026]/30 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-login-popover-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLoginPopoverId(null);
          }}
        >
          <div className="nature-card rounded-3xl w-full max-w-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EAE2D2] flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] inline-flex items-center justify-center shrink-0">
                    <KeyRound className="w-3.5 h-3.5 text-[#2F5D46]" />
                  </span>
                  <h3
                    id="quick-login-popover-title"
                    className="text-sm font-extrabold text-[#233026] truncate"
                  >
                    {activePopoverCred.journalName}
                  </h3>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold bg-[#EFEAE0] text-[#49584B] border border-[#E2D9C5] rounded-full">
                    {getPlatformLabel(activePopoverCred.platform, lang)}
                  </span>
                  {activePopoverCred.orcidLogin && (
                    <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-bold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] rounded-full">
                      ORCID
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoginPopoverId(null)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] shrink-0"
                aria-label={isEn ? 'Close quick login' : '关闭查稿登录弹窗'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {/* Username / Email Copy Row */}
              <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold text-[#8B9282] uppercase tracking-wide">
                    {isEn ? 'Username / Email' : '登录用户名 / 邮箱'}
                  </div>
                  <div className="text-xs font-mono text-[#233026] truncate mt-0.5">
                    {activePopoverCred.username}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handlePopoverCopy(activePopoverCred.username, 'user')}
                  className="h-7 px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full shrink-0 whitespace-nowrap nature-btn"
                >
                  {popoverCopied === 'user' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      <span className="text-[#15803D]">{isEn ? 'Copied' : '已复制'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#2F5D46]" />
                      <span>{isEn ? 'Copy' : '复制'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Password Row or Inline Vault Unlock */}
              {vaultLocked ? (
                <form
                  onSubmit={handlePopoverUnlock}
                  className="rounded-2xl border border-[#E5C989] bg-[#FBF2DA]/70 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#94631A]">
                    <Lock className="w-3.5 h-3.5 text-[#94631A] shrink-0" />
                    <span>
                      {isEn
                        ? 'Vault Locked — Unlock to copy password'
                        : '保险箱已锁定 · 输入主密码以复制登录密码'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={popoverPassphrase}
                      onChange={(e) => setPopoverPassphrase(e.target.value)}
                      placeholder={isEn ? 'Vault passphrase...' : '输入保险箱密码...'}
                      autoFocus
                      className="flex-1 h-8 px-3 text-xs bg-white border border-[#E5C989] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                    />
                    <button
                      type="submit"
                      disabled={popoverUnlocking || !popoverPassphrase}
                      className="h-8 px-3.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#9CCBA8] rounded-full whitespace-nowrap nature-btn"
                    >
                      {isEn ? 'Unlock' : '解锁'}
                    </button>
                  </div>
                  {popoverUnlockError && (
                    <div className="text-[11px] text-[#A83834] flex items-center gap-1 font-medium">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>{popoverUnlockError}</span>
                    </div>
                  )}
                </form>
              ) : (
                <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-[#8B9282] uppercase tracking-wide">
                      {isEn ? 'Password' : '登录密码'}
                    </div>
                    <div className="text-xs font-mono text-[#233026] truncate mt-0.5">
                      {popoverRevealPass ? activePopoverCred.password : '••••••••'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPopoverRevealPass((prev) => !prev)}
                      title={
                        popoverRevealPass
                          ? isEn
                            ? 'Hide password'
                            : '隐藏密码'
                          : isEn
                            ? 'Show password'
                            : '显示密码'
                      }
                      className="w-7 h-7 inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026] bg-white border border-[#E2D9C5] rounded-full nature-btn"
                    >
                      {popoverRevealPass ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePopoverCopy(activePopoverCred.password, 'pass')}
                      className="h-7 px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full whitespace-nowrap nature-btn"
                    >
                      {popoverCopied === 'pass' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#15803D]" />
                          <span className="text-[#15803D]">{isEn ? 'Copied' : '已复制'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#2F5D46]" />
                          <span>{isEn ? 'Copy' : '复制'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {activePopoverCred.notes && (
                <p className="text-xs text-[#636E5E] leading-relaxed bg-[#FAF7F0] border border-[#EAE2D2] rounded-2xl px-3.5 py-2.5">
                  {activePopoverCred.notes}
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#EAE2D2] bg-[#FAF7F0] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = activePopoverCred.id;
                  setLoginPopoverId(null);
                  onOpenVaultEdit(id);
                }}
                className="h-8 px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#636E5E] hover:text-[#2A523E] rounded-full hover:bg-[#EAEFE6] nature-btn"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Edit in Vault' : '编辑账号'}</span>
              </button>

              {(() => {
                const safeUrl = sanitizeExternalUrl(activePopoverCred.portalUrl);
                if (!safeUrl) {
                  return (
                    <span className="text-[11px] text-[#8B9282]">
                      {isEn ? 'No portal URL saved' : '未设置投稿网址'}
                    </span>
                  );
                }
                return (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full transition-all whitespace-nowrap nature-btn nature-primary-shadow"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>{isEn ? 'Open Login Portal' : '直达投稿系统登录页'}</span>
                  </a>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

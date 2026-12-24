import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  LayoutList,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguage,
  ChecklistCategoryId,
  ChecklistItem,
  JournalChecklistRecord,
} from '../types';
import { buildAiRequestHeaders } from '../utils/apiKeyStorage';
import {
  buildChecklistPrompt,
  copyTextToClipboard,
  getDemoChecklist,
} from '../utils/noKeyToolkit';
import { createId, normalizeJournalKey } from '../utils/submissionUtils';
import { SproutLoader } from './CuteNatureUI';

interface SubmissionChecklistPanelProps {
  lang: AppLanguage;
  userApiKey: string;
  onRequireApiKey: (notice?: string) => void;
  onRequireNoKeyGuide?: (payload: { journalName: string; guideText: string }) => void;
  demoTriggerToken?: number;
  manuscriptTitle: string;
  checklists: Record<string, JournalChecklistRecord>;
  activeJournalName: string;
  activeOfficialUrl?: string;
  journalSuggestions: string[];
  onChangeActiveJournal: (journalName: string, officialUrl?: string) => void;
  onSaveChecklist: (record: JournalChecklistRecord) => void;
  onDeleteChecklist: (journalKey: string) => void;
  onShowToast: (message: string, type?: 'success' | 'error') => void;
}

interface CategoryMeta {
  id: ChecklistCategoryId;
  labelZh: string;
  labelEn: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CHECKLIST_CATEGORIES: CategoryMeta[] = [
  {
    id: 'structure',
    labelZh: '1. 稿件结构与字数',
    labelEn: '1. Manuscript Structure & Word Limits',
    icon: LayoutList,
  },
  {
    id: 'blinding',
    labelZh: '2. 盲审与匿名要求',
    labelEn: '2. Blinding & Anonymization',
    icon: EyeOff,
  },
  {
    id: 'formatting',
    labelZh: '3. 排版与文件格式',
    labelEn: '3. Formatting & File Types',
    icon: FileText,
  },
  {
    id: 'figures',
    labelZh: '4. 图表与补充材料',
    labelEn: '4. Figures, Tables & Supplementary',
    icon: ImageIcon,
  },
  {
    id: 'references',
    labelZh: '5. 参考文献与引用风格',
    labelEn: '5. References & Citation Style',
    icon: BookMarked,
  },
  {
    id: 'attachments',
    labelZh: '6. 必备附加文件与声明',
    labelEn: '6. Required Additional Files & Declarations',
    icon: FileCheck2,
  },
];

function resolveGuideSearchUrl(journalName: string, officialUrl?: string): {
  href: string;
  isDirect: boolean;
} {
  const cleanedUrl = (officialUrl || '').trim();
  if (/^https?:\/\/[^\s]+$/i.test(cleanedUrl)) {
    return { href: cleanedUrl, isDirect: true };
  }
  const q = journalName.trim()
    ? `${journalName.trim()} Guide for Authors`
    : 'journal Guide for Authors';
  return {
    href: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    isDirect: false,
  };
}

export const SubmissionChecklistPanel: React.FC<SubmissionChecklistPanelProps> = ({
  lang,
  userApiKey,
  onRequireApiKey,
  onRequireNoKeyGuide,
  demoTriggerToken = 0,
  manuscriptTitle,
  checklists,
  activeJournalName,
  activeOfficialUrl,
  journalSuggestions,
  onChangeActiveJournal,
  onSaveChecklist,
  onDeleteChecklist,
  onShowToast,
}) => {
  const isEn = lang === 'en';

  const [journalInput, setJournalInput] = useState(activeJournalName);
  const [guideText, setGuideText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [demoChecklist, setDemoChecklist] = useState<JournalChecklistRecord | null>(null);

  // Add custom item inline form
  const [addingCustom, setAddingCustom] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customDetail, setCustomDetail] = useState('');
  const [customCategory, setCustomCategory] = useState<ChecklistCategoryId>('attachments');

  // Keep input synced whenever user jumps from a recommendation card or switches paper projects
  useEffect(() => {
    setJournalInput(activeJournalName);
    const key = normalizeJournalKey(activeJournalName);
    const existing = key ? checklists[key] : undefined;
    setGuideText(existing?.guideExcerpt ?? '');
    setErrorMsg(null);
    setAddingCustom(false);
  }, [activeJournalName, checklists]);

  // Trigger zero-cost demo checklist when requested from NoKeyGuideModal
  useEffect(() => {
    if (demoTriggerToken > 0) {
      setDemoChecklist(getDemoChecklist(lang));
      setErrorMsg(null);
    }
  }, [demoTriggerToken]);

  // Keep active demo checklist aligned when user toggles ZH/EN
  useEffect(() => {
    setDemoChecklist((prev) => (prev ? getDemoChecklist(lang) : null));
  }, [lang]);

  const savedChecklistEntries = useMemo(() => {
    return Object.entries(checklists).sort((a, b) =>
      (b[1].updatedAt || '').localeCompare(a[1].updatedAt || '')
    );
  }, [checklists]);

  const isDemoActive = Boolean(demoChecklist);
  const activeKey = normalizeJournalKey(journalInput);
  const realActiveRecord: JournalChecklistRecord | null = activeKey
    ? checklists[activeKey] ?? null
    : null;
  const activeRecord: JournalChecklistRecord | null = demoChecklist ?? realActiveRecord;

  const effectiveOfficialUrl = activeRecord?.officialUrl || activeOfficialUrl;
  const guideLink = resolveGuideSearchUrl(
    isDemoActive ? activeRecord?.journalName || journalInput : journalInput,
    effectiveOfficialUrl
  );

  const totalCount = activeRecord?.items.length ?? 0;
  const completedCount = activeRecord
    ? activeRecord.items.filter((i) => i.checked).length
    : 0;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const groupedItems = useMemo(() => {
    if (!activeRecord) return [];
    return CHECKLIST_CATEGORIES.map((cat) => {
      const items = activeRecord.items.filter((item) => item.categoryId === cat.id);
      return {
        meta: cat,
        items,
        doneCount: items.filter((i) => i.checked).length,
      };
    }).filter((group) => group.items.length > 0);
  }, [activeRecord]);

  const handleCopyNoKeyPrompt = async () => {
    const promptText = buildChecklistPrompt(
      journalInput.trim(),
      guideText.trim(),
      manuscriptTitle,
      lang
    );
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      onShowToast(
        isEn
          ? 'Tailored prompt copied! Paste directly into DeepSeek / Kimi / ChatGPT / Gemini Web.'
          : '已复制专属提示词！直接粘贴到 DeepSeek / Kimi / ChatGPT / Gemini 网页版即可使用'
      );
    } else {
      onShowToast(
        isEn ? 'Copy failed, please try again.' : '复制失败，请稍后重试',
        'error'
      );
    }
  };

  const handleActivateDemo = () => {
    setDemoChecklist(getDemoChecklist(lang));
    setErrorMsg(null);
  };

  const handleGenerateChecklist = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanedJournal = journalInput.trim();

    if (!userApiKey.trim()) {
      if (onRequireNoKeyGuide) {
        onRequireNoKeyGuide({
          journalName: cleanedJournal,
          guideText: guideText.trim(),
        });
      } else {
        onRequireApiKey();
      }
      return;
    }

    if (!cleanedJournal) {
      setErrorMsg(
        isEn
          ? 'Please enter a target journal name first.'
          : '请先填写目标期刊名称，再生成投稿核对清单。'
      );
      return;
    }

    setDemoChecklist(null);
    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/submission-checklist', {
        method: 'POST',
        headers: buildAiRequestHeaders(userApiKey),
        body: JSON.stringify({
          journalName: cleanedJournal,
          guideText: guideText.trim(),
          manuscriptTitle,
          lang,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (
          response.status === 401 ||
          data.code === 'MISSING_API_KEY' ||
          data.code === 'INVALID_API_KEY'
        ) {
          onRequireApiKey(data.error);
        }
        throw new Error(
          data.error ||
            (isEn
              ? 'Failed to generate submission checklist. Please retry.'
              : '生成投稿核对清单失败，请稍后重试。')
        );
      }

      // Preserve existing user custom items when regenerating for the same journal
      const existingCustomItems = (realActiveRecord?.items ?? []).filter(
        (item) => item.sourceTag === 'custom'
      );
      const generatedItems: ChecklistItem[] = Array.isArray(data.items) ? data.items : [];

      const nextRecord: JournalChecklistRecord = {
        journalName: cleanedJournal,
        officialUrl: data.officialGuideUrl || effectiveOfficialUrl || undefined,
        guideExcerpt: guideText.trim() ? guideText.trim().slice(0, 6000) : undefined,
        usedOfficialGuide: Boolean(data.usedOfficialGuide),
        summaryNote: typeof data.summaryNote === 'string' ? data.summaryNote : undefined,
        items: [...generatedItems, ...existingCustomItems],
        updatedAt: new Date().toISOString(),
      };

      onSaveChecklist(nextRecord);
      onChangeActiveJournal(cleanedJournal, nextRecord.officialUrl);
      onShowToast(
        nextRecord.usedOfficialGuide
          ? isEn
            ? `Checklist generated from official guide for "${cleanedJournal}"`
            : `已依据官网指南生成《${cleanedJournal}》投稿核对清单`
          : isEn
            ? `Reference checklist generated for "${cleanedJournal}"`
            : `已为《${cleanedJournal}》生成参考投稿核对清单`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Network error. Please try again.'
            : '网络请求异常，请稍后重试。'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleItem = (itemId: string) => {
    if (!activeRecord) return;
    const nextRecord: JournalChecklistRecord = {
      ...activeRecord,
      items: activeRecord.items.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      ),
      updatedAt: new Date().toISOString(),
    };
    if (isDemoActive) {
      setDemoChecklist(nextRecord);
    } else {
      onSaveChecklist(nextRecord);
    }
  };

  const handleRemoveItem = (itemId: string) => {
    if (!activeRecord) return;
    const nextRecord: JournalChecklistRecord = {
      ...activeRecord,
      items: activeRecord.items.filter((item) => item.id !== itemId),
      updatedAt: new Date().toISOString(),
    };
    if (isDemoActive) {
      setDemoChecklist(nextRecord);
    } else {
      onSaveChecklist(nextRecord);
    }
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = customTitle.trim();
    const cleanedJournal = journalInput.trim();
    if (!cleanedTitle) return;

    const newItem: ChecklistItem = {
      id: createId('chk_custom'),
      categoryId: customCategory,
      title: cleanedTitle,
      detail: customDetail.trim(),
      sourceTag: 'custom',
      checked: false,
    };

    if (isDemoActive && demoChecklist) {
      setDemoChecklist({
        ...demoChecklist,
        items: [...demoChecklist.items, newItem],
        updatedAt: new Date().toISOString(),
      });
      setCustomTitle('');
      setCustomDetail('');
      setAddingCustom(false);
      return;
    }

    if (!cleanedJournal) return;

    const nextRecord: JournalChecklistRecord = realActiveRecord
      ? {
          ...realActiveRecord,
          items: [...realActiveRecord.items, newItem],
          updatedAt: new Date().toISOString(),
        }
      : {
          journalName: cleanedJournal,
          officialUrl: effectiveOfficialUrl,
          usedOfficialGuide: false,
          items: [newItem],
          updatedAt: new Date().toISOString(),
        };

    onSaveChecklist(nextRecord);
    onChangeActiveJournal(cleanedJournal, nextRecord.officialUrl);
    setCustomTitle('');
    setCustomDetail('');
    setAddingCustom(false);
  };

  const handleCopyMarkdown = async () => {
    if (!activeRecord) return;
    const lines: string[] = [];
    lines.push(
      isEn
        ? `# Submission Checklist — ${activeRecord.journalName}`
        : `# 投稿格式核对清单 — ${activeRecord.journalName}`
    );
    lines.push(
      isEn
        ? `Progress: ${completedCount} / ${totalCount} completed`
        : `投稿准备进度：${completedCount} / ${totalCount} 项`
    );
    if (activeRecord.summaryNote) {
      lines.push('', `> ${activeRecord.summaryNote}`);
    }
    lines.push('');

    for (const group of groupedItems) {
      lines.push(`## ${isEn ? group.meta.labelEn : group.meta.labelZh}`);
      for (const item of group.items) {
        const box = item.checked ? '[x]' : '[ ]';
        const tag =
          item.sourceTag === 'official_guide'
            ? isEn
              ? '(From Official Guide)'
              : '（依据官网指南）'
            : item.sourceTag === 'custom'
              ? isEn
                ? '(Custom)'
                : '（自定义）'
              : isEn
                ? '(Verify Latest Official Guide)'
                : '（请核对官网最新细则）';
        const detailPart = item.detail ? ` — ${item.detail}` : '';
        lines.push(`- ${box} ${item.title}${detailPart} ${tag}`);
      }
      lines.push('');
    }

    const mdText = lines.join('\n').trim();
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(mdText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = mdText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      onShowToast(isEn ? 'Submission checklist copied' : '已复制投稿清单');
    } catch {
      onShowToast(
        isEn ? 'Copy failed, please try again.' : '复制失败，请稍后重试',
        'error'
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Input & Generation Card */}
      <section className="nature-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#233026] tracking-tight flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#2F5D46] shrink-0" />
              <span>
                {isEn
                  ? 'Target Journal Submission Checklist'
                  : '目标期刊投稿格式核对清单'}
              </span>
            </h2>
            <p className="text-xs text-[#636E5E] leading-relaxed">
              {isEn
                ? 'Verify formatting, blinding, figures, citations, and required statements before initial submission or resubmission.'
                : '投稿或改投前逐项核对期刊格式、盲审匿名、图表分辨率与必备声明，降低技术审查退回风险。'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleActivateDemo}
              className={`text-xs font-semibold inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                isDemoActive
                  ? 'bg-[#EAF2EC] text-[#234735] border border-[#C6DCCB]'
                  : 'text-[#2F5D46] hover:text-[#1D3E2D] hover:bg-[#EEF5F0]'
              }`}
              title={
                isEn
                  ? 'Preview a zero-cost sample 6-category submission checklist'
                  : '零消耗查看 6 大类示例核对清单效果（不影响真实记录）'
              }
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Preview Demo' : '查看示例效果'}</span>
            </button>

            {journalInput.trim() && (
              <a
                href={guideLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className="nature-btn h-9 px-3.5 rounded-full bg-[#EFF6EE] hover:bg-[#E0EFE0] text-[#2A523E] border border-[#BFD5C2] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title={
                  guideLink.isDirect
                    ? isEn
                      ? 'Open official journal website'
                      : '打开期刊官网查找 Guide for Authors'
                    : isEn
                      ? 'Search Guide for Authors on Google'
                      : '在 Google 搜索该期刊 Guide for Authors'
                }
              >
                <span aria-hidden="true">🔗</span>
                <span>
                  {isEn ? 'Find Official Guide for Authors ↗' : '查找官网 Guide for Authors'}
                </span>
              </a>
            )}
          </div>
        </div>

        {/* Saved Checklists Quick Switcher for this Manuscript */}
        {savedChecklistEntries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] font-semibold text-[#636E5E] mr-1">
              {isEn ? 'Saved for this paper:' : '本论文已存清单：'}
            </span>
            {savedChecklistEntries.map(([key, rec]) => {
              const isSelected = !isDemoActive && key === activeKey;
              const recDone = rec.items.filter((i) => i.checked).length;
              return (
                <div
                  key={key}
                  className={`inline-flex items-center rounded-full border text-xs transition-colors ${
                    isSelected
                      ? 'bg-[#2F5D46] text-white border-[#2F5D46]'
                      : 'bg-[#F6F2E8] text-[#233026] border-[#E2D9C5] hover:bg-[#EAEFE6]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDemoChecklist(null);
                      onChangeActiveJournal(rec.journalName, rec.officialUrl);
                    }}
                    className="h-7 pl-3 pr-2 inline-flex items-center gap-1.5 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <span className="max-w-[180px] truncate">{rec.journalName}</span>
                    <span
                      className={`text-[11px] font-mono-tabular ${
                        isSelected ? 'text-[#DCFCE7]' : 'text-[#636E5E]'
                      }`}
                    >
                      {recDone}/{rec.items.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteChecklist(key)}
                    className={`w-6 h-7 pr-1.5 inline-flex items-center justify-center rounded-r-full cursor-pointer transition-colors ${
                      isSelected
                        ? 'text-[#DCFCE7] hover:text-white'
                        : 'text-[#8B9282] hover:text-[#A83834]'
                    }`}
                    title={isEn ? 'Delete saved checklist' : '删除该期刊核对清单'}
                    aria-label={isEn ? `Delete checklist for ${rec.journalName}` : `删除 ${rec.journalName} 清单`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={handleGenerateChecklist} className="space-y-3.5">
          {/* Target Journal Name Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="checklist-journal-name"
              className="block text-xs font-bold text-[#233026]"
            >
              {isEn ? 'Target Journal Name' : '目标期刊名称'}
              <span className="text-[#A83834] ml-0.5">*</span>
            </label>
            <input
              id="checklist-journal-name"
              type="text"
              list="checklist-journal-suggestions"
              value={journalInput}
              onChange={(e) => {
                setJournalInput(e.target.value);
                onChangeActiveJournal(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={
                isEn
                  ? 'e.g., Environmental Science & Technology, IEEE TMI...'
                  : '输入目标期刊全称（或从 AI 智能选刊卡片一键带入）...'
              }
              className="w-full h-10 px-4 text-sm text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
            />
            <datalist id="checklist-journal-suggestions">
              {journalSuggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          {/* Optional Guide for Authors Textarea */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="checklist-guide-text"
                className="block text-xs font-bold text-[#233026]"
              >
                {isEn
                  ? 'Paste Official Guide for Authors Text (Optional, Strongly Recommended)'
                  : '粘贴官网 Guide for Authors 文本（可选，强烈推荐）'}
              </label>
              {guideText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setGuideText('')}
                  className="text-[11px] font-semibold text-[#636E5E] hover:text-[#233026] cursor-pointer"
                >
                  {isEn ? 'Clear text' : '清空原文'}
                </button>
              )}
            </div>
            <textarea
              id="checklist-guide-text"
              rows={4}
              value={guideText}
              onChange={(e) => setGuideText(e.target.value)}
              placeholder={
                isEn
                  ? 'Paste relevant sections from the journal’s Guide for Authors / Submission Guidelines (word limits, double-blind rules, figure DPI, reference style, declarations)...'
                  : '可将期刊官网 Guide for Authors 中的字数限制、盲审说明、图表格式、参考文献与声明段落粘贴至此...'
              }
              className="w-full px-4 py-3 text-xs sm:text-sm text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282] leading-relaxed resize-y"
            />
            <p className="text-[11px] text-[#636E5E] leading-relaxed">
              {isEn
                ? 'Pasting the official Guide for Authors greatly improves accuracy; leave blank to let AI generate a reference checklist based on common journal norms.'
                : '直接粘贴官网投稿指南可大幅提升核对准确度；留空则由 AI 基于常见规范生成参考清单。'}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-[#FBEAE8] border border-[#ECC4C0] flex items-start gap-2 text-xs text-[#A83834]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="submit"
                disabled={isGenerating}
                className="nature-btn nature-primary-shadow h-10 px-5 rounded-full bg-[#2F5D46] hover:bg-[#234735] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  {isGenerating
                    ? isEn
                      ? 'Generating Checklist...'
                      : '正在整理核对清单...'
                    : realActiveRecord
                      ? isEn
                        ? '✨ Regenerate Submission Checklist'
                        : '✨ 重新生成投稿核对清单'
                      : isEn
                        ? '✨ Generate Submission Checklist'
                        : '✨ 生成投稿核对清单'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyNoKeyPrompt}
                className="nature-btn h-10 px-4 rounded-full bg-[#F7FAF7] hover:bg-[#EAF2EC] text-[#2A523E] border border-[#2F5D46]/45 hover:border-[#2F5D46] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                title={
                  isEn
                    ? 'Copy tailored Markdown checklist prompt for DeepSeek / Kimi / ChatGPT / Gemini Web'
                    : '免 Key 一键复制核对提示词，直接粘贴到 DeepSeek / Kimi / ChatGPT / Gemini 网页版使用'
                }
              >
                <Copy className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
                <span>
                  {isEn ? '📋 Copy Checklist Prompt (No Key)' : '📋 免 Key 复制核对提示词'}
                </span>
              </button>
            </div>

            {!activeRecord && journalInput.trim() && (
              <button
                type="button"
                onClick={() => setAddingCustom(true)}
                className="nature-btn h-9 px-3.5 rounded-full bg-white hover:bg-[#FAF7F0] text-[#2A523E] border border-[#E2D9C5] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add Custom Item Manually' : '手动添加自定义核对项'}</span>
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Soft Pale-Green Demo Preview Banner */}
      {isDemoActive && !isGenerating && (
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
          <button
            type="button"
            onClick={() => setDemoChecklist(null)}
            className="nature-btn h-7 px-3 rounded-full bg-white hover:bg-[#F6FBF7] text-[#2A523E] border border-[#B7D0BC] text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>{isEn ? 'Clear Demo' : '清空示例'}</span>
          </button>
        </div>
      )}

      {/* Loading State */}
      {isGenerating && (
        <div className="nature-card rounded-3xl p-10 flex flex-col items-center justify-center text-center">
          <SproutLoader
            label={
              guideText.trim()
                ? isEn
                  ? `Extracting exact requirements from Guide for Authors for ${journalInput.trim()}...`
                  : `正在依据官网指南逐条拆解《${journalInput.trim()}》投稿要求...`
                : isEn
                  ? `Building 6-category submission checklist for ${journalInput.trim()}...`
                  : `正在为《${journalInput.trim()}》生成 6 大类投稿核对清单...`
            }
          />
        </div>
      )}

      {/* Interactive Checklist Card */}
      {!isGenerating && activeRecord && (
        <section className="nature-card rounded-3xl overflow-hidden">
          {/* Progress & Toolbar Header */}
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#F4F8F2] via-[#FFFEFA] to-[#FAF7F0] border-b border-[#EAE2D2] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-[#233026] truncate">
                    {activeRecord.journalName}
                  </h3>
                  <span className="text-xs font-medium text-[#636E5E]">
                    {activeRecord.usedOfficialGuide
                      ? isEn
                        ? '· 📄 Based on Pasted Official Guide'
                        : '· 📄 依据官网指南生成'
                      : isEn
                        ? '· ⚠️ Reference Norms (Verify Official Site)'
                        : '· ⚠️ 参考规范生成（建议核对官网最新细则）'}
                  </span>
                </div>
                {activeRecord.summaryNote && (
                  <p className="text-xs text-[#4C5B4E] leading-relaxed">
                    {activeRecord.summaryNote}
                  </p>
                )}
              </div>

              {/* Practical Toolbar Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={guideLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="nature-btn h-9 px-3.5 rounded-full bg-[#EFF6EE] hover:bg-[#E0EFE0] text-[#2A523E] border border-[#BFD5C2] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span aria-hidden="true">🔗</span>
                  <span>
                    {isEn ? 'Find Official Guide ↗' : '查找官网 Guide for Authors'}
                  </span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="nature-btn h-9 px-3.5 rounded-full bg-white hover:bg-[#FAF7F0] text-[#2A523E] border border-[#E2D9C5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#2F5D46]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#2F5D46]" />
                  )}
                  <span>
                    {isEn
                      ? copied
                        ? 'Copied'
                        : 'Copy Checklist'
                      : copied
                        ? '已复制'
                        : '📋 复制清单'}
                  </span>
                </button>
              </div>
            </div>

            {/* Live Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#233026] font-mono-tabular">
                  {isEn
                    ? `Submission Readiness: ${completedCount} / ${totalCount} items`
                    : `投稿准备进度：${completedCount} / ${totalCount} 项`}
                </span>
                <span className="font-mono-tabular font-bold text-[#2F5D46]">
                  {progressPercent === 100 && totalCount > 0
                    ? isEn
                      ? '100% · Ready to Submit!'
                      : '100% · 已全部核对完成！'
                    : `${progressPercent}%`}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#E6ECE4] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2F5D46] to-[#4F8A6A] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* 6 Categorized Checklist Sections */}
          <div className="divide-y divide-[#EAE2D2]">
            {groupedItems.map(({ meta, items, doneCount }) => {
              const Icon = meta.icon;
              return (
                <div key={meta.id} className="p-5 sm:px-6 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#233026] flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#2F5D46] shrink-0" />
                      <span>{isEn ? meta.labelEn : meta.labelZh}</span>
                    </h4>
                    <span className="text-xs font-mono-tabular text-[#636E5E]">
                      {doneCount} / {items.length}
                    </span>
                  </div>

                  <ul className="space-y-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className={`group rounded-2xl px-3.5 py-2.5 transition-colors flex items-start gap-3 ${
                          item.checked
                            ? 'bg-[#F6F4EE]/75'
                            : 'bg-[#FFFEFA] hover:bg-[#F7FAF5]'
                        }`}
                      >
                        <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={() => handleToggleItem(item.id)}
                            className="mt-0.5 w-4 h-4 rounded accent-[#2F5D46] shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div
                              className={`text-sm font-semibold leading-snug transition-colors ${
                                item.checked
                                  ? 'text-[#8B9282] line-through decoration-[#A7B2A3]'
                                  : 'text-[#233026]'
                              }`}
                            >
                              {item.title}
                            </div>
                            {item.detail && (
                              <p
                                className={`text-xs leading-relaxed transition-colors ${
                                  item.checked
                                    ? 'text-[#9BA395] line-through decoration-[#B8C0B4]'
                                    : 'text-[#546356]'
                                }`}
                              >
                                {item.detail}
                              </p>
                            )}
                            <div className="text-[11px] font-medium pt-0.5">
                              {item.sourceTag === 'official_guide' ? (
                                <span className="text-[#2A523E]">
                                  {isEn ? '📄 From Official Guide' : '📄 依据官网指南'}
                                </span>
                              ) : item.sourceTag === 'custom' ? (
                                <span className="text-[#636E5E]">
                                  {isEn ? '✏️ Custom Reminder' : '✏️ 自定义核对项'}
                                </span>
                              ) : (
                                <span className="text-[#94631A]">
                                  {isEn
                                    ? '⚠️ Verify Latest Official Guide'
                                    : '⚠️ 请核对官网最新细则'}
                                </span>
                              )}
                            </div>
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          title={isEn ? 'Remove item' : '移除此核对项'}
                          aria-label={isEn ? `Remove ${item.title}` : `移除 ${item.title}`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-full inline-flex items-center justify-center text-[#8B9282] hover:text-[#A83834] hover:bg-[#FBEAE8] transition-all shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Bottom Add Custom Item Area */}
          <div className="p-5 sm:px-6 bg-[#FAF7F0] border-t border-[#EAE2D2]">
            {!addingCustom ? (
              <button
                type="button"
                onClick={() => setAddingCustom(true)}
                className="nature-btn h-9 px-4 rounded-full bg-white hover:bg-[#EAEFE6] text-[#2A523E] border border-[#CBD6C5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? '+ Add Custom Checklist Item' : '+ 添加自定义核对项'}</span>
              </button>
            ) : (
              <form onSubmit={handleAddCustomItem} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Custom check title (e.g., Remove tracked changes)...'
                        : '输入自定义核对项（如：关闭 Word 修订模式、核对通讯作者邮箱）...'
                    }
                    autoFocus
                    className="sm:col-span-2 h-9 px-3.5 text-xs sm:text-sm text-[#233026] bg-white border border-[#D8CEB8] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                  />
                  <select
                    value={customCategory}
                    onChange={(e) =>
                      setCustomCategory(e.target.value as ChecklistCategoryId)
                    }
                    className="h-9 px-3 text-xs text-[#233026] bg-white border border-[#D8CEB8] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                  >
                    {CHECKLIST_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {isEn ? c.labelEn : c.labelZh}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={customDetail}
                  onChange={(e) => setCustomDetail(e.target.value)}
                  placeholder={
                    isEn ? 'Optional note or reminder...' : '补充说明（选填）...'
                  }
                  className="w-full h-9 px-3.5 text-xs text-[#233026] bg-white border border-[#D8CEB8] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!customTitle.trim()}
                    className="nature-btn h-9 px-4 rounded-full bg-[#2F5D46] hover:bg-[#234735] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Add Item' : '确认添加'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingCustom(false);
                      setCustomTitle('');
                      setCustomDetail('');
                    }}
                    className="nature-btn h-9 px-3.5 rounded-full text-xs font-semibold text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] cursor-pointer"
                  >
                    {isEn ? 'Cancel' : '取消'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      )}

      {/* Allow adding a first custom item directly when no AI checklist exists yet */}
      {!isGenerating && !activeRecord && addingCustom && journalInput.trim() && (
        <section className="nature-card rounded-3xl p-5 sm:p-6">
          <form onSubmit={handleAddCustomItem} className="space-y-3">
            <h3 className="text-xs font-extrabold text-[#233026]">
              {isEn
                ? `Add Custom Checklist Item for "${journalInput.trim()}"`
                : `为《${journalInput.trim()}》添加自定义核对项`}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder={
                  isEn ? 'Custom check title...' : '输入自定义核对项标题...'
                }
                autoFocus
                className="sm:col-span-2 h-9 px-3.5 text-xs sm:text-sm text-[#233026] bg-[#FAF7F0] border border-[#D8CEB8] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46]"
              />
              <select
                value={customCategory}
                onChange={(e) =>
                  setCustomCategory(e.target.value as ChecklistCategoryId)
                }
                className="h-9 px-3 text-xs text-[#233026] bg-[#FAF7F0] border border-[#D8CEB8] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46]"
              >
                {CHECKLIST_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isEn ? c.labelEn : c.labelZh}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={customDetail}
              onChange={(e) => setCustomDetail(e.target.value)}
              placeholder={isEn ? 'Optional note...' : '补充说明（选填）...'}
              className="w-full h-9 px-3.5 text-xs text-[#233026] bg-[#FAF7F0] border border-[#D8CEB8] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46]"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!customTitle.trim()}
                className="nature-btn h-9 px-4 rounded-full bg-[#2F5D46] hover:bg-[#234735] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add Item' : '确认添加'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingCustom(false);
                  setCustomTitle('');
                  setCustomDetail('');
                }}
                className="nature-btn h-9 px-3.5 rounded-full text-xs font-semibold text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] cursor-pointer"
              >
                {isEn ? 'Cancel' : '取消'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
};

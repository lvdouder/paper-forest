import React, { useEffect, useState } from 'react';
import { Calendar, Link2, Plus, Tag, X } from 'lucide-react';
import { AppLanguage } from '../types';
import { ForestPlantIllustration } from './ForestPlants';

export interface PublishedPaperPayload {
  title: string;
  journalName: string;
  publishedDate: string;
  publishedTags: string[];
  doiOrUrl: string;
}

export interface EditPublishedPaperTarget {
  projectId: string;
  recordId: string;
  initial: PublishedPaperPayload;
}

interface PlantPublishedModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  editTarget?: EditPublishedPaperTarget | null;
  onClose: () => void;
  onSubmit: (payload: PublishedPaperPayload, editTarget?: EditPublishedPaperTarget | null) => void;
}

const PRESET_TAGS_ZH = [
  '中科院一区 Top',
  '中科院一区',
  '中科院二区',
  'JCR Q1',
  'JCR Q2',
  '顶刊',
  '一作',
  '通讯作者',
];

const PRESET_TAGS_EN = [
  'JCR Q1',
  'JCR Q2',
  'CAS Tier 1',
  'Top Journal',
  'First Author',
  'Corresponding',
  'SCIE',
  'SSCI',
];

export const PlantPublishedModal: React.FC<PlantPublishedModalProps> = ({
  isOpen,
  lang,
  editTarget,
  onClose,
  onSubmit,
}) => {
  const isEn = lang === 'en';
  const currentYear = new Date().getFullYear();
  const quickYears = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];

  const [title, setTitle] = useState('');
  const [journalName, setJournalName] = useState('');
  const [publishedDate, setPublishedDate] = useState(String(currentYear));
  const [tags, setTags] = useState<string[]>([]);
  const [customTagDraft, setCustomTagDraft] = useState('');
  const [doiOrUrl, setDoiOrUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editTarget) {
      setTitle(editTarget.initial.title);
      setJournalName(editTarget.initial.journalName);
      setPublishedDate(editTarget.initial.publishedDate || String(currentYear));
      setTags(editTarget.initial.publishedTags ?? []);
      setDoiOrUrl(editTarget.initial.doiOrUrl || '');
    } else {
      setTitle('');
      setJournalName('');
      setPublishedDate(String(currentYear));
      setTags([]);
      setDoiOrUrl('');
    }
    setCustomTagDraft('');
    setError(null);
  }, [isOpen, editTarget, currentYear]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const presetTags = isEn ? PRESET_TAGS_EN : PRESET_TAGS_ZH;
  const isEditMode = Boolean(editTarget);

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleAddCustomTag = () => {
    const val = customTagDraft.trim();
    if (!val) return;
    if (!tags.includes(val)) {
      setTags((prev) => [...prev, val]);
    }
    setCustomTagDraft('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedJournal = journalName.trim();

    if (!trimmedTitle) {
      setError(isEn ? 'Please enter the paper title.' : '请填写论文标题。');
      return;
    }
    if (!trimmedJournal) {
      setError(isEn ? 'Please enter the published journal name.' : '请填写发表期刊名称。');
      return;
    }

    const pendingTag = customTagDraft.trim();
    const finalTags =
      pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags;

    onSubmit(
      {
        title: trimmedTitle,
        journalName: trimmedJournal,
        publishedDate: publishedDate.trim() || String(currentYear),
        publishedTags: finalTags,
        doiOrUrl: doiOrUrl.trim(),
      },
      editTarget
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#233026]/38 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plant-published-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="nature-card rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#F2EFE3] to-[#FAF7F0] border-b border-[#E2D9C5] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#FFFEFA] border border-[#E5C989] flex items-center justify-center shrink-0 shadow-xs">
              <ForestPlantIllustration stage="blooming-tree" size={44} />
            </div>
            <div className="min-w-0">
              <h2
                id="plant-published-modal-title"
                className="text-base font-extrabold text-[#233026] leading-snug"
              >
                {isEditMode
                  ? isEn
                    ? 'Edit Published Paper'
                    : '编辑已发表论文'
                  : isEn
                    ? 'Plant Published Paper'
                    : '补种已发表论文'}
              </h2>
              <p className="text-xs text-[#636E5E] mt-0.5">
                {isEditMode
                  ? isEn
                    ? 'Update the title, journal, publication date, tags, or DOI link.'
                    : '修改论文标题、期刊、发表年份、标签或 DOI 链接。'
                  : isEn
                    ? 'Skip the review pipeline and grow your published paper directly into a blooming tree.'
                    : '无需填写投稿审稿流程，直接把已发表成果种成开花结果的丰茂大树。'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-white shrink-0 nature-btn cursor-pointer"
            aria-label={isEn ? 'Close modal' : '关闭弹窗'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 overflow-y-auto space-y-4 flex-1">
            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-[#ECC4C0] bg-[#FBEAE8] px-3.5 py-2.5 text-xs font-semibold text-[#A83834]"
              >
                {error}
              </div>
            )}

            {/* 1. Paper Title (Required) */}
            <div>
              <label
                htmlFor="pub-paper-title"
                className="block text-xs font-bold text-[#233026] mb-1.5"
              >
                {isEn ? 'Paper Title' : '论文标题'}{' '}
                <span className="text-[#A83834]">*</span>
              </label>
              <input
                id="pub-paper-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={
                  isEn
                    ? 'Enter your published paper title...'
                    : '请输入已发表论文的完整标题...'
                }
                autoFocus
                className="w-full h-10 px-3.5 text-sm text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
              />
            </div>

            {/* 2. Journal Name (Required) */}
            <div>
              <label
                htmlFor="pub-journal-name"
                className="block text-xs font-bold text-[#233026] mb-1.5"
              >
                {isEn ? 'Published Journal' : '发表期刊名称'}{' '}
                <span className="text-[#A83834]">*</span>
              </label>
              <input
                id="pub-journal-name"
                type="text"
                value={journalName}
                onChange={(e) => {
                  setJournalName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={
                  isEn
                    ? 'e.g., Nature Communications, IEEE TMI...'
                    : '例如：Nature Communications、IEEE TMI、环境科学学报...'
                }
                className="w-full h-10 px-3.5 text-sm text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
              />
            </div>

            {/* 3. Publication Year / Date (Optional, defaults to current year) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="pub-date"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#233026]"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#2F5D46]" />
                  <span>{isEn ? 'Publication Year / Date' : '发表年份 / 日期'}</span>
                </label>
                <span className="text-[11px] text-[#8B9282]">
                  {isEn ? 'Optional · defaults to this year' : '选填 · 默认今年'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="pub-date"
                  type="text"
                  value={publishedDate}
                  onChange={(e) => setPublishedDate(e.target.value)}
                  placeholder={isEn ? `e.g., ${currentYear} or ${currentYear}-06` : `例如：${currentYear} 或 ${currentYear}-06`}
                  className="flex-1 min-w-[150px] h-10 px-3.5 text-sm font-mono-tabular text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                />
                <div className="flex items-center gap-1.5">
                  {quickYears.map((yr) => {
                    const yrStr = String(yr);
                    const active = publishedDate.trim() === yrStr;
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setPublishedDate(yrStr)}
                        className={`nature-btn h-8 px-2.5 text-xs font-mono-tabular font-bold rounded-full border cursor-pointer ${
                          active
                            ? 'bg-[#2F5D46] text-white border-[#2F5D46]'
                            : 'bg-[#FAF7F0] text-[#636E5E] border-[#E2D9C5] hover:bg-[#EAEFE6] hover:text-[#2A523E]'
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 4. Partition & Quick Tags (Optional) */}
            <div className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#233026]">
                  <Tag className="w-3.5 h-3.5 text-[#94631A]" />
                  <span>{isEn ? 'Quartile or Achievement Tags' : '期刊分区或标签'}</span>
                </span>
                <span className="text-[11px] text-[#8B9282]">
                  {isEn ? 'Optional · multi-select' : '选填 · 可多选或自定义'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {presetTags.map((tag) => {
                  const selected = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className={`nature-btn h-7 px-3 text-xs font-semibold rounded-full border whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#2F5D46] text-white border-[#2F5D46]'
                          : 'bg-white text-[#233026] border-[#E2D9C5] hover:border-[#CBBF9F] hover:bg-[#F6F2E8]'
                      }`}
                    >
                      {selected ? `✓ ${tag}` : tag}
                    </button>
                  );
                })}
              </div>

              {/* Render any custom tags added outside preset list */}
              {tags.some((t) => !presetTags.includes(t)) && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tags
                    .filter((t) => !presetTags.includes(t))
                    .map((custom) => (
                      <span
                        key={custom}
                        className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 text-xs font-bold bg-[#FBF2DA] text-[#94631A] border border-[#E5C989] rounded-full"
                      >
                        <span>{custom}</span>
                        <button
                          type="button"
                          onClick={() => toggleTag(custom)}
                          aria-label={isEn ? `Remove ${custom}` : `移除标签 ${custom}`}
                          className="w-4 h-4 inline-flex items-center justify-center rounded-full hover:bg-[#E5C989]/50 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={customTagDraft}
                  onChange={(e) => setCustomTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder={
                    isEn ? 'Add custom tag (e.g., Cover Paper)...' : '输入自定义标签（如：封面论文、ESI高被引）...'
                  }
                  className="flex-1 h-8 px-3 text-xs text-[#233026] bg-white border border-[#E2D9C5] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTag}
                  className="nature-btn h-8 px-3 inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isEn ? 'Add' : '添加'}</span>
                </button>
              </div>
            </div>

            {/* 5. DOI or Paper Link (Optional) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="pub-doi"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#233026]"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#2F5D46]" />
                  <span>{isEn ? 'DOI or Paper Link' : 'DOI 或论文链接'}</span>
                </label>
                <span className="text-[11px] text-[#8B9282]">
                  {isEn ? 'Optional' : '选填'}
                </span>
              </div>
              <input
                id="pub-doi"
                type="text"
                value={doiOrUrl}
                onChange={(e) => setDoiOrUrl(e.target.value)}
                placeholder={
                  isEn
                    ? 'e.g., 10.1038/s41467-026-00001-x or https://doi.org/...'
                    : '例如：10.1038/s41467-026-00001-x 或 https://...'
                }
                className="w-full h-10 px-3.5 text-xs font-mono text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[#EAE2D2] bg-[#FAF7F0] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="nature-btn h-10 px-4 text-xs font-semibold text-[#636E5E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full cursor-pointer"
            >
              {isEn ? 'Cancel' : '取消'}
            </button>
            <button
              type="submit"
              className="nature-btn nature-primary-shadow h-10 px-6 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full whitespace-nowrap cursor-pointer"
            >
              <span aria-hidden="true">🌳</span>
              <span>
                {isEditMode
                  ? isEn
                    ? 'Save Changes'
                    : '保存修改'
                  : isEn
                    ? 'Plant in Forest'
                    : '种进森林'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

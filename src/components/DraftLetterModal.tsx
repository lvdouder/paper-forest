import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileSignature,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import { AppLanguage, ReminderLetterResponse } from '../types';
import { buildAiRequestHeaders } from '../utils/apiKeyStorage';
import { SproutLoader } from './CuteNatureUI';

export interface DraftLetterTarget {
  journalName: string;
  specialIssueName?: string;
  matchReason?: string;
  submissionTips?: string;
  initialType?: 'cover-letter' | 'pre-submission';
}

interface DraftLetterModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  userApiKey: string;
  onRequireApiKey: (notice?: string) => void;
  manuscriptTitle: string;
  abstract: string;
  keywords: string;
  target: DraftLetterTarget | null;
  onClose: () => void;
}

export const DraftLetterModal: React.FC<DraftLetterModalProps> = ({
  isOpen,
  lang,
  userApiKey,
  onRequireApiKey,
  manuscriptTitle,
  abstract,
  keywords,
  target,
  onClose,
}) => {
  const [letterType, setLetterType] = useState<'cover-letter' | 'pre-submission'>('cover-letter');
  const [authorName, setAuthorName] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReminderLetterResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<'subject' | 'all' | null>(null);

  const isEn = lang === 'en';

  const generateDraft = async (selectedType = letterType) => {
    if (!target) return;
    if (!userApiKey.trim()) {
      onClose();
      onRequireApiKey();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/draft-letter', {
        method: 'POST',
        headers: buildAiRequestHeaders(userApiKey),
        body: JSON.stringify({
          letterType: selectedType,
          manuscriptTitle,
          abstract,
          keywords,
          journalName: target.journalName,
          specialIssueName: target.specialIssueName,
          matchReason: target.matchReason,
          submissionTips: target.submissionTips,
          authorName,
          affiliation,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (
          res.status === 401 ||
          data.code === 'MISSING_API_KEY' ||
          data.code === 'INVALID_API_KEY'
        ) {
          onRequireApiKey(data.error);
        }
        throw new Error(
          data.error ||
            (isEn ? 'Failed to generate English draft. Please retry.' : '生成英文草稿失败，请稍后重试。')
        );
      }
      setResult(data as ReminderLetterResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Network error. Please retry.'
            : '请求失败，请检查网络连接。'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && target) {
      const nextType = target.initialType ?? 'cover-letter';
      setLetterType(nextType);
      setResult(null);
      setError(null);
      setCopiedKey(null);
      void generateDraft(nextType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, target?.journalName, target?.specialIssueName]);

  if (!isOpen || !target) return null;

  const handleSwitchType = (nextType: 'cover-letter' | 'pre-submission') => {
    setLetterType(nextType);
    void generateDraft(nextType);
  };

  const handleCopy = async (type: 'subject' | 'all') => {
    if (!result) return;
    const text =
      type === 'subject'
        ? result.subject
        : `Subject: ${result.subject}\n\n${result.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(type);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#233026]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-letter-modal-title"
    >
      <div className="nature-card rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE2D2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center shrink-0">
              <FileSignature className="w-4 h-4 text-[#2F5D46]" />
            </span>
            <div className="min-w-0">
              <h2 id="draft-letter-modal-title" className="text-base font-extrabold text-[#233026]">
                {isEn
                  ? 'Draft Cover Letter / Pre-submission Inquiry'
                  : '生成英文 Cover Letter / 投前问询函'}
              </h2>
              <p className="text-xs text-[#636E5E] mt-0.5 truncate">
                {target.journalName}
                {target.specialIssueName ? ` · SI: ${target.specialIssueName}` : ''} ·{' '}
                {isEn ? 'Always drafted in academic English' : '默认输出专业学术英文草稿'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] shrink-0 nature-btn"
            aria-label={isEn ? 'Close' : '关闭'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* Letter Type Switcher */}
          <div className="inline-flex items-center gap-1 p-1 bg-[#EAEFE6] rounded-full border border-[#CBD6C5]">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSwitchType('cover-letter')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-all whitespace-nowrap inline-flex items-center gap-1.5 nature-btn ${
                letterType === 'cover-letter'
                  ? 'bg-white text-[#233026] shadow-xs'
                  : 'text-[#2A523E] hover:text-[#1E3D2E]'
              }`}
            >
              <FileSignature className="w-3.5 h-3.5" />
              <span>{isEn ? 'Cover Letter' : 'Cover Letter（投稿信）'}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleSwitchType('pre-submission')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-all whitespace-nowrap inline-flex items-center gap-1.5 nature-btn ${
                letterType === 'pre-submission'
                  ? 'bg-white text-[#233026] shadow-xs'
                  : 'text-[#2A523E] hover:text-[#1E3D2E]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{isEn ? 'Pre-submission Inquiry' : 'Pre-submission Inquiry（投前问询）'}</span>
            </button>
          </div>

          {/* Author & Affiliation Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl p-4">
            <div className="sm:col-span-4">
              <label
                htmlFor="draft-author"
                className="block text-xs font-bold text-[#233026] mb-1"
              >
                {isEn ? 'Corresponding Author' : '通讯作者英文署名（选填）'}
              </label>
              <input
                id="draft-author"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g., Dr. Wei Zhang"
                className="w-full h-9 px-3 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
              />
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="draft-affil"
                className="block text-xs font-bold text-[#233026] mb-1"
              >
                {isEn ? 'Institution / Affiliation' : '单位机构英文名称（选填）'}
              </label>
              <input
                id="draft-affil"
                type="text"
                value={affiliation}
                onChange={(e) => setAffiliation(e.target.value)}
                placeholder="e.g., School of Environment, Tsinghua Univ."
                className="w-full h-9 px-3 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void generateDraft(letterType)}
                className="w-full h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#9CCBA8] rounded-full whitespace-nowrap nature-btn"
              >
                {loading ? (
                  <SproutLoader inline label={isEn ? 'Drafting...' : '生成中...'} />
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Regenerate' : '重新生成'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-[#ECC4C0] bg-[#FBEAE8] px-4 py-3 text-xs text-[#A83834] flex items-start gap-2 font-medium">
              <AlertCircle className="w-4 h-4 text-[#A83834] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {loading && !result && (
            <SproutLoader
              label={
                isEn
                  ? `Drafting professional English ${letterType === 'cover-letter' ? 'Cover Letter' : 'Pre-submission Inquiry'}...`
                  : `正在起草专业英文 ${letterType === 'cover-letter' ? 'Cover Letter' : 'Pre-submission Inquiry'}...`
              }
              sublabel={
                isEn
                  ? 'Tailoring academic tone to your abstract and journal scope.'
                  : '正在结合论文摘要与目标期刊定位润色学术表达。'
              }
            />
          )}

          {result && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-[#233026]">
                    {isEn ? 'Email / Letter Subject (English)' : '主题行（Subject · 英文）'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('subject')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] hover:text-[#1E3D2E] bg-[#EAEFE6] hover:bg-[#DCE5D7] px-2.5 py-1 rounded-full nature-btn"
                  >
                    {copiedKey === 'subject' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        <span className="text-[#15803D]">{isEn ? 'Copied' : '已复制主题'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Copy Subject' : '复制主题'}</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="px-4 py-2.5 rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] text-sm font-semibold text-[#233026] select-all">
                  {result.subject}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-[#233026]">
                    {isEn ? 'Draft Body (Academic English)' : '信件正文（专业英文草稿）'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('all')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] px-3 py-1 rounded-full nature-btn"
                  >
                    {copiedKey === 'all' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Copied Full Draft' : '已复制完整草稿'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Copy Full Draft' : '一键复制完整草稿'}</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-4 rounded-2xl border border-[#E2D9C5] bg-white text-sm text-[#233026] whitespace-pre-wrap font-sans leading-relaxed select-all">
                  {result.body}
                </pre>
              </div>

              <div className="rounded-2xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 space-y-2 text-xs text-[#3B4A3E]">
                <div>
                  <span className="font-bold text-[#233026]">
                    {isEn ? 'Drafting Strategy: ' : '撰写要点说明：'}
                  </span>
                  {result.chineseSummary}
                </div>
                {result.tips && result.tips.length > 0 && (
                  <ul className="list-disc pl-4 space-y-1 text-[#636E5E]">
                    {result.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

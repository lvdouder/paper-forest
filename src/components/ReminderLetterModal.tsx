import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import { AppLanguage, ReminderLetterResponse, SubmissionRecord } from '../types';
import { buildAiRequestHeaders } from '../utils/apiKeyStorage';
import { getLatestEvent, getStatusMeta } from '../utils/submissionUtils';
import { SproutLoader } from './CuteNatureUI';

interface ReminderLetterModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  userApiKey: string;
  onRequireApiKey: (notice?: string) => void;
  manuscriptTitle: string;
  record: SubmissionRecord | null;
  daysStalled: number;
  onClose: () => void;
}

export const ReminderLetterModal: React.FC<ReminderLetterModalProps> = ({
  isOpen,
  lang,
  userApiKey,
  onRequireApiKey,
  manuscriptTitle,
  record,
  daysStalled,
  onClose,
}) => {
  const [authorName, setAuthorName] = useState('');
  const [tone, setTone] = useState<'polite' | 'formal' | 'urgent-polite'>('polite');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReminderLetterResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<'subject' | 'all' | null>(null);

  const isEn = lang === 'en';
  const latestEvent = record ? getLatestEvent(record) : null;

  const generateLetter = async (selectedTone = tone) => {
    if (!record) return;
    if (!userApiKey.trim()) {
      onClose();
      onRequireApiKey();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/reminder-letter', {
        method: 'POST',
        headers: buildAiRequestHeaders(userApiKey),
        body: JSON.stringify({
          manuscriptTitle,
          journalName: record.journalName,
          specialIssueName: record.isSpecialIssue ? record.specialIssueName : undefined,
          manuscriptId: record.manuscriptId,
          currentStatus: latestEvent ? getStatusMeta(latestEvent.status).value : 'Under Review',
          statusDate: latestEvent?.date,
          daysStalled,
          authorName,
          tone: selectedTone,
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
            (isEn ? 'Failed to generate status inquiry email.' : '生成催稿信失败，请稍后重试。')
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
    if (isOpen && record) {
      setResult(null);
      setError(null);
      setCopiedKey(null);
      void generateLetter('polite');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, record?.id]);

  if (!isOpen || !record) return null;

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
      // Fallback silent ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#233026]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-modal-title"
    >
      <div className="nature-card rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EAE2D2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[#2F5D46]" />
            </span>
            <div className="min-w-0">
              <h2 id="reminder-modal-title" className="text-base font-extrabold text-[#233026]">
                {isEn ? 'Polite Status Inquiry Email' : '生成国际期刊礼貌催稿信'}
              </h2>
              <p className="text-xs text-[#636E5E] mt-0.5 truncate">
                {record.journalName}
                {record.manuscriptId ? ` · ${record.manuscriptId}` : ''} ·{' '}
                {isEn ? 'Stalled for ' : '当前阶段已停滞 '}
                <span className="font-mono-tabular font-bold text-[#A83834]">
                  {isEn ? `${daysStalled} days` : `${daysStalled} 天`}
                </span>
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
          {/* Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl p-4">
            <div className="sm:col-span-5">
              <label
                htmlFor="reminder-author"
                className="block text-xs font-bold text-[#233026] mb-1"
              >
                {isEn ? 'Corresponding Author (Optional)' : '通讯作者英文署名（选填）'}
              </label>
              <input
                id="reminder-author"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="e.g., Dr. Wei Zhang"
                className="w-full h-9 px-3 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="reminder-tone"
                className="block text-xs font-bold text-[#233026] mb-1"
              >
                {isEn ? 'Email Tone' : '邮件语气'}
              </label>
              <select
                id="reminder-tone"
                value={tone}
                onChange={(e) =>
                  setTone(e.target.value as 'polite' | 'formal' | 'urgent-polite')
                }
                className="w-full h-9 px-3 text-xs text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
              >
                <option value="polite">
                  {isEn ? 'Warm & Polite (Recommended)' : '温和谦逊（推荐）'}
                </option>
                <option value="formal">
                  {isEn ? 'Formal & Dignified' : '正式庄重（顶刊适用）'}
                </option>
                <option value="urgent-polite">
                  {isEn ? 'Tactfully Mention Deadline' : '委婉提及毕业/结题时间'}
                </option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void generateLetter(tone)}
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
                  ? 'Drafting a courteous English status inquiry email...'
                  : '正在结合稿件编号与停滞周期起草英文礼貌催稿信...'
              }
              sublabel={
                isEn
                  ? 'Keeping the tone respectful, concise, and editor-friendly.'
                  : '正在调整措辞，确保语气得体克制、符合国际期刊礼仪。'
              }
            />
          )}

          {result && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-[#233026]">
                    {isEn ? 'Email Subject (English)' : '邮件主题（Subject）'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('subject')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] hover:text-[#1E3D2E] bg-[#EAEFE6] hover:bg-[#DCE5D7] px-2.5 py-1 rounded-full nature-btn"
                  >
                    {copiedKey === 'subject' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        <span className="text-[#15803D]">
                          {isEn ? 'Copied' : '已复制主题'}
                        </span>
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
                    {isEn ? 'Email Body (Academic English)' : '邮件正文（专业英文草稿）'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('all')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] px-3 py-1 rounded-full nature-btn"
                  >
                    {copiedKey === 'all' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Copied Full Email' : '已复制完整邮件'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Copy Full Email' : '一键复制完整邮件'}</span>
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
                    {isEn ? 'Tone & Guidance: ' : '中文要点说明：'}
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

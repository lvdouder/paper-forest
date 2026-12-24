import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  GitMerge,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getRejectionTagLabel } from '../i18n/translations';
import {
  AppLanguage,
  RejectionTag,
  StatusEvent,
  SubmissionRecord,
  SubmissionStatus,
} from '../types';
import {
  createId,
  getLatestEvent,
  getStatusMeta,
  getTodayISO,
  normalizeJournalKey,
  REJECTION_TAG_OPTIONS,
  sortEventsChronologically,
  SUBMISSION_STATUS_OPTIONS,
} from '../utils/submissionUtils';
import { buildAiRequestHeaders } from '../utils/apiKeyStorage';
import { SproutLoader } from './CuteNatureUI';

export interface SubmissionModalInitialData {
  record?: SubmissionRecord;
  prefill?: {
    journalName: string;
    isSpecialIssue: boolean;
    specialIssueName?: string;
  };
}

export interface SubmissionSavePayload {
  mode: 'create' | 'edit' | 'merge';
  targetRecordId?: string;
  record: SubmissionRecord;
}

interface ParsedSubmissionResponse {
  journalName: string;
  manuscriptId: string;
  status: SubmissionStatus;
  date: string;
  events: Array<{ status: SubmissionStatus; date: string; note?: string }>;
  isSpecialIssue: boolean;
  specialIssueName: string;
  tags: RejectionTag[];
  summary: string;
}

interface SubmissionModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  userApiKey: string;
  onRequireApiKey: (notice?: string) => void;
  initialData: SubmissionModalInitialData | null;
  existingSubmissions: SubmissionRecord[];
  onClose: () => void;
  onSave: (payload: SubmissionSavePayload) => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read text file'));
    reader.readAsText(file, 'utf-8');
  });
}

function normalizeManuscriptId(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9]/g, '').trim();
}

export const SubmissionModal: React.FC<SubmissionModalProps> = ({
  isOpen,
  lang,
  userApiKey,
  onRequireApiKey,
  initialData,
  existingSubmissions,
  onClose,
  onSave,
}) => {
  const isEn = lang === 'en';

  // Manual Form States
  const [journalName, setJournalName] = useState('');
  const [isSpecialIssue, setIsSpecialIssue] = useState(false);
  const [specialIssueName, setSpecialIssueName] = useState('');
  const [manuscriptId, setManuscriptId] = useState('');
  const [events, setEvents] = useState<StatusEvent[]>([]);
  const [rejectionTags, setRejectionTags] = useState<RejectionTag[]>([]);
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  // AI Highlighting State
  const [aiFilledFields, setAiFilledFields] = useState<Set<string>>(new Set());

  // Left Import Window (File / Text) State
  const [fileDragActive, setFileDragActive] = useState(false);
  const [fileParsing, setFileParsing] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [fileParseSuccess, setFileParseSuccess] = useState<string | null>(null);
  const [fileParseError, setFileParseError] = useState<string | null>(null);
  const [textPasteMode, setTextPasteMode] = useState(false);
  const [pastedRawText, setPastedRawText] = useState('');

  // Right Import Window (Screenshot / Clipboard Paste) State
  const [imgDragActive, setImgDragActive] = useState(false);
  const [imgParsing, setImgParsing] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [previewImageName, setPreviewImageName] = useState<string | null>(null);
  const [imgParseSuccess, setImgParseSuccess] = useState<string | null>(null);
  const [imgParseError, setImgParseError] = useState<string | null>(null);

  // Merge Decision State ('merge' vs 'new')
  const [mergeStrategy, setMergeStrategy] = useState<'merge' | 'new'>('merge');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const isEdit = Boolean(initialData?.record);

  // Reset modal state whenever opened
  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    setAiFilledFields(new Set());
    setFileParsing(false);
    setUploadedFileName(null);
    setFileParseSuccess(null);
    setFileParseError(null);
    setTextPasteMode(false);
    setPastedRawText('');
    setImgParsing(false);
    setPreviewImageUrl(null);
    setPreviewImageName(null);
    setImgParseSuccess(null);
    setImgParseError(null);
    setMergeStrategy('merge');

    if (initialData?.record) {
      const rec = initialData.record;
      setJournalName(rec.journalName);
      setIsSpecialIssue(rec.isSpecialIssue);
      setSpecialIssueName(rec.specialIssueName ?? '');
      setManuscriptId(rec.manuscriptId ?? '');
      setEvents(
        rec.events.length > 0
          ? sortEventsChronologically(rec.events)
          : [{ id: createId('ev'), status: 'Submitted', date: getTodayISO(), note: '' }]
      );
      setRejectionTags(rec.rejectionTags);
      setNotes(rec.notes);
    } else {
      setJournalName(initialData?.prefill?.journalName ?? '');
      setIsSpecialIssue(initialData?.prefill?.isSpecialIssue ?? false);
      setSpecialIssueName(initialData?.prefill?.specialIssueName ?? '');
      setManuscriptId('');
      setEvents([
        {
          id: createId('ev'),
          status: 'Submitted',
          date: getTodayISO(),
          note: '',
        },
      ]);
      setRejectionTags([]);
      setNotes('');
    }
  }, [isOpen, initialData]);

  // Smart matching against existing submission records (by Manuscript ID first, then Journal Name)
  const matchedExisting = useMemo(() => {
    if (isEdit) return null;
    const normId = normalizeManuscriptId(manuscriptId);
    const normJournal = normalizeJournalKey(journalName);

    if (normId.length >= 4) {
      const byId = existingSubmissions.find(
        (sub) => sub.manuscriptId && normalizeManuscriptId(sub.manuscriptId) === normId
      );
      if (byId) return { record: byId, matchBy: 'manuscriptId' as const };
    }

    if (normJournal.length >= 3) {
      const byJournal = existingSubmissions.find((sub) => {
        const subKey = normalizeJournalKey(sub.journalName);
        return (
          subKey === normJournal ||
          (normJournal.length > 6 && (subKey.includes(normJournal) || normJournal.includes(subKey)))
        );
      });
      if (byJournal) return { record: byJournal, matchBy: 'journalName' as const };
    }

    return null;
  }, [isEdit, manuscriptId, journalName, existingSubmissions]);

  // Apply Gemini extraction response to lower manual form & highlight AI-filled fields
  const applyParsedResult = useCallback((parsed: ParsedSubmissionResponse) => {
    const filled = new Set<string>();

    if (parsed.journalName) {
      setJournalName(parsed.journalName);
      filled.add('journalName');
    }
    if (parsed.manuscriptId) {
      setManuscriptId(parsed.manuscriptId);
      filled.add('manuscriptId');
    }
    if (parsed.isSpecialIssue) {
      setIsSpecialIssue(true);
      filled.add('isSpecialIssue');
      if (parsed.specialIssueName) {
        setSpecialIssueName(parsed.specialIssueName);
        filled.add('specialIssueName');
      }
    }

    if (Array.isArray(parsed.events) && parsed.events.length > 0) {
      const mappedEvents: StatusEvent[] = sortEventsChronologically(
        parsed.events.map((ev) => ({
          id: createId('ev'),
          status: ev.status,
          date: ev.date || getTodayISO(),
          note: ev.note || '',
        }))
      );
      setEvents(mappedEvents);
      filled.add('status');
      filled.add('date');
      filled.add('events');
    } else if (parsed.status || parsed.date) {
      setEvents([
        {
          id: createId('ev'),
          status: parsed.status || 'Submitted',
          date: parsed.date || getTodayISO(),
          note: '',
        },
      ]);
      if (parsed.status) filled.add('status');
      if (parsed.date) filled.add('date');
    }

    if (Array.isArray(parsed.tags) && parsed.tags.length > 0) {
      setRejectionTags(parsed.tags);
      filled.add('rejectionTags');
    }

    if (parsed.summary) {
      setNotes(parsed.summary);
      filled.add('notes');
    }

    setAiFilledFields(filled);
    setValidationError(null);
  }, []);

  // Backend multimodal parse caller
  const callParseApi = useCallback(
    async (
      payload: {
        sourceType: 'image' | 'pdf' | 'docx' | 'text';
        mimeType?: string;
        base64Data?: string;
        textContent?: string;
        fileName?: string;
      },
      channel: 'file' | 'image'
    ) => {
      if (!userApiKey.trim()) {
        onRequireApiKey(
          isEn
            ? 'Please enter your own free Gemini API Key first to use AI screenshot/document parsing. Manual entry below is always free.'
            : '请先填入您自己的免费 Gemini API Key 以启用 AI 截图/文档解析功能（下方手动填写无需 API Key，可直接免费使用）。'
        );
        return;
      }

      if (channel === 'file') {
        setFileParsing(true);
        setFileParseError(null);
        setFileParseSuccess(null);
      } else {
        setImgParsing(true);
        setImgParseError(null);
        setImgParseSuccess(null);
      }

      try {
        const res = await fetch('/api/parse-submission', {
          method: 'POST',
          headers: buildAiRequestHeaders(userApiKey),
          body: JSON.stringify({ ...payload, lang }),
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
              (isEn
                ? 'AI parsing failed. Check file clarity and retry.'
                : 'AI 解析失败，请检查文件清晰度或重试。')
          );
        }
        const parsed = data as ParsedSubmissionResponse;
        applyParsedResult(parsed);

        const extractedCount = [
          parsed.journalName,
          parsed.manuscriptId,
          parsed.status,
          parsed.date,
          parsed.summary,
        ].filter(Boolean).length;

        const msg = isEn
          ? parsed.events?.length > 1
            ? `Parsed ${parsed.events.length} timeline events and auto-filled the form below`
            : `Extracted ${extractedCount} key fields and auto-filled the form below`
          : parsed.events?.length > 1
            ? `解析完成，已提取 ${parsed.events.length} 个状态节点并回填表单`
            : `解析完成，已识别 ${extractedCount} 项核心字段并回填下方表单`;

        if (channel === 'file') {
          setFileParseSuccess(msg);
        } else {
          setImgParseSuccess(msg);
        }
      } catch (err) {
        const errMsg =
          err instanceof Error
            ? err.message
            : isEn
              ? 'Parsing request failed. Please retry.'
              : '解析请求失败，请重试。';
        if (channel === 'file') {
          setFileParseError(errMsg);
        } else {
          setImgParseError(errMsg);
        }
      } finally {
        if (channel === 'file') {
          setFileParsing(false);
        } else {
          setImgParsing(false);
        }
      }
    },
    [applyParsedResult, lang, isEn, userApiKey, onRequireApiKey]
  );

  // Process uploaded document (.pdf, .txt, .eml, .docx)
  const handleProcessDocumentFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      setUploadedFileName(file.name);
      setFileParseError(null);
      setFileParseSuccess(null);

      try {
        if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
          const base64Data = await readFileAsBase64(file);
          await callParseApi(
            {
              sourceType: 'pdf',
              mimeType: 'application/pdf',
              base64Data,
              fileName: file.name,
            },
            'file'
          );
        } else if (
          lower.endsWith('.docx') ||
          file.type ===
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ) {
          const base64Data = await readFileAsBase64(file);
          await callParseApi(
            {
              sourceType: 'docx',
              mimeType: file.type,
              base64Data,
              fileName: file.name,
            },
            'file'
          );
        } else if (
          lower.endsWith('.txt') ||
          lower.endsWith('.eml') ||
          lower.endsWith('.md') ||
          lower.endsWith('.html') ||
          file.type.startsWith('text/') ||
          file.type === 'message/rfc822'
        ) {
          const textContent = await readFileAsText(file);
          await callParseApi(
            {
              sourceType: 'text',
              textContent,
              fileName: file.name,
            },
            'file'
          );
        } else if (lower.endsWith('.doc')) {
          setFileParseError(
            isEn
              ? 'Legacy .doc format is not supported directly. Please save as .docx/.pdf or switch to "Paste Text".'
              : '旧版 .doc 二进制格式暂不支持直接解析，请另存为 .docx / .pdf，或点击右上角“粘贴文本”直接粘贴正文。'
          );
        } else {
          setFileParseError(
            isEn
              ? 'Unsupported file type. Please upload .pdf, .docx, .txt, or .eml.'
              : '不支持的文件格式，请上传 .pdf、.docx、.txt 或 .eml 文件。'
          );
        }
      } catch (err) {
        setFileParseError(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to read file. Please retry.'
              : '读取文件失败，请重试。'
        );
      }
    },
    [callParseApi, isEn]
  );

  // Process uploaded or pasted image (.png, .jpg, .webp)
  const handleProcessImageFile = useCallback(
    async (file: File, labelName?: string) => {
      if (!file.type.startsWith('image/')) {
        setImgParseError(
          isEn
            ? 'Please upload or paste a PNG / JPG / WebP screenshot.'
            : '请上传或粘贴 PNG / JPG / WebP 格式的截图。'
        );
        return;
      }

      const displayName =
        labelName || file.name || (isEn ? 'clipboard-screenshot.png' : '剪贴板截图.png');
      setPreviewImageName(displayName);
      setImgParseError(null);
      setImgParseSuccess(null);

      try {
        const base64Data = await readFileAsBase64(file);
        const mimeType = file.type || 'image/png';
        setPreviewImageUrl(`data:${mimeType};base64,${base64Data}`);
        await callParseApi(
          {
            sourceType: 'image',
            mimeType,
            base64Data,
            fileName: displayName,
          },
          'image'
        );
      } catch (err) {
        setImgParseError(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to read screenshot. Please retry.'
              : '读取截图失败，请重试。'
        );
      }
    },
    [callParseApi, isEn]
  );

  // Listen to Ctrl+V / Cmd+V paste events anywhere inside the modal for clipboard screenshots
  useEffect(() => {
    if (!isOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            void handleProcessImageFile(
              blob,
              isEn
                ? `Clipboard Screenshot (${new Date().toLocaleTimeString()})`
                : `剪贴板截图 (${new Date().toLocaleTimeString()})`
            );
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, handleProcessImageFile, isEn]);

  if (!isOpen) return null;

  const clearFieldAiBadge = (field: string) => {
    setAiFilledFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  };

  const handleAddEvent = () => {
    const last = events[events.length - 1];
    const nextStatusMap: Partial<Record<SubmissionStatus, SubmissionStatus>> = {
      Submitted: 'With Editor',
      'With Editor': 'Under Review',
      'Under Review': 'Major Revision',
      'Major Revision': 'Minor Revision',
      'Minor Revision': 'Accepted',
    };
    const suggestedStatus: SubmissionStatus =
      (last && nextStatusMap[last.status]) || 'Under Review';

    setEvents((prev) => [
      ...prev,
      {
        id: createId('ev'),
        status: suggestedStatus,
        date: getTodayISO(),
        note: '',
      },
    ]);
  };

  const handleUpdateEvent = (
    id: string,
    patch: Partial<Pick<StatusEvent, 'status' | 'date' | 'note'>>
  ) => {
    setEvents((prev) => prev.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev)));
    if (patch.status) clearFieldAiBadge('status');
    if (patch.date) clearFieldAiBadge('date');
  };

  const handleRemoveEvent = (id: string) => {
    if (events.length <= 1) return;
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
  };

  const handleToggleTag = (tag: RejectionTag) => {
    setRejectionTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
    clearFieldAiBadge('rejectionTags');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalName.trim()) {
      setValidationError(isEn ? 'Please enter the journal name.' : '请填写期刊名称。');
      return;
    }
    const validEvents = events.filter((ev) => ev.date.trim());
    if (validEvents.length === 0) {
      setValidationError(
        isEn
          ? 'Please keep at least one status node with a valid date.'
          : '请至少保留一个包含有效日期的状态节点。'
      );
      return;
    }

    const sanitizedEvents = sortEventsChronologically(
      validEvents.map((ev) => ({
        ...ev,
        note: ev.note?.trim() || undefined,
      }))
    );

    const shouldMerge = Boolean(matchedExisting && !isEdit && mergeStrategy === 'merge');

    const record: SubmissionRecord = {
      id: initialData?.record?.id ?? createId('sub'),
      journalName: journalName.trim(),
      isSpecialIssue,
      specialIssueName: isSpecialIssue ? specialIssueName.trim() || undefined : undefined,
      manuscriptId: manuscriptId.trim() || undefined,
      events: sanitizedEvents,
      rejectionTags,
      notes: notes.trim(),
      createdAt: initialData?.record?.createdAt ?? new Date().toISOString(),
    };

    onSave({
      mode: isEdit ? 'edit' : shouldMerge ? 'merge' : 'create',
      targetRecordId: shouldMerge ? matchedExisting?.record.id : undefined,
      record,
    });
    onClose();
  };

  const renderAiTag = (fieldKey: string) =>
    aiFilledFields.has(fieldKey) ? (
      <span className="ml-1.5 inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-bold bg-[#EAEFE6] text-[#2A523E] border border-[#CBD6C5] rounded-full">
        <Sparkles className="w-2.5 h-2.5" />
        {isEn ? 'AI Parsed' : 'AI 已识别'}
      </span>
    ) : null;

  const aiInputClass = (fieldKey: string) =>
    aiFilledFields.has(fieldKey)
      ? 'border-[#2F5D46] bg-[#EAEFE6]/35 ring-1 ring-[#CBD6C5]'
      : 'border-[#E2D9C5] bg-white';

  const latestMatchedEv = matchedExisting ? getLatestEvent(matchedExisting.record) : null;
  const latestMatchedMeta = latestMatchedEv ? getStatusMeta(latestMatchedEv.status) : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#233026]/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-modal-title"
    >
      <div className="nature-card rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#EAE2D2] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="submission-modal-title" className="text-base font-extrabold text-[#233026] flex items-center gap-1.5">
              <span aria-hidden="true">🌱</span>
              <span>
                {isEdit
                  ? isEn
                    ? 'Edit Submission Record & Timeline'
                    : '编辑投稿记录与状态时间轴'
                  : isEn
                    ? 'Add / Update Submission Record'
                    : '新增 / 更新投稿记录'}
              </span>
            </h2>
            <p className="text-xs text-[#636E5E] mt-0.5">
              {isEn
                ? 'Upload a decision letter or press Ctrl+V / Cmd+V to paste a portal screenshot for instant AI extraction, or enter manually below'
                : '支持直接上传决定书文件或 Ctrl+V / Cmd+V 粘贴系统截图由 AI 自动填表，也可直接手动录入与微调'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] shrink-0 nature-btn"
            aria-label={isEn ? 'Close modal' : '关闭窗口'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1">
          {/* TOP AREA: Dual Smart Multimodal Import Windows */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Window 1: Left — File Upload & Text Paste Recognition */}
            <section className="rounded-3xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-[#2F5D46] shrink-0" />
                  <h3 className="text-xs font-extrabold text-[#233026]">
                    {isEn ? 'Document / Email Parsing' : '文件上传识别'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTextPasteMode((prev) => !prev);
                    setFileParseError(null);
                  }}
                  className="text-[11px] font-bold text-[#2A523E] hover:text-[#1E3D2E] bg-[#EAEFE6] hover:bg-[#DCE5D7] px-2.5 py-1 rounded-full whitespace-nowrap nature-btn"
                >
                  {textPasteMode
                    ? isEn
                      ? 'Back to File Upload'
                      : '返回文件上传'
                    : isEn
                      ? 'Paste Email / Text'
                      : '粘贴邮件 / Word 文本'}
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.eml,.docx,.doc,application/pdf,text/plain,message/rfc822"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleProcessDocumentFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {textPasteMode ? (
                <div className="flex flex-col gap-2 flex-1">
                  <textarea
                    rows={4}
                    value={pastedRawText}
                    onChange={(e) => setPastedRawText(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Paste submission confirmation email, rejection notice, or revision decision letter text...'
                        : '直接粘贴投稿确认邮件、拒稿信或修回决定书正文（中英文均可）...'
                    }
                    className="w-full p-3 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] resize-none flex-1"
                  />
                  <button
                    type="button"
                    disabled={fileParsing || !pastedRawText.trim()}
                    onClick={() =>
                      void callParseApi(
                        {
                          sourceType: 'text',
                          textContent: pastedRawText,
                          fileName: 'pasted-email.txt',
                        },
                        'file'
                      )
                    }
                    className="h-9 px-4 rounded-full bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#9CCBA8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all nature-btn"
                  >
                    {fileParsing ? (
                      <SproutLoader inline label={isEn ? 'Parsing text...' : '正在解析文本...'} />
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Extract Fields with AI' : 'AI 智能提取投稿字段'}</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !fileParsing && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !fileParsing) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setFileDragActive(true);
                  }}
                  onDragLeave={() => setFileDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setFileDragActive(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleProcessDocumentFile(f);
                  }}
                  className={`flex-1 min-h-[128px] rounded-2xl border-2 border-dashed p-4 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                    fileDragActive
                      ? 'border-[#2F5D46] bg-[#EAEFE6]/70'
                      : 'border-[#CBBF9F] bg-white hover:border-[#2F5D46] hover:bg-[#F6F2E8]'
                  }`}
                >
                  {fileParsing ? (
                    <SproutLoader
                      compact
                      label={uploadedFileName || (isEn ? 'Parsing file...' : '正在解析文件...')}
                      sublabel={
                        isEn ? 'Extracting submission fields...' : '正在解析文件内容...'
                      }
                    />
                  ) : (
                    <>
                      <Upload className="w-5 h-5 text-[#2F5D46] mb-2" />
                      <div className="text-xs font-bold text-[#233026]">
                        {isEn
                          ? 'Drag & drop or click to upload decision letter / email'
                          : '拖拽或点击上传决定书 / 确认函 / 邮件'}
                      </div>
                      <div className="text-[11px] text-[#636E5E] mt-1">
                        {isEn
                          ? 'Supports .pdf · .docx · .txt · .eml'
                          : '支持 .pdf · .docx · .txt · .eml'}
                      </div>
                      {uploadedFileName && (
                        <div className="mt-2 px-3 py-0.5 rounded-full bg-[#EAEFE6] text-[11px] font-mono text-[#2A523E] truncate max-w-[260px]">
                          {isEn ? `Uploaded: ${uploadedFileName}` : `已上传：${uploadedFileName}`}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {fileParseSuccess && (
                <div className="text-[11px] text-[#15803D] bg-[#DCFCE7] border border-[#BBF7D0] rounded-2xl px-3 py-2 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{fileParseSuccess}</span>
                </div>
              )}
              {fileParseError && (
                <div className="text-[11px] text-[#A83834] bg-[#FBEAE8] border border-[#ECC4C0] rounded-2xl px-3 py-2 flex items-start gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{fileParseError}</span>
                </div>
              )}
            </section>

            {/* Window 2: Right — Screenshot Upload / Ctrl+V Clipboard Paste Recognition */}
            <section className="rounded-3xl border border-[#E2D9C5] bg-[#FAF7F0] p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-[#2F5D46] shrink-0" />
                  <h3 className="text-xs font-extrabold text-[#233026]">
                    {isEn ? 'Screenshot Upload / Paste' : '截图上传 / 粘贴识别'}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#636E5E] bg-white border border-[#E2D9C5] px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  <ClipboardPaste className="w-3 h-3 text-[#2F5D46]" />
                  <span>{isEn ? 'Ctrl+V / Cmd+V Ready' : 'Ctrl+V / Cmd+V 直接粘贴'}</span>
                </span>
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleProcessImageFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => !imgParsing && imageInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !imgParsing) {
                    e.preventDefault();
                    imageInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setImgDragActive(true);
                }}
                onDragLeave={() => setImgDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setImgDragActive(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void handleProcessImageFile(f);
                }}
                className={`relative flex-1 min-h-[128px] rounded-2xl border-2 border-dashed p-3 flex flex-col items-center justify-center text-center transition-all cursor-pointer overflow-hidden ${
                  imgDragActive
                    ? 'border-[#2F5D46] bg-[#EAEFE6]/70'
                    : 'border-[#CBBF9F] bg-white hover:border-[#2F5D46] hover:bg-[#F6F2E8]'
                }`}
              >
                {previewImageUrl ? (
                  <div className="w-full flex items-center gap-3 text-left">
                    <img
                      src={previewImageUrl}
                      alt={isEn ? 'Screenshot preview' : '投稿系统或邮件截图预览'}
                      className="w-24 h-20 object-cover rounded-2xl border border-[#E2D9C5] shrink-0 bg-[#F6F2E8]"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-xs font-bold text-[#233026] truncate">
                        {previewImageName}
                      </div>
                      {imgParsing ? (
                        <div className="text-[11px] font-bold text-[#2A523E]">
                          <SproutLoader
                            inline
                            label={
                              isEn ? 'Reading journal & status...' : '正在识别截图中的期刊与状态...'
                            }
                          />
                        </div>
                      ) : (
                        <div className="text-[11px] text-[#636E5E]">
                          {isEn
                            ? 'Click to replace or press Ctrl+V to paste a new screenshot'
                            : '点击区域可重新上传，或直接 Ctrl+V 替换截图'}
                        </div>
                      )}
                    </div>
                  </div>
                ) : imgParsing ? (
                  <SproutLoader
                    compact
                    label={isEn ? 'Parsing screenshot...' : '正在解析截图...'}
                  />
                ) : (
                  <>
                    <ImageIcon className="w-5 h-5 text-[#2F5D46] mb-2" />
                    <div className="text-xs font-bold text-[#233026]">
                      {isEn
                        ? 'Drag, click, or press Ctrl+V / Cmd+V to paste screenshot'
                        : '拖拽、点击上传或按 Ctrl+V / Cmd+V 粘贴截图'}
                    </div>
                    <div className="text-[11px] text-[#636E5E] mt-1">
                      {isEn
                        ? 'Works with Editorial Manager / ScholarOne portals & emails (PNG/JPG/WebP)'
                        : '支持 Editorial Manager / ScholarOne 系统截图或邮件截图（PNG/JPG/WebP）'}
                    </div>
                  </>
                )}
              </div>

              {imgParseSuccess && (
                <div className="text-[11px] text-[#15803D] bg-[#DCFCE7] border border-[#BBF7D0] rounded-2xl px-3 py-2 flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{imgParseSuccess}</span>
                </div>
              )}
              {imgParseError && (
                <div className="text-[11px] text-[#A83834] bg-[#FBEAE8] border border-[#ECC4C0] rounded-2xl px-3 py-2 flex items-start gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{imgParseError}</span>
                </div>
              )}
            </section>
          </div>

          {/* BOTTOM AREA: Window 3 — Always-Accessible Manual Entry & Review Form */}
          <form
            id="submission-record-form"
            onSubmit={handleSubmit}
            className="rounded-3xl border border-[#E2D9C5] bg-white p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EAE2D2]">
              <div>
                <h3 className="text-sm font-extrabold text-[#233026]">
                  {isEn ? 'Manual Entry & Review' : '手动录入与核对修改'}
                </h3>
                <p className="text-xs text-[#636E5E] mt-0.5">
                  {isEn
                    ? 'Fill in directly or verify AI-highlighted fields before saving'
                    : '可直接手动填写，或在上方 AI 识别后核对浅绿高亮字段并微调'}
                </p>
              </div>
              {aiFilledFields.size > 0 && (
                <span className="inline-flex items-center gap-1 px-3 py-1 text-xs font-bold bg-[#EAEFE6] text-[#2A523E] border border-[#CBD6C5] rounded-full">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isEn
                      ? `AI auto-filled ${aiFilledFields.size} field(s) — please verify`
                      : `AI 已自动回填 ${aiFilledFields.size} 项，请核对后保存`}
                  </span>
                </span>
              )}
            </div>

            {validationError && (
              <div className="rounded-2xl border border-[#ECC4C0] bg-[#FBEAE8] px-4 py-2.5 text-xs font-medium text-[#A83834]">
                {validationError}
              </div>
            )}

            {/* Journal Name, Manuscript ID, Special Issue */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sub-journal-name"
                  className="flex items-center text-xs font-bold text-[#233026] mb-1.5"
                >
                  <span>
                    {isEn ? 'Journal Name' : '期刊名称'} <span className="text-[#A83834]">*</span>
                  </span>
                  {renderAiTag('journalName')}
                </label>
                <input
                  id="sub-journal-name"
                  type="text"
                  value={journalName}
                  onChange={(e) => {
                    setJournalName(e.target.value);
                    clearFieldAiBadge('journalName');
                  }}
                  placeholder="e.g., Building and Environment"
                  className={`w-full h-10 px-3.5 text-sm text-[#233026] placeholder:text-[#8B9282] border rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] ${aiInputClass('journalName')}`}
                />
              </div>

              <div>
                <label
                  htmlFor="sub-ms-id"
                  className="flex items-center text-xs font-bold text-[#233026] mb-1.5"
                >
                  <span>
                    {isEn ? 'Manuscript ID (Optional)' : '稿件编号 Manuscript ID（选填）'}
                  </span>
                  {renderAiTag('manuscriptId')}
                </label>
                <input
                  id="sub-ms-id"
                  type="text"
                  value={manuscriptId}
                  onChange={(e) => {
                    setManuscriptId(e.target.value);
                    clearFieldAiBadge('manuscriptId');
                  }}
                  placeholder="e.g., BAE-D-26-04182 / GRL-2026-1042"
                  className={`w-full h-10 px-3.5 text-sm font-mono text-[#233026] placeholder:text-[#8B9282] border rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] ${aiInputClass('manuscriptId')}`}
                />
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                <div className="sm:col-span-5">
                  <label
                    className={`inline-flex items-center gap-2.5 w-full h-10 px-3.5 rounded-2xl border cursor-pointer select-none ${
                      aiFilledFields.has('isSpecialIssue')
                        ? 'border-[#2F5D46] bg-[#EAEFE6]/50'
                        : 'border-[#E2D9C5] bg-[#FAF7F0]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSpecialIssue}
                      onChange={(e) => {
                        setIsSpecialIssue(e.target.checked);
                        clearFieldAiBadge('isSpecialIssue');
                      }}
                      className="w-4 h-4 rounded border-[#CBBF9F] accent-[#2F5D46]"
                    />
                    <span className="text-xs font-semibold text-[#233026]">
                      {isEn ? 'Special Issue Submission' : '特刊投稿（Special Issue）'}
                    </span>
                    {renderAiTag('isSpecialIssue')}
                  </label>
                </div>

                {isSpecialIssue && (
                  <div className="sm:col-span-7">
                    <div className="relative">
                      <input
                        id="sub-si-name"
                        type="text"
                        value={specialIssueName}
                        onChange={(e) => {
                          setSpecialIssueName(e.target.value);
                          clearFieldAiBadge('specialIssueName');
                        }}
                        placeholder={
                          isEn ? 'Enter Special Issue title (optional)' : '输入特刊主题名称（选填）'
                        }
                        className={`w-full h-10 px-3.5 text-sm text-[#233026] placeholder:text-[#8B9282] border rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] ${aiInputClass('specialIssueName')}`}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Status & Date Timeline Section */}
            <div className="border-t border-[#EAE2D2] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center flex-wrap gap-1">
                  <h4 className="text-xs font-extrabold text-[#233026]">
                    {events.length > 1
                      ? isEn
                        ? 'Status Timeline Nodes (Chronological)'
                        : '状态变更时间轴节点（按日期排序）'
                      : isEn
                        ? 'Current Status & Date'
                        : '当前状态与状态日期'}
                  </h4>
                  {renderAiTag('status')}
                  {renderAiTag('date')}
                </div>
                <button
                  type="button"
                  onClick={handleAddEvent}
                  className="h-8 px-3.5 inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap nature-btn"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Add Status Node' : '添加状态节点'}</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {events.map((ev, idx) => (
                  <div
                    key={ev.id}
                    className={`grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-2xl border ${
                      aiFilledFields.has('status') || aiFilledFields.has('events')
                        ? 'border-[#2F5D46] bg-[#EAEFE6]/30'
                        : 'border-[#E2D9C5] bg-[#FAF7F0]'
                    }`}
                  >
                    <div className="sm:col-span-4">
                      <select
                        value={ev.status}
                        onChange={(e) =>
                          handleUpdateEvent(ev.id, {
                            status: e.target.value as SubmissionStatus,
                          })
                        }
                        aria-label={isEn ? `Node ${idx + 1} status` : `节点 ${idx + 1} 状态`}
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
                        value={ev.date}
                        onChange={(e) =>
                          handleUpdateEvent(ev.id, { date: e.target.value })
                        }
                        aria-label={isEn ? `Node ${idx + 1} date` : `节点 ${idx + 1} 日期`}
                        className="w-full h-9 px-3 text-xs font-mono-tabular text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={ev.note ?? ''}
                        onChange={(e) =>
                          handleUpdateEvent(ev.id, { note: e.target.value })
                        }
                        placeholder={
                          isEn
                            ? 'Optional note (e.g., 2 reviewers accepted)'
                            : '节点说明（选填，如审稿人已接单）'
                        }
                        className="w-full h-9 px-3 text-xs text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={events.length <= 1}
                        onClick={() => handleRemoveEvent(ev.id)}
                        title={isEn ? 'Remove node' : '删除该状态节点'}
                        className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#8B9282] hover:text-[#A83834] hover:bg-[#FBEAE8] disabled:opacity-30 disabled:pointer-events-none"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Rejection / Retrospective Tags */}
            <div className="border-t border-[#EAE2D2] pt-4">
              <div className="flex items-center mb-2.5">
                <span className="text-xs font-extrabold text-[#233026]">
                  {isEn
                    ? 'Rejection / Retrospective Tags (Auto-fed into next-round AI matching)'
                    : '拒稿 / 复盘原因标签（多选，将自动注入下轮 AI 选刊提示词）'}
                </span>
                {renderAiTag('rejectionTags')}
              </div>
              <div className="flex flex-wrap gap-2">
                {REJECTION_TAG_OPTIONS.map((tag) => {
                  const active = rejectionTags.includes(tag);
                  const display = getRejectionTagLabel(tag, lang);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`h-8 px-3.5 text-xs font-semibold rounded-full border transition-all whitespace-nowrap nature-btn ${
                        active
                          ? 'bg-[#FBEAE8] text-[#A83834] border-[#ECC4C0]'
                          : 'bg-white text-[#636E5E] border-[#E2D9C5] hover:border-[#2F5D46] hover:text-[#233026]'
                      }`}
                    >
                      {active ? `✓ ${display}` : display}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Reviewer Comments / Notes */}
            <div>
              <label
                htmlFor="sub-notes"
                className="flex items-center text-xs font-extrabold text-[#233026] mb-1.5"
              >
                <span>{isEn ? 'Editorial / Reviewer Summary & Notes' : '审稿意见 / 备注总结'}</span>
                {renderAiTag('notes')}
              </label>
              <textarea
                id="sub-notes"
                rows={3}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  clearFieldAiBadge('notes');
                }}
                placeholder={
                  isEn
                    ? 'Record key editor comments, reviewer feedback, or takeaways; AI auto-summarizes uploaded decision letters in English...'
                    : '记录编辑决定要点、审稿人质疑或复盘总结；上传拒稿/修回信后 AI 将自动生成简明中文总结...'
                }
                className={`w-full px-3.5 py-2.5 text-sm text-[#233026] border rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282] resize-y ${aiInputClass('notes')}`}
              />
            </div>

            {/* Smart Merge Notice Banner */}
            {matchedExisting && !isEdit && (
              <div className="rounded-2xl border border-[#CBD6C5] bg-[#EAEFE6]/60 p-4 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-[#233026]">
                  <GitMerge className="w-4 h-4 text-[#2F5D46] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 leading-relaxed">
                    <div className="font-bold">
                      {isEn
                        ? `Existing record found for "${matchedExisting.record.journalName}". ${
                            mergeStrategy === 'merge'
                              ? 'This update will append as a new timeline node.'
                              : 'Will be saved as a separate new submission round.'
                          }`
                        : `检测到已有《${matchedExisting.record.journalName}》的投稿记录，${
                            mergeStrategy === 'merge'
                              ? '将把本次状态作为新节点追加到该轮时间轴中。'
                              : '当前已切换为新建一轮独立投稿记录。'
                          }`}
                    </div>
                    <div className="text-[11px] text-[#2A523E]">
                      {isEn ? 'Matched by: ' : '匹配依据：'}
                      {matchedExisting.matchBy === 'manuscriptId'
                        ? isEn
                          ? `Manuscript ID (${matchedExisting.record.manuscriptId})`
                          : `相同稿件编号 (${matchedExisting.record.manuscriptId})`
                        : isEn
                          ? 'Journal Name'
                          : '相同期刊名称'}
                      {latestMatchedMeta
                        ? isEn
                          ? ` · Current status: ${latestMatchedMeta.emoji} ${latestMatchedMeta.value} (${matchedExisting.record.events.length} nodes)`
                          : ` · 已有记录当前状态：${latestMatchedMeta.emoji} ${latestMatchedMeta.shortLabel}（共 ${matchedExisting.record.events.length} 个节点）`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pl-6">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#233026] cursor-pointer">
                    <input
                      type="radio"
                      name="merge-strategy"
                      value="merge"
                      checked={mergeStrategy === 'merge'}
                      onChange={() => setMergeStrategy('merge')}
                      className="accent-[#2F5D46]"
                    />
                    <span>
                      {isEn
                        ? 'Append to existing timeline (Recommended)'
                        : '追加到已有记录的时间轴（推荐）'}
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#636E5E] cursor-pointer">
                    <input
                      type="radio"
                      name="merge-strategy"
                      value="new"
                      checked={mergeStrategy === 'new'}
                      onChange={() => setMergeStrategy('new')}
                      className="accent-[#2F5D46]"
                    />
                    <span>
                      {isEn
                        ? 'Create a separate submission round (e.g., resubmission)'
                        : '新建一轮独立投稿记录（如二投/重投）'}
                    </span>
                  </label>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-6 py-4 border-t border-[#EAE2D2] bg-[#FAF7F0] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#636E5E] hidden sm:inline">
            {isEn
              ? 'Saving immediately refreshes your Transfer Path and Stage Duration Timeline'
              : '保存后自动同步刷新右侧「多轮转投流转路径图」与「阶段耗时时间轴」'}
          </span>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-semibold text-[#636E5E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full nature-btn"
            >
              {isEn ? 'Cancel' : '取消'}
            </button>
            <button
              type="submit"
              form="submission-record-form"
              className="h-9 px-5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full transition-all whitespace-nowrap nature-btn nature-primary-shadow"
            >
              {isEdit
                ? isEn
                  ? 'Save Changes'
                  : '保存修改'
                : matchedExisting && mergeStrategy === 'merge'
                  ? isEn
                    ? 'Save & Append to Timeline'
                    : '确认保存并追加到该轮时间轴'
                  : isEn
                    ? 'Confirm & Save'
                    : '确认保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

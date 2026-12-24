/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  FileSearch,
  FolderPlus,
  Layers,
  Plus,
  X,
} from 'lucide-react';
import { AcademicForestView } from './components/AcademicForestView';
import { ApiKeyModal } from './components/ApiKeyModal';
import { CongratsModal } from './components/CongratsModal';
import { DraftLetterModal, DraftLetterTarget } from './components/DraftLetterModal';
import {
  BackupExportMode,
  ExportBackupModal,
  ParsedBackupPayload,
} from './components/ExportBackupModal';
import { WaitingSeedIllustration } from './components/ForestPlants';
import { JournalVaultDrawer } from './components/JournalVaultDrawer';
import { ManuscriptPanel } from './components/ManuscriptPanel';
import { NoKeyGuideModal } from './components/NoKeyGuideModal';
import { PublishedPaperPayload } from './components/PlantPublishedModal';
import { RecommendationPanels } from './components/RecommendationPanels';
import { ReminderLetterModal } from './components/ReminderLetterModal';
import { SubmissionChecklistPanel } from './components/SubmissionChecklistPanel';
import {
  SubmissionModal,
  SubmissionModalInitialData,
  SubmissionSavePayload,
} from './components/SubmissionModal';
import { TopBar } from './components/TopBar';
import { TrackingDashboard } from './components/TrackingDashboard';
import {
  ActiveResultTab,
  AppLanguage,
  JournalChecklistRecord,
  JournalCredential,
  JournalRecommendation,
  ManuscriptInput,
  PaperProject,
  RecommendationResult,
  StatusEvent,
  StoredVault,
  StoredVaultEntry,
  SubmissionRecord,
} from './types';
import {
  buildAiRequestHeaders,
  clearUserGeminiApiKey,
  loadUserGeminiApiKey,
  saveUserGeminiApiKey,
} from './utils/apiKeyStorage';
import {
  buildChecklistPrompt,
  buildJournalRecommendPrompt,
  copyTextToClipboard,
  getDemoRecommendation,
} from './utils/noKeyToolkit';
import {
  computeEffectiveExcludedJournals,
  computeProjectStats,
  createId,
  getLatestEvent,
  getStatusMeta,
  getTodayISO,
  isJournalPureEsci,
  normalizeJournalKey,
  normalizePublishedDateToISO,
  sortEventsChronologically,
} from './utils/submissionUtils';
import {
  createVerifierBlob,
  decryptStoredEntries,
  deriveVaultKey,
  encryptCredentialsForStorage,
  generateSaltBase64,
  loadStoredVault,
  saveStoredVault,
  verifyVaultKey,
} from './utils/vaultCrypto';

const APP_VERSION = 'v1.2';
const APP_UPDATED_AT = '2026-12-24';

const STORAGE_KEY = 'paper_forest_workspace_v1';
const LANG_STORAGE_KEY = 'pubpilot_lang_v1';
const SHOW_CAS_EN_STORAGE_KEY = 'pubpilot_show_cas_en_v1';

interface StoredWorkspace {
  activeProjectId: string | null;
  projects: PaperProject[];
}

function createEmptyManuscriptInput(): ManuscriptInput {
  return {
    title: '',
    abstract: '',
    keywords: '',
    references: '',
    discipline: '',
    primaryDisciplines: [],
    interdisciplinaryFocus: [],
    targetIndexes: ['SCIE（含原SCI）'],
    excludePureEsci: false,
    casPartitions: [],
    jcrPartitions: [],
    preferCasTop: false,
    avoidWarningJournals: true,
    targetPartition: '不限分区',
    oaPreference: '不限（传统/OA均可）',
    speedPriority: '均衡（影响力与速度兼顾）',
    recommendCount: 9,
    autoExcludeSubmitted: true,
    excludedJournals: [],
    unexcludedSubmittedJournals: [],
  };
}

function createBlankProject(
  name: string,
  inputPatch?: Partial<ManuscriptInput>
): PaperProject {
  const now = new Date().toISOString();
  return {
    id: createId('proj'),
    name,
    createdAt: now,
    updatedAt: now,
    input: {
      ...createEmptyManuscriptInput(),
      ...inputPatch,
    },
    recommendation: null,
    submissions: [],
  };
}

const EMPTY_SUBMISSIONS: SubmissionRecord[] = [];

function isVictoryStatus(status?: string): boolean {
  return status === 'Accepted' || status === 'Published';
}

function loadInitialLang(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'zh';
}

function loadInitialShowCasInEn(): boolean {
  try {
    return localStorage.getItem(SHOW_CAS_EN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function normalizeProject(raw: PaperProject): PaperProject {
  const input = raw.input ?? ({} as ManuscriptInput);
  return {
    ...raw,
    input: {
      title: input.title ?? '',
      abstract: input.abstract ?? '',
      keywords: input.keywords ?? '',
      references: input.references ?? '',
      discipline: input.discipline ?? '',
      primaryDisciplines: Array.isArray(input.primaryDisciplines)
        ? input.primaryDisciplines
        : [],
      interdisciplinaryFocus: Array.isArray(input.interdisciplinaryFocus)
        ? input.interdisciplinaryFocus
        : [],
      targetIndexes: Array.isArray(input.targetIndexes)
        ? input.targetIndexes
        : ['SCIE（含原SCI）'],
      excludePureEsci: Boolean(input.excludePureEsci),
      casPartitions: Array.isArray(input.casPartitions) ? input.casPartitions : [],
      jcrPartitions: Array.isArray(input.jcrPartitions) ? input.jcrPartitions : [],
      preferCasTop: Boolean(input.preferCasTop),
      avoidWarningJournals:
        typeof input.avoidWarningJournals === 'boolean'
          ? input.avoidWarningJournals
          : true,
      targetPartition: input.targetPartition ?? '不限分区',
      oaPreference: input.oaPreference ?? '不限（传统/OA均可）',
      speedPriority: input.speedPriority ?? '均衡（影响力与速度兼顾）',
      recommendCount:
        input.recommendCount === 6 ||
        input.recommendCount === 9 ||
        input.recommendCount === 12
          ? input.recommendCount
          : 9,
      autoExcludeSubmitted:
        typeof input.autoExcludeSubmitted === 'boolean'
          ? input.autoExcludeSubmitted
          : true,
      excludedJournals: Array.isArray(input.excludedJournals)
        ? input.excludedJournals.filter(
            (n): n is string => typeof n === 'string' && Boolean(n.trim())
          )
        : [],
      unexcludedSubmittedJournals: Array.isArray(input.unexcludedSubmittedJournals)
        ? input.unexcludedSubmittedJournals.filter(
            (n): n is string => typeof n === 'string' && Boolean(n.trim())
          )
        : [],
    },
    submissions: Array.isArray(raw.submissions) ? raw.submissions : [],
    hasShownCongratsPrompt: Boolean(raw.hasShownCongratsPrompt),
    checklists:
      raw.checklists && typeof raw.checklists === 'object' ? raw.checklists : {},
    activeChecklistJournal:
      typeof raw.activeChecklistJournal === 'string'
        ? raw.activeChecklistJournal
        : undefined,
  };
}

function loadInitialWorkspace(): StoredWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredWorkspace>;
      if (Array.isArray(parsed.projects)) {
        const normalizedProjects = parsed.projects.map(normalizeProject);
        if (normalizedProjects.length === 0) {
          return { activeProjectId: null, projects: [] };
        }
        const validActive = normalizedProjects.some(
          (p) => p.id === parsed.activeProjectId
        )
          ? parsed.activeProjectId!
          : normalizedProjects[0].id;
        return {
          activeProjectId: validActive,
          projects: normalizedProjects,
        };
      }
    }
  } catch {
    // Fall back to clean empty state on corrupted localStorage
  }

  return {
    activeProjectId: null,
    projects: [],
  };
}

function toDisplayCredentials(vault: StoredVault): JournalCredential[] {
  return vault.entries.map((entry) => ({
    id: entry.id,
    journalName: entry.journalName,
    portalUrl: entry.portalUrl ?? '',
    platform: entry.platform ?? 'Editorial Manager',
    username: entry.username ?? '',
    password: vault.lockEnabled ? '' : (entry.password ?? ''),
    encryptedPassword: entry.encryptedPassword,
    orcidLogin: Boolean(entry.orcidLogin),
    notes: entry.notes ?? '',
    updatedAt: entry.updatedAt ?? new Date().toISOString(),
  }));
}

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(loadInitialLang);
  const [showCasInEn, setShowCasInEn] = useState<boolean>(loadInitialShowCasInEn);
  const [workspace, setWorkspace] = useState<StoredWorkspace>(loadInitialWorkspace);
  const [activeTab, setActiveTab] = useState<ActiveResultTab>('journals');
  const [isRecommending, setIsRecommending] = useState(false);
  const [isLoadingMoreJournals, setIsLoadingMoreJournals] = useState(false);
  const [isDetectingDisciplines, setIsDetectingDisciplines] = useState(false);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Global Journal Vault state (strictly isolated from projects and never sent to Gemini APIs)
  const [storedVault, setStoredVault] = useState<StoredVault>(loadStoredVault);
  const [vaultEntries, setVaultEntries] = useState<JournalCredential[]>(() =>
    toDisplayCredentials(storedVault)
  );
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [forestOpen, setForestOpen] = useState(false);
  const [firstPaperName, setFirstPaperName] = useState('');
  const [vaultPrefillJournal, setVaultPrefillJournal] = useState<string | null>(null);
  const [vaultEditId, setVaultEditId] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const [submissionModalOpen, setSubmissionModalOpen] = useState(false);
  const [submissionModalData, setSubmissionModalData] =
    useState<SubmissionModalInitialData | null>(null);

  const [reminderState, setReminderState] = useState<{
    open: boolean;
    record: SubmissionRecord | null;
    daysStalled: number;
  }>({ open: false, record: null, daysStalled: 0 });

  const [draftLetterState, setDraftLetterState] = useState<{
    open: boolean;
    target: DraftLetterTarget | null;
  }>({ open: false, target: null });

  // BYOK User Gemini API Key (persisted strictly in browser localStorage; excluded from JSON exports)
  const [userApiKey, setUserApiKey] = useState<string>(loadUserGeminiApiKey);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [apiKeyModalNotice, setApiKeyModalNotice] = useState<string | null>(null);
  const [copiedXhsId, setCopiedXhsId] = useState(false);
  const [congratsState, setCongratsState] = useState<{
    open: boolean;
    journalName?: string;
    paperTitle?: string;
  }>({ open: false });
  const [checklistOfficialUrlHint, setChecklistOfficialUrlHint] = useState<string | undefined>(
    undefined
  );

  // Zero-friction No-Key modal & memory-only Demo Preview states (never persisted to localStorage)
  const [noKeyGuideState, setNoKeyGuideState] = useState<{
    open: boolean;
    context: 'recommend' | 'checklist';
    checklistJournalName?: string;
    checklistGuideText?: string;
  }>({ open: false, context: 'recommend' });
  const [isDemoRecommendActive, setIsDemoRecommendActive] = useState(false);
  const [demoExcludedKeys, setDemoExcludedKeys] = useState<Set<string>>(() => new Set());
  const [checklistDemoTriggerToken, setChecklistDemoTriggerToken] = useState(0);

  const isEn = lang === 'en';
  // Regional metrics linkage: always show CAS in ZH mode; optional switch in EN mode
  const showCasMetrics = lang === 'zh' || showCasInEn;
  const isVaultLocked = storedVault.lockEnabled && !vaultKey;
  const hasUserApiKey = Boolean(userApiKey.trim());

  const defaultApiKeyRequiredNotice = isEn
    ? 'Please enter your own free Gemini API Key first to enable AI journal matching.'
    : '请先填入您自己的免费 Gemini API Key 以启用 AI 选刊功能';

  const handleOpenApiKeyModal = (notice: string | null = null) => {
    setApiKeyModalNotice(notice);
    setApiKeyModalOpen(true);
  };

  const handleRequireApiKey = (customNotice?: string) => {
    handleOpenApiKeyModal(customNotice || defaultApiKeyRequiredNotice);
  };

  const handleSaveUserApiKey = (nextKey: string) => {
    const cleaned = saveUserGeminiApiKey(nextKey);
    setUserApiKey(cleaned);
    setApiKeyModalNotice(null);
    setRecommendError(null);
    setDetectError(null);
    showToast(
      isEn
        ? 'Gemini API Key saved locally — AI features are ready!'
        : '已保存您的 Gemini API Key 至本地，AI 功能已就绪！'
    );
  };

  const handleClearUserApiKey = () => {
    clearUserGeminiApiKey();
    setUserApiKey('');
    showToast(
      isEn
        ? 'Cleared locally saved Gemini API Key.'
        : '已清除本地保存的 Gemini API Key'
    );
  };

  // Persist workspace to localStorage on every state update
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [workspace]);

  // Persist language & EN CAS toggle preference
  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
      document.title =
        lang === 'en'
          ? 'Paper Forest — Academic Journal Matching & Submission Tracker'
          : '种刊 Paper Forest — 智能学术选刊与投稿追踪工作台';
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(SHOW_CAS_EN_STORAGE_KEY, String(showCasInEn));
    } catch {
      // Ignore storage errors
    }
  }, [showCasInEn]);

  // Auto-dismiss transient toast
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeProject = useMemo<PaperProject | null>(() => {
    if (workspace.projects.length === 0) return null;
    return (
      workspace.projects.find((p) => p.id === workspace.activeProjectId) ??
      workspace.projects[0] ??
      null
    );
  }, [workspace]);

  const emptyInput = useMemo(() => createEmptyManuscriptInput(), []);
  const currentInput = activeProject ? activeProject.input : emptyInput;
  const currentSubmissions = activeProject ? activeProject.submissions : EMPTY_SUBMISSIONS;

  const effectiveExcludedEntries = useMemo(
    () => computeEffectiveExcludedJournals(currentInput, currentSubmissions),
    [currentInput, currentSubmissions]
  );

  const excludedJournalKeys = useMemo(
    () => new Set(effectiveExcludedEntries.map((entry) => entry.normalizedKey)),
    [effectiveExcludedEntries]
  );

  const trackingStats = useMemo(
    () => computeProjectStats(currentSubmissions),
    [currentSubmissions]
  );

  const totalSubmissionsCount = useMemo(
    () => workspace.projects.reduce((sum, proj) => sum + proj.submissions.length, 0),
    [workspace.projects]
  );

  // Deduplicated journal suggestions across all projects (submissions + recommendations)
  const journalSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    const pushName = (name?: string) => {
      const trimmed = (name || '').trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(trimmed);
      }
    };
    for (const proj of workspace.projects) {
      for (const sub of proj.submissions) pushName(sub.journalName);
      if (proj.recommendation) {
        for (const j of proj.recommendation.journals) pushName(j.name);
        for (const si of proj.recommendation.specialIssues) pushName(si.journalName);
      }
    }
    return list;
  }, [workspace.projects]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  const handleCopyRecommendPrompt = async () => {
    const promptText = buildJournalRecommendPrompt(
      currentInput,
      currentSubmissions,
      lang,
      showCasMetrics
    );
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      showToast(
        isEn
          ? 'Tailored prompt copied! Paste directly into DeepSeek / Kimi / ChatGPT / Gemini Web.'
          : '已复制专属提示词！直接粘贴到 DeepSeek / Kimi / ChatGPT / Gemini 网页版即可使用'
      );
    } else {
      showToast(
        isEn ? 'Copy failed, please try again.' : '复制失败，请稍后重试',
        'error'
      );
    }
  };

  const handleCopyChecklistPromptFromGuide = async (
    journalName: string,
    guideText: string
  ) => {
    const promptText = buildChecklistPrompt(
      journalName,
      guideText,
      currentInput.title || activeProject?.name || '',
      lang
    );
    const ok = await copyTextToClipboard(promptText);
    if (ok) {
      showToast(
        isEn
          ? 'Tailored prompt copied! Paste directly into DeepSeek / Kimi / ChatGPT / Gemini Web.'
          : '已复制专属提示词！直接粘贴到 DeepSeek / Kimi / ChatGPT / Gemini 网页版即可使用'
      );
    } else {
      showToast(
        isEn ? 'Copy failed, please try again.' : '复制失败，请稍后重试',
        'error'
      );
    }
  };

  const handleActivateDemoRecommend = () => {
    setIsDemoRecommendActive(true);
    setDemoExcludedKeys(new Set());
    setForestOpen(false);
    setRecommendError(null);
    if (activeTab === 'tracking' || activeTab === 'checklist') {
      setActiveTab('journals');
    }
    showToast(
      isEn
        ? 'Demo preview loaded — zero API cost, never touches your real records'
        : '已加载示例预览效果，不会影响您的真实论文记录'
    );
  };

  const handleClearDemoRecommend = () => {
    setIsDemoRecommendActive(false);
    setDemoExcludedKeys(new Set());
  };

  const handleExcludeDemoJournal = (journalName: string) => {
    const cleaned = journalName.trim();
    const key = normalizeJournalKey(cleaned);
    if (!cleaned || !key) return;
    setDemoExcludedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    showToast(
      isEn
        ? `Hidden "${cleaned}" in demo preview (real records unaffected)`
        : `已在示例预览中排除「${cleaned}」（不影响您的真实论文记录）`
    );
  };

  const handleActivateDemoChecklist = () => {
    setForestOpen(false);
    setActiveTab('checklist');
    setChecklistDemoTriggerToken((prev) => prev + 1);
  };

  const handleCopyXhsId = async () => {
    const xhsId = 'leyu_lyu';
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(xhsId);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = xhsId;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedXhsId(true);
      window.setTimeout(() => setCopiedXhsId(false), 1800);
      showToast(
        isEn
          ? 'Copied Xiaohongshu ID (leyu_lyu) — search in Xiaohongshu to find me'
          : '已复制小红书号，去小红书搜索即可找到我'
      );
    } catch {
      showToast(
        isEn ? 'Copy failed — ID: leyu_lyu' : '复制失败，请手动搜索小红书号：leyu_lyu',
        'error'
      );
    }
  };

  // Global Journal Vault Persistence & AES-GCM Handlers
  const persistVault = (nextVault: StoredVault) => {
    setStoredVault(nextVault);
    saveStoredVault(nextVault);
  };

  const handleSaveVaultEntry = async (entry: JournalCredential, isEdit: boolean) => {
    const nextEntries = isEdit
      ? vaultEntries.map((item) => (item.id === entry.id ? entry : item))
      : [entry, ...vaultEntries];

    setVaultEntries(nextEntries);
    if (storedVault.lockEnabled && vaultKey) {
      const encrypted = await encryptCredentialsForStorage(nextEntries, vaultKey);
      persistVault({
        ...storedVault,
        entries: encrypted,
      });
    } else {
      const plainEntries: StoredVaultEntry[] = nextEntries.map((item) => ({
        id: item.id,
        journalName: item.journalName,
        portalUrl: item.portalUrl,
        platform: item.platform,
        username: item.username,
        password: item.password,
        orcidLogin: item.orcidLogin,
        notes: item.notes,
        updatedAt: item.updatedAt,
      }));
      persistVault({
        version: 1,
        lockEnabled: false,
        entries: plainEntries,
      });
    }
    setVaultPrefillJournal(null);
    setVaultEditId(null);
    showToast(
      isEdit
        ? isEn
          ? `Updated credentials for "${entry.journalName}"`
          : `已更新「${entry.journalName}」的投稿账号`
        : isEn
          ? `Saved credentials for "${entry.journalName}"`
          : `已保存「${entry.journalName}」的投稿账号`
    );
  };

  const handleDeleteVaultEntry = async (id: string) => {
    const nextEntries = vaultEntries.filter((item) => item.id !== id);
    setVaultEntries(nextEntries);
    persistVault({
      ...storedVault,
      entries: storedVault.entries.filter((item) => item.id !== id),
    });
    showToast(isEn ? 'Journal account deleted' : '已删除该期刊账号记录');
  };

  const handleEnableVaultLock = async (passphrase: string) => {
    const salt = generateSaltBase64();
    const key = await deriveVaultKey(passphrase, salt);
    const verifier = await createVerifierBlob(key);
    const encrypted = await encryptCredentialsForStorage(vaultEntries, key);
    persistVault({
      version: 1,
      lockEnabled: true,
      salt,
      verifier,
      entries: encrypted,
    });
    setVaultKey(key);
    showToast(
      isEn
        ? 'Vault Lock enabled — passwords are now AES-GCM encrypted locally'
        : '已开启保险箱主密码，密码字段已通过 Web Crypto AES-GCM 本地加密保存'
    );
  };

  const handleUnlockVault = async (passphrase: string): Promise<boolean> => {
    if (!storedVault.lockEnabled || !storedVault.salt || !storedVault.verifier) {
      return true;
    }
    const key = await deriveVaultKey(passphrase, storedVault.salt);
    const valid = await verifyVaultKey(storedVault.verifier, key);
    if (!valid) return false;

    const decrypted = await decryptStoredEntries(storedVault.entries, key);
    setVaultEntries(decrypted);
    setVaultKey(key);
    showToast(isEn ? 'Journal Vault unlocked' : '期刊账号库已解锁');
    return true;
  };

  const handleLockVaultNow = () => {
    setVaultKey(null);
    setVaultEntries((prev) => prev.map((item) => ({ ...item, password: '' })));
    showToast(isEn ? 'Journal Vault locked' : '期刊账号库已立即锁定');
  };

  const handleDisableVaultLock = async () => {
    if (isVaultLocked) return;
    const plainEntries: StoredVaultEntry[] = vaultEntries.map((item) => ({
      id: item.id,
      journalName: item.journalName,
      portalUrl: item.portalUrl,
      platform: item.platform,
      username: item.username,
      password: item.password,
      orcidLogin: item.orcidLogin,
      notes: item.notes,
      updatedAt: item.updatedAt,
    }));
    persistVault({
      version: 1,
      lockEnabled: false,
      entries: plainEntries,
    });
    setVaultKey(null);
    showToast(isEn ? 'Vault Lock removed' : '已关闭保险箱密码保护');
  };

  const handleOpenVaultGeneral = () => {
    setVaultPrefillJournal(null);
    setVaultEditId(null);
    setVaultOpen(true);
  };

  const handleOpenVaultPrefill = (journalName: string) => {
    setVaultEditId(null);
    setVaultPrefillJournal(journalName);
    setVaultOpen(true);
  };

  const handleOpenVaultEdit = (entryId: string) => {
    setVaultPrefillJournal(null);
    setVaultEditId(entryId);
    setVaultOpen(true);
  };

  const updateActiveProject = (updater: (proj: PaperProject) => PaperProject) => {
    if (!activeProject) return;
    const targetId = activeProject.id;
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === targetId
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      ),
    }));
  };

  // Project Management Handlers
  const handleSelectProject = (id: string) => {
    setWorkspace((prev) => ({ ...prev, activeProjectId: id }));
    setRecommendError(null);
    setForestOpen(false);
    setIsDemoRecommendActive(false);
    setDemoExcludedKeys(new Set());
  };

  const handleJumpToProjectTimeline = (projectId: string) => {
    setWorkspace((prev) => ({ ...prev, activeProjectId: projectId }));
    setActiveTab('tracking');
    setRecommendError(null);
    setForestOpen(false);
    setIsDemoRecommendActive(false);
  };

  const ensureActiveProjectExists = () => {
    if (workspace.projects.length > 0) return;
    const defaultName = isEn ? 'My First Manuscript' : '我的第一篇论文';
    const created = createBlankProject(defaultName);
    setWorkspace({
      activeProjectId: created.id,
      projects: [created],
    });
  };

  const handlePlantFirstSubmission = () => {
    ensureActiveProjectExists();
    setForestOpen(false);
    setActiveTab('tracking');
    setSubmissionModalData(null);
    setSubmissionModalOpen(true);
  };

  const handleCreateFirstPaperQuick = (customName?: string) => {
    const trimmed = (customName ?? '').trim();
    const projectName = trimmed || (isEn ? 'My First Manuscript' : '我的第一篇论文');
    handleCreateProject(projectName);
    setFirstPaperName('');
  };

  const handleCreateProject = (name: string) => {
    const newProj = createBlankProject(name);
    setWorkspace((prev) => ({
      activeProjectId: newProj.id,
      projects: [newProj, ...prev.projects],
    }));
    setActiveTab('journals');
    setForestOpen(false);
    setIsDemoRecommendActive(false);
    setDemoExcludedKeys(new Set());
    setRecommendError(null);
    setDetectError(null);
    showToast(isEn ? `Created project "${name}"` : `已新建论文项目「${name}」`);
  };

  const handleRenameProject = (id: string, newName: string) => {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === id ? { ...p, name: newName, updatedAt: new Date().toISOString() } : p
      ),
    }));
    showToast(isEn ? 'Project name updated' : '项目名称已更新');
  };

  const handleDeleteProject = (id: string) => {
    setWorkspace((prev) => {
      const remaining = prev.projects.filter((p) => p.id !== id);
      const nextActive =
        remaining.length === 0
          ? null
          : prev.activeProjectId === id
            ? remaining[0].id
            : prev.activeProjectId;
      return {
        activeProjectId: nextActive,
        projects: remaining,
      };
    });
    showToast(isEn ? 'Project deleted' : '已删除论文项目');
  };

  // Direct-Plant Published Paper Handlers (Academic Forest <-> Paper Projects sync)
  const handlePlantPublishedPaper = (payload: PublishedPaperPayload): string => {
    const now = new Date().toISOString();
    const recordId = createId('sub');
    const publishedDateISO = normalizePublishedDateToISO(payload.publishedDate);
    const noteText = isEn
      ? `Directly planted published paper (${payload.publishedDate || publishedDateISO.slice(0, 4)})`
      : `已发表成果直种入林（${payload.publishedDate || publishedDateISO.slice(0, 4)}）`;

    const publishedRecord: SubmissionRecord = {
      id: recordId,
      journalName: payload.journalName,
      isSpecialIssue: false,
      isDirectPublished: true,
      publishedDate: payload.publishedDate || publishedDateISO.slice(0, 4),
      publishedTags: payload.publishedTags,
      doiOrUrl: payload.doiOrUrl || undefined,
      rejectionTags: [],
      notes: '',
      createdAt: now,
      events: [
        {
          id: createId('ev'),
          status: 'Published',
          date: publishedDateISO,
          note: noteText,
        },
      ],
    };

    const newProj = createBlankProject(payload.title, {
      title: payload.title,
    });
    newProj.submissions = [publishedRecord];
    // Past published papers planted directly should never trigger the acceptance congrats modal
    newProj.hasShownCongratsPrompt = true;

    setWorkspace((prev) => ({
      activeProjectId: prev.activeProjectId ?? newProj.id,
      projects: [newProj, ...prev.projects],
    }));

    showToast(
      isEn
        ? `Planted "${payload.title}" as a blooming forest tree!`
        : `已将《${payload.title}》种成学术森林大树！`
    );

    return `${newProj.id}__${recordId}`;
  };

  const handleUpdatePublishedPaper = (
    projectId: string,
    recordId: string,
    payload: PublishedPaperPayload
  ) => {
    const now = new Date().toISOString();
    const publishedDateISO = normalizePublishedDateToISO(payload.publishedDate);

    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((proj) => {
        if (proj.id !== projectId) return proj;
        const isOnlyRecord = proj.submissions.length <= 1;
        return {
          ...proj,
          name: isOnlyRecord ? payload.title : proj.name,
          input: isOnlyRecord
            ? { ...proj.input, title: payload.title }
            : proj.input,
          updatedAt: now,
          submissions: proj.submissions.map((sub) => {
            if (sub.id !== recordId) return sub;
            const updatedEvents = sub.events.map((ev) =>
              ev.status === 'Published' ? { ...ev, date: publishedDateISO } : ev
            );
            return {
              ...sub,
              journalName: payload.journalName,
              publishedDate: payload.publishedDate || publishedDateISO.slice(0, 4),
              publishedTags: payload.publishedTags,
              doiOrUrl: payload.doiOrUrl || undefined,
              events: sortEventsChronologically(updatedEvents),
            };
          }),
        };
      }),
    }));

    showToast(isEn ? 'Published paper updated' : '已更新已发表论文信息');
  };

  const handleRemovePlantFromForest = (
    projectId: string,
    recordId: string,
    isDirectPublished?: boolean
  ) => {
    setWorkspace((prev) => {
      const targetProj = prev.projects.find((p) => p.id === projectId);
      if (!targetProj) return prev;

      const shouldRemoveProject =
        Boolean(isDirectPublished) &&
        !targetProj.recommendation &&
        targetProj.submissions.length <= 1;

      if (shouldRemoveProject) {
        const remaining = prev.projects.filter((p) => p.id !== projectId);
        const nextActive =
          remaining.length === 0
            ? null
            : prev.activeProjectId === projectId
              ? remaining[0].id
              : prev.activeProjectId;
        return {
          activeProjectId: nextActive,
          projects: remaining,
        };
      }

      return {
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === projectId
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                submissions: p.submissions.filter((s) => s.id !== recordId),
              }
            : p
        ),
      };
    });

    showToast(isEn ? 'Removed tree from forest' : '已从学术森林移除该记录');
  };

  // Export & Import JSON Backup (Gemini API Key is NEVER exported; plaintext vault passwords excluded by default)
  const handleConfirmExport = (mode: BackupExportMode) => {
    const payload: Record<string, unknown> = {
      app: 'Paper Forest',
      version: 1,
      exportedAt: new Date().toISOString(),
      activeProjectId: workspace.activeProjectId,
      projects: workspace.projects,
    };

    if (mode === 'with-vault-safe') {
      if (storedVault.lockEnabled) {
        payload.vault = storedVault;
      } else {
        payload.vault = {
          version: 1,
          lockEnabled: false,
          entries: storedVault.entries.map((entry) => ({
            id: entry.id,
            journalName: entry.journalName,
            portalUrl: entry.portalUrl,
            platform: entry.platform,
            username: entry.username,
            password: '',
            orcidLogin: entry.orcidLogin,
            notes: entry.notes,
            updatedAt: entry.updatedAt,
          })),
        };
      }
    } else if (mode === 'with-vault-full') {
      payload.vault = storedVault;
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `paperforest-backup-${getTodayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(
      mode === 'projects-only'
        ? isEn
          ? `Exported backup (${workspace.projects.length} manuscript(s), API Key excluded)`
          : `已导出备份文件（共 ${workspace.projects.length} 篇论文项目，不含 API Key）`
        : isEn
          ? `Exported ${workspace.projects.length} manuscript(s) and Journal Vault backup`
          : `已导出 ${workspace.projects.length} 篇论文项目及期刊账号库备份`
    );
  };

  const handleConfirmImport = (parsed: ParsedBackupPayload) => {
    const normalizedImported = parsed.projects.map(normalizeProject);
    const nextActiveId =
      normalizedImported.length === 0
        ? null
        : typeof parsed.activeProjectId === 'string' &&
            normalizedImported.some((p) => p.id === parsed.activeProjectId)
          ? parsed.activeProjectId
          : normalizedImported[0].id;

    setWorkspace({
      activeProjectId: nextActiveId,
      projects: normalizedImported,
    });

    let restoredVaultCount = 0;
    if (parsed.vault && Array.isArray(parsed.vault.entries)) {
      const importedVault: StoredVault = {
        version: 1,
        lockEnabled: Boolean(parsed.vault.lockEnabled),
        salt: parsed.vault.salt,
        verifier: parsed.vault.verifier,
        entries: parsed.vault.entries,
      };
      persistVault(importedVault);
      setVaultKey(null);
      setVaultEntries(toDisplayCredentials(importedVault));
      restoredVaultCount = importedVault.entries.length;
    }

    showToast(
      restoredVaultCount > 0
        ? isEn
          ? `Restored ${normalizedImported.length} manuscript(s) and ${restoredVaultCount} Journal Vault record(s)`
          : `已恢复 ${normalizedImported.length} 篇论文项目与 ${restoredVaultCount} 条期刊账号记录`
        : isEn
          ? `Restored ${normalizedImported.length} manuscript project(s) & Academic Forest`
          : `已成功导入 ${normalizedImported.length} 篇论文项目并刷新学术森林`
    );
  };

  // Manuscript Input Change (auto-creates first project smoothly if user starts typing in empty state)
  const handleChangeInput = (patch: Partial<ManuscriptInput>) => {
    if (!activeProject) {
      const autoName =
        patch.title?.trim().slice(0, 60) ||
        (isEn ? 'My First Manuscript' : '我的第一篇论文');
      const created = createBlankProject(autoName, patch);
      setWorkspace({
        activeProjectId: created.id,
        projects: [created],
      });
      return;
    }

    updateActiveProject((proj) => ({
      ...proj,
      input: { ...proj.input, ...patch },
    }));
  };

  // AI Auto-Detect Primary & Interdisciplinary Disciplines
  const handleDetectDisciplines = async () => {
    if (!userApiKey.trim()) {
      setNoKeyGuideState({ open: true, context: 'recommend' });
      return;
    }

    if (!activeProject || (!activeProject.input.title.trim() && !activeProject.input.abstract.trim())) {
      setDetectError(
        isEn
          ? 'Please enter a manuscript title or abstract before auto-detecting disciplines.'
          : '请先填写论文标题或摘要后再进行学科自动识别。'
      );
      return;
    }

    setIsDetectingDisciplines(true);
    setDetectError(null);
    try {
      const response = await fetch('/api/detect-disciplines', {
        method: 'POST',
        headers: buildAiRequestHeaders(userApiKey),
        body: JSON.stringify({
          title: activeProject.input.title,
          abstract: activeProject.input.abstract,
          keywords: activeProject.input.keywords,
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
          handleRequireApiKey(data.error);
        }
        throw new Error(
          data.error ||
            (isEn ? 'Failed to auto-detect disciplines.' : '自动识别学科方向失败，请稍后重试。')
        );
      }

      const nextPrimary: string[] = Array.isArray(data.primaryDisciplines)
        ? data.primaryDisciplines
        : [];
      const nextInter: string[] = Array.isArray(data.interdisciplinaryFocus)
        ? data.interdisciplinaryFocus
        : [];

      updateActiveProject((proj) => ({
        ...proj,
        input: {
          ...proj.input,
          primaryDisciplines: nextPrimary,
          interdisciplinaryFocus: nextInter,
          discipline: [...nextPrimary, ...nextInter].join(' / '),
        },
      }));
      showToast(
        isEn
          ? `Detected ${nextPrimary.length} primary discipline(s) & ${nextInter.length} focus tag(s)`
          : `已自动识别 ${nextPrimary.length} 个主学科与 ${nextInter.length} 个交叉方向，可按需微调`
      );
    } catch (err) {
      setDetectError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Auto-detection failed. Please retry.'
            : '自动识别失败，请稍后重试。'
      );
    } finally {
      setIsDetectingDisciplines(false);
    }
  };

  // Closed-Loop AI Journal & Special Issue Recommendation
  const handleRunRecommend = async () => {
    if (!userApiKey.trim()) {
      setNoKeyGuideState({ open: true, context: 'recommend' });
      return;
    }

    if (!activeProject || (!activeProject.input.title.trim() && !activeProject.input.abstract.trim())) {
      setRecommendError(
        isEn
          ? 'Please enter a manuscript title or abstract before running journal matching.'
          : '请先填写论文标题或摘要后再启动智能选刊与特刊检索。'
      );
      return;
    }

    setIsDemoRecommendActive(false);
    setDemoExcludedKeys(new Set());
    setIsRecommending(true);
    setRecommendError(null);
    setDetectError(null);
    if (activeTab === 'tracking' || activeTab === 'checklist') {
      setActiveTab('journals');
    }

    const hadEmptyDisciplines =
      activeProject.input.primaryDisciplines.length === 0 &&
      activeProject.input.interdisciplinaryFocus.length === 0;

    const submissionHistoryPayload = activeProject.submissions.map((sub) => {
      const latestEv = getLatestEvent(sub);
      const statusLabel = latestEv
        ? getStatusMeta(latestEv.status).shortLabel
        : 'Submitted';
      return {
        journalName: sub.journalName,
        isSpecialIssue: sub.isSpecialIssue,
        specialIssueName: sub.specialIssueName,
        latestStatus: statusLabel,
        rejectionTags: sub.rejectionTags,
        notes: sub.notes,
      };
    });

    const excludedJournalNamesPayload = effectiveExcludedEntries.map((entry) => entry.name);

    try {
      const response = await fetch('/api/recommend', {
        method: 'POST',
        headers: buildAiRequestHeaders(userApiKey),
        body: JSON.stringify({
          input: activeProject.input,
          submissionHistory: submissionHistoryPayload,
          excludedJournals: excludedJournalNamesPayload,
          autoExcludeSubmitted: activeProject.input.autoExcludeSubmitted !== false,
          recommendCount: activeProject.input.recommendCount ?? 9,
          lang,
          showCasMetrics,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (
          response.status === 401 ||
          data.code === 'MISSING_API_KEY' ||
          data.code === 'INVALID_API_KEY'
        ) {
          handleRequireApiKey(data.error);
        }
        throw new Error(
          data.error ||
            (isEn ? 'Journal matching failed. Please retry.' : '选刊引擎调用失败，请稍后重试。')
        );
      }

      const result = data as RecommendationResult;
      const shouldBackfillPrimary =
        activeProject.input.primaryDisciplines.length === 0 &&
        Boolean(result.inferredDisciplines?.primaryDisciplines?.length);
      const shouldBackfillInter =
        activeProject.input.interdisciplinaryFocus.length === 0 &&
        Boolean(result.inferredDisciplines?.interdisciplinaryFocus?.length);

      updateActiveProject((proj) => {
        const nextPrimary = shouldBackfillPrimary
          ? result.inferredDisciplines!.primaryDisciplines.slice(0, 2)
          : proj.input.primaryDisciplines;
        const nextInter = shouldBackfillInter
          ? result.inferredDisciplines!.interdisciplinaryFocus.slice(0, 4)
          : proj.input.interdisciplinaryFocus;

        return {
          ...proj,
          input: {
            ...proj.input,
            primaryDisciplines: nextPrimary,
            interdisciplinaryFocus: nextInter,
            discipline: [...nextPrimary, ...nextInter].join(' / ') || proj.input.discipline,
          },
          recommendation: result,
        };
      });

      const backfillSuffix =
        hadEmptyDisciplines && (shouldBackfillPrimary || shouldBackfillInter)
          ? isEn
            ? ' and auto-filled discipline tags'
            : '，并已自动推断回填主学科与交叉方向标签'
          : '';
      showToast(
        excludedJournalNamesPayload.length > 0
          ? isEn
            ? `Matching complete — excluded ${excludedJournalNamesPayload.length} journal(s)${backfillSuffix}`
            : `智能选刊完成，已屏蔽 ${excludedJournalNamesPayload.length} 本排除期刊${backfillSuffix}`
          : isEn
            ? `Journal & special issue matching complete${backfillSuffix}`
            : `智能选刊与特刊检索已完成${backfillSuffix}`
      );
    } catch (err) {
      setRecommendError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Network error. Please try again.'
            : '网络请求异常，请稍后重试。'
      );
    } finally {
      setIsRecommending(false);
    }
  };

  // Load 6 additional unique journals excluding already-recommended and already-submitted journals
  const handleLoadMoreJournals = async () => {
    if (!userApiKey.trim()) {
      setNoKeyGuideState({ open: true, context: 'recommend' });
      return;
    }

    if (!activeProject || !activeProject.recommendation) return;

    setIsLoadingMoreJournals(true);
    const existingNames = activeProject.recommendation.journals.map((j) => j.name);
    const submissionHistoryPayload = activeProject.submissions.map((sub) => {
      const latestEv = getLatestEvent(sub);
      const statusLabel = latestEv
        ? getStatusMeta(latestEv.status).shortLabel
        : 'Submitted';
      return {
        journalName: sub.journalName,
        isSpecialIssue: sub.isSpecialIssue,
        specialIssueName: sub.specialIssueName,
        latestStatus: statusLabel,
        rejectionTags: sub.rejectionTags,
        notes: sub.notes,
      };
    });

    const excludedJournalNamesPayload = effectiveExcludedEntries.map((entry) => entry.name);

    try {
      const response = await fetch('/api/recommend-more', {
        method: 'POST',
        headers: buildAiRequestHeaders(userApiKey),
        body: JSON.stringify({
          input: activeProject.input,
          submissionHistory: submissionHistoryPayload,
          excludedJournals: excludedJournalNamesPayload,
          autoExcludeSubmitted: activeProject.input.autoExcludeSubmitted !== false,
          existingJournalNames: existingNames,
          lang,
          showCasMetrics,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (
          response.status === 401 ||
          data.code === 'MISSING_API_KEY' ||
          data.code === 'INVALID_API_KEY'
        ) {
          handleRequireApiKey(data.error);
        }
        throw new Error(
          data.error ||
            (isEn ? 'Failed to load more journals. Please retry.' : '加载更多期刊推荐失败，请稍后重试。')
        );
      }

      const incoming: JournalRecommendation[] = Array.isArray(data.journals) ? data.journals : [];
      if (incoming.length === 0) {
        showToast(
          isEn
            ? 'No additional unique journals found under current filters.'
            : '当前筛选条件下暂未发现更多不重复期刊，可尝试放宽分区后重试。',
          'error'
        );
        return;
      }

      let addedCount = 0;
      updateActiveProject((proj) => {
        if (!proj.recommendation) return proj;
        const existingKeySet = new Set(
          proj.recommendation.journals.map((j) => normalizeJournalKey(j.name))
        );
        const currentExcludedKeySet = new Set(
          computeEffectiveExcludedJournals(proj.input, proj.submissions).map(
            (entry) => entry.normalizedKey
          )
        );
        const dedupedNew = incoming.filter((j) => {
          const key = normalizeJournalKey(j.name);
          if (!key || existingKeySet.has(key) || currentExcludedKeySet.has(key)) return false;
          existingKeySet.add(key);
          return true;
        });
        addedCount = dedupedNew.length;
        return {
          ...proj,
          recommendation: {
            ...proj.recommendation,
            journals: [...proj.recommendation.journals, ...dedupedNew],
          },
        };
      });

      if (addedCount > 0) {
        showToast(
          isEn
            ? `Added ${addedCount} new journal recommendation(s)!`
            : `已补充推荐 ${addedCount} 本全新期刊！`
        );
      } else {
        showToast(
          isEn
            ? 'All returned journals were already in your list.'
            : '返回期刊已在当前列表中，请稍后重试。',
          'error'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to load more recommendations.'
            : '加载更多推荐失败，请稍后重试。',
        'error'
      );
    } finally {
      setIsLoadingMoreJournals(false);
    }
  };

  // Mark a recommended journal as already submitted / excluded for this paper project
  const handleExcludeJournal = (journalName: string) => {
    const cleaned = journalName.trim();
    const key = normalizeJournalKey(cleaned);
    if (!cleaned || !key) return;

    updateActiveProject((proj) => {
      const existingManual = Array.isArray(proj.input.excludedJournals)
        ? proj.input.excludedJournals
        : [];
      const alreadyInManual = existingManual.some(
        (name) => normalizeJournalKey(name) === key
      );
      const nextManual = alreadyInManual ? existingManual : [...existingManual, cleaned];
      const nextUnexcluded = (proj.input.unexcludedSubmittedJournals ?? []).filter(
        (name) => normalizeJournalKey(name) !== key
      );

      return {
        ...proj,
        input: {
          ...proj.input,
          excludedJournals: nextManual,
          unexcludedSubmittedJournals: nextUnexcluded,
        },
      };
    });

    showToast(
      isEn
        ? `Added "${cleaned}" to exclusion list — won't be recommended again`
        : `已将「${cleaned}」加入排除列表，后续不再推荐`
    );
  };

  // Submission Records Handlers
  const handleOpenAddSubmission = (prefill?: {
    journalName: string;
    isSpecialIssue: boolean;
    specialIssueName?: string;
  }) => {
    ensureActiveProjectExists();
    setSubmissionModalData(prefill ? { prefill } : null);
    setSubmissionModalOpen(true);
  };

  const handleOpenEditSubmission = (record: SubmissionRecord) => {
    setSubmissionModalData({ record });
    setSubmissionModalOpen(true);
  };

  const handleSaveSubmission = (payload: SubmissionSavePayload) => {
    const { mode, targetRecordId, record } = payload;

    if (mode === 'merge' && targetRecordId) {
      const prevSub = activeProject?.submissions.find((s) => s.id === targetRecordId);
      let shouldCelebrate = false;
      if (activeProject && prevSub && !prevSub.isDirectPublished && !activeProject.hasShownCongratsPrompt) {
        const prevStatus = getLatestEvent(prevSub)?.status;
        const previewMerged = sortEventsChronologically([...prevSub.events, ...record.events]);
        const nextStatus = previewMerged[previewMerged.length - 1]?.status;
        if (!isVictoryStatus(prevStatus) && isVictoryStatus(nextStatus)) {
          shouldCelebrate = true;
        }
      }

      updateActiveProject((proj) => ({
        ...proj,
        hasShownCongratsPrompt: shouldCelebrate ? true : proj.hasShownCongratsPrompt,
        submissions: proj.submissions.map((existing) => {
          if (existing.id !== targetRecordId) return existing;

          const existingKeys = new Set(
            existing.events.map((ev) => `${ev.status}__${ev.date}`)
          );
          const mergedEvents = [...existing.events];
          for (const incomingEv of record.events) {
            const key = `${incomingEv.status}__${incomingEv.date}`;
            if (!existingKeys.has(key)) {
              mergedEvents.push(incomingEv);
              existingKeys.add(key);
            } else if (incomingEv.note) {
              const idx = mergedEvents.findIndex(
                (ev) => ev.status === incomingEv.status && ev.date === incomingEv.date
              );
              if (idx >= 0 && !mergedEvents[idx].note) {
                mergedEvents[idx] = { ...mergedEvents[idx], note: incomingEv.note };
              }
            }
          }

          const mergedTags = Array.from(
            new Set([...existing.rejectionTags, ...record.rejectionTags])
          );

          const mergedNotes =
            record.notes && record.notes !== existing.notes
              ? existing.notes
                ? `${existing.notes}\n\n[${isEn ? 'Update' : '更新记录'}] ${record.notes}`
                : record.notes
              : existing.notes;

          return {
            ...existing,
            manuscriptId: record.manuscriptId || existing.manuscriptId,
            isSpecialIssue: existing.isSpecialIssue || record.isSpecialIssue,
            specialIssueName: record.specialIssueName || existing.specialIssueName,
            events: sortEventsChronologically(mergedEvents),
            rejectionTags: mergedTags,
            notes: mergedNotes,
          };
        }),
      }));

      setActiveTab('tracking');
      showToast(
        isEn
          ? `Appended status update to "${record.journalName}" timeline`
          : `已将最新状态追加到《${record.journalName}》的时间轴中`
      );
      if (shouldCelebrate && activeProject) {
        setCongratsState({
          open: true,
          journalName: prevSub?.journalName || record.journalName,
          paperTitle: activeProject.input.title || activeProject.name,
        });
      }
      return;
    }

    let shouldCelebrateEdit = false;
    if (mode === 'edit' && activeProject && !activeProject.hasShownCongratsPrompt) {
      const prevSub = activeProject.submissions.find((s) => s.id === record.id);
      if (prevSub && !prevSub.isDirectPublished) {
        const prevStatus = getLatestEvent(prevSub)?.status;
        const nextStatus = getLatestEvent(record)?.status;
        if (!isVictoryStatus(prevStatus) && isVictoryStatus(nextStatus)) {
          shouldCelebrateEdit = true;
        }
      }
    }

    updateActiveProject((proj) => ({
      ...proj,
      hasShownCongratsPrompt: shouldCelebrateEdit ? true : proj.hasShownCongratsPrompt,
      submissions:
        mode === 'edit'
          ? proj.submissions.map((s) => (s.id === record.id ? record : s))
          : [...proj.submissions, record],
    }));

    showToast(
      mode === 'edit'
        ? isEn
          ? `Updated submission record for "${record.journalName}"`
          : `已更新「${record.journalName}」的投稿记录`
        : isEn
          ? `Added "${record.journalName}" to submission tracker`
          : `已将「${record.journalName}」加入投稿追踪记录`
    );

    if (shouldCelebrateEdit && activeProject) {
      setCongratsState({
        open: true,
        journalName: record.journalName,
        paperTitle: activeProject.input.title || activeProject.name,
      });
    }
  };

  const handleDeleteSubmission = (recordId: string) => {
    updateActiveProject((proj) => ({
      ...proj,
      submissions: proj.submissions.filter((s) => s.id !== recordId),
    }));
    showToast(isEn ? 'Submission record deleted' : '已删除该条投稿记录');
  };

  const handleAppendEvent = (recordId: string, event: StatusEvent) => {
    const prevSub = activeProject?.submissions.find((s) => s.id === recordId);
    let shouldCelebrate = false;
    if (activeProject && prevSub && !prevSub.isDirectPublished && !activeProject.hasShownCongratsPrompt) {
      const prevStatus = getLatestEvent(prevSub)?.status;
      const nextEvents = sortEventsChronologically([...prevSub.events, event]);
      const nextStatus = nextEvents[nextEvents.length - 1]?.status;
      if (!isVictoryStatus(prevStatus) && isVictoryStatus(nextStatus)) {
        shouldCelebrate = true;
      }
    }

    updateActiveProject((proj) => ({
      ...proj,
      hasShownCongratsPrompt: shouldCelebrate ? true : proj.hasShownCongratsPrompt,
      submissions: proj.submissions.map((s) =>
        s.id === recordId
          ? {
              ...s,
              events: sortEventsChronologically([...s.events, event]),
            }
          : s
      ),
    }));
    const meta = getStatusMeta(event.status);
    showToast(
      isEn
        ? `Appended status "${meta.value}"`
        : `已追加状态节点「${meta.labelCn}」`
    );

    if (shouldCelebrate && activeProject && prevSub) {
      setCongratsState({
        open: true,
        journalName: prevSub.journalName,
        paperTitle: activeProject.input.title || activeProject.name,
      });
    }
  };

  // Submission Format Checklist Handlers (per-project & per-journal localStorage sync)
  const handleOpenChecklist = (target?: { journalName?: string; officialUrl?: string }) => {
    ensureActiveProjectExists();
    const cleanedName = (target?.journalName || '').trim();
    setChecklistOfficialUrlHint(target?.officialUrl);
    if (cleanedName) {
      updateActiveProject((proj) => ({
        ...proj,
        activeChecklistJournal: cleanedName,
      }));
    }
    setActiveTab('checklist');
  };

  const handleChangeActiveChecklistJournal = (journalName: string, officialUrl?: string) => {
    setChecklistOfficialUrlHint(officialUrl);
    updateActiveProject((proj) => ({
      ...proj,
      activeChecklistJournal: journalName,
    }));
  };

  const handleSaveChecklist = (record: JournalChecklistRecord) => {
    const key = normalizeJournalKey(record.journalName);
    if (!key) return;
    updateActiveProject((proj) => ({
      ...proj,
      activeChecklistJournal: record.journalName,
      checklists: {
        ...(proj.checklists ?? {}),
        [key]: record,
      },
    }));
  };

  const handleDeleteChecklist = (journalKey: string) => {
    updateActiveProject((proj) => {
      const nextChecklists = { ...(proj.checklists ?? {}) };
      delete nextChecklists[journalKey];
      const remainingRecords = Object.values(nextChecklists);
      const currentActiveKey = normalizeJournalKey(proj.activeChecklistJournal || '');
      return {
        ...proj,
        checklists: nextChecklists,
        activeChecklistJournal:
          currentActiveKey === journalKey
            ? remainingRecords[0]?.journalName ?? ''
            : proj.activeChecklistJournal,
      };
    });
    showToast(isEn ? 'Deleted saved checklist' : '已删除该期刊核对清单');
  };

  const demoRecommendation = useMemo(
    () => (isDemoRecommendActive ? getDemoRecommendation(lang) : null),
    [isDemoRecommendActive, lang]
  );
  const displayedRecommendation = isDemoRecommendActive
    ? demoRecommendation
    : activeProject?.recommendation ?? null;
  const displayedExcludedKeys = isDemoRecommendActive
    ? demoExcludedKeys
    : excludedJournalKeys;

  const journalCount =
    displayedRecommendation?.journals.filter((j) => {
      if (displayedExcludedKeys.has(normalizeJournalKey(j.name))) return false;
      return isDemoRecommendActive
        ? true
        : activeProject?.input.excludePureEsci
          ? !isJournalPureEsci(j)
          : true;
    }).length ?? 0;
  const siCount =
    displayedRecommendation?.specialIssues.filter(
      (si) => !displayedExcludedKeys.has(normalizeJournalKey(si.journalName))
    ).length ?? 0;
  const refCount = displayedRecommendation?.referenceInsights.length ?? 0;
  const subCount = currentSubmissions.length;
  const checklistCount = Object.keys(activeProject?.checklists ?? {}).length;

  return (
    <div className="min-h-screen bg-transparent text-[#233026] flex flex-col">
      <TopBar
        lang={lang}
        onChangeLang={setLang}
        totalSubmissionsCount={totalSubmissionsCount}
        isForestOpen={forestOpen}
        onToggleForest={() => setForestOpen((prev) => !prev)}
        projects={workspace.projects}
        activeProject={activeProject}
        vaultCount={vaultEntries.length}
        vaultLocked={isVaultLocked}
        onOpenVault={handleOpenVaultGeneral}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        onRenameProject={handleRenameProject}
        onDeleteProject={handleDeleteProject}
        onOpenBackupModal={() => setExportModalOpen(true)}
        hasApiKey={hasUserApiKey}
        onOpenApiKeyModal={() => handleOpenApiKeyModal(null)}
      />

      {/* Transient Inline Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-[80] max-w-md">
          <div
            className={`px-4 py-2.5 rounded-full border shadow-lg text-xs font-bold flex items-center gap-2.5 ${
              toast.type === 'error'
                ? 'bg-[#FBEAE8] border-[#ECC4C0] text-[#A83834]'
                : 'bg-[#233026] border-[#2A523E] text-white'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                toast.type === 'error' ? 'text-[#A83834]' : 'text-[#86EFAC]'
              }`}
            />
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-1 opacity-75 hover:opacity-100 cursor-pointer"
              aria-label={isEn ? 'Dismiss notification' : '关闭通知'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace or Global Academic Forest Overview */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-6">
        {forestOpen ? (
          <AcademicForestView
            lang={lang}
            showCasMetrics={showCasMetrics}
            projects={workspace.projects}
            onClose={() => setForestOpen(false)}
            onJumpToTimeline={handleJumpToProjectTimeline}
            onPlantFirstSubmission={handlePlantFirstSubmission}
            onCreateFirstPaper={() => handleCreateFirstPaperQuick()}
            onPlantPublishedPaper={handlePlantPublishedPaper}
            onUpdatePublishedPaper={handleUpdatePublishedPaper}
            onRemovePlant={handleRemovePlantFromForest}
          />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Manuscript Editor & Recommendation Engine Controls */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
            <ManuscriptPanel
              lang={lang}
              showCasMetrics={showCasMetrics}
              onToggleShowCasInEn={() => setShowCasInEn((prev) => !prev)}
              input={currentInput}
              submissions={currentSubmissions}
              isLoading={isRecommending}
              isDetectingDisciplines={isDetectingDisciplines}
              error={recommendError}
              detectError={detectError}
              onChangeInput={handleChangeInput}
              onDetectDisciplines={handleDetectDisciplines}
              onRunRecommend={handleRunRecommend}
              onCopyRecommendPrompt={handleCopyRecommendPrompt}
              onPreviewDemo={handleActivateDemoRecommend}
              isDemoActive={isDemoRecommendActive}
            />
          </div>

          {/* Right Column: Empty Onboarding State, Demo Preview, or Results & Submission Workbench */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-5 min-w-0">
            {!activeProject && !isDemoRecommendActive ? (
              <section className="nature-card rounded-3xl p-8 sm:p-12 text-center flex flex-col items-center justify-center min-h-[460px]">
                <WaitingSeedIllustration />
                <h2 className="text-lg sm:text-xl font-extrabold text-[#233026] tracking-tight">
                  {isEn
                    ? 'Plant Your First Manuscript in Paper Forest'
                    : '欢迎来到种刊，种下你的第一篇论文吧'}
                </h2>
                <p className="text-sm text-[#636E5E] mt-2 max-w-md leading-relaxed">
                  {isEn
                    ? 'Your workspace is currently clean and empty. Create your first paper project to match target journals, or log a submission to sprout your first tree in My Forest.'
                    : '当前还没有任何论文项目与投稿记录。你可以先新建第一篇论文开始智能选刊，也可以直接录入已投期刊，在学术森林中种下第一棵学术小苗。'}
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateFirstPaperQuick(firstPaperName);
                  }}
                  className="mt-6 w-full max-w-md flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={firstPaperName}
                    onChange={(e) => setFirstPaperName(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Name your first paper (optional)...'
                        : '输入第一篇论文项目名称（选填）...'
                    }
                    className="flex-1 h-11 px-4 text-sm text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                  />
                  <button
                    type="submit"
                    className="nature-btn nature-primary-shadow h-11 px-5 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4" />
                    <span>{isEn ? 'Create First Paper' : '新建第一篇论文'}</span>
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handlePlantFirstSubmission}
                    className="nature-btn h-10 px-5 rounded-full bg-[#EAEFE6] hover:bg-[#DCE5D7] text-[#2A523E] border border-[#CBD6C5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {isEn
                        ? 'Plant Your First Academic Sprout'
                        : '种下第一棵学术小苗（记录投稿）'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleActivateDemoRecommend}
                    className="nature-btn h-10 px-4 rounded-full bg-white hover:bg-[#EEF5F0] text-[#2F5D46] border border-[#D4E3D7] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Preview Demo First' : '👀 先看示例效果'}</span>
                  </button>
                </div>
              </section>
            ) : !activeProject && isDemoRecommendActive ? (
              <>
                <nav
                  aria-label={isEn ? 'Demo preview tabs' : '示例预览视图切换'}
                  className="nature-card rounded-full p-1.5 flex items-center gap-1.5 overflow-x-auto"
                >
                  {(
                    [
                      {
                        id: 'journals',
                        label: isEn ? 'Journals' : '期刊推荐',
                        count: journalCount,
                        icon: BookOpen,
                      },
                      {
                        id: 'special-issues',
                        label: isEn ? 'Special Issues' : '特刊检索',
                        count: siCount,
                        icon: Layers,
                      },
                      {
                        id: 'references',
                        label: isEn ? 'Citation Insights' : '参考文献反推洞察',
                        count: refCount,
                        icon: FileSearch,
                      },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const isActive =
                      activeTab === tab.id ||
                      (activeTab !== 'special-issues' &&
                        activeTab !== 'references' &&
                        tab.id === 'journals');
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`nature-btn flex-1 min-w-fit h-10 px-4 rounded-full text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] ${
                          isActive
                            ? 'bg-[#2F5D46] text-white font-bold nature-primary-shadow'
                            : 'text-[#636E5E] font-semibold hover:text-[#233026] hover:bg-[#F6F2E8]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{tab.label}</span>
                        <span
                          className={`font-mono-tabular text-xs ${
                            isActive ? 'text-[#DCFCE7]' : 'text-[#8B9282]'
                          }`}
                        >
                          ({tab.count})
                        </span>
                      </button>
                    );
                  })}
                </nav>

                <RecommendationPanels
                  lang={lang}
                  showCasMetrics={showCasMetrics}
                  onToggleShowCasInEn={() => setShowCasInEn((prev) => !prev)}
                  projectName={isEn ? 'Demo Manuscript' : '示例论文'}
                  activeSubTab={
                    activeTab === 'special-issues' || activeTab === 'references'
                      ? activeTab
                      : 'journals'
                  }
                  recommendation={displayedRecommendation}
                  submissions={EMPTY_SUBMISSIONS}
                  excludedJournalKeys={displayedExcludedKeys}
                  excludePureEsci={false}
                  isLoading={false}
                  isLoadingMore={false}
                  onAddSubmission={handleOpenAddSubmission}
                  onEditSubmission={handleOpenEditSubmission}
                  onExcludeJournal={handleExcludeDemoJournal}
                  onOpenChecklist={(target) => {
                    handleOpenChecklist(target);
                    setChecklistDemoTriggerToken((prev) => prev + 1);
                  }}
                  onDraftLetter={(target) => {
                    if (!userApiKey.trim()) {
                      setNoKeyGuideState({ open: true, context: 'recommend' });
                      return;
                    }
                    setDraftLetterState({ open: true, target });
                  }}
                  onSwitchToTracking={() => setActiveTab('tracking')}
                  onRunRecommend={handleRunRecommend}
                  onLoadMoreJournals={handleLoadMoreJournals}
                  isDemoMode={true}
                  onClearDemo={handleClearDemoRecommend}
                  onPreviewDemo={handleActivateDemoRecommend}
                  onCopyRecommendPrompt={handleCopyRecommendPrompt}
                />
              </>
            ) : (
            <>
            {/* Result View Capsule Tab Switcher */}
            <nav
              aria-label={isEn ? 'Result view tabs' : '结果视图切换'}
              className="nature-card rounded-full p-1.5 flex items-center gap-1.5 overflow-x-auto"
            >
              {(
                [
                  {
                    id: 'journals',
                    label: isEn ? 'Journals' : '期刊推荐',
                    count: journalCount,
                    icon: BookOpen,
                  },
                  {
                    id: 'special-issues',
                    label: isEn ? 'Special Issues' : '特刊检索',
                    count: siCount,
                    icon: Layers,
                  },
                  {
                    id: 'references',
                    label: isEn ? 'Citation Insights' : '参考文献反推洞察',
                    count: refCount,
                    icon: FileSearch,
                  },
                  {
                    id: 'tracking',
                    label: isEn ? 'Submission Tracker' : '投稿追踪与可视化',
                    count: subCount,
                    icon: Activity,
                    alert: trackingStats.isStalledOver30Days,
                  },
                  {
                    id: 'checklist',
                    label: isEn ? 'Format Checklist' : '投稿格式核对',
                    count: checklistCount,
                    icon: ClipboardCheck,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`nature-btn flex-1 min-w-fit h-10 px-4 rounded-full text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] ${
                      isActive
                        ? 'bg-[#2F5D46] text-white font-bold nature-primary-shadow'
                        : 'text-[#636E5E] font-semibold hover:text-[#233026] hover:bg-[#F6F2E8]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono-tabular text-xs ${
                        isActive ? 'text-[#DCFCE7]' : 'text-[#8B9282]'
                      }`}
                    >
                      ({tab.count})
                    </span>
                    {'alert' in tab && tab.alert && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isActive
                            ? 'bg-[#FBF2DA] text-[#94631A]'
                            : 'bg-[#FBEAE8] text-[#A83834]'
                        }`}
                      >
                        {isEn ? 'Stalled' : '停滞预警'}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Active Tab Body */}
            {activeTab === 'tracking' ? (
              <TrackingDashboard
                lang={lang}
                submissions={currentSubmissions}
                vaultEntries={vaultEntries}
                vaultLocked={isVaultLocked}
                onAddNew={() => handleOpenAddSubmission()}
                onEditRecord={handleOpenEditSubmission}
                onDeleteRecord={handleDeleteSubmission}
                onAppendEvent={handleAppendEvent}
                onOpenReminderLetter={(record, daysStalled) => {
                  if (!userApiKey.trim()) {
                    handleRequireApiKey();
                    return;
                  }
                  setReminderState({ open: true, record, daysStalled });
                }}
                onOpenVaultPrefill={handleOpenVaultPrefill}
                onOpenVaultEdit={handleOpenVaultEdit}
                onUnlockVault={handleUnlockVault}
                onOpenChecklist={(journalName) =>
                  handleOpenChecklist(journalName ? { journalName } : undefined)
                }
              />
            ) : activeTab === 'checklist' ? (
              <SubmissionChecklistPanel
                lang={lang}
                userApiKey={userApiKey}
                onRequireApiKey={handleRequireApiKey}
                onRequireNoKeyGuide={({ journalName, guideText }) =>
                  setNoKeyGuideState({
                    open: true,
                    context: 'checklist',
                    checklistJournalName: journalName,
                    checklistGuideText: guideText,
                  })
                }
                demoTriggerToken={checklistDemoTriggerToken}
                manuscriptTitle={currentInput.title || activeProject!.name}
                checklists={activeProject!.checklists ?? {}}
                activeJournalName={activeProject!.activeChecklistJournal ?? ''}
                activeOfficialUrl={checklistOfficialUrlHint}
                journalSuggestions={journalSuggestions}
                onChangeActiveJournal={handleChangeActiveChecklistJournal}
                onSaveChecklist={handleSaveChecklist}
                onDeleteChecklist={handleDeleteChecklist}
                onShowToast={showToast}
              />
            ) : (
              <RecommendationPanels
                lang={lang}
                showCasMetrics={showCasMetrics}
                onToggleShowCasInEn={() => setShowCasInEn((prev) => !prev)}
                projectName={activeProject!.name}
                activeSubTab={activeTab}
                recommendation={displayedRecommendation}
                submissions={isDemoRecommendActive ? EMPTY_SUBMISSIONS : currentSubmissions}
                excludedJournalKeys={displayedExcludedKeys}
                excludePureEsci={isDemoRecommendActive ? false : currentInput.excludePureEsci}
                isLoading={isRecommending}
                isLoadingMore={isLoadingMoreJournals}
                onAddSubmission={handleOpenAddSubmission}
                onEditSubmission={handleOpenEditSubmission}
                onExcludeJournal={
                  isDemoRecommendActive ? handleExcludeDemoJournal : handleExcludeJournal
                }
                onOpenChecklist={handleOpenChecklist}
                onDraftLetter={(target) => {
                  if (!userApiKey.trim()) {
                    setNoKeyGuideState({ open: true, context: 'recommend' });
                    return;
                  }
                  setDraftLetterState({ open: true, target });
                }}
                onSwitchToTracking={() => setActiveTab('tracking')}
                onRunRecommend={handleRunRecommend}
                onLoadMoreJournals={handleLoadMoreJournals}
                isDemoMode={isDemoRecommendActive}
                onClearDemo={handleClearDemoRecommend}
                onPreviewDemo={handleActivateDemoRecommend}
                onCopyRecommendPrompt={handleCopyRecommendPrompt}
              />
            )}
            </>
            )}
          </div>
        </div>
        )}
      </main>

      {/* Restrained Minimal Footer with Xiaohongshu Feedback Entry */}
      <footer className="w-full max-w-[1440px] mx-auto px-4 lg:px-6 pt-2 pb-6">
        <div className="border-t border-[#E6DFCE]/80 pt-4 flex items-center justify-center">
          <p className="text-xs text-[#788777] text-center leading-relaxed flex flex-wrap items-center justify-center gap-x-1 gap-y-1">
            {isEn ? (
              <>
                <span>Paper Forest · Feedback &amp; Updates: Xiaohongshu</span>
                <a
                  href="https://xhslink.com/o/5wMjN21sGx3"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2F5D46] hover:text-[#1F4432] underline-offset-2 hover:underline transition-colors"
                >
                  @Shiry
                </a>
                <span className="inline-flex items-center gap-1">
                  <span>(ID:</span>
                  <span className="font-mono-tabular text-[#5D6E5C]">leyu_lyu</span>
                  <button
                    type="button"
                    onClick={handleCopyXhsId}
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#6E7F6D] hover:text-[#2F5D46] hover:bg-[#EAEFE6] transition-colors cursor-pointer"
                    title="Copy Xiaohongshu ID"
                    aria-label="Copy Xiaohongshu ID leyu_lyu"
                  >
                    {copiedXhsId ? (
                      <Check className="w-3 h-3 text-[#2F5D46]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <span>)</span>
                </span>
              </>
            ) : (
              <>
                <span>种刊 Paper Forest · 反馈建议 / 蹲更新：小红书</span>
                <a
                  href="https://xhslink.com/o/5wMjN21sGx3"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2F5D46] hover:text-[#1F4432] underline-offset-2 hover:underline transition-colors"
                >
                  @Shiry
                </a>
                <span className="inline-flex items-center gap-0.5">
                  <span>（小红书号：</span>
                  <span className="font-mono-tabular text-[#5D6E5C]">leyu_lyu</span>
                  <button
                    type="button"
                    onClick={handleCopyXhsId}
                    className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[#6E7F6D] hover:text-[#2F5D46] hover:bg-[#EAEFE6] transition-colors cursor-pointer ml-0.5"
                    title="复制小红书号"
                    aria-label="复制小红书号 leyu_lyu"
                  >
                    {copiedXhsId ? (
                      <Check className="w-3 h-3 text-[#2F5D46]" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <span>）</span>
                </span>
              </>
            )}
            <span className="inline-flex items-center gap-1 text-[11px] text-[#98A696] font-mono-tabular select-none">
              <span aria-hidden="true">·</span>
              <span
                title={
                  isEn
                    ? `Version ${APP_VERSION} · Updated ${APP_UPDATED_AT}`
                    : `当前版本 ${APP_VERSION} · 更新于 ${APP_UPDATED_AT}`
                }
                className="cursor-default"
              >
                {APP_VERSION}
              </span>
            </span>
          </p>
        </div>
      </footer>

      {/* Add / Edit / Smart-Merge Submission Record Modal */}
      <SubmissionModal
        isOpen={submissionModalOpen}
        lang={lang}
        userApiKey={userApiKey}
        onRequireApiKey={handleRequireApiKey}
        initialData={submissionModalData}
        existingSubmissions={currentSubmissions}
        onClose={() => setSubmissionModalOpen(false)}
        onSave={handleSaveSubmission}
      />

      {/* Polite Reminder Letter Generator Modal (Always English Draft) */}
      <ReminderLetterModal
        isOpen={reminderState.open}
        lang={lang}
        userApiKey={userApiKey}
        onRequireApiKey={handleRequireApiKey}
        manuscriptTitle={currentInput.title || activeProject?.name || ''}
        record={reminderState.record}
        daysStalled={reminderState.daysStalled}
        onClose={() => setReminderState((prev) => ({ ...prev, open: false }))}
      />

      {/* Cover Letter & Pre-submission Inquiry Modal (Always English Draft) */}
      <DraftLetterModal
        isOpen={draftLetterState.open}
        lang={lang}
        userApiKey={userApiKey}
        onRequireApiKey={handleRequireApiKey}
        manuscriptTitle={currentInput.title || activeProject?.name || ''}
        abstract={currentInput.abstract}
        keywords={currentInput.keywords}
        target={draftLetterState.target}
        onClose={() => setDraftLetterState((prev) => ({ ...prev, open: false }))}
      />

      {/* Global Journal Vault Drawer (One Journal, One Password + AES-GCM Vault Lock) */}
      <JournalVaultDrawer
        isOpen={vaultOpen}
        lang={lang}
        entries={vaultEntries}
        lockEnabled={storedVault.lockEnabled}
        isLocked={isVaultLocked}
        journalSuggestions={journalSuggestions}
        prefillJournalName={vaultPrefillJournal}
        initialEditId={vaultEditId}
        onClose={() => {
          setVaultOpen(false);
          setVaultPrefillJournal(null);
          setVaultEditId(null);
        }}
        onSaveEntry={handleSaveVaultEntry}
        onDeleteEntry={handleDeleteVaultEntry}
        onEnableLock={handleEnableVaultLock}
        onUnlockVault={handleUnlockVault}
        onLockNow={handleLockVaultNow}
        onDisableLock={handleDisableVaultLock}
      />

      {/* Unified Local Data Backup (Export & Validated Import) Modal */}
      <ExportBackupModal
        isOpen={exportModalOpen}
        lang={lang}
        projectCount={workspace.projects.length}
        submissionCount={totalSubmissionsCount}
        vaultCount={vaultEntries.length}
        vaultLockEnabled={storedVault.lockEnabled}
        onClose={() => setExportModalOpen(false)}
        onConfirmExport={handleConfirmExport}
        onConfirmImport={handleConfirmImport}
      />

      {/* BYOK Gemini API Key Settings Modal */}
      <ApiKeyModal
        isOpen={apiKeyModalOpen}
        lang={lang}
        savedApiKey={userApiKey}
        noticeMessage={apiKeyModalNotice}
        onClose={() => {
          setApiKeyModalOpen(false);
          setApiKeyModalNotice(null);
        }}
        onSaveKey={handleSaveUserApiKey}
        onClearKey={handleClearUserApiKey}
      />

      {/* Gentle 3-Choice Modal when user clicks AI actions without an API Key */}
      <NoKeyGuideModal
        isOpen={noKeyGuideState.open}
        lang={lang}
        context={noKeyGuideState.context}
        onClose={() => setNoKeyGuideState((prev) => ({ ...prev, open: false }))}
        onCopyPrompt={() => {
          if (noKeyGuideState.context === 'checklist') {
            handleCopyChecklistPromptFromGuide(
              noKeyGuideState.checklistJournalName ??
                activeProject?.activeChecklistJournal ??
                '',
              noKeyGuideState.checklistGuideText ?? ''
            );
          } else {
            handleCopyRecommendPrompt();
          }
        }}
        onOpenApiKeyModal={() => handleOpenApiKeyModal(null)}
        onPreviewDemo={() => {
          if (noKeyGuideState.context === 'checklist') {
            handleActivateDemoChecklist();
          } else {
            handleActivateDemoRecommend();
          }
        }}
      />

      {/* One-time Acceptance / Publication Celebration Modal */}
      <CongratsModal
        isOpen={congratsState.open}
        lang={lang}
        journalName={congratsState.journalName}
        paperTitle={congratsState.paperTitle}
        onClose={() => setCongratsState((prev) => ({ ...prev, open: false }))}
        onVisitForest={() => {
          setCongratsState((prev) => ({ ...prev, open: false }));
          setForestOpen(true);
        }}
        onCopySuccess={(msg) => showToast(msg, 'success')}
        onCopyError={(msg) => showToast(msg, 'error')}
      />
    </div>
  );
}

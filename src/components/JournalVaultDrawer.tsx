import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockOpen,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, JournalCredential, JournalPlatform } from '../types';
import { createId } from '../utils/submissionUtils';
import {
  getPlatformLabel,
  isWebCryptoAvailable,
  JOURNAL_PLATFORM_OPTIONS,
  sanitizeExternalUrl,
} from '../utils/vaultCrypto';
import { NatureEmptyIllustration } from './CuteNatureUI';

interface JournalVaultDrawerProps {
  isOpen: boolean;
  lang: AppLanguage;
  entries: JournalCredential[];
  lockEnabled: boolean;
  isLocked: boolean;
  journalSuggestions: string[];
  prefillJournalName: string | null;
  initialEditId: string | null;
  onClose: () => void;
  onSaveEntry: (entry: JournalCredential, isEdit: boolean) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onEnableLock: (passphrase: string) => Promise<void>;
  onUnlockVault: (passphrase: string) => Promise<boolean>;
  onLockNow: () => void;
  onDisableLock: () => Promise<void>;
}

export const JournalVaultDrawer: React.FC<JournalVaultDrawerProps> = ({
  isOpen,
  lang,
  entries,
  lockEnabled,
  isLocked,
  journalSuggestions,
  prefillJournalName,
  initialEditId,
  onClose,
  onSaveEntry,
  onDeleteEntry,
  onEnableLock,
  onUnlockVault,
  onLockNow,
  onDisableLock,
}) => {
  const isEn = lang === 'en';

  const [searchQuery, setSearchQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add / Edit Form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [journalName, setJournalName] = useState('');
  const [portalUrl, setPortalUrl] = useState('');
  const [platform, setPlatform] = useState<JournalPlatform>('Editorial Manager');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [orcidLogin, setOrcidLogin] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Vault Lock UI state
  const [lockSetupOpen, setLockSetupOpen] = useState(false);
  const [newPassphrase, setNewPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const [confirmDisableLock, setConfirmDisableLock] = useState(false);

  // Unlock UI state
  const [unlockPassphrase, setUnlockPassphrase] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Handle opening with prefill or edit target from TrackingDashboard
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setLockError(null);
    setUnlockError(null);
    setConfirmDeleteId(null);
    setConfirmDisableLock(false);

    if (initialEditId) {
      const target = entries.find((e) => e.id === initialEditId);
      if (target && !isLocked) {
        setEditingEntryId(target.id);
        setJournalName(target.journalName);
        setPortalUrl(target.portalUrl);
        setPlatform(target.platform);
        setUsername(target.username);
        setPassword(target.password);
        setOrcidLogin(target.orcidLogin);
        setNotes(target.notes);
        setShowFormPassword(false);
        setFormOpen(true);
      }
    } else if (prefillJournalName && !isLocked) {
      setEditingEntryId(null);
      setJournalName(prefillJournalName);
      setPortalUrl('');
      setPlatform('Editorial Manager');
      setUsername('');
      setPassword('');
      setOrcidLogin(false);
      setNotes('');
      setShowFormPassword(false);
      setFormOpen(true);
    } else if (!prefillJournalName && !initialEditId) {
      setFormOpen(false);
    }
  }, [isOpen, prefillJournalName, initialEditId, isLocked, entries]);

  // Close drawer on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((item) => {
      return (
        item.journalName.toLowerCase().includes(q) ||
        item.platform.toLowerCase().includes(q) ||
        item.username.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery]);

  const filteredSuggestions = useMemo(() => {
    const q = journalName.trim().toLowerCase();
    if (!q) return journalSuggestions.slice(0, 6);
    return journalSuggestions
      .filter((s) => s.toLowerCase().includes(q) && s.toLowerCase() !== q)
      .slice(0, 6);
  }, [journalName, journalSuggestions]);

  if (!isOpen) return null;

  const handleOpenNewForm = () => {
    setEditingEntryId(null);
    setJournalName('');
    setPortalUrl('');
    setPlatform('Editorial Manager');
    setUsername('');
    setPassword('');
    setOrcidLogin(false);
    setNotes('');
    setShowFormPassword(false);
    setFormError(null);
    setFormOpen(true);
  };

  const handleOpenEditForm = (entry: JournalCredential) => {
    setEditingEntryId(entry.id);
    setJournalName(entry.journalName);
    setPortalUrl(entry.portalUrl);
    setPlatform(entry.platform);
    setUsername(entry.username);
    setPassword(entry.password);
    setOrcidLogin(entry.orcidLogin);
    setNotes(entry.notes);
    setShowFormPassword(false);
    setFormError(null);
    setFormOpen(true);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalName.trim()) {
      setFormError(isEn ? 'Please enter the journal name.' : '请填写期刊名称。');
      return;
    }
    if (!username.trim()) {
      setFormError(
        isEn ? 'Please enter login username or email.' : '请填写登录用户名或邮箱。'
      );
      return;
    }
    if (!password.trim()) {
      setFormError(isEn ? 'Please enter login password.' : '请填写登录密码。');
      return;
    }
    if (portalUrl.trim() && !sanitizeExternalUrl(portalUrl)) {
      setFormError(
        isEn
          ? 'Invalid portal URL. Please use a valid http:// or https:// address.'
          : '投稿系统网址格式无效，请填写合法的 http:// 或 https:// 链接。'
      );
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const entry: JournalCredential = {
        id: editingEntryId ?? createId('vault'),
        journalName: journalName.trim(),
        portalUrl: portalUrl.trim(),
        platform,
        username: username.trim(),
        password,
        orcidLogin,
        notes: notes.trim(),
        updatedAt: new Date().toISOString(),
      };
      await onSaveEntry(entry, Boolean(editingEntryId));
      setFormOpen(false);
      setEditingEntryId(null);
    } catch {
      setFormError(isEn ? 'Failed to save entry.' : '保存失败，请重试。');
    } finally {
      setSaving(false);
    }
  };

  const handleSetupLockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWebCryptoAvailable()) {
      setLockError(
        isEn
          ? 'Web Crypto API is unavailable in this browser context.'
          : '当前浏览器环境不支持 Web Crypto API 本地加密。'
      );
      return;
    }
    if (newPassphrase.length < 4) {
      setLockError(
        isEn
          ? 'Vault passphrase must be at least 4 characters.'
          : '保险箱密码至少需要 4 位字符。'
      );
      return;
    }
    if (newPassphrase !== confirmPassphrase) {
      setLockError(
        isEn ? 'Passphrases do not match.' : '两次输入的保险箱密码不一致。'
      );
      return;
    }

    setLockBusy(true);
    setLockError(null);
    try {
      await onEnableLock(newPassphrase);
      setLockSetupOpen(false);
      setNewPassphrase('');
      setConfirmPassphrase('');
    } catch {
      setLockError(
        isEn ? 'Failed to enable AES-GCM Vault Lock.' : '开启 AES-GCM 加密保护失败，请重试。'
      );
    } finally {
      setLockBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassphrase) return;
    setLockBusy(true);
    setUnlockError(null);
    try {
      const ok = await onUnlockVault(unlockPassphrase);
      if (ok) {
        setUnlockPassphrase('');
      } else {
        setUnlockError(
          isEn ? 'Incorrect Vault passphrase. Please try again.' : '保险箱密码错误，请重新输入。'
        );
      }
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#233026]/35 backdrop-blur-[2px] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border-l border-[#E2D9C5] shadow-2xl w-full max-w-xl h-full flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#EAE2D2] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-[#2F5D46]" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="vault-drawer-title" className="text-base font-extrabold text-[#233026]">
                  {isEn ? 'Journal Vault' : '期刊账号库'}
                </h2>
                <span className="text-xs font-mono-tabular font-bold text-[#2A523E] bg-[#EAEFE6] px-2 py-0.5 rounded-full">
                  {entries.length}
                </span>
              </div>
              <p className="text-xs text-[#636E5E] mt-0.5 truncate">
                {isEn
                  ? 'Global one-journal-one-password manager · Never sent to AI APIs'
                  : '全局独立保存（跨论文项目共享）· 严格隔离，绝不发送至任何 AI 接口'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] shrink-0 nature-btn"
            aria-label={isEn ? 'Close Journal Vault' : '关闭期刊账号库'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vault Security & AES-GCM Lock Strip */}
        <div className="px-5 py-3.5 bg-[#FAF7F0] border-b border-[#EAE2D2] space-y-2.5 shrink-0">
          {lockEnabled ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                {isLocked ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FBF2DA] text-[#94631A] border border-[#E5C989] font-bold">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? 'Vault Locked (AES-GCM Encrypted)'
                        : '保险箱已锁定（AES-GCM 本地加密）'}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {isEn
                        ? 'Vault Lock Active (AES-GCM Unlocked)'
                        : 'AES-GCM 本地加密保护已开启（已解锁）'}
                    </span>
                  </span>
                )}
              </div>

              {!isLocked && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRevealedIds(new Set());
                      setFormOpen(false);
                      onLockNow();
                    }}
                    className="h-7 px-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full whitespace-nowrap nature-btn"
                  >
                    <Lock className="w-3 h-3" />
                    <span>{isEn ? 'Lock Now' : '立即锁定'}</span>
                  </button>
                  {confirmDisableLock ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDisableLock();
                          setConfirmDisableLock(false);
                        }}
                        className="h-7 px-2.5 text-xs font-bold text-white bg-[#A83834] hover:bg-[#882B28] rounded-full nature-btn"
                      >
                        {isEn ? 'Confirm' : '确认关闭'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDisableLock(false)}
                        className="h-7 px-2 text-xs text-[#636E5E]"
                      >
                        {isEn ? 'Cancel' : '取消'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDisableLock(true)}
                      className="h-7 px-2.5 inline-flex items-center gap-1 text-xs text-[#636E5E] hover:text-[#A83834] rounded-full whitespace-nowrap"
                    >
                      <ShieldOff className="w-3 h-3" />
                      <span>{isEn ? 'Remove Lock' : '取消加密'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-2 text-xs text-[#636E5E] flex-1 min-w-[200px]">
                <LockOpen className="w-4 h-4 text-[#8B9282] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  {isEn
                    ? 'Stored locally in your browser. Enable Vault Lock for AES-GCM password encryption.'
                    : '账号仅保存在当前浏览器本地。建议开启保险箱密码，使用 Web Crypto (AES-GCM) 本地加密保护密码字段。'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLockSetupOpen((prev) => !prev);
                  setLockError(null);
                }}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap shrink-0 nature-btn"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isEn ? 'Set Vault Lock' : '设置保险箱密码'}</span>
              </button>
            </div>
          )}

          {/* Setup AES-GCM Passphrase Form */}
          {lockSetupOpen && !lockEnabled && (
            <form
              onSubmit={handleSetupLockSubmit}
              className="rounded-2xl border border-[#CBD6C5] bg-white p-3.5 space-y-2.5"
            >
              <div className="text-xs font-bold text-[#233026]">
                {isEn
                  ? 'Set Master Passphrase (AES-GCM 256-bit)'
                  : '设置本地保险箱主密码（Web Crypto AES-GCM 加密）'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="password"
                  value={newPassphrase}
                  onChange={(e) => setNewPassphrase(e.target.value)}
                  placeholder={isEn ? 'Master passphrase (min 4 chars)' : '输入主密码（至少 4 位）'}
                  autoFocus
                  className="h-9 px-3 text-xs bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46]"
                />
                <input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder={isEn ? 'Confirm passphrase' : '再次确认主密码'}
                  className="h-9 px-3 text-xs bg-[#FAF7F0] border border-[#E2D9C5] rounded-2xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46]"
                />
              </div>
              {lockError && (
                <div className="text-xs text-[#A83834] flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{lockError}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#636E5E]">
                  {isEn
                    ? 'Passphrase is never stored — keep it safe.'
                    : '主密码不会明文保存，请妥善牢记。'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLockSetupOpen(false);
                      setNewPassphrase('');
                      setConfirmPassphrase('');
                    }}
                    className="h-8 px-3 text-xs font-semibold text-[#636E5E] hover:text-[#233026] rounded-full"
                  >
                    {isEn ? 'Cancel' : '取消'}
                  </button>
                  <button
                    type="submit"
                    disabled={lockBusy}
                    className="h-8 px-4 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#9CCBA8] rounded-full nature-btn"
                  >
                    {isEn ? 'Enable AES-GCM Lock' : '启用加密保护'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Locked Gate vs Main Vault Workspace */}
        {isLocked ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 rounded-full bg-[#FBF2DA] border border-[#E5C989] flex items-center justify-center mb-4">
              <Lock className="w-6 h-6 text-[#94631A]" />
            </div>
            <h3 className="text-base font-extrabold text-[#233026]">
              {isEn ? 'Journal Vault is Locked' : '期刊账号库已锁定'}
            </h3>
            <p className="text-xs text-[#636E5E] mt-1.5 max-w-sm leading-relaxed">
              {isEn
                ? `Enter your master passphrase to decrypt ${entries.length} stored journal credential(s) in this session.`
                : `请输入您的保险箱主密码，以在当前会话中本地解密 ${entries.length} 条期刊账号密码。`}
            </p>
            <form
              onSubmit={handleUnlockSubmit}
              className="mt-5 w-full max-w-xs space-y-2.5"
            >
              <input
                type="password"
                value={unlockPassphrase}
                onChange={(e) => setUnlockPassphrase(e.target.value)}
                placeholder={isEn ? 'Enter Vault passphrase...' : '输入保险箱主密码...'}
                autoFocus
                className="w-full h-10 px-4 text-sm bg-white border border-[#E2D9C5] rounded-full focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
              />
              {unlockError && (
                <div className="text-xs text-[#A83834] text-left flex items-center gap-1.5 font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{unlockError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={lockBusy || !unlockPassphrase}
                className="w-full h-10 px-5 text-sm font-bold text-white bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#9CCBA8] rounded-full transition-all nature-btn nature-primary-shadow"
              >
                {isEn ? 'Unlock Vault' : '解锁期刊账号库'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Search & Add Bar */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#8B9282] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search journal, platform, email...'
                      : '搜索期刊名称、投稿平台、邮箱...'
                  }
                  className="w-full h-10 pl-10 pr-4 text-xs text-[#233026] bg-[#FAF7F0] border border-[#E2D9C5] rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                />
              </div>
              <button
                type="button"
                onClick={handleOpenNewForm}
                className="h-10 px-4 inline-flex items-center gap-1.5 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full transition-all whitespace-nowrap shrink-0 nature-btn nature-primary-shadow"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add Account' : '新增期刊账号'}</span>
              </button>
            </div>

            {/* Inline Add / Edit Form */}
            {formOpen && (
              <form
                onSubmit={handleFormSubmit}
                className="rounded-3xl border border-[#CBD6C5] bg-[#FAF7F0] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-[#E5DDD0]">
                  <h3 className="text-xs font-extrabold text-[#233026]">
                    {editingEntryId
                      ? isEn
                        ? 'Edit Journal Credential'
                        : '编辑期刊账号记录'
                      : isEn
                        ? 'Add New Journal Account'
                        : '新增期刊账号（一刊一密）'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6]"
                    aria-label={isEn ? 'Close form' : '收起表单'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {formError && (
                  <div className="rounded-2xl border border-[#ECC4C0] bg-[#FBEAE8] px-3.5 py-2 text-xs text-[#A83834] flex items-center gap-1.5 font-medium">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Journal Name with Smart Autocomplete */}
                <div className="relative">
                  <label
                    htmlFor="vault-journal"
                    className="block text-xs font-bold text-[#233026] mb-1"
                  >
                    {isEn ? 'Journal Name' : '期刊名称'}{' '}
                    <span className="text-[#A83834]">*</span>
                  </label>
                  <input
                    id="vault-journal"
                    type="text"
                    value={journalName}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                    onChange={(e) => {
                      setJournalName(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder={
                      isEn
                        ? 'Type to autocomplete from submissions or recommendations...'
                        : '输入期刊名，自动联想已有投稿或推荐列表中的期刊...'
                    }
                    className="w-full h-9 px-3.5 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                  />
                  {showSuggestions && filteredSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 bg-white border border-[#E2D9C5] rounded-2xl shadow-lg z-20 max-h-40 overflow-y-auto py-1">
                      {filteredSuggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setJournalName(sug);
                            setShowSuggestions(false);
                          }}
                          className="w-full text-left px-3.5 py-1.5 text-xs text-[#233026] hover:bg-[#EAEFE6] hover:text-[#2A523E] truncate"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="vault-platform"
                      className="block text-xs font-bold text-[#233026] mb-1"
                    >
                      {isEn ? 'Submission System' : '投稿系统平台'}
                    </label>
                    <select
                      id="vault-platform"
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value as JournalPlatform)}
                      className="w-full h-9 px-3 text-xs text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                    >
                      {JOURNAL_PLATFORM_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {isEn ? opt.en : opt.zh}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="vault-url"
                      className="block text-xs font-bold text-[#233026] mb-1"
                    >
                      {isEn ? 'Portal URL (Optional)' : '投稿系统网址（选填）'}
                    </label>
                    <input
                      id="vault-url"
                      type="text"
                      value={portalUrl}
                      onChange={(e) => setPortalUrl(e.target.value)}
                      placeholder="https://www.editorialmanager.com/..."
                      className="w-full h-9 px-3.5 text-xs font-mono text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="vault-user"
                      className="block text-xs font-bold text-[#233026] mb-1"
                    >
                      {isEn ? 'Username / Email' : '登录用户名 / 邮箱'}{' '}
                      <span className="text-[#A83834]">*</span>
                    </label>
                    <input
                      id="vault-user"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="name@university.edu"
                      className="w-full h-9 px-3.5 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="vault-pass"
                      className="block text-xs font-bold text-[#233026] mb-1"
                    >
                      {isEn ? 'Password' : '登录密码'}{' '}
                      <span className="text-[#A83834]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="vault-pass"
                        type={showFormPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-9 pl-3.5 pr-9 text-xs font-mono text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowFormPassword((prev) => !prev)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026]"
                        aria-label={isEn ? 'Toggle password visibility' : '显示/隐藏密码'}
                      >
                        {showFormPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#233026] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={orcidLogin}
                    onChange={(e) => setOrcidLogin(e.target.checked)}
                    className="w-4 h-4 rounded border-[#CBBF9F] accent-[#2F5D46]"
                  />
                  <span>
                    {isEn ? 'Supports ORCID One-Click Sign-In' : '支持 ORCID 一键登录'}
                  </span>
                </label>

                <div>
                  <label
                    htmlFor="vault-notes"
                    className="block text-xs font-bold text-[#233026] mb-1"
                  >
                    {isEn ? 'Notes (Optional)' : '备注（选填）'}
                  </label>
                  <textarea
                    id="vault-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Security question hint, registered email note, etc...'
                        : '如密保问题提示、学校/个人邮箱说明...'
                    }
                    className="w-full px-3.5 py-2 text-xs text-[#233026] placeholder:text-[#8B9282] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] resize-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="h-8 px-3.5 text-xs font-semibold text-[#636E5E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full nature-btn"
                  >
                    {isEn ? 'Cancel' : '取消'}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-8 px-4 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] disabled:bg-[#9CCBA8] rounded-full nature-btn"
                  >
                    {editingEntryId
                      ? isEn
                        ? 'Save Changes'
                        : '保存修改'
                      : isEn
                        ? 'Save Account'
                        : '保存账号'}
                  </button>
                </div>
              </form>
            )}

            {/* Account List */}
            {filteredEntries.length === 0 ? (
              <div className="rounded-3xl border border-[#E2D9C5] bg-[#FAF7F0] p-8 text-center">
                <NatureEmptyIllustration variant="vault" />
                <div className="text-sm font-bold text-[#233026]">
                  {searchQuery.trim()
                    ? isEn
                      ? 'No matching journal accounts found'
                      : '未找到匹配的期刊账号'
                    : isEn
                      ? 'Your Journal Vault is Ready'
                      : '把各个期刊的账号密码安心存进小树洞吧'}
                </div>
                <p className="text-xs text-[#636E5E] mt-1.5 max-w-xs mx-auto leading-relaxed">
                  {isEn
                    ? 'Store separate credentials per journal portal for one-click status checks.'
                    : '按期刊独立保存登录账号、密码与投稿网址，查稿时一键复制直达登录页。'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredEntries.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.portalUrl);
                  const isRevealed = revealedIds.has(item.id);
                  const isConfirmDelete = confirmDeleteId === item.id;

                  return (
                    <article
                      key={item.id}
                      className="nature-card-interactive rounded-3xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-extrabold text-[#233026] leading-snug">
                              {item.journalName}
                            </h3>
                            <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold bg-[#EFEAE0] text-[#49584B] border border-[#E2D9C5] rounded-full">
                              {getPlatformLabel(item.platform, lang)}
                            </span>
                            {item.orcidLogin && (
                              <span className="inline-flex items-center px-2.5 py-0.5 text-[11px] font-bold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0] rounded-full">
                                ORCID
                              </span>
                            )}
                          </div>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] hover:text-[#1E3D2E] hover:underline"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>{isEn ? 'Open Login Portal' : '直达登录页'}</span>
                            </a>
                          )}
                        </div>

                        {/* Edit / Delete Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          {isConfirmDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteEntry(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-7 px-2.5 text-xs font-bold text-white bg-[#A83834] hover:bg-[#882B28] rounded-full nature-btn"
                              >
                                {isEn ? 'Delete' : '确认删除'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 px-2 text-xs text-[#636E5E] hover:text-[#233026]"
                              >
                                {isEn ? 'Cancel' : '取消'}
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditForm(item)}
                                title={isEn ? 'Edit account' : '编辑账号'}
                                className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#2A523E] hover:bg-[#EAEFE6] transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                title={isEn ? 'Delete account' : '删除账号'}
                                className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[#8B9282] hover:text-[#A83834] hover:bg-[#FBEAE8] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Credentials Copy Rows */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold text-[#8B9282] uppercase tracking-wide">
                              {isEn ? 'Username / Email' : '用户名 / 邮箱'}
                            </div>
                            <div className="font-mono text-[#233026] truncate mt-0.5">
                              {item.username}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopy(item.username, `u_${item.id}`)}
                            className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full shrink-0 whitespace-nowrap nature-btn"
                          >
                            {copiedKey === `u_${item.id}` ? (
                              <>
                                <Check className="w-3 h-3 text-[#15803D]" />
                                <span className="text-[#15803D]">
                                  {isEn ? 'Copied' : '已复制'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3 text-[#2F5D46]" />
                                <span>{isEn ? 'Copy' : '复制'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold text-[#8B9282] uppercase tracking-wide">
                              {isEn ? 'Password' : '登录密码'}
                            </div>
                            <div className="font-mono text-[#233026] truncate mt-0.5">
                              {isRevealed ? item.password : '••••••••'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleReveal(item.id)}
                              title={
                                isRevealed
                                  ? isEn
                                    ? 'Hide password'
                                    : '隐藏密码'
                                  : isEn
                                    ? 'Show password'
                                    : '显示密码'
                              }
                              className="w-7 h-7 inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026] bg-white border border-[#E2D9C5] rounded-full nature-btn"
                            >
                              {isRevealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopy(item.password, `p_${item.id}`)}
                              className="h-7 px-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2A523E] bg-white border border-[#E2D9C5] hover:bg-[#EAEFE6] rounded-full whitespace-nowrap nature-btn"
                            >
                              {copiedKey === `p_${item.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-[#15803D]" />
                                  <span className="text-[#15803D]">
                                    {isEn ? 'Copied' : '已复制'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 text-[#2F5D46]" />
                                  <span>{isEn ? 'Copy' : '复制'}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {item.notes && (
                        <p className="text-xs text-[#636E5E] leading-relaxed pt-1.5 border-t border-[#EAE2D2]">
                          {item.notes}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

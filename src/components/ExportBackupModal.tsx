import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Download,
  FileJson,
  HardDrive,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { AppLanguage, PaperProject, StoredVault } from '../types';

export type BackupExportMode = 'projects-only' | 'with-vault-safe' | 'with-vault-full';

export interface ParsedBackupPayload {
  fileName: string;
  exportedAt?: string;
  activeProjectId?: string | null;
  projects: PaperProject[];
  totalSubmissions: number;
  vault?: StoredVault;
}

interface ExportBackupModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  projectCount: number;
  submissionCount: number;
  vaultCount: number;
  vaultLockEnabled: boolean;
  onClose: () => void;
  onConfirmExport: (mode: BackupExportMode) => void;
  onConfirmImport: (payload: ParsedBackupPayload) => void;
}

function validateAndParseBackup(
  rawText: string,
  fileName: string,
  isEn: boolean
): { data?: ParsedBackupPayload; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      error: isEn
        ? 'Invalid JSON syntax. Please choose an unmodified Paper Forest .json backup file.'
        : '文件不是有效的 JSON 格式，请选择未损坏的「种刊」.json 备份文件。',
    };
  }

  const isValidProject = (p: unknown): p is PaperProject => {
    if (!p || typeof p !== 'object') return false;
    const obj = p as Record<string, unknown>;
    return (
      typeof obj.id === 'string' &&
      obj.id.trim().length > 0 &&
      typeof obj.name === 'string' &&
      typeof obj.input === 'object' &&
      obj.input !== null
    );
  };

  let projects: PaperProject[] = [];
  let activeProjectId: string | null | undefined;
  let exportedAt: string | undefined;
  let vault: StoredVault | undefined;

  if (Array.isArray(parsed)) {
    if (parsed.length === 0 || !parsed.every(isValidProject)) {
      return {
        error: isEn
          ? 'Unrecognized backup structure. Your existing records have not been modified.'
          : '备份文件内容格式不匹配，未对您现有的数据做任何修改。',
      };
    }
    projects = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.projects)) {
      return {
        error: isEn
          ? 'This JSON file does not contain Paper Forest manuscript records. Your existing data is safe.'
          : '该 JSON 文件中未检测到有效的「种刊」论文项目数据，您原有的数据保持不变。',
      };
    }
    const isPaperForestExport = obj.app === 'Paper Forest';
    if (!obj.projects.every(isValidProject) || (obj.projects.length === 0 && !isPaperForestExport)) {
      return {
        error: isEn
          ? 'Invalid or empty Paper Forest backup file. Your existing records remain untouched.'
          : '备份文件结构不完整或无有效论文记录，已中止导入且未清空您原有的数据。',
      };
    }
    projects = obj.projects;
    activeProjectId =
      typeof obj.activeProjectId === 'string' || obj.activeProjectId === null
        ? obj.activeProjectId
        : undefined;
    exportedAt = typeof obj.exportedAt === 'string' ? obj.exportedAt : undefined;

    if (obj.vault && typeof obj.vault === 'object') {
      const vObj = obj.vault as Record<string, unknown>;
      if (Array.isArray(vObj.entries)) {
        vault = {
          version: 1,
          lockEnabled: Boolean(vObj.lockEnabled),
          salt: typeof vObj.salt === 'string' ? vObj.salt : undefined,
          verifier: vObj.verifier as StoredVault['verifier'],
          entries: vObj.entries as StoredVault['entries'],
        };
      }
    }
  } else {
    return {
      error: isEn
        ? 'Unrecognized file format. Please select a valid Paper Forest backup JSON.'
        : '文件格式无法识别，请选择有效的「种刊」JSON 备份文件。',
    };
  }

  const totalSubmissions = projects.reduce(
    (sum, p) => sum + (Array.isArray(p.submissions) ? p.submissions.length : 0),
    0
  );

  return {
    data: {
      fileName,
      exportedAt,
      activeProjectId,
      projects,
      totalSubmissions,
      vault,
    },
  };
}

export const ExportBackupModal: React.FC<ExportBackupModalProps> = ({
  isOpen,
  lang,
  projectCount,
  submissionCount,
  vaultCount,
  vaultLockEnabled,
  onClose,
  onConfirmExport,
  onConfirmImport,
}) => {
  const [mode, setMode] = useState<BackupExportMode>('projects-only');
  const [pendingImport, setPendingImport] = useState<ParsedBackupPayload | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isEn = lang === 'en';

  useEffect(() => {
    if (!isOpen) {
      setPendingImport(null);
      setImportError(null);
      setMode('projects-only');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    setPendingImport(null);

    if (file.size > 20 * 1024 * 1024) {
      setImportError(
        isEn
          ? 'File is too large (> 20 MB). Please choose a valid Paper Forest JSON backup.'
          : '文件过大（超过 20 MB），请选择正确的「种刊」JSON 备份文件。'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = validateAndParseBackup(String(reader.result ?? ''), file.name, isEn);
      if (result.error || !result.data) {
        setImportError(
          result.error ||
            (isEn
              ? 'Invalid backup file. Existing data was not changed.'
              : '备份文件格式无效，未更改现有数据。')
        );
        return;
      }
      setPendingImport(result.data);
    };
    reader.onerror = () => {
      setImportError(
        isEn
          ? 'Could not read this file. Please try again.'
          : '读取文件失败，请重试或检查文件权限。'
      );
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = () => {
    if (!pendingImport) return;
    onConfirmImport(pendingImport);
    setPendingImport(null);
    setImportError(null);
    onClose();
  };

  const formattedExportDate = pendingImport?.exportedAt
    ? pendingImport.exportedAt.slice(0, 10)
    : null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#233026]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-data-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="nature-card rounded-3xl w-full max-w-lg overflow-hidden bg-[#FFFEFA]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#F6F2E8] via-[#FFFEFA] to-[#EAEFE6]/70 border-b border-[#EAE2D2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center shrink-0 text-[#2F5D46]">
              <HardDrive className="w-4 h-4" />
            </span>
            <h2
              id="backup-data-modal-title"
              className="text-base font-extrabold text-[#233026] tracking-tight leading-none"
            >
              {isEn ? 'Local Data Backup' : '本地数据备份与恢复'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nature-btn w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] cursor-pointer shrink-0"
            aria-label={isEn ? 'Close backup modal' : '关闭备份弹窗'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Top Local Storage Notice */}
          <div className="p-3.5 rounded-2xl bg-[#F4F8F2] border border-[#D5E3D3] space-y-1.5">
            <p className="text-xs text-[#233026] leading-relaxed font-medium">
              {isEn
                ? 'Your data is stored locally in this browser by default. Export a backup file before switching devices or clearing browser cache so you can restore anytime (we recommend opening and bookmarking in your system browser).'
                : '您的数据默认仅保存在当前浏览器本地。更换设备或清理缓存前，可导出备份文件以便随时恢复（建议在系统浏览器中打开并收藏使用）。'}
            </p>
            <p className="text-[11px] text-[#5D6E5C] font-mono-tabular flex items-center gap-1.5 flex-wrap">
              <span>
                {isEn
                  ? `Current browser: ${projectCount} manuscript(s) · ${submissionCount} forest / submission record(s)`
                  : `当前浏览器本地：${projectCount} 篇论文项目 · ${submissionCount} 条投稿 / 学术森林记录`}
              </span>
            </p>
          </div>

          {/* Section 1: Export Backup (JSON) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-[#233026] flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5 text-[#2F5D46]" />
                <span>{isEn ? 'Export Backup (JSON)' : '导出备份（JSON）'}</span>
              </h3>
              <span className="text-[11px] text-[#636E5E] inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2F5D46]" />
                <span>{isEn ? 'API Key never exported' : '不含 Gemini API Key'}</span>
              </span>
            </div>

            <p className="text-xs text-[#636E5E] leading-relaxed">
              {isEn
                ? 'Packages all manuscript projects, submission timelines, Academic Forest progress, and excluded journal lists into a single JSON file. Your Gemini API Key is never included for your security.'
                : '将当前所有论文项目、投稿追踪记录、学术森林状态及已排除期刊列表打包下载为 paperforest-backup-YYYY-MM-DD.json 文件。为保护您的隐私安全，绝不会导出您的 Gemini API Key。'}
            </p>

            {/* Optional Journal Vault Inclusion Choices (only shown when user has vault entries) */}
            {vaultCount > 0 && (
              <div className="space-y-2 pt-0.5">
                <label
                  className={`block rounded-2xl border p-3 cursor-pointer transition-colors ${
                    mode === 'projects-only'
                      ? 'border-[#2F5D46] bg-[#EAEFE6]/45'
                      : 'border-[#E2D9C5] hover:border-[#C6D8C8]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="export-mode"
                      checked={mode === 'projects-only'}
                      onChange={() => setMode('projects-only')}
                      className="mt-0.5 accent-[#2F5D46]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#233026]">
                        {isEn
                          ? 'Manuscripts, Forest & Exclusions Only (Recommended)'
                          : '仅导出论文项目、学术森林与排除列表（推荐 · 不含账密）'}
                      </div>
                      <p className="text-[11px] text-[#636E5E] mt-0.5">
                        {isEn
                          ? 'Excludes Journal Vault credentials & API Key completely.'
                          : '完全不包含期刊账号库密码与 API Key，适合日常安全备份。'}
                      </p>
                    </div>
                  </div>
                </label>

                <label
                  className={`block rounded-2xl border p-3 cursor-pointer transition-colors ${
                    mode === 'with-vault-safe'
                      ? 'border-[#2F5D46] bg-[#EAEFE6]/45'
                      : 'border-[#E2D9C5] hover:border-[#C6D8C8]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="export-mode"
                      checked={mode === 'with-vault-safe'}
                      onChange={() => setMode('with-vault-safe')}
                      className="mt-0.5 accent-[#2F5D46]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#233026] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
                        <span>
                          {vaultLockEnabled
                            ? isEn
                              ? `Also Include Encrypted Journal Vault (${vaultCount})`
                              : `同时包含已加密的期刊账号库（${vaultCount} 条 · 密文）`
                            : isEn
                              ? `Also Include Journal Vault Without Passwords (${vaultCount})`
                              : `同时包含期刊账号库目录但剔除密码（${vaultCount} 条）`}
                        </span>
                      </div>
                    </div>
                  </div>
                </label>

                {!vaultLockEnabled && (
                  <label
                    className={`block rounded-2xl border p-3 cursor-pointer transition-colors ${
                      mode === 'with-vault-full'
                        ? 'border-[#D99B43] bg-[#FBF2DA]/60'
                        : 'border-[#E2D9C5] hover:border-[#E5C989]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="export-mode"
                        checked={mode === 'with-vault-full'}
                        onChange={() => setMode('with-vault-full')}
                        className="mt-0.5 accent-[#94631A]"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#94631A] flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 text-[#94631A] shrink-0" />
                          <span>
                            {isEn
                              ? `Include Full Journal Vault with Plaintext Passwords (${vaultCount})`
                              : `包含完整期刊账号库（含明文密码，共 ${vaultCount} 条 · 请妥善保管）`}
                          </span>
                        </div>
                      </div>
                    </div>
                  </label>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => onConfirmExport(mode)}
              className="nature-btn nature-primary-shadow w-full h-11 px-5 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{isEn ? 'Export Backup (JSON)' : '导出备份（JSON）'}</span>
            </button>
          </div>

          {/* Hairline Divider */}
          <div className="border-t border-[#EAE2D2]" />

          {/* Section 2: Import Backup (JSON) with Validation & 2-Step Confirmation */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-[#233026] flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-[#2F5D46]" />
              <span>{isEn ? 'Import Backup (JSON)' : '导入备份（JSON）'}</span>
            </h3>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            {!pendingImport ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="nature-btn w-full h-10 px-5 rounded-full bg-[#F4F8F2] hover:bg-[#E7F0E5] text-[#2A523E] border border-[#C6D8C8] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <FileJson className="w-4 h-4 text-[#2F5D46] shrink-0" />
                <span>{isEn ? 'Import Backup (JSON)' : '导入备份（JSON）'}</span>
              </button>
            ) : (
              /* Secondary Confirmation Panel before overwriting current browser data */
              <div className="p-4 rounded-2xl bg-[#FBF2DA]/85 border border-[#E5C989] space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#94631A] shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-extrabold text-[#7D5214]">
                      {isEn
                        ? 'Importing will overwrite existing records in this browser. Continue?'
                        : '导入将覆盖当前浏览器中的现有记录，是否继续？'}
                    </p>
                    <p className="text-[11px] text-[#7D5214]/90 leading-relaxed break-all">
                      {isEn ? 'Selected file: ' : '已校验备份文件：'}
                      <span className="font-semibold">{pendingImport.fileName}</span>
                    </p>
                    <p className="text-[11px] text-[#7D5214]/90 font-mono-tabular">
                      {isEn
                        ? `${pendingImport.projects.length} manuscript(s) · ${pendingImport.totalSubmissions} submission / tree record(s)${formattedExportDate ? ` · Exported ${formattedExportDate}` : ''}`
                        : `包含 ${pendingImport.projects.length} 篇论文项目 · ${pendingImport.totalSubmissions} 条投稿 / 森林记录${formattedExportDate ? ` · 导出于 ${formattedExportDate}` : ''}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingImport(null);
                      setImportError(null);
                    }}
                    className="nature-btn h-9 px-4 rounded-full text-xs font-semibold text-[#636E5E] bg-white border border-[#E2D9C5] hover:bg-[#F6F2E8] cursor-pointer"
                  >
                    {isEn ? 'Cancel' : '取消'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteImport}
                    className="nature-btn h-9 px-4 rounded-full text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] nature-primary-shadow inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Confirm Overwrite & Import' : '确认覆盖导入'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Friendly Validation Error Alert (existing data untouched) */}
            {importError && (
              <div className="p-3 rounded-2xl bg-[#FBEAE8] border border-[#ECC4C0] flex items-start gap-2 text-xs text-[#A83834] leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-medium">{importError}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Edit3,
  FolderPlus,
  Globe,
  KeyRound,
  Lock,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage, PaperProject } from '../types';
import { getLatestEvent } from '../utils/submissionUtils';

interface TopBarProps {
  lang: AppLanguage;
  onChangeLang: (lang: AppLanguage) => void;
  totalSubmissionsCount: number;
  isForestOpen: boolean;
  onToggleForest: () => void;
  vaultCount: number;
  vaultLocked: boolean;
  onOpenVault: () => void;
  projects: PaperProject[];
  activeProject: PaperProject | null;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onRenameProject: (id: string, newName: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenBackupModal: () => void;
  hasApiKey: boolean;
  onOpenApiKeyModal: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  lang,
  onChangeLang,
  totalSubmissionsCount,
  isForestOpen,
  onToggleForest,
  vaultCount,
  vaultLocked,
  onOpenVault,
  projects,
  activeProject,
  onSelectProject,
  onCreateProject,
  onRenameProject,
  onDeleteProject,
  onOpenBackupModal,
  hasApiKey,
  onOpenApiKeyModal,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  const isEn = lang === 'en';

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setCreating(false);
        setRenamingId(null);
        setConfirmDeleteId(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    onCreateProject(trimmed);
    setNewProjectName('');
    setCreating(false);
    setMenuOpen(false);
  };

  const handleRenameSubmit = (id: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      onRenameProject(id, trimmed);
    }
    setRenamingId(null);
    setRenameValue('');
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#FFFEFA]/92 backdrop-blur-md border-b border-[#E2D9C5] shadow-[0_4px_20px_rgba(47,93,70,0.06)] px-4 lg:px-6 flex items-center justify-between gap-3">
      {/* Zone 1: Cute Nature Brand Wordmark + Project Switcher */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (isForestOpen) onToggleForest();
          }}
          className={`flex items-center gap-2 text-[#233026] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] rounded-full ${
            isForestOpen ? 'cursor-pointer hover:opacity-85 transition-opacity' : 'cursor-default'
          }`}
          title={isForestOpen ? (isEn ? 'Back to Workspace' : '返回工作台') : undefined}
        >
          <span className="w-11 h-11 rounded-full overflow-hidden bg-[#F7F3E9] border border-[#DFC99B] ring-2 ring-[#FBF2DA]/80 shadow-[0_2px_10px_rgba(196,139,59,0.2)] inline-flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/Gemini_Generated_Image_acbd98c8c33e4213_62ea1138.jpeg"
              alt={isEn ? 'Paper Forest Emblem' : '种刊徽标'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-[1.08]"
            />
          </span>
          <span className="text-base font-extrabold tracking-tight whitespace-nowrap text-[#233026] flex items-baseline gap-1.5">
            {isEn ? (
              'Paper Forest'
            ) : (
              <>
                <span>种刊</span>
                <span className="hidden xl:inline text-xs font-bold text-[#94631A]">
                  Paper Forest
                </span>
              </>
            )}
          </span>
        </button>

        <span className="hidden sm:inline-block h-5 w-px bg-[#E2D9C5] shrink-0" aria-hidden="true" />

        {/* Zone 2: Current Paper Project Dropdown Switcher */}
        <div className="relative min-w-0" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="nature-btn flex items-center gap-2 h-10 px-4 rounded-full border border-[#E2D9C5] bg-[#F6F2E8] hover:bg-[#EAEFE6] hover:border-[#CBBF9F] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] max-w-[210px] sm:max-w-[320px] lg:max-w-[400px] cursor-pointer"
            aria-expanded={menuOpen}
            aria-haspopup="listbox"
          >
            <span className="text-xs text-[#636E5E] whitespace-nowrap shrink-0 hidden md:inline">
              {isEn ? 'Manuscript' : '当前论文项目'}
            </span>
            {activeProject ? (
              <>
                <span className="text-sm font-bold text-[#233026] truncate">
                  {activeProject.name}
                </span>
                <span className="text-xs font-mono-tabular text-[#636E5E] whitespace-nowrap shrink-0 hidden sm:inline">
                  {isEn
                    ? `(${activeProject.submissions.length} rnd)`
                    : `(${activeProject.submissions.length}轮)`}
                </span>
              </>
            ) : (
              <span className="text-sm font-semibold text-[#636E5E] truncate">
                {isEn ? 'No Manuscripts Yet' : '暂无论文项目'}
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-[#636E5E] shrink-0 transition-transform duration-150 ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div className="nature-card absolute left-0 mt-2.5 w-[340px] sm:w-[420px] rounded-3xl py-2.5 z-50 overflow-hidden">
              <div className="px-4 py-2 border-b border-[#EAE2D2] flex items-center justify-between">
                <span className="text-xs font-bold text-[#636E5E]">
                  {isEn
                    ? `Manuscript Projects · ${projects.length} total`
                    : `论文项目管理 · 共 ${projects.length} 篇`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreating(true);
                    setRenamingId(null);
                    setConfirmDeleteId(null);
                  }}
                  className="nature-btn h-7 px-3 rounded-full bg-[#EAEFE6] hover:bg-[#DCE5D7] inline-flex items-center gap-1 text-xs font-bold text-[#2A523E] whitespace-nowrap cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  {isEn ? 'New Project' : '新建论文项目'}
                </button>
              </div>

              {creating && (
                <form
                  onSubmit={handleCreateSubmit}
                  className="px-4 py-3 bg-[#FAF7F0] border-b border-[#EAE2D2] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder={isEn ? 'Enter new manuscript project name...' : '输入新论文项目名称...'}
                    autoFocus
                    className="flex-1 h-9 px-3.5 text-sm text-[#233026] bg-white border border-[#E2D9C5] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] placeholder:text-[#8B9282]"
                  />
                  <button
                    type="submit"
                    className="nature-btn h-9 px-4 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isEn ? 'Create' : '创建'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreating(false);
                      setNewProjectName('');
                    }}
                    className="nature-btn h-9 w-9 inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] rounded-full cursor-pointer"
                    aria-label={isEn ? 'Cancel create' : '取消新建'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              )}

              <div className="max-h-72 overflow-y-auto py-1">
                {projects.length === 0 ? (
                  <div className="px-5 py-6 text-center space-y-3">
                    <div className="w-10 h-10 mx-auto rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center text-lg">
                      🌱
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#233026]">
                        {isEn ? 'No manuscript projects yet' : '还没有创建论文项目'}
                      </p>
                      <p className="text-[11px] text-[#636E5E] leading-relaxed">
                        {isEn
                          ? 'Create your first paper to start journal matching and track submissions.'
                          : '新建第一篇论文，即可开启智能选刊与投稿成长追踪。'}
                      </p>
                    </div>
                    {!creating && (
                      <button
                        type="button"
                        onClick={() => setCreating(true)}
                        className="nature-btn h-8 px-4 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Create First Paper' : '新建第一篇论文'}</span>
                      </button>
                    )}
                  </div>
                ) : (
                projects.map((proj) => {
                  const isActive = proj.id === activeProject?.id;
                  const isRenaming = renamingId === proj.id;
                  const isConfirmingDelete = confirmDeleteId === proj.id;

                  return (
                    <div
                      key={proj.id}
                      className={`mx-2 my-0.5 px-3 py-2 rounded-2xl flex items-center justify-between gap-2 transition-colors ${
                        isActive ? 'bg-[#EAEFE6]/75' : 'hover:bg-[#F6F2E8]'
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex-1 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleRenameSubmit(proj.id);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            autoFocus
                            className="flex-1 h-8 px-3 text-sm text-[#233026] bg-white border border-[#2F5D46] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46]"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameSubmit(proj.id)}
                            className="nature-btn h-8 px-3 text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] rounded-full whitespace-nowrap cursor-pointer"
                          >
                            {isEn ? 'Save' : '保存'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="nature-btn h-8 px-2.5 text-xs text-[#636E5E] hover:text-[#233026] rounded-full cursor-pointer"
                          >
                            {isEn ? 'Cancel' : '取消'}
                          </button>
                        </div>
                      ) : isConfirmingDelete ? (
                        <div className="flex-1 flex items-center justify-between gap-2 py-0.5">
                          <span className="text-xs text-[#A83834] font-semibold truncate">
                            {isEn
                              ? 'Delete this project and all submission records?'
                              : '确认删除该项目及其所有投稿记录？'}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProject(proj.id);
                                setConfirmDeleteId(null);
                              }}
                              className="nature-btn h-7 px-3 text-xs font-bold text-[#A83834] bg-[#FBEAE8] hover:bg-[#ECC4C0] border border-[#ECC4C0] rounded-full whitespace-nowrap cursor-pointer"
                            >
                              {isEn ? 'Delete' : '确认删除'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="nature-btn h-7 px-2.5 text-xs text-[#636E5E] hover:text-[#233026] rounded-full cursor-pointer"
                            >
                              {isEn ? 'Cancel' : '取消'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {(() => {
                            const publishedRecord = proj.submissions.find(
                              (s) =>
                                getLatestEvent(s)?.status === 'Published' ||
                                s.isDirectPublished
                            );
                            const isPublished = Boolean(publishedRecord);

                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectProject(proj.id);
                                  setMenuOpen(false);
                                }}
                                className="flex-1 min-w-0 text-left py-0.5 cursor-pointer"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isActive && (
                                    <Check className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
                                  )}
                                  <span
                                    className={`text-sm truncate ${
                                      isActive
                                        ? 'font-bold text-[#2A523E]'
                                        : 'font-semibold text-[#233026]'
                                    }`}
                                  >
                                    {proj.name}
                                  </span>
                                  {isPublished && (
                                    <span className="shrink-0 px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#FBF2DA] text-[#94631A] border border-[#E5C989] whitespace-nowrap">
                                      🌳 {isEn ? 'Published' : '已发表'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#636E5E] mt-0.5 flex items-center gap-2 font-mono-tabular min-w-0">
                                  {isPublished && publishedRecord ? (
                                    <>
                                      <span className="truncate font-sans font-medium text-[#2A523E]">
                                        {publishedRecord.journalName}
                                      </span>
                                      {publishedRecord.publishedDate && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="shrink-0">
                                            {publishedRecord.publishedDate}
                                          </span>
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      <span>
                                        {isEn
                                          ? `${proj.submissions.length} submitted`
                                          : `已投 ${proj.submissions.length} 本期刊`}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {proj.recommendation
                                          ? isEn
                                            ? 'Matches ready'
                                            : '已有选刊结果'
                                          : isEn
                                            ? 'Not matched yet'
                                            : '待启动选刊'}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </button>
                            );
                          })()}

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(proj.id);
                                setRenameValue(proj.name);
                                setConfirmDeleteId(null);
                              }}
                              title={isEn ? 'Rename project' : '重命名论文项目'}
                              className="nature-btn w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#2A523E] hover:bg-[#EAEFE6] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(proj.id);
                                setRenamingId(null);
                              }}
                              title={isEn ? 'Delete project' : '删除论文项目'}
                              className="nature-btn w-8 h-8 inline-flex items-center justify-center rounded-full text-[#636E5E] hover:text-[#A83834] hover:bg-[#FBEAE8] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Zone 3: Local Backup + Academic Forest + Journal Vault + API Key + Language Switcher */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenBackupModal}
          title={isEn ? 'Backup & Restore Local Data (JSON)' : '本地数据导出与导入备份 (JSON)'}
          className="nature-btn h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#233026] bg-white border border-[#E2D9C5] rounded-full hover:bg-[#F6F2E8] hover:border-[#CBBF9F] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] cursor-pointer"
        >
          <span aria-hidden="true" className="text-sm leading-none">
            💾
          </span>
          <span className="hidden lg:inline">{isEn ? 'Backup' : '备份数据'}</span>
        </button>

        {/* Global My Academic Forest Entry Trigger */}
        <button
          type="button"
          onClick={onToggleForest}
          aria-pressed={isForestOpen}
          className={`nature-btn h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold border rounded-full whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] cursor-pointer ${
            isForestOpen
              ? 'bg-[#2F5D46] text-white border-[#2F5D46] nature-primary-shadow'
              : 'text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border-[#CBD6C5]'
          }`}
          title={
            isEn
              ? 'Open My Academic Forest — Visual Overview of All Submissions'
              : '打开学术小森林 — 全局投稿成长可视化总览'
          }
        >
          <span aria-hidden="true" className="text-sm leading-none">
            🌳
          </span>
          <span>{isEn ? 'My Forest' : '学术森林'}</span>
          {totalSubmissionsCount > 0 && (
            <span
              className={`text-[11px] font-mono-tabular hidden sm:inline ${
                isForestOpen ? 'text-[#DCFCE7]' : 'text-[#2F5D46]'
              }`}
            >
              ({totalSubmissionsCount})
            </span>
          )}
        </button>

        {/* Global Journal Vault Trigger */}
        <button
          type="button"
          onClick={onOpenVault}
          className="nature-btn h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#2A523E] bg-[#EAEFE6] hover:bg-[#DCE5D7] border border-[#CBD6C5] rounded-full whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] cursor-pointer"
          title={isEn ? 'Open Journal Vault (One Journal, One Password)' : '打开全局期刊账号库（一刊一密）'}
        >
          {vaultLocked ? (
            <Lock className="w-3.5 h-3.5 text-[#94631A] shrink-0" />
          ) : (
            <KeyRound className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
          )}
          <span className="hidden md:inline">{isEn ? 'Journal Vault' : '期刊账号库'}</span>
          {vaultCount > 0 && (
            <span className="text-[11px] font-mono-tabular text-[#2F5D46] hidden sm:inline">
              ({vaultCount})
            </span>
          )}
        </button>

        {/* BYOK Gemini API Key Settings Trigger */}
        <button
          type="button"
          onClick={onOpenApiKeyModal}
          className={`nature-btn h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold border rounded-full whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F5D46] cursor-pointer ${
            hasApiKey
              ? 'font-bold text-[#2A523E] bg-[#EFF6EE] hover:bg-[#E2EFE0] border-[#BBD4BF]'
              : 'text-[#4A5F4E] bg-[#F7F5EE] hover:bg-[#EAEFE6] border-[#D6E0D3]'
          }`}
          title={
            hasApiKey
              ? isEn
                ? 'Gemini API Key connected (stored locally) — click to manage'
                : 'Gemini API Key 已连接（本地保存）— 点击管理'
              : isEn
                ? 'Optional: add your free Gemini API Key for in-app AI cards, or use no-key prompt copy'
                : '可选配置：填入免费 Gemini API Key 开启站内直出卡片，也可免 Key 复制提示词使用'
          }
        >
          <span aria-hidden="true" className="text-sm leading-none">
            🔑
          </span>
          {hasApiKey ? (
            <>
              <span>{isEn ? 'API Key' : 'API 设置'}</span>
              <span className="inline-flex items-center gap-1 ml-0.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0 bg-[#2F9E5B] ring-2 ring-[#CBEFD8]"
                  aria-hidden="true"
                />
                <span className="hidden xl:inline text-[11px] font-semibold text-[#2F5D46]">
                  {isEn ? 'Connected' : '已连接'}
                </span>
              </span>
            </>
          ) : (
            <span>
              <span className="hidden sm:inline">
                {isEn ? 'API Key (Optional)' : '配置 API（可选）'}
              </span>
              <span className="sm:hidden">{isEn ? 'API' : 'API'}</span>
            </span>
          )}
        </button>

        {/* Compact Bilingual Capsule Toggle (中 / EN) */}
        <div
          role="group"
          aria-label={isEn ? 'Language switcher' : '中英文语言切换'}
          className="h-9 p-1 inline-flex items-center bg-[#EAEFE6] border border-[#CBD6C5] rounded-full shrink-0"
        >
          <Globe className="w-3.5 h-3.5 text-[#2F5D46] ml-1.5 mr-1 hidden md:inline shrink-0" />
          <button
            type="button"
            onClick={() => onChangeLang('zh')}
            aria-pressed={lang === 'zh'}
            className={`nature-btn h-7 px-3 text-xs font-bold rounded-full whitespace-nowrap cursor-pointer ${
              lang === 'zh'
                ? 'bg-white text-[#2A523E] shadow-xs'
                : 'text-[#636E5E] hover:text-[#233026]'
            }`}
          >
            中
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            aria-pressed={lang === 'en'}
            className={`nature-btn h-7 px-3 text-xs font-bold rounded-full whitespace-nowrap cursor-pointer ${
              lang === 'en'
                ? 'bg-white text-[#2A523E] shadow-xs'
                : 'text-[#636E5E] hover:text-[#233026]'
            }`}
          >
            EN
          </button>
        </div>
      </div>
    </header>
  );
};

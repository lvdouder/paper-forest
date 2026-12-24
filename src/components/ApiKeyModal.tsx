import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types';
import { maskApiKeyPreview } from '../utils/apiKeyStorage';

interface ApiKeyModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  savedApiKey: string;
  noticeMessage?: string | null;
  onClose: () => void;
  onSaveKey: (apiKey: string) => void;
  onClearKey: () => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  lang,
  savedApiKey,
  noticeMessage,
  onClose,
  onSaveKey,
  onClearKey,
}) => {
  const isEn = lang === 'en';
  const [draftKey, setDraftKey] = useState(savedApiKey);
  const [showKey, setShowKey] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraftKey(savedApiKey);
      setShowKey(false);
      setFormError(null);
    }
  }, [isOpen, savedApiKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isConnected = Boolean(savedApiKey.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftKey.trim();
    if (!cleaned) {
      setFormError(
        isEn
          ? 'Please paste a valid Gemini API Key before saving.'
          : '请先粘贴有效的 Gemini API Key 后再保存。'
      );
      return;
    }
    if (cleaned.length < 10 || /[\s\r\n]/.test(cleaned)) {
      setFormError(
        isEn
          ? 'This API Key format looks incomplete or contains spaces. Please check and paste again.'
          : 'API Key 格式似乎不完整或包含空格，请检查后重新粘贴。'
      );
      return;
    }
    onSaveKey(cleaned);
    onClose();
  };

  const handleClear = () => {
    onClearKey();
    setDraftKey('');
    setFormError(null);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#233026]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
      onClick={onClose}
    >
      <div
        className="nature-card rounded-3xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#F6F2E8] via-[#FFFEFA] to-[#EAEFE6]/70 border-b border-[#EAE2D2] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#EAEFE6] border border-[#CBD6C5] flex items-center justify-center shrink-0 text-[#2F5D46]">
              <KeyRound className="w-4 h-4" />
            </span>
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <h2
                id="api-key-modal-title"
                className="text-base font-extrabold text-[#233026] tracking-tight leading-none"
              >
                {isEn ? 'Gemini API Key Settings' : 'Gemini API Key 设置'}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border leading-tight ${
                  isConnected
                    ? 'bg-[#EAEFE6] text-[#2A523E] border-[#B7CEBC]'
                    : 'bg-[#FBF2DA] text-[#94631A] border-[#E5C989]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isConnected ? 'bg-[#2F9E5B]' : 'bg-[#D99B43]'
                  }`}
                />
                {isConnected
                  ? isEn
                    ? 'Connected'
                    : '已连接'
                  : isEn
                    ? 'Not configured'
                    : '未配置'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="nature-btn w-8 h-8 rounded-full inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026] hover:bg-[#EAEFE6] cursor-pointer shrink-0"
            aria-label={isEn ? 'Close API settings' : '关闭 API 设置'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 bg-[#FFFEFA]">
          {/* Friendly auto-triggered notice when user clicks an AI action without a key */}
          {noticeMessage && (
            <div className="p-3.5 rounded-2xl bg-[#FBF2DA] border border-[#E5C989] flex items-start gap-2.5 text-xs text-[#7D5214] leading-relaxed">
              <Sparkles className="w-4 h-4 text-[#B87D28] shrink-0 mt-0.5" />
              <div className="font-semibold">{noticeMessage}</div>
            </div>
          )}

          {/* API Key Input Field */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="user-gemini-api-key-input"
                className="text-xs font-bold text-[#233026]"
              >
                {isEn ? 'Your Gemini API Key' : '您的 Gemini API Key'}
              </label>
              {isConnected && (
                <span className="text-[11px] font-mono-tabular text-[#636E5E]">
                  {isEn ? 'Current: ' : '当前：'}
                  {maskApiKeyPreview(savedApiKey)}
                </span>
              )}
            </div>

            <div className="relative">
              <input
                id="user-gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={draftKey}
                onChange={(e) => {
                  setDraftKey(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  isEn
                    ? 'Paste your key starting with AIza...'
                    : '在此粘贴您的 Gemini API Key（通常以 AIza 开头）...'
                }
                autoComplete="off"
                spellCheck={false}
                autoFocus
                className="w-full h-11 pl-4 pr-11 text-sm font-mono-tabular text-[#233026] bg-white border border-[#D8CEB8] rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#2F5D46] focus:border-[#2F5D46] placeholder:font-sans placeholder:text-[#8B9282]"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full inline-flex items-center justify-center text-[#636E5E] hover:text-[#2A523E] hover:bg-[#EAEFE6] transition-colors cursor-pointer"
                aria-label={
                  showKey
                    ? isEn
                      ? 'Hide API Key'
                      : '隐藏 API Key'
                    : isEn
                      ? 'Show API Key'
                      : '显示 API Key'
                }
                title={
                  showKey
                    ? isEn
                      ? 'Hide API Key'
                      : '隐藏密钥'
                    : isEn
                      ? 'Show API Key'
                      : '显示密钥'
                }
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {formError && (
              <p className="text-xs font-semibold text-[#A83834] flex items-center gap-1.5 pt-0.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{formError}</span>
              </p>
            )}
          </div>

          {/* Privacy Guarantee */}
          <div className="p-3.5 rounded-2xl bg-[#F4F8F2] border border-[#D5E3D3] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#2F5D46] shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs leading-relaxed">
              <p className="font-semibold text-[#233026]">
                {isEn
                  ? 'Your API Key is stored locally in your browser (localStorage) only and will never be stored on any server.'
                  : '您的 API Key 仅保存在当前浏览器本地（localStorage），不会上传至任何服务器。'}
              </p>
              <p className="text-[11px] text-[#636E5E]">
                {isEn
                  ? 'Offline features (creating papers, tracking submissions, Academic Forest, planting published papers) are always 100% free without an API Key.'
                  : '不涉及 AI 的功能（新建论文、投稿进度追踪、学术森林种树、补种已发表论文等）无需配置 Key 即可直接免费使用。'}
              </p>
            </div>
          </div>

          {/* Concise 3-Step Free Acquisition Guide */}
          <div className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#E2D9C5] space-y-2.5">
            <div className="text-xs font-bold text-[#233026]">
              {isEn ? '3-Step Free Setup (No Credit Card Required)' : '3 步免费获取（无需绑卡）'}
            </div>
            <p className="text-[11.5px] text-[#4E5E52] leading-relaxed">
              {isEn
                ? '① Sign in to Google AI Studio → ② Click "Get API key" to create a free key → ③ Paste it above (stored only in your local browser, never uploaded to any server).'
                : '① 登录 Google AI Studio → ② 点击 Get API key 创建免费密钥 → ③ 粘贴到此处，密钥仅保存在您本地浏览器中，不会上传服务器。'}
            </p>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="nature-btn w-full px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F3ECE0] border border-[#E2D9C5] hover:border-[#CBBF9F] flex items-center justify-between gap-3 group"
            >
              <span className="text-xs font-bold text-[#2A523E] group-hover:text-[#1F3F2F]">
                {isEn
                  ? '👉 Open Google AI Studio to Get Free API Key'
                  : '👉 前往 Google AI Studio 免费获取 API Key'}
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
            </a>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 border-t border-[#EAE2D2] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleClear}
              disabled={!isConnected && !draftKey.trim()}
              className={`nature-btn h-10 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border ${
                isConnected || draftKey.trim()
                  ? 'bg-[#FBEAE8] hover:bg-[#F5D6D2] text-[#A83834] border-[#ECC4C0] cursor-pointer'
                  : 'bg-[#F6F2E8] text-[#9AA093] border-[#E2D9C5] cursor-not-allowed'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isEn ? 'Clear Key' : '清除 Key'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="nature-btn h-10 px-4 rounded-full text-xs font-semibold text-[#636E5E] hover:text-[#233026] hover:bg-[#F6F2E8] cursor-pointer"
              >
                {isEn ? 'Cancel' : '取消'}
              </button>
              <button
                type="submit"
                className="nature-btn h-10 px-5 rounded-full text-xs font-bold text-white bg-[#2F5D46] hover:bg-[#234735] nature-primary-shadow inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isEn ? 'Save Settings' : '保存设置'}</span>
              </button>
            </div>
          </div>

          {/* Restrained Xiaohongshu Help Hint */}
          <p className="pt-1 text-center text-[11px] text-[#788777] leading-relaxed">
            {isEn ? (
              <>
                Need help setting up your Key? Find me on Xiaohongshu{' '}
                <a
                  href="https://xhslink.com/o/5wMjN21sGx3"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2F5D46] hover:text-[#1F4432] underline-offset-2 hover:underline transition-colors"
                >
                  @Shiry
                </a>
              </>
            ) : (
              <>
                获取或配置 Key 遇到问题？欢迎前往小红书{' '}
                <a
                  href="https://xhslink.com/o/5wMjN21sGx3"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#2F5D46] hover:text-[#1F4432] underline-offset-2 hover:underline transition-colors"
                >
                  @Shiry
                </a>{' '}
                交流反馈
              </>
            )}
          </p>
        </form>
      </div>
    </div>
  );
};

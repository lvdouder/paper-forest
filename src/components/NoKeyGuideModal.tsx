import React, { useEffect } from 'react';
import { X, Copy, KeyRound, Eye, Sparkles, ArrowRight } from 'lucide-react';
import { AppLanguage } from '../types';

interface NoKeyGuideModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  context: 'recommend' | 'checklist';
  onClose: () => void;
  onCopyPrompt: () => void;
  onOpenApiKeyModal: () => void;
  onPreviewDemo: () => void;
}

export const NoKeyGuideModal: React.FC<NoKeyGuideModalProps> = ({
  isOpen,
  lang,
  context,
  onClose,
  onCopyPrompt,
  onOpenApiKeyModal,
  onPreviewDemo,
}) => {
  const isZh = lang === 'zh';

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isChecklist = context === 'checklist';

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#18291E]/40 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-[#DCE5D8] bg-[#FFFEFA] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#F6F2E8] border-b border-[#E5DEC9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#EAF2EC] border border-[#D4E3D7] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#2F5D46]" />
            </div>
            <h3 className="text-[15px] font-bold text-[#1C2A22] tracking-tight truncate">
              {isZh
                ? isChecklist
                  ? '尚未配置 API Key，有 3 种顺畅使用方式'
                  : '尚未配置 API Key，试试这 3 种零门槛方式'
                : isChecklist
                ? 'No API Key Yet — 3 Easy Ways to Continue'
                : 'No API Key Yet — 3 Zero-Friction Options'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5E7065] hover:text-[#1C2A22] hover:bg-[#EAE5D7] transition-colors shrink-0"
            aria-label={isZh ? '关闭' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-3.5">
          <p className="text-[13px] text-[#4C5F53] leading-relaxed">
            {isZh
              ? '投稿记录追踪、学术森林种树、补种已发表论文与本地备份均无需 Key。如需使用 AI 生成功能，您可以自由选择以下任意方式：'
              : 'Submission tracking, the Academic Forest, planting published papers, and local backups all work offline without a key. For AI features, choose any option below:'}
          </p>

          <div className="space-y-2.5">
            {/* Option 1: Copy Prompt (No Key) */}
            <button
              type="button"
              onClick={() => {
                onCopyPrompt();
                onClose();
              }}
              className="w-full text-left p-3.5 rounded-xl border-2 border-[#2F5D46] bg-[#F2F7F3] hover:bg-[#E7F1E9] transition-all group flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-lg bg-[#2F5D46] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <Copy className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-bold text-[#1D3E2D]">
                    {isZh
                      ? '📋 直接复制专属提示词（免 Key）'
                      : '📋 Copy Tailored Prompt (No Key Needed)'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#2F5D46] opacity-70 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="text-[12px] text-[#456352] mt-1 leading-relaxed">
                  {isZh
                    ? '支持直接粘贴到 DeepSeek / Kimi / ChatGPT / Gemini 网页版使用，已自动带上当前论文信息与排除期刊。'
                    : 'Paste directly into DeepSeek / Kimi / ChatGPT / Gemini Web — automatically includes your manuscript details and excluded journals.'}
                </p>
              </div>
            </button>

            {/* Option 2: Configure Free Gemini API Key */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenApiKeyModal();
              }}
              className="w-full text-left p-3.5 rounded-xl border border-[#DCE5D8] bg-white hover:border-[#A8C2AF] hover:bg-[#FAFBF8] transition-all group flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-lg bg-[#F5F2E8] border border-[#E5DEC9] text-[#2F5D46] flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[#1C2A22]">
                    {isZh
                      ? '🔑 填写我自己的免费 Gemini API Key'
                      : '🔑 Enter My Own Free Gemini API Key'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#6B7E72] group-hover:text-[#2F5D46] group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="text-[12px] text-[#5B6E62] mt-1 leading-relaxed">
                  {isZh
                    ? '3 步获取，无需绑卡，仅存本地浏览器，开启站内直出交互式选刊卡片与投稿核对清单。'
                    : '3 quick steps, no credit card required, stored locally in your browser for interactive in-app cards & checklists.'}
                </p>
              </div>
            </button>

            {/* Option 3: Preview Static Demo */}
            <button
              type="button"
              onClick={() => {
                onPreviewDemo();
                onClose();
              }}
              className="w-full text-left p-3.5 rounded-xl border border-[#DCE5D8] bg-white hover:border-[#A8C2AF] hover:bg-[#FAFBF8] transition-all group flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-lg bg-[#EEF5F0] border border-[#D4E3D7] text-[#2F5D46] flex items-center justify-center shrink-0 mt-0.5">
                <Eye className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-[#1C2A22]">
                    {isZh ? '👀 先看示例效果' : '👀 Preview Interactive Demo First'}
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#6B7E72] group-hover:text-[#2F5D46] group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="text-[12px] text-[#5B6E62] mt-1 leading-relaxed">
                  {isZh
                    ? isChecklist
                      ? '立即体验 6 大类 16 项真实感投稿核对清单与勾选进度，零消耗、不影响您的真实记录。'
                      : '立即体验三梯队选刊卡片、官网直达与排除交互，零 API 消耗、不影响您的真实论文记录。'
                    : isChecklist
                    ? 'Explore a 6-category, 16-item interactive submission checklist with live progress — zero API cost, never touches your real data.'
                    : 'Explore 3-tier journal matching cards, official site links, and exclusion controls — zero API cost, never touches your real data.'}
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

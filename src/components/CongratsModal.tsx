import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Trees, X } from 'lucide-react';
import { AppLanguage } from '../types';

export interface CongratsModalProps {
  isOpen: boolean;
  lang: AppLanguage;
  journalName?: string;
  paperTitle?: string;
  onClose: () => void;
  onVisitForest: () => void;
  onCopySuccess: (message: string) => void;
  onCopyError: (message: string) => void;
}

const XHS_PROFILE_URL = 'https://xhslink.com/o/5wMjN21sGx3';

interface ConfettiSpec {
  left: string;
  delay: string;
  duration: string;
  driftX: string;
  rot: string;
  color: string;
  shape: 'leaf' | 'petal' | 'dot';
}

const CELEBRATION_PARTICLES: ConfettiSpec[] = [
  { left: '8%', delay: '0ms', duration: '2.3s', driftX: '-14px', rot: '-140deg', color: '#2F5D46', shape: 'leaf' },
  { left: '16%', delay: '180ms', duration: '2.6s', driftX: '18px', rot: '175deg', color: '#C48B3B', shape: 'petal' },
  { left: '25%', delay: '90ms', duration: '2.1s', driftX: '-8px', rot: '110deg', color: '#6E9B77', shape: 'dot' },
  { left: '34%', delay: '260ms', duration: '2.5s', driftX: '16px', rot: '-160deg', color: '#3E7A5B', shape: 'leaf' },
  { left: '44%', delay: '40ms', duration: '2.2s', driftX: '-12px', rot: '145deg', color: '#D9A756', shape: 'petal' },
  { left: '54%', delay: '210ms', duration: '2.7s', driftX: '14px', rot: '-120deg', color: '#2F5D46', shape: 'leaf' },
  { left: '64%', delay: '120ms', duration: '2.3s', driftX: '-16px', rot: '190deg', color: '#8BB390', shape: 'dot' },
  { left: '74%', delay: '280ms', duration: '2.5s', driftX: '10px', rot: '-150deg', color: '#C48B3B', shape: 'petal' },
  { left: '84%', delay: '60ms', duration: '2.2s', driftX: '-14px', rot: '130deg', color: '#4B8666', shape: 'leaf' },
  { left: '92%', delay: '190ms', duration: '2.4s', driftX: '12px', rot: '-170deg', color: '#D9A756', shape: 'dot' },
];

export const CongratsModal: React.FC<CongratsModalProps> = ({
  isOpen,
  lang,
  journalName,
  paperTitle,
  onClose,
  onVisitForest,
  onCopySuccess,
  onCopyError,
}) => {
  const isEn = lang === 'en';
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const shareText = isEn
    ? 'Just got my paper accepted and planted a new tree on Paper Forest! Sharing the good news with @Shiry (ID: leyu_lyu) on Xiaohongshu 🎉'
    : '刚在「种刊」喜提中刊，来小红书 @Shiry（leyu_lyu）报喜沾好运啦🎉';

  const handleCopyShareNote = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = shareText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      onCopySuccess(
        isEn
          ? 'Copied! Search "leyu_lyu" on Xiaohongshu to find me'
          : '已复制！打开小红书搜 leyu_lyu 即可找到我'
      );
    } catch {
      onCopyError(
        isEn
          ? 'Copy failed — search "leyu_lyu" on Xiaohongshu'
          : '复制失败，请手动打开小红书搜索 leyu_lyu'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#233026]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="congrats-modal-title"
      onClick={onClose}
    >
      <div
        className="nature-card rounded-3xl w-full max-w-md overflow-hidden relative bg-[#FFFEFA]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Celebration Canopy & Restrained Leaf/Confetti Micro-Animation */}
        <div className="relative pt-7 pb-5 px-6 bg-gradient-to-b from-[#EDF4EC] via-[#F7F6EE] to-[#FFFEFA] border-b border-[#EAE2D2]/80 overflow-hidden text-center">
          {/* Confetti / Falling Botanical Leaves Layer */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-36 overflow-hidden"
            aria-hidden="true"
          >
            {CELEBRATION_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className="animate-congrats-particle absolute top-0"
                style={
                  {
                    left: p.left,
                    '--drift-delay': p.delay,
                    '--drift-dur': p.duration,
                    '--drift-x': p.driftX,
                    '--drift-rot': p.rot,
                  } as React.CSSProperties
                }
              >
                {p.shape === 'leaf' ? (
                  <svg width="11" height="14" viewBox="0 0 11 14" fill="none">
                    <path
                      d="M5.5 0.5C8.6 2.6 10.2 6.1 9.4 9.5C8.7 12.1 6.7 13.4 5.5 13.5C4.3 13.4 2.3 12.1 1.6 9.5C0.8 6.1 2.4 2.6 5.5 0.5Z"
                      fill={p.color}
                      fillOpacity="0.82"
                    />
                  </svg>
                ) : p.shape === 'petal' ? (
                  <span
                    className="block w-2.5 h-1.5 rounded-full"
                    style={{ backgroundColor: p.color, opacity: 0.85 }}
                  />
                ) : (
                  <span
                    className="block w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: p.color, opacity: 0.8 }}
                  />
                )}
              </span>
            ))}
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="nature-btn absolute top-3.5 right-3.5 w-8 h-8 rounded-full inline-flex items-center justify-center text-[#636E5E] hover:text-[#233026] hover:bg-[#E2ECE1] cursor-pointer z-10"
            aria-label={isEn ? 'Close celebration dialog' : '关闭庆祝弹窗'}
          >
            <X className="w-4 h-4" />
          </button>

          {/* Botanical Tree Emblem */}
          <div className="relative z-10 mx-auto w-16 h-16 rounded-full bg-[#FFFEFA] border border-[#D4E2D3] shadow-sm flex items-center justify-center animate-forest-grow">
            <svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <ellipse cx="24" cy="40" rx="12" ry="3" fill="#DCE6D8" />
              <path
                d="M24 39V24M24 29L19 25M24 27L29 23"
                stroke="#7A5B3E"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle cx="24" cy="17" r="10.5" fill="#2F5D46" />
              <circle cx="16.5" cy="21" r="6.5" fill="#3F785B" />
              <circle cx="31.5" cy="21" r="6.5" fill="#3F785B" />
              <circle cx="24" cy="12" r="5.5" fill="#4E8E6D" />
              <circle cx="19" cy="17" r="1.8" fill="#F2C864" />
              <circle cx="28.5" cy="15.5" r="1.8" fill="#F2C864" />
              <circle cx="25" cy="22" r="1.6" fill="#F6DF9F" />
            </svg>
          </div>

          <h2
            id="congrats-modal-title"
            className="relative z-10 mt-4 text-lg font-extrabold text-[#233026] tracking-tight leading-snug"
          >
            {isEn
              ? '🎉 Congrats on Your Acceptance!'
              : '🎉 恭喜中刊！你的学术森林又长出一棵大树'}
          </h2>

          {(journalName || paperTitle) && (
            <p className="relative z-10 mt-2 text-xs text-[#636E5E] leading-relaxed line-clamp-2">
              {journalName && (
                <span className="font-semibold text-[#2A523E]">{journalName}</span>
              )}
              {journalName && paperTitle && (
                <span className="mx-1.5 text-[#A7B2A3]" aria-hidden="true">
                  ·
                </span>
              )}
              {paperTitle && <span>{paperTitle}</span>}
            </p>
          )}
        </div>

        {/* Body Copy & Actions */}
        <div className="px-6 pt-5 pb-6 space-y-5 bg-[#FFFEFA]">
          <p className="text-sm text-[#39483B] text-center leading-relaxed">
            {isEn
              ? 'All that hard work finally paid off! Feel free to share the good news on Xiaohongshu @Shiry and pass the good luck along! 🌿'
              : '辛苦打磨终于开花结果啦～ 欢迎来小红书 @Shiry 报个喜，把这份好运也分给大家！🌿'}
          </p>

          <div className="space-y-2.5">
            {/* Primary CTA: Xiaohongshu Link */}
            <a
              href={XHS_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="nature-btn nature-primary-shadow w-full h-11 px-5 rounded-full bg-[#2F5D46] hover:bg-[#234735] text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>
                {isEn
                  ? 'Share Good News on Xiaohongshu @Shiry ↗'
                  : '去小红书 @Shiry 报喜 ↗'}
              </span>
              <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />
            </a>

            {/* Secondary Button: Copy Share Text + ID */}
            <button
              type="button"
              onClick={handleCopyShareNote}
              className="nature-btn w-full h-10 px-4 rounded-full bg-[#F4F8F2] hover:bg-[#E7F0E5] text-[#2A523E] border border-[#C6D8C8] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
              )}
              <span>
                {isEn
                  ? copied
                    ? 'Copied Share Note & ID!'
                    : 'Copy Share Note + Xiaohongshu ID'
                  : copied
                    ? '已复制报喜语与小红书号'
                    : '复制报喜语 + 小红书号'}
              </span>
            </button>

            {/* Gentle Close & Visit Academic Forest Button */}
            <button
              type="button"
              onClick={onVisitForest}
              className="w-full h-10 px-4 rounded-full text-xs font-semibold text-[#636E5E] hover:text-[#233026] hover:bg-[#F6F2E8] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trees className="w-3.5 h-3.5 text-[#2F5D46] shrink-0" />
              <span>
                {isEn ? 'Accept & Visit My Forest' : '收下祝福，去看大树'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import { useEffect, useState } from 'react';
import { ExternalLink, Pin, X } from 'lucide-react';
import { isSafeHttpUrl, isSafeImageUrl, type PublicCharacter } from '../types';

interface CharacterModalProps {
  character: PublicCharacter | null;
  onClose: () => void;
}

export function CharacterModal({ character, onClose }: CharacterModalProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [character?.id]);

  useEffect(() => {
    if (!character) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [character, onClose]);

  if (!character) return null;

  const validImage =
    Boolean(character.imageUrl) && isSafeImageUrl(character.imageUrl) && !imgError;
  const safeLinks = character.roleplayLinks.filter((link) => isSafeHttpUrl(link.url));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#10141F]/55 dark:bg-[#06080F]/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="character-modal-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tw-glass-strong relative w-full max-w-4xl max-h-[90dvh] rounded-3xl overflow-hidden flex flex-col"
      >
        {/* Top bar inside modal */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#1F2430]/10 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-2 text-xs font-medium text-[#619DC9] dark:text-[#36B8E8] min-w-0">
            <span className="truncate">{character.genre}</span>
            {character.isPinned && (
              <>
                <span aria-hidden="true" className="text-[#4C5568]/50 dark:text-[#B6C2DC]/50">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#C47C1A] dark:text-[#C4A1FF] whitespace-nowrap shrink-0">
                  <Pin className="h-3 w-3" aria-hidden="true" />
                  Nhân vật ghim
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ chi tiết"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#4C5568] hover:text-[#1F2430] hover:bg-[#1F2430]/8 dark:text-[#B6C2DC] dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto p-5 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 sm:gap-8 items-start">
            {/* Left column: 1:1 Portrait + Roleplay Links */}
            <div className="space-y-5">
              <div className="aspect-square w-full max-w-[340px] mx-auto lg:max-w-none rounded-2xl overflow-hidden border border-[#E49B39]/25 dark:border-[#9B60F5]/30 bg-gradient-to-br from-[#E49B39]/18 via-[#FAF5EB]/70 to-[#619DC9]/22 dark:from-[#36B8E8]/18 dark:via-[#151C2E]/90 dark:to-[#9B60F5]/22">
                {validImage ? (
                  <img
                    src={character.imageUrl}
                    alt={`Chân dung ${character.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center">
                    <span className="font-display text-2xl text-[#4C5568] dark:text-[#B6C2DC]">
                      {character.name}
                    </span>
                  </div>
                )}
              </div>

              {/* Roleplay Links */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold tracking-wide text-[#4C5568] dark:text-[#B6C2DC]">
                  Liên kết Roleplay
                </h3>
                {safeLinks.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    {safeLinks.map((link, idx) => (
                      <a
                        key={`${link.url}-${idx}`}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-between gap-3 w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold text-white
                          bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
                          dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
                          shadow-sm transition-all duration-150"
                      >
                        <span className="truncate">{link.label}</span>
                        <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#4C5568] dark:text-[#B6C2DC]">
                    Chưa có liên kết Roleplay nào được gắn cho nhân vật này.
                  </p>
                )}
              </div>
            </div>

            {/* Right column: Name, Summary, Full Story */}
            <div className="space-y-6 min-w-0">
              <div className="space-y-3">
                <h2
                  id="character-modal-title"
                  className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-[#1F2430] dark:text-[#F3F6FC] text-balance"
                >
                  {character.name}
                </h2>
                {character.summary && (
                  <p className="text-[15px] leading-relaxed text-[#3B4354] dark:text-[#CBD5EB]">
                    {character.summary}
                  </p>
                )}
              </div>

              <div className="pt-5 border-t border-[#1F2430]/10 dark:border-white/10 space-y-3">
                <h3 className="font-display text-xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                  Cốt truyện đầy đủ
                </h3>
                {character.story ? (
                  <div className="text-[15px] leading-[1.78] text-[#2B3242] dark:text-[#D9E2F5] whitespace-pre-line break-words">
                    {character.story}
                  </div>
                ) : (
                  <p className="text-sm italic text-[#4C5568] dark:text-[#B6C2DC]">
                    Cốt truyện của nhân vật đang được chắp bút.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

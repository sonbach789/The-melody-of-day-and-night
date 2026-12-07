import { useState } from 'react';
import { ArrowUpRight, Pin } from 'lucide-react';
import { isSafeImageUrl, type PublicCharacter } from '../types';

interface CharacterCardProps {
  character: PublicCharacter;
  onSelect: (character: PublicCharacter) => void;
}

export function CharacterCard({ character, onSelect }: CharacterCardProps) {
  const [imgError, setImgError] = useState(false);
  const validImage =
    Boolean(character.imageUrl) && isSafeImageUrl(character.imageUrl) && !imgError;

  return (
    <article
      onClick={() => onSelect(character)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(character);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Xem chi tiết nhân vật ${character.name}`}
      className="group tw-glass rounded-3xl overflow-hidden flex flex-col text-left cursor-pointer
        transition-all duration-200 hover:-translate-y-1
        hover:border-[#E49B39]/55 dark:hover:border-[#36B8E8]/55
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E49B39] dark:focus-visible:ring-[#36B8E8]"
    >
      {/* Strict 1:1 Character Portrait */}
      <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-[#E49B39]/18 via-[#FAF5EB]/60 to-[#619DC9]/22 dark:from-[#36B8E8]/16 dark:via-[#151C2E]/85 dark:to-[#9B60F5]/22">
        {validImage ? (
          <img
            src={character.imageUrl}
            alt={`Chân dung nhân vật ${character.name}`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center select-none">
            <svg
              viewBox="0 0 64 64"
              fill="none"
              className="h-14 w-14 mb-3 text-[#E49B39]/70 dark:text-[#9B60F5]/75"
              aria-hidden="true"
            >
              <circle cx="32" cy="24" r="11" stroke="currentColor" strokeWidth="1.8" />
              <path
                d="M14 52c2.5-9 10-14 18-14s15.5 5 18 14"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span className="font-display text-lg text-[#4C5568] dark:text-[#B6C2DC] line-clamp-1">
              {character.name}
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-5 sm:p-6 flex flex-1 flex-col justify-between gap-4">
        <div className="space-y-2">
          {/* Unboxed clean metadata line */}
          <div className="flex items-center gap-2 text-xs font-medium text-[#619DC9] dark:text-[#36B8E8]">
            <span className="truncate">{character.genre}</span>
            {character.isPinned && (
              <>
                <span aria-hidden="true" className="text-[#4C5568]/50 dark:text-[#B6C2DC]/50">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#C47C1A] dark:text-[#C4A1FF] whitespace-nowrap shrink-0">
                  <Pin className="h-3 w-3" aria-hidden="true" />
                  Nổi bật
                </span>
              </>
            )}
          </div>

          <h3 className="font-display text-2xl sm:text-[1.65rem] font-semibold leading-tight text-[#1F2430] dark:text-[#F3F6FC] text-balance">
            {character.name}
          </h3>

          {character.summary && (
            <p className="text-sm leading-relaxed text-[#4C5568] dark:text-[#B6C2DC] line-clamp-3">
              {character.summary}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-[#1F2430]/8 dark:border-white/10 flex items-center justify-between gap-3 text-xs">
          <span className="text-[#4C5568] dark:text-[#B6C2DC] tabular-nums whitespace-nowrap">
            {character.roleplayLinks.length > 0
              ? `${character.roleplayLinks.length} liên kết Roleplay`
              : 'Xem cốt truyện'}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#C47C1A] dark:text-[#36B8E8] group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
            Khám phá
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </article>
  );
}

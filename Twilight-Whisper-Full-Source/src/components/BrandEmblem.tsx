import { useState } from 'react';
import { isSafeImageUrl } from '../types';

interface BrandEmblemProps {
  logoUrl?: string;
  title?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-12 w-12 rounded-2xl',
  lg: 'h-20 w-20 rounded-3xl',
};

export function BrandEmblem({ logoUrl, title = 'Twilight Whisper', size = 'md' }: BrandEmblemProps) {
  const [failed, setFailed] = useState(false);
  const canShowImage = Boolean(logoUrl && logoUrl.trim() && isSafeImageUrl(logoUrl) && !failed);

  if (canShowImage) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} relative overflow-hidden shrink-0 border border-[#E49B39]/30 dark:border-[#9B60F5]/35 bg-[#FAF5EB]/80 dark:bg-[#10141F]/80`}
      >
        <img
          src={logoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} relative flex shrink-0 items-center justify-center overflow-hidden
        bg-gradient-to-br from-[#E49B39]/25 via-[#FAF5EB]/80 to-[#619DC9]/30
        dark:from-[#36B8E8]/25 dark:via-[#161D30]/90 dark:to-[#9B60F5]/35
        border border-[#E49B39]/35 dark:border-[#36B8E8]/35`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className={size === 'lg' ? 'h-12 w-12' : size === 'md' ? 'h-7 w-7' : 'h-5 w-5'}
      >
        {/* Crescent moon */}
        <path
          d="M27.8 9.2C20.2 10.2 14.5 16.6 14.5 24.4C14.5 32.8 21.3 39.6 29.7 39.6C33.4 39.6 36.8 38.2 39.4 36C37.5 36.6 35.5 36.9 33.4 36.9C25.3 36.9 18.8 30.4 18.8 22.3C18.8 16.8 21.8 12 27.8 9.2Z"
          className="fill-[#E49B39] dark:fill-[#36B8E8]"
        />
        {/* Delicate twilight butterfly wing silhouette */}
        <path
          d="M31.5 20.5C34.2 16.8 39 15.8 39.6 18.5C40.1 20.8 37.3 22.6 33.8 22.5C36.6 23.6 37.4 26.8 35.2 27.6C33.4 28.2 31.8 25.5 31.5 22.8C31.2 25.5 29.6 28.2 27.8 27.6C25.6 26.8 26.4 23.6 29.2 22.5C25.7 22.6 22.9 20.8 23.4 18.5C24 15.8 28.8 16.8 31.5 20.5Z"
          className="fill-[#619DC9] dark:fill-[#9B60F5]"
          fillOpacity="0.9"
        />
        {/* Four-point twilight star */}
        <path
          d="M15 11.5L15.9 14.1L18.5 15L15.9 15.9L15 18.5L14.1 15.9L11.5 15L14.1 14.1L15 11.5Z"
          className="fill-[#619DC9] dark:fill-[#36B8E8]"
        />
      </svg>
    </div>
  );
}

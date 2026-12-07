import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  DEFAULT_DARK_BACKGROUND,
  DEFAULT_LIGHT_BACKGROUND,
  isSafeImageUrl,
  type ThemeBackgroundConfig,
  type ThemeMode,
} from '../types';

interface StarSpec {
  id: string;
  top: string;
  left: string;
  size: number;
  baseDur: number;
  delay: string;
  accent: 'primary' | 'secondary';
}

interface NoteSpec {
  id: string;
  left: string;
  bottom: string;
  baseDur: number;
  delay: string;
  variant: 'eighth' | 'beamed';
  scale: number;
}

interface ButterflySpec {
  id: string;
  top: string;
  baseDur: number;
  delay: string;
  size: number;
  reverse?: boolean;
  tone: 'primary' | 'secondary';
}

const STARS: StarSpec[] = [
  { id: 's1', top: '8%', left: '12%', size: 10, baseDur: 3.8, delay: '0s', accent: 'primary' },
  { id: 's2', top: '14%', left: '78%', size: 13, baseDur: 4.6, delay: '1.1s', accent: 'secondary' },
  { id: 's3', top: '24%', left: '34%', size: 8, baseDur: 5.1, delay: '0.4s', accent: 'secondary' },
  { id: 's4', top: '31%', left: '89%', size: 11, baseDur: 4.2, delay: '2.0s', accent: 'primary' },
  { id: 's5', top: '42%', left: '18%', size: 9, baseDur: 4.9, delay: '1.6s', accent: 'primary' },
  { id: 's6', top: '53%', left: '66%', size: 12, baseDur: 3.9, delay: '0.8s', accent: 'secondary' },
  { id: 's7', top: '65%', left: '8%', size: 10, baseDur: 5.4, delay: '2.4s', accent: 'secondary' },
  { id: 's8', top: '72%', left: '84%', size: 9, baseDur: 4.5, delay: '1.3s', accent: 'primary' },
  { id: 's9', top: '81%', left: '43%', size: 11, baseDur: 4.8, delay: '0.3s', accent: 'primary' },
  { id: 's10', top: '19%', left: '54%', size: 8, baseDur: 5.6, delay: '1.9s', accent: 'secondary' },
  { id: 's11', top: '61%', left: '29%', size: 7, baseDur: 4.1, delay: '2.7s', accent: 'primary' },
  { id: 's12', top: '88%', left: '72%', size: 10, baseDur: 5.0, delay: '0.9s', accent: 'secondary' },
];

const NOTES: NoteSpec[] = [
  { id: 'n1', left: '11%', bottom: '8%', baseDur: 17, delay: '0s', variant: 'eighth', scale: 0.95 },
  { id: 'n2', left: '29%', bottom: '4%', baseDur: 21, delay: '4.5s', variant: 'beamed', scale: 1.05 },
  { id: 'n3', left: '58%', bottom: '10%', baseDur: 19, delay: '2.2s', variant: 'eighth', scale: 0.85 },
  { id: 'n4', left: '77%', bottom: '6%', baseDur: 23, delay: '7.5s', variant: 'beamed', scale: 1 },
  { id: 'n5', left: '91%', bottom: '12%', baseDur: 18, delay: '11s', variant: 'eighth', scale: 0.9 },
];

const BUTTERFLIES: ButterflySpec[] = [
  { id: 'b1', top: '18%', baseDur: 26, delay: '0s', size: 26, tone: 'primary' },
  { id: 'b2', top: '48%', baseDur: 31, delay: '6s', size: 22, reverse: true, tone: 'secondary' },
  { id: 'b3', top: '74%', baseDur: 29, delay: '13s', size: 24, tone: 'secondary' },
];

function ButterflySvg({
  size,
  tone,
  isDark,
}: {
  size: number;
  tone: 'primary' | 'secondary';
  isDark: boolean;
}) {
  const color = isDark
    ? tone === 'primary'
      ? '#36B8E8'
      : '#9B60F5'
    : tone === 'primary'
      ? '#E49B39'
      : '#619DC9';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      style={{ color }}
      className="drop-shadow-[0_0_8px_currentColor]"
    >
      <g className="tw-animate-wings">
        <path
          d="M17.5 18C14 11.5 6.5 7.5 4.5 12.2C3 15.8 7.5 19.6 13.5 19.8C8.5 21.5 6.8 26.8 10.6 28.4C13.8 29.8 16.8 24.8 17.5 20.5Z"
          fill="currentColor"
          fillOpacity="0.65"
        />
        <path
          d="M18.5 18C22 11.5 29.5 7.5 31.5 12.2C33 15.8 28.5 19.6 22.5 19.8C27.5 21.5 29.2 26.8 25.4 28.4C22.2 29.8 19.2 24.8 18.5 20.5Z"
          fill="currentColor"
          fillOpacity="0.82"
        />
      </g>
      <rect x="17.2" y="13" width="1.6" height="10" rx="0.8" fill="currentColor" />
    </svg>
  );
}

function MusicNoteSvg({
  variant,
  scale,
  isDark,
}: {
  variant: 'eighth' | 'beamed';
  scale: number;
  isDark: boolean;
}) {
  return (
    <svg
      width={Math.round(20 * scale)}
      height={Math.round(22 * scale)}
      viewBox="0 0 24 24"
      fill="none"
      style={{ color: isDark ? 'rgba(54, 184, 232, 0.78)' : 'rgba(228, 155, 57, 0.78)' }}
      className="drop-shadow-[0_0_6px_currentColor]"
    >
      {variant === 'eighth' ? (
        <path
          d="M11 4v11.2a3.3 3.3 0 1 1-1.6-2.8V5.5l8-1.8v2.2l-6.4 1.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm11-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM9 17.5V6.5l11-2v11"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

interface TwilightBackdropProps {
  theme: ThemeMode;
  config?: ThemeBackgroundConfig;
  /** Render inside a relative container (used by Admin live preview) instead of fixed viewport */
  contained?: boolean;
}

export function TwilightBackdrop({ theme, config, contained = false }: TwilightBackdropProps) {
  const isDark = theme === 'dark';
  const activeConfig: ThemeBackgroundConfig =
    config ?? (isDark ? DEFAULT_DARK_BACKGROUND : DEFAULT_LIGHT_BACKGROUND);

  const [mediaFailed, setMediaFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    setMediaFailed(false);
    setFallbackFailed(false);
  }, [activeConfig.mediaUrl, activeConfig.fallbackImageUrl, activeConfig.mediaType]);

  // Sync video playback cleanly with motionEnabled and iOS playsInline autoplay
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = true;
    vid.defaultMuted = true;
    if (activeConfig.motionEnabled) {
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Autoplay blocked by strict power-saver mode; poster/fallback still keeps screen clean
        });
      }
    } else {
      vid.pause();
    }
  }, [activeConfig.motionEnabled, activeConfig.mediaUrl, activeConfig.mediaType]);

  const hasCustomMedia =
    activeConfig.mediaType !== 'none' &&
    Boolean(activeConfig.mediaUrl.trim()) &&
    isSafeImageUrl(activeConfig.mediaUrl);

  const hasFallbackImage =
    Boolean(activeConfig.fallbackImageUrl.trim()) &&
    isSafeImageUrl(activeConfig.fallbackImageUrl) &&
    !fallbackFailed;

  const speedFactor = Math.max(0.4, Math.min(2.0, (activeConfig.effectSpeed || 100) / 100));
  const blurPx = Math.round(((activeConfig.blur || 0) / 100) * 22 * 10) / 10;
  // Slightly overscale when blurred so soft edges don't bleed inward
  const blurScaleCompensation = blurPx > 0 ? 1 + blurPx * 0.0045 : 1;
  const effectiveScale = ((activeConfig.scale || 100) / 100) * blurScaleCompensation;

  const mediaStyle: CSSProperties = {
    objectFit: activeConfig.sizeMode === 'contain' ? 'contain' : 'cover',
    objectPosition: `${activeConfig.positionX}% ${activeConfig.positionY}%`,
    filter: `brightness(${activeConfig.brightness}%) blur(${blurPx}px)`,
    transform: `scale(${effectiveScale.toFixed(3)})`,
    transformOrigin: `${activeConfig.positionX}% ${activeConfig.positionY}%`,
  };

  const overlayAlpha = Math.max(0, Math.min(0.9, (activeConfig.overlayOpacity || 0) / 100));
  const overlayColor = isDark
    ? `rgba(16, 20, 31, ${overlayAlpha})`
    : `rgba(250, 245, 235, ${overlayAlpha})`;

  const baseForestGradient: CSSProperties = isDark
    ? {
        backgroundColor: '#10141F',
        backgroundImage:
          'radial-gradient(ellipse 75% 62% at 14% 12%, rgba(54, 184, 232, 0.24) 0%, rgba(54, 184, 232, 0.06) 48%, transparent 74%), radial-gradient(ellipse 78% 68% at 86% 18%, rgba(155, 96, 245, 0.3) 0%, rgba(155, 96, 245, 0.08) 50%, transparent 76%), radial-gradient(ellipse 70% 62% at 48% 90%, rgba(155, 96, 245, 0.18) 0%, rgba(54, 184, 232, 0.12) 48%, transparent 78%), linear-gradient(160deg, #10141F 0%, #13192A 52%, #141326 100%)',
      }
    : {
        backgroundColor: '#FAF5EB',
        backgroundImage:
          'radial-gradient(ellipse 75% 65% at 12% 10%, rgba(228, 155, 57, 0.34) 0%, rgba(228, 155, 57, 0.08) 48%, transparent 74%), radial-gradient(ellipse 80% 70% at 88% 18%, rgba(97, 157, 201, 0.36) 0%, rgba(97, 157, 201, 0.1) 50%, transparent 76%), radial-gradient(ellipse 68% 60% at 52% 88%, rgba(228, 155, 57, 0.24) 0%, rgba(97, 157, 201, 0.16) 45%, transparent 78%), linear-gradient(155deg, #FAF5EB 0%, #F7EFE0 46%, #EDF3F7 100%)',
      };

  return (
    <div
      aria-hidden="true"
      style={baseForestGradient}
      className={`${
        contained ? 'absolute inset-0' : 'fixed inset-0 -z-10'
      } pointer-events-none overflow-hidden transition-colors duration-500 ${
        activeConfig.motionEnabled ? '' : 'tw-motion-paused'
      }`}
    >
      {/* Custom uploaded or linked Image / GIF / Video background layer */}
      {hasCustomMedia && !mediaFailed && activeConfig.mediaType === 'image' && (
        <img
          src={activeConfig.mediaUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setMediaFailed(true)}
          style={mediaStyle}
          className="absolute inset-0 h-full w-full select-none transition-[filter,transform] duration-200"
        />
      )}

      {hasCustomMedia && !mediaFailed && activeConfig.mediaType === 'video' && (
        <video
          ref={videoRef}
          key={activeConfig.mediaUrl}
          src={activeConfig.mediaUrl}
          poster={hasFallbackImage ? activeConfig.fallbackImageUrl : undefined}
          autoPlay={activeConfig.motionEnabled}
          loop
          muted
          playsInline
          preload="metadata"
          onError={() => setMediaFailed(true)}
          style={mediaStyle}
          className="absolute inset-0 h-full w-full select-none transition-[filter,transform] duration-200"
        />
      )}

      {/* Fallback image if custom video/image fails to load */}
      {hasCustomMedia && mediaFailed && hasFallbackImage && (
        <img
          src={activeConfig.fallbackImageUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFallbackFailed(true)}
          style={mediaStyle}
          className="absolute inset-0 h-full w-full select-none"
        />
      )}

      {/* Protective readability overlay scrim when custom media is active */}
      {hasCustomMedia && (!mediaFailed || hasFallbackImage) && (
        <div
          style={{ backgroundColor: overlayColor }}
          className="absolute inset-0 transition-colors duration-200"
        />
      )}

      {/* Ambient light orbs & twinkling particles (toggled by showLightParticles) */}
      {activeConfig.showLightParticles && (
        <>
          <div
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(54,184,232,0.28) 0%, rgba(54,184,232,0) 68%)'
                : 'radial-gradient(circle, rgba(228,155,57,0.34) 0%, rgba(228,155,57,0) 68%)',
              opacity: hasCustomMedia ? 0.45 : undefined,
            }}
            className="tw-animate-orb-a absolute -top-24 -left-24 h-[46vmax] w-[46vmax] rounded-full blur-3xl"
          />
          <div
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(155,96,245,0.32) 0%, rgba(155,96,245,0) 68%)'
                : 'radial-gradient(circle, rgba(97,157,201,0.34) 0%, rgba(97,157,201,0) 68%)',
              opacity: hasCustomMedia ? 0.45 : undefined,
            }}
            className="tw-animate-orb-b absolute -right-28 top-[16%] h-[44vmax] w-[44vmax] rounded-full blur-3xl"
          />
          <div
            style={{
              background: isDark
                ? 'radial-gradient(circle, rgba(155,96,245,0.2) 0%, rgba(54,184,232,0.12) 45%, transparent 72%)'
                : 'radial-gradient(circle, rgba(228,155,57,0.22) 0%, rgba(97,157,201,0.12) 45%, transparent 72%)',
              opacity: hasCustomMedia ? 0.4 : undefined,
            }}
            className="tw-animate-orb-a absolute -bottom-32 left-[28%] h-[40vmax] w-[40vmax] rounded-full blur-3xl"
          />

          {STARS.map((star) => (
            <span
              key={star.id}
              style={
                {
                  top: star.top,
                  left: star.left,
                  color: isDark
                    ? star.accent === 'primary'
                      ? '#36B8E8'
                      : '#9B60F5'
                    : star.accent === 'primary'
                      ? '#E49B39'
                      : '#619DC9',
                  '--tw-dur': `${(star.baseDur / speedFactor).toFixed(2)}s`,
                  '--tw-delay': star.delay,
                } as CSSProperties
              }
              className="tw-animate-twinkle absolute"
            >
              <svg width={star.size} height={star.size} viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 0.5L9.6 6.4L15.5 8L9.6 9.6L8 15.5L6.4 9.6L0.5 8L6.4 6.4L8 0.5Z" />
              </svg>
            </span>
          ))}
        </>
      )}

      {/* Floating musical notes */}
      {activeConfig.showMusicNotes &&
        NOTES.map((note) => (
          <span
            key={note.id}
            style={
              {
                left: note.left,
                bottom: note.bottom,
                '--tw-dur': `${(note.baseDur / speedFactor).toFixed(2)}s`,
                '--tw-delay': note.delay,
              } as CSSProperties
            }
            className="tw-animate-note absolute opacity-0"
          >
            <MusicNoteSvg variant={note.variant} scale={note.scale} isDark={isDark} />
          </span>
        ))}

      {/* Fluttering twilight butterflies */}
      {activeConfig.showButterflies &&
        BUTTERFLIES.map((bf) => (
          <span
            key={bf.id}
            style={
              {
                top: bf.top,
                left: 0,
                '--tw-dur': `${(bf.baseDur / speedFactor).toFixed(2)}s`,
                '--tw-delay': bf.delay,
              } as CSSProperties
            }
            className={`${bf.reverse ? 'tw-animate-butterfly-rev' : 'tw-animate-butterfly'} absolute opacity-0`}
          >
            <ButterflySvg size={bf.size} tone={bf.tone} isDark={isDark} />
          </span>
        ))}
    </div>
  );
}

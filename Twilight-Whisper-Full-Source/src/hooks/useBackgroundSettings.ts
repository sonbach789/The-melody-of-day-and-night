import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_BACKGROUND_SETTINGS,
  DEFAULT_DARK_BACKGROUND,
  DEFAULT_LIGHT_BACKGROUND,
  type BackgroundSettings,
  type ThemeBackgroundConfig,
} from '../types';

function mergeThemeConfig(
  raw: unknown,
  fallback: ThemeBackgroundConfig,
): ThemeBackgroundConfig {
  if (!raw || typeof raw !== 'object') return fallback;
  const d = raw as Record<string, unknown>;
  return {
    mediaType:
      d.mediaType === 'image' || d.mediaType === 'video' || d.mediaType === 'none'
        ? d.mediaType
        : fallback.mediaType,
    mediaUrl: typeof d.mediaUrl === 'string' ? d.mediaUrl : fallback.mediaUrl,
    fallbackImageUrl:
      typeof d.fallbackImageUrl === 'string' ? d.fallbackImageUrl : fallback.fallbackImageUrl,
    brightness: typeof d.brightness === 'number' ? d.brightness : fallback.brightness,
    blur: typeof d.blur === 'number' ? d.blur : fallback.blur,
    overlayOpacity: typeof d.overlayOpacity === 'number' ? d.overlayOpacity : fallback.overlayOpacity,
    positionX: typeof d.positionX === 'number' ? d.positionX : fallback.positionX,
    positionY: typeof d.positionY === 'number' ? d.positionY : fallback.positionY,
    sizeMode: d.sizeMode === 'contain' ? 'contain' : 'cover',
    scale: typeof d.scale === 'number' ? d.scale : fallback.scale,
    motionEnabled:
      typeof d.motionEnabled === 'boolean' ? d.motionEnabled : fallback.motionEnabled,
    showButterflies:
      typeof d.showButterflies === 'boolean' ? d.showButterflies : fallback.showButterflies,
    showMusicNotes:
      typeof d.showMusicNotes === 'boolean' ? d.showMusicNotes : fallback.showMusicNotes,
    showLightParticles:
      typeof d.showLightParticles === 'boolean'
        ? d.showLightParticles
        : fallback.showLightParticles,
    effectSpeed: typeof d.effectSpeed === 'number' ? d.effectSpeed : fallback.effectSpeed,
  };
}

/**
 * Live-subscribes to Firestore /siteSettings/backgrounds so any background
 * saved by Admin syncs immediately for all visitors without needing a Republish.
 */
export function useBackgroundSettings(): BackgroundSettings {
  const [settings, setSettings] = useState<BackgroundSettings>(DEFAULT_BACKGROUND_SETTINGS);

  useEffect(() => {
    const ref = doc(db, 'siteSettings', 'backgrounds');
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setSettings(DEFAULT_BACKGROUND_SETTINGS);
          return;
        }
        const d = snap.data();
        setSettings({
          light: mergeThemeConfig(d.light, DEFAULT_LIGHT_BACKGROUND),
          dark: mergeThemeConfig(d.dark, DEFAULT_DARK_BACKGROUND),
        });
      },
      (err) => {
        console.error('Background settings listener error:', err);
        try {
          handleFirestoreError(err, OperationType.GET, 'siteSettings/backgrounds');
        } catch {
          // Keep default twilight background cleanly on transient errors
        }
      },
    );
    return unsubscribe;
  }, []);

  return settings;
}

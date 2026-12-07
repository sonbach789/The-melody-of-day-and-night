export type ThemeMode = 'light' | 'dark';

export interface RoleplayLink {
  label: string;
  url: string;
}

export interface SiteSettings {
  title: string;
  subtitle: string;
  slogan: string;
  introduction: string;
  logoUrl: string;
  updatedAt?: string;
}

export interface PublicCharacter {
  id: string;
  name: string;
  genre: string;
  summary: string;
  story: string;
  imageUrl: string;
  roleplayLinks: RoleplayLink[];
  isPinned: boolean;
  isVisible: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminCharacter {
  id: string;
  name: string;
  genre: string;
  summary: string;
  story: string;
  imageUrl: string;
  roleplayLinks: RoleplayLink[];
  isPinned: boolean;
  isHidden: boolean;
  isDeleted: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  title: 'Twilight Whisper',
  subtitle: 'Lời Thì Thầm Hoàng Hôn',
  slogan: 'Nơi ánh hoàng hôn tan vào màn sao đêm, lưu giữ những linh hồn và câu chuyện chưa từng kể.',
  introduction:
    'Chào mừng bạn đến với khu rừng hoàng hôn — kho lưu trữ nhân vật AI và cốt truyện Roleplay giữa ranh giới ngày và đêm. Chọn một nhân vật bên dưới để khám phá câu chuyện trọn vẹn và bước vào cuộc đối thoại của riêng bạn.',
  logoUrl: '',
};

export const BLUEPRINT_LIMITS = {
  TITLE_MAX: 100,
  SUBTITLE_MAX: 120,
  SLOGAN_MAX: 240,
  INTRO_MAX: 3000,
  LOGO_URL_MAX: 500,
  CHAR_NAME_MAX: 120,
  CHAR_GENRE_MAX: 80,
  CHAR_SUMMARY_MAX: 600,
  CHAR_STORY_MAX: 25000,
  CHAR_IMAGE_URL_MAX: 500,
  RP_LINKS_MAX: 10,
  RP_LABEL_MAX: 80,
  RP_URL_MAX: 500,
  USERNAME_MIN: 2,
  USERNAME_MAX: 64,
  PASSWORD_MIN: 6,
  PASSWORD_MAX: 128,
} as const;

export type BackgroundMediaType = 'none' | 'image' | 'video';
export type BackgroundSizeMode = 'cover' | 'contain';

export interface ThemeBackgroundConfig {
  mediaType: BackgroundMediaType;
  mediaUrl: string;
  fallbackImageUrl: string;
  brightness: number; // 30 - 150 (%)
  blur: number; // 0 - 100 (%)
  overlayOpacity: number; // 0 - 90 (%)
  positionX: number; // 0 - 100 (%)
  positionY: number; // 0 - 100 (%)
  sizeMode: BackgroundSizeMode;
  scale: number; // 100 - 160 (%)
  motionEnabled: boolean;
  showButterflies: boolean;
  showMusicNotes: boolean;
  showLightParticles: boolean;
  effectSpeed: number; // 40 - 200 (% speed, 100 = 1x)
}

export interface BackgroundSettings {
  light: ThemeBackgroundConfig;
  dark: ThemeBackgroundConfig;
  updatedAt?: string;
}

export const DEFAULT_LIGHT_BACKGROUND: ThemeBackgroundConfig = {
  mediaType: 'none',
  mediaUrl: '',
  fallbackImageUrl: '',
  brightness: 100,
  blur: 0,
  overlayOpacity: 22,
  positionX: 50,
  positionY: 50,
  sizeMode: 'cover',
  scale: 100,
  motionEnabled: true,
  showButterflies: true,
  showMusicNotes: true,
  showLightParticles: true,
  effectSpeed: 100,
};

export const DEFAULT_DARK_BACKGROUND: ThemeBackgroundConfig = {
  mediaType: 'none',
  mediaUrl: '',
  fallbackImageUrl: '',
  brightness: 100,
  blur: 0,
  overlayOpacity: 32,
  positionX: 50,
  positionY: 50,
  sizeMode: 'cover',
  scale: 100,
  motionEnabled: true,
  showButterflies: true,
  showMusicNotes: true,
  showLightParticles: true,
  effectSpeed: 100,
};

export const DEFAULT_BACKGROUND_SETTINGS: BackgroundSettings = {
  light: DEFAULT_LIGHT_BACKGROUND,
  dark: DEFAULT_DARK_BACKGROUND,
};

export function inferBackgroundMediaType(url: string, mimeHint?: string): BackgroundMediaType {
  const trimmed = url.trim();
  if (!trimmed) return 'none';
  if (mimeHint) {
    if (mimeHint.startsWith('video/')) return 'video';
    if (mimeHint.startsWith('image/')) return 'image';
  }
  const cleanPath = trimmed.split('?')[0].split('#')[0].toLowerCase();
  if (cleanPath.endsWith('.mp4') || cleanPath.endsWith('.webm') || cleanPath.endsWith('.mov')) {
    return 'video';
  }
  return 'image';
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^\/api\/media\/[a-zA-Z0-9_\-]+$/.test(trimmed)) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}


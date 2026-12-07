import { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, query, Timestamp, where } from 'firebase/firestore';
import { Moon, Search, Sun, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_SITE_SETTINGS,
  type PublicCharacter,
  type SiteSettings,
  type ThemeMode,
} from '../types';
import { BrandEmblem } from './BrandEmblem';
import { CharacterCard } from './CharacterCard';
import { CharacterModal } from './CharacterModal';

interface PublicArchiveProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigateAdmin: () => void;
}

function toIsoDate(value: unknown): string {
  if (!value) return '';
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof value === 'string' ? value : '';
}

export function PublicArchive({ theme, onToggleTheme, onNavigateAdmin }: PublicArchiveProps) {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [characters, setCharacters] = useState<PublicCharacter[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('Tất cả');
  const [activeCharacter, setActiveCharacter] = useState<PublicCharacter | null>(null);

  // Real-time sync of public site settings (no visitor login required)
  useEffect(() => {
    const settingsRef = doc(db, 'siteSettings', 'main');
    const unsubscribe = onSnapshot(
      settingsRef,
      (snap) => {
        if (!snap.exists()) {
          setSettings(DEFAULT_SITE_SETTINGS);
          return;
        }
        const d = snap.data();
        setSettings({
          title: String(d.title ?? DEFAULT_SITE_SETTINGS.title),
          subtitle: String(d.subtitle ?? DEFAULT_SITE_SETTINGS.subtitle),
          slogan: String(d.slogan ?? DEFAULT_SITE_SETTINGS.slogan),
          introduction: String(d.introduction ?? DEFAULT_SITE_SETTINGS.introduction),
          logoUrl: String(d.logoUrl ?? ''),
          updatedAt: toIsoDate(d.updatedAt),
        });
      },
      (err) => {
        console.error('SiteSettings listener error:', err);
        try {
          handleFirestoreError(err, OperationType.GET, 'siteSettings/main');
        } catch {
          // Keep default settings if read fails transiently
        }
      },
    );
    return unsubscribe;
  }, []);

  // Real-time sync of publicly visible characters (no visitor login required)
  useEffect(() => {
    const charsQuery = query(
      collection(db, 'characters'),
      where('isVisible', '==', true),
      limit(150),
    );

    const unsubscribe = onSnapshot(
      charsQuery,
      (snapshot) => {
        const list: PublicCharacter[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          if (d.isVisible !== true) return;
          list.push({
            id: docSnap.id,
            name: String(d.name ?? ''),
            genre: String(d.genre ?? ''),
            summary: String(d.summary ?? ''),
            story: String(d.story ?? ''),
            imageUrl: String(d.imageUrl ?? ''),
            roleplayLinks: Array.isArray(d.roleplayLinks)
              ? d.roleplayLinks.map((item: Record<string, unknown>) => ({
                  label: String(item.label ?? ''),
                  url: String(item.url ?? ''),
                }))
              : [],
            isPinned: Boolean(d.isPinned),
            isVisible: true,
            createdAt: toIsoDate(d.createdAt),
            updatedAt: toIsoDate(d.updatedAt),
          });
        });

        list.sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
        });

        setCharacters(list);
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        setLoading(false);
        setLoadError('Không thể đồng bộ danh sách nhân vật lúc này. Vui lòng thử tải lại trang.');
        try {
          handleFirestoreError(err, OperationType.LIST, 'characters');
        } catch {
          // Handled cleanly in UI state
        }
      },
    );

    return unsubscribe;
  }, []);

  const genres = useMemo(() => {
    const unique = new Set<string>();
    for (const c of characters) {
      const g = c.genre.trim();
      if (g) unique.add(g);
    }
    return ['Tất cả', ...Array.from(unique).sort((a, b) => a.localeCompare(b, 'vi'))];
  }, [characters]);

  useEffect(() => {
    if (selectedGenre !== 'Tất cả' && !genres.includes(selectedGenre)) {
      setSelectedGenre('Tất cả');
    }
  }, [genres, selectedGenre]);

  const filteredCharacters = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return characters.filter((c) => {
      if (selectedGenre !== 'Tất cả' && c.genre.trim() !== selectedGenre) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.genre.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.story.toLowerCase().includes(q)
      );
    });
  }, [characters, searchTerm, selectedGenre]);

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E49B39]/18 dark:border-[#9B60F5]/22 bg-[#FAF5EB]/78 dark:bg-[#10141F]/78 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#gioi-thieu"
            className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#1F2430] dark:text-[#F3F6FC] whitespace-nowrap shrink-0"
          >
            {settings.title}
          </a>

          {/* Zone 2: Clean single-line nav links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#4C5568] dark:text-[#B6C2DC]"
          >
            <a
              href="#kho-nhan-vat"
              className="hover:text-[#1F2430] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Kho nhân vật
            </a>
            <a
              href="#gioi-thieu"
              className="hover:text-[#1F2430] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Giới thiệu
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onNavigateAdmin();
              }}
              className="hover:text-[#1F2430] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Quản trị
            </a>
          </nav>

          {/* Zone 3: Single primary action (Light/Dark toggle) */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium
              text-[#1F2430] dark:text-[#F3F6FC]
              bg-[#FAF5EB]/90 dark:bg-[#1A2136]/90
              border border-[#E49B39]/35 dark:border-[#36B8E8]/35
              hover:border-[#E49B39] dark:hover:border-[#36B8E8]
              transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4 text-[#36B8E8]" aria-hidden="true" />
                <span>Chế độ sáng</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[#E49B39]" aria-hidden="true" />
                <span>Chế độ tối</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-14">
        {/* Hero & Website Introduction */}
        <section id="gioi-thieu" className="tw-glass rounded-3xl p-6 sm:p-10 lg:p-12">
          <div className="flex flex-col md:flex-row md:items-center gap-6 sm:gap-8">
            <BrandEmblem logoUrl={settings.logoUrl} title={settings.title} size="lg" />

            <div className="space-y-3 min-w-0 flex-1">
              {settings.subtitle && (
                <p className="text-xs sm:text-sm font-medium tracking-wide text-[#619DC9] dark:text-[#36B8E8]">
                  {settings.subtitle}
                </p>
              )}
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] text-[#1F2430] dark:text-[#F3F6FC] text-balance">
                {settings.title}
              </h1>
              {settings.slogan && (
                <p className="font-display italic text-xl sm:text-2xl text-[#B86E14] dark:text-[#C59BFF] leading-snug max-w-3xl text-balance">
                  {settings.slogan}
                </p>
              )}
            </div>
          </div>

          {settings.introduction && (
            <div className="mt-6 pt-6 border-t border-[#1F2430]/8 dark:border-white/10">
              <p className="text-[15px] sm:text-base leading-[1.75] text-[#353E50] dark:text-[#CBD5EB] max-w-3xl whitespace-pre-line">
                {settings.introduction}
              </p>
            </div>
          )}
        </section>

        {/* Character Archive Section */}
        <section id="kho-nhan-vat" className="space-y-6 sm:space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                Kho nhân vật
              </h2>
              <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
                {loading
                  ? 'Đang lắng nghe nhịp thở khu rừng hoàng hôn...'
                  : `${filteredCharacters.length} nhân vật sẵn sàng trò chuyện`}
              </p>
            </div>

            {/* Search bar */}
            <div className="relative w-full md:w-80">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4C5568] dark:text-[#B6C2DC]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên, thể loại, cốt truyện..."
                aria-label="Tìm kiếm nhân vật"
                className="w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-2xl text-sm
                  text-[#1F2430] dark:text-[#F3F6FC]
                  placeholder:text-[#4C5568]/70 dark:placeholder:text-[#B6C2DC]/65
                  bg-[#FAF5EB]/85 dark:bg-[#141A2B]/85
                  border border-[#E49B39]/28 dark:border-[#9B60F5]/30
                  focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]
                  backdrop-blur-md transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Genre Filter Tabs */}
          {genres.length > 1 && (
            <div
              role="tablist"
              aria-label="Lọc theo thể loại"
              className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
            >
              {genres.map((genre) => {
                const active = selectedGenre === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedGenre(genre)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5] dark:text-white shadow-sm'
                        : 'tw-glass text-[#353E50] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          )}

          {/* Error State */}
          {loadError && (
            <div className="tw-glass rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm text-[#B42318] dark:text-[#FDA29B] font-medium">{loadError}</p>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && !loadError && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="tw-glass rounded-3xl overflow-hidden animate-pulse">
                  <div className="aspect-square w-full bg-[#E49B39]/12 dark:bg-[#9B60F5]/14" />
                  <div className="p-6 space-y-3">
                    <div className="h-3 w-24 rounded bg-[#1F2430]/10 dark:bg-white/10" />
                    <div className="h-6 w-2/3 rounded bg-[#1F2430]/12 dark:bg-white/12" />
                    <div className="h-4 w-full rounded bg-[#1F2430]/8 dark:bg-white/8" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty Archive State (No sample characters created) */}
          {!loading && !loadError && characters.length === 0 && (
            <div className="tw-glass rounded-3xl p-10 sm:p-14 text-center max-w-2xl mx-auto space-y-4">
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                Khu rừng hoàng hôn đang chờ những nhân vật đầu tiên
              </h3>
              <p className="text-sm sm:text-[15px] leading-relaxed text-[#4C5568] dark:text-[#B6C2DC]">
                Hiện chưa có nhân vật nào được đăng tải. Khi quản trị viên thêm nhân vật mới, hình ảnh, cốt truyện và liên kết Roleplay sẽ tự động hiển thị tại đây.
              </p>
            </div>
          )}

          {/* No Search/Filter Matches */}
          {!loading && !loadError && characters.length > 0 && filteredCharacters.length === 0 && (
            <div className="tw-glass rounded-3xl p-10 text-center max-w-xl mx-auto space-y-4">
              <p className="text-sm sm:text-[15px] text-[#4C5568] dark:text-[#B6C2DC]">
                Không tìm thấy nhân vật nào khớp với bộ lọc hiện tại.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedGenre('Tất cả');
                }}
                className="inline-flex items-center justify-center min-h-[42px] px-5 py-2 rounded-xl text-sm font-medium text-white bg-[#E49B39] hover:bg-[#cf8828] dark:bg-[#9B60F5] dark:hover:bg-[#884ae8] transition-colors cursor-pointer"
              >
                Xóa bộ lọc
              </button>
            </div>
          )}

          {/* Character Grid */}
          {!loading && !loadError && filteredCharacters.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
              {filteredCharacters.map((character) => (
                <CharacterCard
                  key={character.id}
                  character={character}
                  onSelect={setActiveCharacter}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="mt-12 border-t border-[#E49B39]/18 dark:border-[#9B60F5]/22 bg-[#FAF5EB]/65 dark:bg-[#10141F]/65 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-[#4C5568] dark:text-[#B6C2DC]">
          <p>© 2026 Twilight Whisper — Between Day and Night.</p>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigateAdmin();
            }}
            className="hover:text-[#1F2430] dark:hover:text-white transition-colors whitespace-nowrap"
          >
            Trang quản trị
          </a>
        </div>
      </footer>

      <CharacterModal
        character={activeCharacter}
        onClose={() => setActiveCharacter(null)}
      />
    </div>
  );
}

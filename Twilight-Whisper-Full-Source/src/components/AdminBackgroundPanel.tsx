import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Film, Image as ImageIcon, Moon, RotateCcw, Sun, Upload, X } from 'lucide-react';
import { prepareBackgroundMediaFile } from '../lib/imageUtils';
import {
  DEFAULT_BACKGROUND_SETTINGS,
  DEFAULT_DARK_BACKGROUND,
  DEFAULT_LIGHT_BACKGROUND,
  inferBackgroundMediaType,
  isSafeImageUrl,
  type BackgroundMediaType,
  type BackgroundSettings,
  type ThemeBackgroundConfig,
  type ThemeMode,
} from '../types';
import { TwilightBackdrop } from './TwilightBackdrop';

interface AdminBackgroundPanelProps {
  token: string;
  initialMode: ThemeMode;
  onUnauthorized: () => void;
  onNotice: (type: 'success' | 'error', text: string) => void;
}

export function AdminBackgroundPanel({
  token,
  initialMode,
  onUnauthorized,
  onNotice,
}: AdminBackgroundPanelProps) {
  const [settings, setSettings] = useState<BackgroundSettings>(DEFAULT_BACKGROUND_SETTINGS);
  const [editingMode, setEditingMode] = useState<ThemeMode>(initialMode);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingMain, setUploadingMain] = useState(false);
  const [uploadingFallback, setUploadingFallback] = useState(false);

  const mainFileInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBackgrounds = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/backgrounds', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (res.ok && data.backgrounds) {
        setSettings(data.backgrounds);
      }
    } catch {
      onNotice('error', 'Không thể tải cấu hình hình nền hiện tại.');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized, onNotice]);

  useEffect(() => {
    void loadBackgrounds();
  }, [loadBackgrounds]);

  const current: ThemeBackgroundConfig = settings[editingMode];

  const updateCurrent = (patch: Partial<ThemeBackgroundConfig>) => {
    setSettings((prev) => ({
      ...prev,
      [editingMode]: {
        ...prev[editingMode],
        ...patch,
      },
    }));
  };

  const handleUploadFile = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'main' | 'fallback',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (target === 'main') setUploadingMain(true);
    else setUploadingFallback(true);

    try {
      const prepared = await prepareBackgroundMediaFile(file);
      if (target === 'fallback' && prepared.mediaType !== 'image') {
        throw new Error('Ảnh nền dự phòng chỉ hỗ trợ định dạng ảnh (JPG, PNG, WebP, GIF).');
      }

      const res = await fetch('/api/admin/background-media', {
        method: 'POST',
        headers: {
          'Content-Type': prepared.mimeType,
          Authorization: `Bearer ${token}`,
        },
        body: prepared.blob,
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Tải tệp hình nền thất bại.');
      }

      if (target === 'main') {
        updateCurrent({
          mediaUrl: String(data.url),
          mediaType: data.mediaType === 'video' ? 'video' : 'image',
        });
        onNotice(
          'success',
          'Đã tải hình nền lên. Hãy kiểm tra khung xem trước rồi nhấn "Lưu hình nền" để áp dụng cho mọi khách truy cập.',
        );
      } else {
        updateCurrent({ fallbackImageUrl: String(data.url) });
        onNotice('success', 'Đã tải ảnh nền dự phòng lên. Nhấn "Lưu hình nền" để áp dụng.');
      }
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Không thể tải tệp lên.');
    } finally {
      if (target === 'main') {
        setUploadingMain(false);
        if (mainFileInputRef.current) mainFileInputRef.current.value = '';
      } else {
        setUploadingFallback(false);
        if (fallbackFileInputRef.current) fallbackFileInputRef.current.value = '';
      }
    }
  };

  const handleUrlInputChange = (url: string) => {
    const trimmed = url.trim();
    const inferred: BackgroundMediaType = trimmed
      ? inferBackgroundMediaType(trimmed)
      : 'none';
    updateCurrent({
      mediaUrl: url,
      mediaType: inferred,
    });
  };

  const handleRestoreModeDefault = () => {
    const def = editingMode === 'dark' ? DEFAULT_DARK_BACKGROUND : DEFAULT_LIGHT_BACKGROUND;
    setSettings((prev) => ({
      ...prev,
      [editingMode]: { ...def },
    }));
    onNotice(
      'success',
      `Đã đặt lại hình nền mặc định cho chế độ ${editingMode === 'dark' ? 'tối' : 'sáng'}. Nhấn "Lưu hình nền" để đồng bộ.`,
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    for (const mode of ['light', 'dark'] as const) {
      const cfg = settings[mode];
      if (cfg.mediaUrl.trim() && !isSafeImageUrl(cfg.mediaUrl)) {
        onNotice(
          'error',
          `Đường link hình nền (${mode === 'light' ? 'Chế độ sáng' : 'Chế độ tối'}) phải bắt đầu bằng https:// hoặc http://.`,
        );
        return;
      }
      if (cfg.fallbackImageUrl.trim() && !isSafeImageUrl(cfg.fallbackImageUrl)) {
        onNotice(
          'error',
          `Đường link ảnh dự phòng (${mode === 'light' ? 'Chế độ sáng' : 'Chế độ tối'}) không hợp lệ.`,
        );
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/backgrounds', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          light: settings.light,
          dark: settings.dark,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể lưu cấu hình hình nền.');
      }
      if (data.backgrounds) {
        setSettings(data.backgrounds);
      }
      onNotice('success', 'Đã lưu và đồng bộ hình nền cho tất cả khách truy cập.');
    } catch (err) {
      onNotice('error', err instanceof Error ? err.message : 'Lưu cấu hình hình nền thất bại.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="tw-glass-strong rounded-3xl p-8 text-center text-sm text-[#4C5568] dark:text-[#B6C2DC]">
        Đang tải cấu hình hình nền...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="tw-glass-strong rounded-3xl p-5 sm:p-8 space-y-7">
      {/* Header & Mode Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1F2430]/10 dark:border-white/10 pb-5">
        <div className="space-y-1">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
            Tùy chỉnh hình nền
          </h2>
          <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC]">
            Thiết lập riêng cho chế độ sáng và tối. Hình nền mặc định hiện tại vẫn được giữ nguyên nếu bạn để trống.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1F2430]/6 dark:bg-white/8 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setEditingMode('light')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              editingMode === 'light'
                ? 'bg-[#E49B39] text-white shadow-sm'
                : 'text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
            }`}
          >
            <Sun className="h-4 w-4" aria-hidden="true" />
            <span>Chế độ sáng</span>
          </button>
          <button
            type="button"
            onClick={() => setEditingMode('dark')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              editingMode === 'dark'
                ? 'bg-[#9B60F5] text-white shadow-sm'
                : 'text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
            }`}
          >
            <Moon className="h-4 w-4" aria-hidden="true" />
            <span>Chế độ tối</span>
          </button>
        </div>
      </div>

      {/* Live Preview Canvas */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
            Xem trước trực tiếp ({editingMode === 'light' ? 'Chế độ sáng' : 'Chế độ tối'})
          </span>
          <span className="text-xs text-[#4C5568] dark:text-[#B6C2DC]">
            {current.mediaType === 'none'
              ? 'Đang dùng nền mặc định Twilight Whisper'
              : current.mediaType === 'video'
                ? 'Video nền tự động phát, tắt âm'
                : 'Ảnh / GIF nền tùy chỉnh'}
          </span>
        </div>

        <div className="relative h-60 sm:h-72 w-full rounded-2xl overflow-hidden border border-[#E49B39]/30 dark:border-[#9B60F5]/35 shadow-inner">
          <TwilightBackdrop theme={editingMode} config={current} contained />

          {/* Sample readability card inside preview */}
          <div className="relative z-10 h-full w-full flex items-center justify-center p-4 sm:p-6">
            <div
              className={`max-w-md w-full rounded-2xl p-5 backdrop-blur-xl border transition-colors ${
                editingMode === 'dark'
                  ? 'bg-[#10141F]/70 border-[#9B60F5]/30 text-[#F3F6FC]'
                  : 'bg-[#FAF5EB]/78 border-[#E49B39]/30 text-[#1F2430]'
              }`}
            >
              <p
                className={`text-xs font-medium mb-1 ${
                  editingMode === 'dark' ? 'text-[#36B8E8]' : 'text-[#619DC9]'
                }`}
              >
                Lời Thì Thầm Hoàng Hôn
              </p>
              <p className="font-display text-2xl font-semibold leading-tight">
                Twilight Whisper
              </p>
              <p
                className={`mt-1.5 text-xs leading-relaxed ${
                  editingMode === 'dark' ? 'text-[#CBD5EB]' : 'text-[#3B4354]'
                }`}
              >
                Kiểm tra độ rõ của chữ và khung kính mờ trên hình nền trước khi lưu áp dụng cho khách truy cập.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Media Source: Upload from Device OR Direct URL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
              Tải hình nền từ thiết bị (JPG, PNG, WebP, GIF, MP4)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={mainFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                onChange={(e) => handleUploadFile(e, 'main')}
                className="hidden"
                id={`bg-upload-${editingMode}`}
              />
              <label
                htmlFor={`bg-upload-${editingMode}`}
                className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap
                  bg-[#E49B39]/15 text-[#9C5C0C] hover:bg-[#E49B39]/25 border border-[#E49B39]/35
                  dark:bg-[#36B8E8]/15 dark:text-[#84DAFA] dark:hover:bg-[#36B8E8]/25 dark:border-[#36B8E8]/35
                  ${uploadingMain ? 'opacity-60 pointer-events-none' : ''}`}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{uploadingMain ? 'Đang tải lên...' : 'Chọn ảnh / GIF / video'}</span>
              </label>

              {current.mediaUrl && (
                <button
                  type="button"
                  onClick={() => updateCurrent({ mediaUrl: '', mediaType: 'none', fallbackImageUrl: '' })}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#B42318] dark:text-[#FDA29B] border border-[#F04438]/25 hover:bg-[#FEE4E2]/70 dark:hover:bg-[#55160C]/60 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gỡ nền tùy chỉnh</span>
                </button>
              )}
            </div>
            <p className="text-xs text-[#4C5568] dark:text-[#B6C2DC]">
              Ảnh tĩnh tự động tối ưu cho điện thoại. GIF và video MP4/WebM tải trực tiếp tối đa 6.4 MB (với tệp lớn hơn, hãy dán đường link bên dưới).
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`bg-url-${editingMode}`}
              className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]"
            >
              Hoặc nhập đường link hình nền (URL)
            </label>
            <input
              id={`bg-url-${editingMode}`}
              type="url"
              value={current.mediaUrl}
              onChange={(e) => handleUrlInputChange(e.target.value)}
              maxLength={500}
              placeholder="https://example.com/background.jpg hoặc .mp4"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                text-[#1F2430] dark:text-[#F3F6FC]
                bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                border border-[#1F2430]/15 dark:border-white/15
                focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
            />
          </div>

          {current.mediaUrl.trim() && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC]">
                Định dạng hiển thị
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1F2430]/6 dark:bg-white/8">
                <button
                  type="button"
                  onClick={() => updateCurrent({ mediaType: 'image' })}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    current.mediaType === 'image'
                      ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                      : 'text-[#4C5568] dark:text-[#B6C2DC]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ảnh / GIF</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateCurrent({ mediaType: 'video' })}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    current.mediaType === 'video'
                      ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                      : 'text-[#4C5568] dark:text-[#B6C2DC]'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Video MP4 / WebM</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional Fallback Image when using Video */}
          {current.mediaType === 'video' && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`bg-fallback-${editingMode}`}
                  className="text-xs font-medium text-[#1F2430] dark:text-[#F3F6FC]"
                >
                  Ảnh nền dự phòng (khi video đang tải hoặc không phát được)
                </label>
                <input
                  ref={fallbackFileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleUploadFile(e, 'fallback')}
                  className="hidden"
                  id={`bg-fallback-upload-${editingMode}`}
                />
                <label
                  htmlFor={`bg-fallback-upload-${editingMode}`}
                  className={`text-xs font-medium text-[#9C5C0C] dark:text-[#84DAFA] hover:underline cursor-pointer whitespace-nowrap ${
                    uploadingFallback ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  {uploadingFallback ? 'Đang tải...' : 'Tải ảnh dự phòng'}
                </label>
              </div>
              <input
                id={`bg-fallback-${editingMode}`}
                type="url"
                value={current.fallbackImageUrl}
                onChange={(e) => updateCurrent({ fallbackImageUrl: e.target.value })}
                maxLength={500}
                placeholder="https://example.com/poster.jpg (không bắt buộc)"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm
                  text-[#1F2430] dark:text-[#F3F6FC]
                  bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                  border border-[#1F2430]/15 dark:border-white/15
                  focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
              />
            </div>
          )}
        </div>

        {/* Visual Sliders: Brightness, Blur, Overlay */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
            Ánh sáng, độ mờ & lớp phủ chữ dễ đọc
          </h3>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
              <label htmlFor={`bg-brightness-${editingMode}`}>Độ sáng nền</label>
              <span>{current.brightness}%</span>
            </div>
            <input
              id={`bg-brightness-${editingMode}`}
              type="range"
              min={30}
              max={150}
              step={1}
              value={current.brightness}
              onChange={(e) => updateCurrent({ brightness: Number(e.target.value) })}
              className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
              <label htmlFor={`bg-blur-${editingMode}`}>Độ mờ nền (Blur)</label>
              <span>{current.blur}%</span>
            </div>
            <input
              id={`bg-blur-${editingMode}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={current.blur}
              onChange={(e) => updateCurrent({ blur: Number(e.target.value) })}
              className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
              <label htmlFor={`bg-overlay-${editingMode}`}>Lớp phủ bảo vệ độ tương phản chữ</label>
              <span>{current.overlayOpacity}%</span>
            </div>
            <input
              id={`bg-overlay-${editingMode}`}
              type="range"
              min={0}
              max={90}
              step={1}
              value={current.overlayOpacity}
              onChange={(e) => updateCurrent({ overlayOpacity: Number(e.target.value) })}
              className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
              <label htmlFor={`bg-speed-${editingMode}`}>Tốc độ hiệu ứng bướm & nốt nhạc</label>
              <span>{(current.effectSpeed / 100).toFixed(2)}x</span>
            </div>
            <input
              id={`bg-speed-${editingMode}`}
              type="range"
              min={40}
              max={200}
              step={5}
              value={current.effectSpeed}
              onChange={(e) => updateCurrent({ effectSpeed: Number(e.target.value) })}
              className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Position, Size & Scale */}
      <div className="pt-5 border-t border-[#1F2430]/10 dark:border-white/10 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
              Vị trí & kích thước hình nền
            </h3>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1F2430]/6 dark:bg-white/8">
              <button
                type="button"
                onClick={() => updateCurrent({ sizeMode: 'cover' })}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  current.sizeMode === 'cover'
                    ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                    : 'text-[#4C5568] dark:text-[#B6C2DC]'
                }`}
              >
                Phủ kín (Cover)
              </button>
              <button
                type="button"
                onClick={() => updateCurrent({ sizeMode: 'contain' })}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  current.sizeMode === 'contain'
                    ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                    : 'text-[#4C5568] dark:text-[#B6C2DC]'
                }`}
              >
                Trọn vẹn (Contain)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
              <label htmlFor={`bg-scale-${editingMode}`}>Phóng to khung nền</label>
              <span>{current.scale}%</span>
            </div>
            <input
              id={`bg-scale-${editingMode}`}
              type="range"
              min={100}
              max={160}
              step={1}
              value={current.scale}
              onChange={(e) => updateCurrent({ scale: Number(e.target.value) })}
              className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
                <label htmlFor={`bg-posx-${editingMode}`}>Vị trí ngang</label>
                <span>{current.positionX}%</span>
              </div>
              <input
                id={`bg-posx-${editingMode}`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={current.positionX}
                onChange={(e) => updateCurrent({ positionX: Number(e.target.value) })}
                className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
                <label htmlFor={`bg-posy-${editingMode}`}>Vị trí dọc</label>
                <span>{current.positionY}%</span>
              </div>
              <input
                id={`bg-posy-${editingMode}`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={current.positionY}
                onChange={(e) => updateCurrent({ positionY: Number(e.target.value) })}
                className="w-full accent-[#E49B39] dark:accent-[#36B8E8] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Chính giữa', x: 50, y: 50 },
              { label: 'Canh trên', x: 50, y: 15 },
              { label: 'Canh dưới', x: 50, y: 85 },
              { label: 'Canh trái', x: 15, y: 50 },
              { label: 'Canh phải', x: 85, y: 50 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => updateCurrent({ positionX: preset.x, positionY: preset.y })}
                className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border border-[#1F2430]/15 dark:border-white/15 text-[#4C5568] dark:text-[#B6C2DC] hover:text-[#1F2430] dark:hover:text-white transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Motion & Effects Toggles */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
            Chuyển động & hiệu ứng trang trí
          </h3>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-[#1F2430]/10 dark:border-white/10 bg-[#FAF5EB]/60 dark:bg-[#10141F]/55 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                  Bật chuyển động
                </p>
                <p className="text-xs text-[#4C5568] dark:text-[#B6C2DC]">
                  Điều khiển tự động phát video nền và chuyển động hiệu ứng
                </p>
              </div>
              <input
                type="checkbox"
                checked={current.motionEnabled}
                onChange={(e) => updateCurrent({ motionEnabled: e.target.checked })}
                className="h-5 w-5 rounded accent-[#E49B39] dark:accent-[#9B60F5]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-[#1F2430]/10 dark:border-white/10 bg-[#FAF5EB]/60 dark:bg-[#10141F]/55 cursor-pointer">
              <span className="text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                Hiệu ứng bướm bay
              </span>
              <input
                type="checkbox"
                checked={current.showButterflies}
                onChange={(e) => updateCurrent({ showButterflies: e.target.checked })}
                className="h-5 w-5 rounded accent-[#E49B39] dark:accent-[#9B60F5]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-[#1F2430]/10 dark:border-white/10 bg-[#FAF5EB]/60 dark:bg-[#10141F]/55 cursor-pointer">
              <span className="text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                Hiệu ứng nốt nhạc bay
              </span>
              <input
                type="checkbox"
                checked={current.showMusicNotes}
                onChange={(e) => updateCurrent({ showMusicNotes: e.target.checked })}
                className="h-5 w-5 rounded accent-[#E49B39] dark:accent-[#9B60F5]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 p-3.5 rounded-2xl border border-[#1F2430]/10 dark:border-white/10 bg-[#FAF5EB]/60 dark:bg-[#10141F]/55 cursor-pointer">
              <span className="text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                Hiệu ứng hạt ánh sáng & sao lấp lánh
              </span>
              <input
                type="checkbox"
                checked={current.showLightParticles}
                onChange={(e) => updateCurrent({ showLightParticles: e.target.checked })}
                className="h-5 w-5 rounded accent-[#E49B39] dark:accent-[#9B60F5]"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Footer Action Bar */}
      <div className="pt-5 border-t border-[#1F2430]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleRestoreModeDefault}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium
            text-[#4C5568] hover:text-[#1F2430] border border-[#1F2430]/15 hover:bg-[#1F2430]/6
            dark:text-[#B6C2DC] dark:hover:text-white dark:border-white/15 dark:hover:bg-white/10
            transition-colors whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Khôi phục hình nền mặc định</span>
        </button>

        <button
          type="submit"
          disabled={saving || uploadingMain || uploadingFallback}
          className="min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold text-white
            bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
            dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
            disabled:opacity-60 transition-all whitespace-nowrap cursor-pointer"
        >
          {saving ? 'Đang lưu & đồng bộ...' : 'Lưu hình nền'}
        </button>
      </div>
    </form>
  );
}

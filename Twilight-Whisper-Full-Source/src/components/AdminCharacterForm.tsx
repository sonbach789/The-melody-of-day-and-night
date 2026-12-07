import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Link2, Plus, Trash2, Upload, X } from 'lucide-react';
import { compressSquareImage } from '../lib/imageUtils';
import {
  BLUEPRINT_LIMITS,
  isSafeHttpUrl,
  isSafeImageUrl,
  type AdminCharacter,
  type RoleplayLink,
} from '../types';

export interface CharacterFormValues {
  name: string;
  genre: string;
  summary: string;
  story: string;
  imageUrl: string;
  roleplayLinks: RoleplayLink[];
  isPinned: boolean;
  isHidden: boolean;
}

interface AdminCharacterFormProps {
  initial?: AdminCharacter | null;
  token: string;
  onCancel: () => void;
  onSaved: () => void;
  onUnauthorized: () => void;
}

export function AdminCharacterForm({
  initial,
  token,
  onCancel,
  onSaved,
  onUnauthorized,
}: AdminCharacterFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [genre, setGenre] = useState(initial?.genre ?? '');
  const [summary, setSummary] = useState(initial?.summary ?? '');
  const [story, setStory] = useState(initial?.story ?? '');
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [roleplayLinks, setRoleplayLinks] = useState<RoleplayLink[]>(
    initial?.roleplayLinks && initial.roleplayLinks.length > 0
      ? initial.roleplayLinks
      : [{ label: '', url: '' }],
  );
  const [isPinned, setIsPinned] = useState(initial?.isPinned ?? false);
  const [isHidden, setIsHidden] = useState(initial?.isHidden ?? false);

  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingImg(true);
    try {
      const compressed = await compressSquareImage(file, 720);
      const res = await fetch('/api/admin/media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mimeType: compressed.mimeType,
          dataBase64: compressed.dataBase64,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tải ảnh lên.');
      }
      setImageUrl(String(data.url));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tải ảnh thất bại.');
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const updateLink = (index: number, field: 'label' | 'url', value: string) => {
    setRoleplayLinks((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    );
  };

  const addLinkRow = () => {
    if (roleplayLinks.length >= BLUEPRINT_LIMITS.RP_LINKS_MAX) return;
    setRoleplayLinks((prev) => [...prev, { label: '', url: '' }]);
  };

  const removeLinkRow = (index: number) => {
    setRoleplayLinks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedGenre = genre.trim();
    const trimmedImage = imageUrl.trim();

    if (!trimmedName) {
      setError('Vui lòng nhập tên nhân vật.');
      return;
    }
    if (!trimmedGenre) {
      setError('Vui lòng nhập thể loại nhân vật.');
      return;
    }
    if (trimmedImage && !isSafeImageUrl(trimmedImage)) {
      setError('Link ảnh phải bắt đầu bằng https:// hoặc http://.');
      return;
    }

    const cleanedLinks: RoleplayLink[] = [];
    for (const item of roleplayLinks) {
      const l = item.label.trim();
      const u = item.url.trim();
      if (!l && !u) continue;
      if (!l || !u) {
        setError('Mỗi liên kết Roleplay cần đầy đủ cả tên hiển thị và đường dẫn URL.');
        return;
      }
      if (!isSafeHttpUrl(u)) {
        setError(`Liên kết "${l}" phải bắt đầu bằng https:// hoặc http://.`);
        return;
      }
      cleanedLinks.push({ label: l, url: u });
    }

    setSaving(true);
    try {
      const endpoint = initial ? `/api/admin/characters/${initial.id}` : '/api/admin/characters';
      const method = initial ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: trimmedName,
          genre: trimmedGenre,
          summary: summary.trim(),
          story: story.trim(),
          imageUrl: trimmedImage,
          roleplayLinks: cleanedLinks,
          isPinned,
          isHidden,
        }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể lưu nhân vật.');
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu nhân vật thất bại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="tw-glass-strong rounded-3xl p-5 sm:p-8 space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-[#1F2430]/10 dark:border-white/10 pb-4">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
          {initial ? 'Chỉnh sửa nhân vật' : 'Thêm nhân vật mới'}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Đóng biểu mẫu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#4C5568] hover:text-[#1F2430] hover:bg-[#1F2430]/8 dark:text-[#B6C2DC] dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl px-4 py-3 text-sm font-medium bg-[#FEE4E2]/90 text-[#912018] dark:bg-[#55160C]/75 dark:text-[#FDA29B] border border-[#F04438]/30"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Image 1:1 Section */}
        <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-5 items-start">
          <div className="space-y-2">
            <div className="aspect-square w-44 md:w-full rounded-2xl overflow-hidden border border-[#E49B39]/30 dark:border-[#9B60F5]/30 bg-[#FAF5EB]/70 dark:bg-[#141A2B]/80 flex items-center justify-center">
              {imageUrl && isSafeImageUrl(imageUrl) ? (
                <img
                  src={imageUrl}
                  alt="Xem trước ảnh nhân vật 1:1"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="text-center p-4 text-[#4C5568] dark:text-[#B6C2DC]">
                  <ImagePlus className="h-8 w-8 mx-auto mb-1.5 opacity-60" aria-hidden="true" />
                  <span className="text-xs">Ảnh tỷ lệ 1:1</span>
                </div>
              )}
            </div>
            {imageUrl && (
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="text-xs text-[#B42318] dark:text-[#FDA29B] hover:underline cursor-pointer"
              >
                Gỡ ảnh hiện tại
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                Tải ảnh từ điện thoại / máy tính (tự cắt vuông 1:1)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="char-image-upload"
                />
                <label
                  htmlFor="char-image-upload"
                  className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap
                    bg-[#E49B39]/15 text-[#9C5C0C] hover:bg-[#E49B39]/25 border border-[#E49B39]/35
                    dark:bg-[#36B8E8]/15 dark:text-[#84DAFA] dark:hover:bg-[#36B8E8]/25 dark:border-[#36B8E8]/35
                    ${uploadingImg ? 'opacity-60 pointer-events-none' : ''}`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>{uploadingImg ? 'Đang xử lý & tải lên...' : 'Chọn ảnh từ thiết bị'}</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="char-image-url"
                className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]"
              >
                Hoặc nhập đường dẫn ảnh (URL)
              </label>
              <input
                id="char-image-url"
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.CHAR_IMAGE_URL_MAX}
                placeholder="https://example.com/portrait.jpg"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                  text-[#1F2430] dark:text-[#F3F6FC]
                  bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                  border border-[#1F2430]/15 dark:border-white/15
                  focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
              />
            </div>
          </div>
        </div>

        {/* Name & Genre */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="char-name" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
              Tên nhân vật *
            </label>
            <input
              id="char-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.CHAR_NAME_MAX}
              placeholder="Ví dụ: Lyra — Người Gác Đèn Hoàng Hôn"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                text-[#1F2430] dark:text-[#F3F6FC]
                bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                border border-[#1F2430]/15 dark:border-white/15
                focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="char-genre" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
              Thể loại *
            </label>
            <input
              id="char-genre"
              type="text"
              required
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.CHAR_GENRE_MAX}
              placeholder="Ví dụ: Cổ tích, Huyền huyễn, Lãng mạn..."
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                text-[#1F2430] dark:text-[#F3F6FC]
                bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                border border-[#1F2430]/15 dark:border-white/15
                focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
            />
          </div>
        </div>

        {/* Short Summary */}
        <div className="space-y-1.5">
          <label htmlFor="char-summary" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
            Giới thiệu ngắn
          </label>
          <textarea
            id="char-summary"
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={BLUEPRINT_LIMITS.CHAR_SUMMARY_MAX}
            placeholder="Đoạn giới thiệu súc tích hiển thị trên thẻ nhân vật..."
            className="w-full px-4 py-3 rounded-xl text-sm leading-relaxed
              text-[#1F2430] dark:text-[#F3F6FC]
              bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
              border border-[#1F2430]/15 dark:border-white/15
              focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
          />
        </div>

        {/* Full Story */}
        <div className="space-y-1.5">
          <label htmlFor="char-story" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
            Cốt truyện đầy đủ
          </label>
          <textarea
            id="char-story"
            rows={8}
            value={story}
            onChange={(e) => setStory(e.target.value)}
            maxLength={BLUEPRINT_LIMITS.CHAR_STORY_MAX}
            placeholder="Viết toàn bộ bối cảnh, tính cách, ký ức và mở đầu câu chuyện của nhân vật..."
            className="w-full px-4 py-3 rounded-xl text-sm leading-relaxed
              text-[#1F2430] dark:text-[#F3F6FC]
              bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
              border border-[#1F2430]/15 dark:border-white/15
              focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
          />
        </div>

        {/* Multiple Roleplay Links */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <label className="text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC] inline-flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#619DC9] dark:text-[#36B8E8]" aria-hidden="true" />
              Liên kết Roleplay (tối đa {BLUEPRINT_LIMITS.RP_LINKS_MAX})
            </label>
            {roleplayLinks.length < BLUEPRINT_LIMITS.RP_LINKS_MAX && (
              <button
                type="button"
                onClick={addLinkRow}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium
                  text-[#9C5C0C] bg-[#E49B39]/15 hover:bg-[#E49B39]/25
                  dark:text-[#84DAFA] dark:bg-[#36B8E8]/15 dark:hover:bg-[#36B8E8]/25
                  transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Thêm link
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {roleplayLinks.map((link, index) => (
              <div key={index} className="grid grid-cols-1 sm:grid-cols-[1fr_1.6fr_auto] gap-2.5 items-center">
                <input
                  type="text"
                  value={link.label}
                  onChange={(e) => updateLink(index, 'label', e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.RP_LABEL_MAX}
                  placeholder="Tên nền tảng (vd: Character.AI)"
                  aria-label={`Tên link Roleplay ${index + 1}`}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm
                    text-[#1F2430] dark:text-[#F3F6FC]
                    bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                    border border-[#1F2430]/15 dark:border-white/15
                    focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                />
                <input
                  type="url"
                  value={link.url}
                  onChange={(e) => updateLink(index, 'url', e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.RP_URL_MAX}
                  placeholder="https://..."
                  aria-label={`Đường dẫn Roleplay ${index + 1}`}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm
                    text-[#1F2430] dark:text-[#F3F6FC]
                    bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                    border border-[#1F2430]/15 dark:border-white/15
                    focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                />
                <button
                  type="button"
                  onClick={() => removeLinkRow(index)}
                  aria-label={`Xóa liên kết ${index + 1}`}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#B42318] hover:bg-[#FEE4E2]/70 dark:text-[#FDA29B] dark:hover:bg-[#55160C]/60 transition-colors cursor-pointer justify-self-end"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Visibility & Pinning */}
        <div className="flex flex-wrap items-center gap-6 pt-2">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC] cursor-pointer">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-4 w-4 rounded accent-[#E49B39] dark:accent-[#9B60F5]"
            />
            Ghim nhân vật lên đầu
          </label>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC] cursor-pointer">
            <input
              type="checkbox"
              checked={isHidden}
              onChange={(e) => setIsHidden(e.target.checked)}
              className="h-4 w-4 rounded accent-[#E49B39] dark:accent-[#9B60F5]"
            />
            Ẩn khỏi khách truy cập
          </label>
        </div>

        {/* Form Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#1F2430]/10 dark:border-white/10">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium
              text-[#4C5568] hover:text-[#1F2430] hover:bg-[#1F2430]/8
              dark:text-[#B6C2DC] dark:hover:text-white dark:hover:bg-white/10
              transition-colors cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving || uploadingImg}
            className="min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold text-white
              bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
              dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
              disabled:opacity-60 transition-all cursor-pointer"
          >
            {saving ? 'Đang lưu...' : initial ? 'Lưu thay đổi' : 'Tạo nhân vật'}
          </button>
        </div>
      </form>
    </div>
  );
}

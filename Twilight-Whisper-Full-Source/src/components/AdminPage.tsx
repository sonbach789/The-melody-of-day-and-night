import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Moon,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { compressSquareImage } from '../lib/imageUtils';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_SITE_SETTINGS,
  isSafeImageUrl,
  type AdminCharacter,
  type SiteSettings,
  type ThemeMode,
} from '../types';
import { AdminBackgroundPanel } from './AdminBackgroundPanel';
import { AdminCharacterForm } from './AdminCharacterForm';
import { BrandEmblem } from './BrandEmblem';

interface AdminPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigateHome: () => void;
  token: string | null;
  username: string | null;
  onAuthChange: (token: string | null, username: string | null) => void;
}

type AdminTab = 'characters' | 'backgrounds' | 'settings' | 'security';

export function AdminPage({
  theme,
  onToggleTheme,
  onNavigateHome,
  token,
  username,
  onAuthChange,
}: AdminPageProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<AdminTab>('characters');

  // Auth / Setup form states
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [setupConfirmPass, setSetupConfirmPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [showSetupConfirmPass, setShowSetupConfirmPass] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Characters management states
  const [characters, setCharacters] = useState<AdminCharacter[]>([]);
  const [charsLoading, setCharsLoading] = useState(false);
  const [charSearch, setCharSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingChar, setEditingChar] = useState<AdminCharacter | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyCharId, setBusyCharId] = useState<string | null>(null);

  // Site Settings form states
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Password Change states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmNewPass, setShowConfirmNewPass] = useState(false);
  const [passSaving, setPassSaving] = useState(false);

  // Toast feedback
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  const handleUnauthorized = useCallback(() => {
    onAuthChange(null, null);
    setAuthError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }, [onAuthChange]);

  // Check server admin setup & session validity
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/admin/status', { headers });
        const data = await res.json();
        if (!active) return;
        setConfigured(Boolean(data.configured));
        if (token && !data.authenticated) {
          onAuthChange(null, null);
        } else if (data.authenticated && data.username && !username) {
          onAuthChange(token, String(data.username));
        }
      } catch {
        if (active) setAuthError('Không thể kết nối đến máy chủ quản trị.');
      } finally {
        if (active) setStatusLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token, username, onAuthChange]);

  const loadCharacters = useCallback(async () => {
    if (!token) return;
    setCharsLoading(true);
    try {
      const res = await fetch('/api/admin/characters', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tải nhân vật.');
      setCharacters(Array.isArray(data.characters) ? data.characters : []);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Lỗi tải danh sách nhân vật.');
    } finally {
      setCharsLoading(false);
    }
  }, [token, handleUnauthorized, showNotice]);

  const loadSettings = useCallback(async () => {
    if (!token) return;
    setSettingsLoading(true);
    try {
      const res = await fetch('/api/admin/settings', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json();
      if (res.ok && data.settings) {
        setSiteSettings(data.settings);
      }
    } catch {
      showNotice('error', 'Không thể tải cấu hình website.');
    } finally {
      setSettingsLoading(false);
    }
  }, [token, handleUnauthorized, showNotice]);

  useEffect(() => {
    if (!token) return;
    void loadCharacters();
    void loadSettings();
  }, [token, loadCharacters, loadSettings]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsSetup) setConfigured(false);
        setAuthError(data.error || 'Đăng nhập thất bại.');
        return;
      }
      setLoginPass('');
      onAuthChange(String(data.token), String(data.username));
    } catch {
      setAuthError('Không thể kết nối máy chủ để xác thực.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleInitialSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (loginPass !== setupConfirmPass) {
      setAuthError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser.trim(), password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Không thể khởi tạo tài khoản quản trị.');
        return;
      }
      setConfigured(true);
      setLoginPass('');
      setSetupConfirmPass('');
      onAuthChange(String(data.token), String(data.username));
      showNotice('success', 'Đã thiết lập tài khoản quản trị thành công.');
    } catch {
      setAuthError('Không thể kết nối máy chủ.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Proceed with client logout regardless
      }
    }
    onAuthChange(null, null);
    setShowForm(false);
    setEditingChar(null);
    setNotice(null);
  };

  const toggleCharacterFlag = async (char: AdminCharacter, field: 'isPinned' | 'isHidden') => {
    if (!token) return;
    setBusyCharId(char.id);
    setNotice(null);
    try {
      const nextVal = !char[field];
      const res = await fetch(`/api/admin/characters/${char.id}/flags`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ [field]: nextVal }),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể cập nhật trạng thái.');
      await loadCharacters();
      showNotice(
        'success',
        field === 'isPinned'
          ? nextVal
            ? `Đã ghim "${char.name}" lên đầu.`
            : `Đã bỏ ghim "${char.name}".`
          : nextVal
            ? `Đã ẩn "${char.name}" khỏi khách truy cập.`
            : `Đã hiển thị lại "${char.name}".`,
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Cập nhật thất bại.');
    } finally {
      setBusyCharId(null);
    }
  };

  const handleDeleteCharacter = async (char: AdminCharacter) => {
    if (!token) return;
    setBusyCharId(char.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/characters/${char.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể xóa nhân vật.');
      setConfirmDeleteId(null);
      await loadCharacters();
      showNotice('success', `Đã xóa nhân vật "${char.name}".`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Xóa nhân vật thất bại.');
    } finally {
      setBusyCharId(null);
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;
    setNotice(null);
    setLogoUploading(true);
    try {
      const compressed = await compressSquareImage(file, 360);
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
        handleUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tải logo lên.');
      setSiteSettings((prev) => ({ ...prev, logoUrl: String(data.url) }));
      showNotice('success', 'Đã tải logo lên. Nhấn "Lưu giao diện" để áp dụng.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Tải logo thất bại.');
    } finally {
      setLogoUploading(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setNotice(null);
    if (siteSettings.logoUrl.trim() && !isSafeImageUrl(siteSettings.logoUrl)) {
      showNotice('error', 'Đường dẫn logo phải bắt đầu bằng https:// hoặc http://.');
      return;
    }
    setSettingsSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(siteSettings),
      });
      if (res.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể lưu cấu hình.');
      showNotice('success', 'Đã cập nhật logo, slogan và lời giới thiệu website.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Lưu cấu hình thất bại.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setNotice(null);
    if (newPassword !== confirmNewPassword) {
      showNotice('error', 'Mật khẩu mới và xác nhận mật khẩu không trùng khớp.');
      return;
    }
    if (newPassword.length < BLUEPRINT_LIMITS.PASSWORD_MIN) {
      showNotice('error', `Mật khẩu mới cần ít nhất ${BLUEPRINT_LIMITS.PASSWORD_MIN} ký tự.`);
      return;
    }

    setPassSaving(true);
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401) {
        const data = await res.json().catch(() => ({}));
        showNotice('error', data.error || 'Mật khẩu hiện tại không đúng.');
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể đổi mật khẩu.');
      if (data.token) {
        onAuthChange(String(data.token), String(data.username ?? username ?? 'admin'));
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      showNotice('success', 'Đã đổi mật khẩu quản trị thành công.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.');
    } finally {
      setPassSaving(false);
    }
  };

  const filteredChars = characters.filter((c) => {
    const q = charSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.genre.toLowerCase().includes(q) ||
      c.summary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E49B39]/18 dark:border-[#9B60F5]/22 bg-[#FAF5EB]/80 dark:bg-[#10141F]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6 sm:gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#1F2430] dark:text-[#F3F6FC] whitespace-nowrap shrink-0"
          >
            Twilight Whisper
          </a>

          <nav className="flex items-center gap-5 text-sm font-medium text-[#4C5568] dark:text-[#B6C2DC]">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-1.5 hover:text-[#1F2430] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Trang chủ</span>
            </a>
          </nav>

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
                <span className="hidden sm:inline">Chế độ sáng</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[#E49B39]" aria-hidden="true" />
                <span className="hidden sm:inline">Chế độ tối</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {statusLoading ? (
          <div className="max-w-md mx-auto tw-glass rounded-3xl p-8 text-center">
            <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC]">
              Đang kiểm tra trạng thái trang quản trị...
            </p>
          </div>
        ) : !token ? (
          /* Login or First-Run Setup Form */
          <div className="max-w-md mx-auto tw-glass-strong rounded-3xl p-6 sm:p-9 space-y-6">
            <div className="space-y-2 text-center">
              <div className="flex justify-center mb-3">
                <BrandEmblem size="md" />
              </div>
              <h1 className="font-display text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                {configured ? 'Đăng nhập quản trị' : 'Thiết lập quản trị lần đầu'}
              </h1>
              <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC] leading-relaxed">
                {configured
                  ? 'Nhập tên tài khoản và mật khẩu quản trị của Twilight Whisper.'
                  : 'Chưa phát hiện biến môi trường ADMIN_USERNAME / ADMIN_PASSWORD. Hãy tạo tài khoản quản trị đầu tiên cho website.'}
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-2xl px-4 py-3 text-sm font-medium bg-[#FEE4E2]/90 text-[#912018] dark:bg-[#55160C]/75 dark:text-[#FDA29B] border border-[#F04438]/30"
              >
                {authError}
              </div>
            )}

            <form
              onSubmit={configured ? handleLogin : handleInitialSetup}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-username"
                  className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]"
                >
                  Tên tài khoản
                </label>
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.USERNAME_MAX}
                  placeholder="Nhập tên tài khoản"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                    text-[#1F2430] dark:text-[#F3F6FC]
                    bg-[#FAF5EB]/90 dark:bg-[#10141F]/80
                    border border-[#1F2430]/15 dark:border-white/15
                    focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showLoginPass ? 'text' : 'password'}
                    autoComplete={configured ? 'current-password' : 'new-password'}
                    required
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    maxLength={BLUEPRINT_LIMITS.PASSWORD_MAX}
                    placeholder="Nhập mật khẩu"
                    className="w-full min-h-[44px] pl-4 pr-11 py-2.5 rounded-xl text-sm
                      text-[#1F2430] dark:text-[#F3F6FC]
                      bg-[#FAF5EB]/90 dark:bg-[#10141F]/80
                      border border-[#1F2430]/15 dark:border-white/15
                      focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    aria-label={showLoginPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white cursor-pointer"
                  >
                    {showLoginPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {!configured && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-setup-confirm"
                    className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]"
                  >
                    Xác nhận mật khẩu
                  </label>
                  <div className="relative">
                    <input
                      id="admin-setup-confirm"
                      type={showSetupConfirmPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={setupConfirmPass}
                      onChange={(e) => setSetupConfirmPass(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.PASSWORD_MAX}
                      placeholder="Nhập lại mật khẩu (tối thiểu 6 ký tự)"
                      className="w-full min-h-[44px] pl-4 pr-11 py-2.5 rounded-xl text-sm
                        text-[#1F2430] dark:text-[#F3F6FC]
                        bg-[#FAF5EB]/90 dark:bg-[#10141F]/80
                        border border-[#1F2430]/15 dark:border-white/15
                        focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupConfirmPass((v) => !v)}
                      aria-label={showSetupConfirmPass ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white cursor-pointer"
                    >
                      {showSetupConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full min-h-[46px] mt-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white
                  bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
                  dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
                  disabled:opacity-60 transition-all cursor-pointer"
              >
                {authSubmitting
                  ? 'Đang xử lý...'
                  : configured
                    ? 'Đăng nhập'
                    : 'Tạo tài khoản quản trị'}
              </button>
            </form>
          </div>
        ) : (
          /* Authenticated Admin Dashboard */
          <div className="space-y-6">
            {/* Dashboard Header & Tabs */}
            <div className="tw-glass rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                  Bảng quản trị Twilight Whisper
                </h1>
                <p className="text-xs sm:text-sm text-[#4C5568] dark:text-[#B6C2DC]">
                  Đang đăng nhập với tài khoản <strong className="font-semibold text-[#1F2430] dark:text-[#F3F6FC]">{username}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1F2430]/6 dark:bg-white/8">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('characters');
                      setNotice(null);
                    }}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeTab === 'characters'
                        ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                        : 'text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
                    }`}
                  >
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span>Nhân vật</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('backgrounds');
                      setShowForm(false);
                      setNotice(null);
                    }}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeTab === 'backgrounds'
                        ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                        : 'text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
                    }`}
                  >
                    <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    <span>Hình nền</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('settings');
                      setShowForm(false);
                      setNotice(null);
                    }}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeTab === 'settings'
                        ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                        : 'text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
                    }`}
                  >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                    <span>Website & Logo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('security');
                      setShowForm(false);
                      setNotice(null);
                    }}
                    className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      activeTab === 'security'
                        ? 'bg-[#E49B39] text-white dark:bg-[#9B60F5]'
                        : 'text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white'
                    }`}
                  >
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                    <span>Đổi mật khẩu</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium
                    text-[#B42318] bg-[#FEE4E2]/70 hover:bg-[#FEE4E2]
                    dark:text-[#FDA29B] dark:bg-[#55160C]/60 dark:hover:bg-[#55160C]/90
                    transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>

            {notice && (
              <div
                role="status"
                className={`rounded-2xl px-4 py-3 text-sm font-medium border ${
                  notice.type === 'success'
                    ? 'bg-[#ECFDF3]/90 text-[#067647] border-[#17B26A]/30 dark:bg-[#053321]/75 dark:text-[#75E0A7]'
                    : 'bg-[#FEE4E2]/90 text-[#912018] border-[#F04438]/30 dark:bg-[#55160C]/75 dark:text-[#FDA29B]'
                }`}
              >
                {notice.text}
              </div>
            )}

            {/* TAB 1: CHARACTERS */}
            {activeTab === 'characters' && (
              <div className="space-y-6">
                {showForm ? (
                  <AdminCharacterForm
                    initial={editingChar}
                    token={token}
                    onCancel={() => {
                      setShowForm(false);
                      setEditingChar(null);
                    }}
                    onSaved={async () => {
                      const wasEdit = Boolean(editingChar);
                      setShowForm(false);
                      setEditingChar(null);
                      await loadCharacters();
                      showNotice('success', wasEdit ? 'Đã cập nhật nhân vật.' : 'Đã thêm nhân vật mới.');
                    }}
                    onUnauthorized={handleUnauthorized}
                  />
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="relative w-full sm:w-80">
                        <Search
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4C5568] dark:text-[#B6C2DC]"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={charSearch}
                          onChange={(e) => setCharSearch(e.target.value)}
                          placeholder="Tìm trong danh sách nhân vật..."
                          className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl text-sm
                            text-[#1F2430] dark:text-[#F3F6FC]
                            bg-[#FAF5EB]/85 dark:bg-[#141A2B]/85
                            border border-[#E49B39]/28 dark:border-[#9B60F5]/30
                            focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingChar(null);
                          setShowForm(true);
                          setNotice(null);
                        }}
                        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white
                          bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
                          dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
                          transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Thêm nhân vật</span>
                      </button>
                    </div>

                    {charsLoading ? (
                      <div className="tw-glass rounded-3xl p-8 text-center text-sm text-[#4C5568] dark:text-[#B6C2DC]">
                        Đang tải danh sách nhân vật...
                      </div>
                    ) : filteredChars.length === 0 ? (
                      <div className="tw-glass rounded-3xl p-10 text-center space-y-3">
                        <p className="font-display text-2xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                          {characters.length === 0
                            ? 'Chưa có nhân vật nào trong kho'
                            : 'Không tìm thấy nhân vật khớp từ khóa'}
                        </p>
                        <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC]">
                          {characters.length === 0
                            ? 'Nhấn "Thêm nhân vật" để đăng tải nhân vật đầu tiên lên Twilight Whisper.'
                            : 'Thử nhập từ khóa khác để tìm kiếm.'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3.5">
                        {filteredChars.map((char) => {
                          const isBusy = busyCharId === char.id;
                          return (
                            <div
                              key={char.id}
                              className="tw-glass rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center gap-4 justify-between"
                            >
                              <div className="flex items-center gap-4 min-w-0">
                                <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-xl overflow-hidden shrink-0 border border-[#E49B39]/25 dark:border-[#9B60F5]/30 bg-[#FAF5EB]/70 dark:bg-[#141A2B]/80">
                                  {char.imageUrl && isSafeImageUrl(char.imageUrl) ? (
                                    <img
                                      src={char.imageUrl}
                                      alt={char.name}
                                      referrerPolicy="no-referrer"
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="h-full w-full flex items-center justify-center text-xs text-[#4C5568] dark:text-[#B6C2DC]">
                                      1:1
                                    </div>
                                  )}
                                </div>

                                <div className="min-w-0 space-y-1">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                    <span className="font-medium text-[#619DC9] dark:text-[#36B8E8]">
                                      {char.genre}
                                    </span>
                                    <span aria-hidden="true" className="text-[#4C5568]/40 dark:text-[#B6C2DC]/40">
                                      ·
                                    </span>
                                    <span
                                      className={
                                        char.isHidden
                                          ? 'text-[#B42318] dark:text-[#FDA29B] font-medium'
                                          : 'text-[#067647] dark:text-[#75E0A7] font-medium'
                                      }
                                    >
                                      {char.isHidden ? 'Đang ẩn' : 'Đang hiển thị'}
                                    </span>
                                    {char.isPinned && (
                                      <>
                                        <span aria-hidden="true" className="text-[#4C5568]/40 dark:text-[#B6C2DC]/40">
                                          ·
                                        </span>
                                        <span className="text-[#C47C1A] dark:text-[#C4A1FF] font-medium">
                                          Đã ghim
                                        </span>
                                      </>
                                    )}
                                    <span aria-hidden="true" className="text-[#4C5568]/40 dark:text-[#B6C2DC]/40">
                                      ·
                                    </span>
                                    <span className="text-[#4C5568] dark:text-[#B6C2DC] tabular-nums">
                                      {char.roleplayLinks.length} link RP
                                    </span>
                                  </div>

                                  <h3 className="font-display text-xl font-semibold text-[#1F2430] dark:text-[#F3F6FC] truncate">
                                    {char.name}
                                  </h3>

                                  {char.summary && (
                                    <p className="text-xs sm:text-sm text-[#4C5568] dark:text-[#B6C2DC] line-clamp-1">
                                      {char.summary}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Action Controls */}
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => toggleCharacterFlag(char, 'isPinned')}
                                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                                    char.isPinned
                                      ? 'bg-[#E49B39]/20 border-[#E49B39]/45 text-[#9C5C0C] dark:bg-[#9B60F5]/25 dark:border-[#9B60F5]/50 dark:text-[#D5BCFF]'
                                      : 'border-[#1F2430]/15 dark:border-white/15 text-[#4C5568] dark:text-[#B6C2DC] hover:text-[#1F2430] dark:hover:text-white'
                                  }`}
                                >
                                  <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{char.isPinned ? 'Bỏ ghim' : 'Ghim'}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => toggleCharacterFlag(char, 'isHidden')}
                                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border border-[#1F2430]/15 dark:border-white/15 text-[#4C5568] dark:text-[#B6C2DC] hover:text-[#1F2430] dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  {char.isHidden ? (
                                    <>
                                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Hiện</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Ẩn</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setEditingChar(char);
                                    setShowForm(true);
                                    setNotice(null);
                                  }}
                                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border border-[#1F2430]/15 dark:border-white/15 text-[#1F2430] dark:text-[#F3F6FC] hover:bg-[#1F2430]/6 dark:hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Sửa</span>
                                </button>

                                {confirmDeleteId === char.id ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteCharacter(char)}
                                      className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#D92D20] hover:bg-[#B42318] transition-colors whitespace-nowrap cursor-pointer"
                                    >
                                      Xác nhận xóa
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#4C5568] dark:text-[#B6C2DC] hover:underline cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteId(char.id)}
                                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#B42318] dark:text-[#FDA29B] border border-[#F04438]/25 hover:bg-[#FEE4E2]/70 dark:hover:bg-[#55160C]/60 transition-colors whitespace-nowrap cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Xóa</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 2: BACKGROUND CUSTOMIZATION */}
            {activeTab === 'backgrounds' && (
              <AdminBackgroundPanel
                token={token}
                initialMode={theme}
                onUnauthorized={handleUnauthorized}
                onNotice={showNotice}
              />
            )}

            {/* TAB 3: WEBSITE BRANDING & LOGO */}
            {activeTab === 'settings' && (
              <div className="tw-glass-strong rounded-3xl p-5 sm:p-8 space-y-6">
                <div className="space-y-1 border-b border-[#1F2430]/10 dark:border-white/10 pb-4">
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                    Chỉnh sửa Logo, Slogan & Giới thiệu website
                  </h2>
                  <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC]">
                    Mọi thay đổi sẽ được đồng bộ trực tiếp tới toàn bộ khách truy cập qua Firestore.
                  </p>
                </div>

                {settingsLoading ? (
                  <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC]">Đang tải cấu hình...</p>
                ) : (
                  <form onSubmit={handleSaveSettings} className="space-y-5">
                    {/* Logo upload or URL */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                      <BrandEmblem
                        logoUrl={siteSettings.logoUrl}
                        title={siteSettings.title}
                        size="lg"
                      />
                      <div className="flex-1 space-y-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleLogoUpload}
                            className="hidden"
                            id="site-logo-upload"
                          />
                          <label
                            htmlFor="site-logo-upload"
                            className={`inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium cursor-pointer transition-colors whitespace-nowrap
                              bg-[#E49B39]/15 text-[#9C5C0C] hover:bg-[#E49B39]/25 border border-[#E49B39]/35
                              dark:bg-[#36B8E8]/15 dark:text-[#84DAFA] dark:hover:bg-[#36B8E8]/25 dark:border-[#36B8E8]/35
                              ${logoUploading ? 'opacity-60 pointer-events-none' : ''}`}
                          >
                            <Upload className="h-4 w-4" aria-hidden="true" />
                            <span>{logoUploading ? 'Đang tải logo...' : 'Tải logo từ thiết bị'}</span>
                          </label>
                          {siteSettings.logoUrl && (
                            <button
                              type="button"
                              onClick={() => setSiteSettings((prev) => ({ ...prev, logoUrl: '' }))}
                              className="text-xs font-medium text-[#B42318] dark:text-[#FDA29B] hover:underline cursor-pointer"
                            >
                              Dùng biểu tượng mặc định
                            </button>
                          )}
                        </div>
                        <input
                          type="url"
                          value={siteSettings.logoUrl}
                          onChange={(e) =>
                            setSiteSettings((prev) => ({ ...prev, logoUrl: e.target.value }))
                          }
                          maxLength={BLUEPRINT_LIMITS.LOGO_URL_MAX}
                          placeholder="Hoặc dán link ảnh logo (https://...)"
                          aria-label="Đường dẫn ảnh logo"
                          className="w-full min-h-[42px] px-4 py-2 rounded-xl text-sm
                            text-[#1F2430] dark:text-[#F3F6FC]
                            bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                            border border-[#1F2430]/15 dark:border-white/15
                            focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label htmlFor="site-title" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                          Tên website *
                        </label>
                        <input
                          id="site-title"
                          type="text"
                          required
                          value={siteSettings.title}
                          onChange={(e) =>
                            setSiteSettings((prev) => ({ ...prev, title: e.target.value }))
                          }
                          maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                            text-[#1F2430] dark:text-[#F3F6FC]
                            bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                            border border-[#1F2430]/15 dark:border-white/15
                            focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="site-subtitle" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                          Phụ đề tiếng Việt
                        </label>
                        <input
                          id="site-subtitle"
                          type="text"
                          value={siteSettings.subtitle}
                          onChange={(e) =>
                            setSiteSettings((prev) => ({ ...prev, subtitle: e.target.value }))
                          }
                          maxLength={BLUEPRINT_LIMITS.SUBTITLE_MAX}
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                            text-[#1F2430] dark:text-[#F3F6FC]
                            bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                            border border-[#1F2430]/15 dark:border-white/15
                            focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="site-slogan" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                        Slogan
                      </label>
                      <input
                        id="site-slogan"
                        type="text"
                        value={siteSettings.slogan}
                        onChange={(e) =>
                          setSiteSettings((prev) => ({ ...prev, slogan: e.target.value }))
                        }
                        maxLength={BLUEPRINT_LIMITS.SLOGAN_MAX}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm
                          text-[#1F2430] dark:text-[#F3F6FC]
                          bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                          border border-[#1F2430]/15 dark:border-white/15
                          focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="site-intro" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                        Lời giới thiệu website
                      </label>
                      <textarea
                        id="site-intro"
                        rows={5}
                        value={siteSettings.introduction}
                        onChange={(e) =>
                          setSiteSettings((prev) => ({ ...prev, introduction: e.target.value }))
                        }
                        maxLength={BLUEPRINT_LIMITS.INTRO_MAX}
                        className="w-full px-4 py-3 rounded-xl text-sm leading-relaxed
                          text-[#1F2430] dark:text-[#F3F6FC]
                          bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                          border border-[#1F2430]/15 dark:border-white/15
                          focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                      />
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={settingsSaving || logoUploading}
                        className="min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold text-white
                          bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
                          dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
                          disabled:opacity-60 transition-all cursor-pointer"
                      >
                        {settingsSaving ? 'Đang lưu...' : 'Lưu giao diện'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* TAB 3: CHANGE PASSWORD */}
            {activeTab === 'security' && (
              <div className="max-w-lg tw-glass-strong rounded-3xl p-5 sm:p-8 space-y-6">
                <div className="space-y-1 border-b border-[#1F2430]/10 dark:border-white/10 pb-4">
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F2430] dark:text-[#F3F6FC]">
                    Đổi mật khẩu quản trị
                  </h2>
                  <p className="text-sm text-[#4C5568] dark:text-[#B6C2DC]">
                    Mật khẩu mới được mã hóa an toàn phía máy chủ và lưu dài hạn trong Firestore.
                  </p>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="cur-pass" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                      Mật khẩu hiện tại
                    </label>
                    <div className="relative">
                      <input
                        id="cur-pass"
                        type={showCurrentPass ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full min-h-[44px] pl-4 pr-11 py-2.5 rounded-xl text-sm
                          text-[#1F2430] dark:text-[#F3F6FC]
                          bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                          border border-[#1F2430]/15 dark:border-white/15
                          focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPass((v) => !v)}
                        aria-label={showCurrentPass ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white cursor-pointer"
                      >
                        {showCurrentPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="new-pass" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                      Mật khẩu mới (tối thiểu {BLUEPRINT_LIMITS.PASSWORD_MIN} ký tự)
                    </label>
                    <div className="relative">
                      <input
                        id="new-pass"
                        type={showNewPass ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        maxLength={BLUEPRINT_LIMITS.PASSWORD_MAX}
                        className="w-full min-h-[44px] pl-4 pr-11 py-2.5 rounded-xl text-sm
                          text-[#1F2430] dark:text-[#F3F6FC]
                          bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                          border border-[#1F2430]/15 dark:border-white/15
                          focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPass((v) => !v)}
                        aria-label={showNewPass ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white cursor-pointer"
                      >
                        {showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="confirm-new-pass" className="block text-sm font-medium text-[#1F2430] dark:text-[#F3F6FC]">
                      Nhập lại mật khẩu mới
                    </label>
                    <div className="relative">
                      <input
                        id="confirm-new-pass"
                        type={showConfirmNewPass ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        maxLength={BLUEPRINT_LIMITS.PASSWORD_MAX}
                        className="w-full min-h-[44px] pl-4 pr-11 py-2.5 rounded-xl text-sm
                          text-[#1F2430] dark:text-[#F3F6FC]
                          bg-[#FAF5EB]/85 dark:bg-[#10141F]/80
                          border border-[#1F2430]/15 dark:border-white/15
                          focus:outline-none focus:ring-2 focus:ring-[#E49B39] dark:focus:ring-[#36B8E8]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPass((v) => !v)}
                        aria-label={showConfirmNewPass ? 'Ẩn xác nhận mật khẩu mới' : 'Hiện xác nhận mật khẩu mới'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#4C5568] hover:text-[#1F2430] dark:text-[#B6C2DC] dark:hover:text-white cursor-pointer"
                      >
                        {showConfirmNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={passSaving}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-semibold text-white
                      bg-gradient-to-r from-[#E49B39] to-[#D18426] hover:brightness-105
                      dark:from-[#36B8E8] dark:to-[#9B60F5] dark:hover:brightness-110
                      disabled:opacity-60 transition-all cursor-pointer"
                  >
                    {passSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="mt-12 border-t border-[#E49B39]/18 dark:border-[#9B60F5]/22 bg-[#FAF5EB]/65 dark:bg-[#10141F]/65 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 text-center text-xs sm:text-sm text-[#4C5568] dark:text-[#B6C2DC]">
          © 2026 Twilight Whisper — Between Day and Night.
        </div>
      </footer>
    </div>
  );
}

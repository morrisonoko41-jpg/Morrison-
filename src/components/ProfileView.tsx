import React, { useEffect, useState } from 'react';
import {
  Camera,
  Download,
  LogOut,
  RefreshCw,
  Shield,
  Smartphone,
  UploadCloud,
} from 'lucide-react';
import type { AdminStatusResponse, AppRecord, PublicUser } from '../../shared/types.ts';
import { api, type DownloadHistoryEnriched } from '../lib/api.ts';
import { formatBytes, formatDate, statusLabel } from '../lib/format.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { BrandLogo, SafeImage, VerifiedBadge } from './BrandMark.tsx';

interface ProfileViewProps {
  currentUser: PublicUser | null;
  onAuthSuccess: (user: PublicUser, token: string) => void;
  onUserUpdated: (user: PublicUser) => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
  onSelectApp: (appId: string) => void;
  onGoUpload: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  onAuthSuccess,
  onUserUpdated,
  onLogout,
  onOpenAdmin,
  onSelectApp,
  onGoUpload,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  // Auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'admin'>('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [passcode, setPasscode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse | null>(null);

  // Logged-in profile state
  const [profileTab, setProfileTab] = useState<'uploads' | 'downloads' | 'edit'>('uploads');
  const [myUploads, setMyUploads] = useState<AppRecord[]>([]);
  const [myDownloads, setMyDownloads] = useState<DownloadHistoryEnriched[]>([]);
  const [loadingLists, setLoadingLists] = useState(false);

  // Edit profile state
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editMsg, setEditMsg] = useState('');
  const [editBusy, setEditBusy] = useState(false);

  useEffect(() => {
    api.getAdminStatus().then(setAdminStatus).catch(() => null);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    setEditDisplayName(currentUser.displayName);
    setEditUsername(currentUser.username);
    setEditBio(currentUser.bio || '');
    setLoadingLists(true);
    Promise.all([api.getMyUploads(), api.getMyDownloads()])
      .then(([u, d]) => {
        setMyUploads(u.apps);
        setMyDownloads(d.downloads);
      })
      .catch(() => null)
      .finally(() => setLoadingLists(false));
  }, [currentUser]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        const res = await api.login({ identifier, password });
        onAuthSuccess(res.user, res.token);
      } else if (authMode === 'register') {
        const res = await api.register({ username, displayName: displayName || username, email, password });
        onAuthSuccess(res.user, res.token);
      } else {
        if (adminStatus?.passcodeConfigured) {
          const res = await api.adminPasscodeLogin(passcode);
          onAuthSuccess(res.user, res.token);
          onOpenAdmin();
        } else if (!adminStatus?.claimed) {
          const res = await api.claimAdmin(email, password);
          setAdminStatus({ claimed: true, passcodeConfigured: false, adminDisplayName: 'MORRISON' });
          onAuthSuccess(res.user, res.token);
          onOpenAdmin();
        } else {
          const res = await api.login({ identifier: identifier || 'MORRISON', password });
          onAuthSuccess(res.user, res.token);
          if (res.user.role === 'super_admin') onOpenAdmin();
        }
      }
      setPassword('');
      setPasscode('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditMsg('');
    try {
      const res = await api.uploadAvatar(file);
      onUserUpdated(res.user);
      setEditMsg('Profile picture updated.');
    } catch (err) {
      setEditMsg(err instanceof Error ? err.message : 'Could not update picture.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditBusy(true);
    setEditMsg('');
    try {
      const res = await api.updateProfile({
        displayName: editDisplayName,
        username: editUsername,
        bio: editBio,
      });
      onUserUpdated(res.user);
      setEditMsg('Profile saved.');
    } catch (err) {
      setEditMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setEditBusy(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="max-w-md mx-auto py-8 space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <BrandLogo size={56} />
          <div>
            <h1 className="text-2xl font-bold text-white">MORRISONS MOD STORE</h1>
            <p className="text-xs text-[#A0A0A0] mt-1">
              Free accounts for downloads, reviews, and APK submissions.
            </p>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#151515] border border-[#262626]">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setAuthError('');
            }}
            className={`py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              authMode === 'login' ? 'bg-[#FFD700] text-black' : 'text-[#A0A0A0] hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setAuthError('');
            }}
            className={`py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              authMode === 'register' ? 'bg-[#FFD700] text-black' : 'text-[#A0A0A0] hover:text-white'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('admin');
              setAuthError('');
            }}
            className={`py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              authMode === 'admin' ? 'bg-[#FFD700] text-black' : 'text-[#A0A0A0] hover:text-white'
            }`}
          >
            Admin
          </button>
        </div>

        <form onSubmit={handleAuthSubmit} className="p-5 rounded-3xl bg-[#151515] border border-[#262626] space-y-4">
          {authMode === 'login' && (
            <>
              <label className="block text-xs text-[#A0A0A0]">
                Email or username
                <input
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username or you@example.com"
                  className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-[#A0A0A0]">
                Password
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
              </label>
            </>
          )}

          {authMode === 'register' && (
            <>
              <label className="block text-xs text-[#A0A0A0]">
                Username
                <input
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="pixel_dev"
                  className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-[#A0A0A0]">
                Display name
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your studio or name"
                  className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-[#A0A0A0]">
                Email address
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block text-xs text-[#A0A0A0]">
                Password (min 8 characters)
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
              </label>
            </>
          )}

          {authMode === 'admin' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 text-xs text-[#A0A0A0]">
                <Shield size={16} className="text-[#FFD700] shrink-0 mt-0.5" />
                <p>
                  {adminStatus?.passcodeConfigured
                    ? 'Enter your server-configured ADMIN_PASSCODE to access the MORRISON Super Admin Dashboard.'
                    : adminStatus && !adminStatus.claimed
                      ? 'First-run setup: Claim the MORRISON Super Admin account with your email and a strong password (10+ characters). This setup locks permanently once claimed.'
                      : 'Sign in with your claimed MORRISON Super Admin account.'}
                </p>
              </div>

              {adminStatus?.passcodeConfigured ? (
                <label className="block text-xs text-[#A0A0A0]">
                  Admin passcode
                  <input
                    required
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter ADMIN_PASSCODE"
                    className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                  />
                </label>
              ) : adminStatus && !adminStatus.claimed ? (
                <>
                  <label className="block text-xs text-[#A0A0A0]">
                    Super Admin email
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="morrison@yourdomain.com"
                      className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                    />
                  </label>
                  <label className="block text-xs text-[#A0A0A0]">
                    New Super Admin password (min 10 chars)
                    <input
                      required
                      type="password"
                      minLength={10}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong admin password"
                      className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block text-xs text-[#A0A0A0]">
                    Admin email or username
                    <input
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="MORRISON"
                      className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                    />
                  </label>
                  <label className="block text-xs text-[#A0A0A0]">
                    Password
                    <input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                    />
                  </label>
                </>
              )}
            </div>
          )}

          {authError && <p className="text-xs text-red-400">{authError}</p>}

          <button
            type="submit"
            disabled={authBusy}
            className="w-full min-h-[48px] rounded-xl bg-[#FFD700] hover:bg-[#f0c800] disabled:opacity-60 text-black font-semibold text-sm cursor-pointer"
          >
            {authBusy
              ? 'Please wait…'
              : authMode === 'login'
                ? 'Log In'
                : authMode === 'register'
                  ? 'Create Free Account'
                  : adminStatus && !adminStatus.claimed && !adminStatus.passcodeConfigured
                    ? 'Claim MORRISON Super Admin'
                    : 'Sign In as Super Admin'}
          </button>
        </form>

        {/* Android Install Card */}
        <div className="p-4 rounded-2xl bg-[#151515] border border-[#262626] flex items-start gap-3">
          <Smartphone size={18} className="text-[#FFD700] shrink-0 mt-0.5" />
          <div className="text-xs text-[#A0A0A0] space-y-2 flex-1">
            <p className="text-white font-semibold">Install on Android</p>
            <p>
              Add MORRISONS MOD STORE to your Android home screen directly from Chrome, or package the included Capacitor project into an installable APK.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={() => install()}
                  className="px-4 py-2 rounded-lg bg-[#FFD700] text-black font-semibold text-xs cursor-pointer"
                >
                  Install App Now
                </button>
              )}
              <a
                href="/api/export/android-kit"
                download="morrisons-mod-store-android-kit.zip"
                className="px-4 py-2 rounded-lg bg-black border border-[#3a3a3a] hover:border-[#FFD700] text-white font-semibold text-xs inline-flex items-center gap-1.5"
              >
                <Download size={13} />
                <span>Download Android Kit (.zip)</span>
              </a>
            </div>
            {isIOS && !isInstalled && (
              <p className="text-[#FFD700]">Tap Share → Add to Home Screen in Safari.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-6 space-y-6">
      {/* User Header Card */}
      <div className="p-5 rounded-3xl bg-[#151515] border border-[#262626] flex flex-col sm:flex-row sm:items-center gap-4">
        <label className="relative w-20 h-20 rounded-2xl overflow-hidden bg-black border border-[#262626] shrink-0 cursor-pointer group">
          <SafeImage src={currentUser.avatarUrl} alt={currentUser.displayName} className="w-full h-full object-cover" cropSquircle />
          <span className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[#FFD700]">
            <Camera size={18} />
          </span>
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={handleAvatarChange} />
        </label>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-white truncate">{currentUser.displayName}</h1>
            {currentUser.isVerifiedDeveloper && <VerifiedBadge size={17} />}
          </div>
          <p className="text-xs text-[#A0A0A0] mt-0.5">
            @{currentUser.username} · {currentUser.role === 'super_admin' ? 'Super Administrator' : 'Free Member'} · Joined {formatDate(currentUser.createdAt)}
          </p>
          {currentUser.bio && <p className="text-sm text-[#D0D0D0] mt-2">{currentUser.bio}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {currentUser.role === 'super_admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-4 py-2.5 rounded-xl bg-[#FFD700] hover:bg-[#f0c800] text-black text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Shield size={15} />
              <span>Admin Dashboard</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2.5 rounded-xl bg-black border border-[#262626] hover:border-[#404040] text-xs text-white flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Log Out</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#151515] border border-[#262626] w-full sm:w-fit">
        {([
          ['uploads', `My Uploads (${myUploads.length})`],
          ['downloads', `Downloads (${myDownloads.length})`],
          ['edit', 'Edit Profile'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setProfileTab(key)}
            className={`flex-1 sm:flex-initial px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              profileTab === key ? 'bg-[#FFD700] text-black' : 'text-[#A0A0A0] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {profileTab === 'uploads' && (
        <div className="space-y-3">
          {loadingLists ? (
            <p className="text-sm text-[#A0A0A0] py-8 text-center">Loading your submissions…</p>
          ) : myUploads.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#151515] border border-[#262626] text-center space-y-3">
              <UploadCloud size={26} className="mx-auto text-[#A0A0A0]" />
              <p className="text-sm text-[#A0A0A0]">You haven&apos;t submitted any applications yet.</p>
              <button
                type="button"
                onClick={onGoUpload}
                className="px-5 py-2.5 rounded-xl bg-[#FFD700] text-black text-xs font-semibold cursor-pointer"
              >
                Upload an APK
              </button>
            </div>
          ) : (
            myUploads.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => onSelectApp(app.id)}
                className="w-full p-4 rounded-2xl bg-[#151515] hover:bg-[#1c1c1c] border border-[#262626] flex items-center gap-3.5 text-left cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-black border border-[#262626] shrink-0">
                  <SafeImage src={app.iconUrl} alt={app.name} className="w-full h-full object-cover" cropSquircle />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{app.name}</p>
                  <p className="text-xs text-[#A0A0A0] mt-0.5 tabular-nums">
                    v{app.version} · {formatBytes(app.apkSizeBytes)} · {app.categoryName}
                  </p>
                  {app.rejectionReason && (
                    <p className="text-xs text-red-400 mt-1">Reason: {app.rejectionReason}</p>
                  )}
                </div>
                <span
                  className={`text-[11px] font-semibold shrink-0 text-right ${
                    app.status === 'approved'
                      ? 'text-[#FFD700]'
                      : app.status === 'pending'
                        ? 'text-white'
                        : 'text-red-400'
                  }`}
                >
                  {statusLabel(app.status)}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {profileTab === 'downloads' && (
        <div className="space-y-3">
          {loadingLists ? (
            <p className="text-sm text-[#A0A0A0] py-8 text-center">Loading download history…</p>
          ) : myDownloads.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#151515] border border-[#262626] text-center space-y-2">
              <Download size={26} className="mx-auto text-[#A0A0A0]" />
              <p className="text-sm text-[#A0A0A0]">Your download history will appear here once you download approved APKs while signed in.</p>
            </div>
          ) : (
            myDownloads.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectApp(item.appId)}
                className="w-full p-4 rounded-2xl bg-[#151515] hover:bg-[#1c1c1c] border border-[#262626] flex items-center gap-3.5 text-left cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-black border border-[#262626] shrink-0">
                  <SafeImage src={item.appIconUrl} alt={item.appName} className="w-full h-full object-cover" cropSquircle />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{item.appName}</p>
                  <p className="text-xs text-[#A0A0A0] mt-0.5 tabular-nums">
                    Downloaded v{item.versionDownloaded} · {formatDate(item.downloadedAt)}
                  </p>
                </div>
                {item.updateAvailable ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFD700] shrink-0">
                    <RefreshCw size={13} />
                    <span>v{item.latestVersion}</span>
                  </span>
                ) : (
                  <span className="text-xs text-[#A0A0A0] shrink-0">Up to date</span>
                )}
              </button>
            ))
          )}
        </div>
      )}

      {profileTab === 'edit' && (
        <form onSubmit={handleSaveProfile} className="p-5 rounded-3xl bg-[#151515] border border-[#262626] space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs text-[#A0A0A0]">
              Display name
              <input
                required
                value={editDisplayName}
                onChange={(e) => setEditDisplayName(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-[#A0A0A0]">
              Username
              <input
                required
                disabled={currentUser.role === 'super_admin'}
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] disabled:opacity-50 focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
              />
            </label>
          </div>
          <label className="block text-xs text-[#A0A0A0]">
            Developer bio
            <textarea
              rows={3}
              maxLength={280}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="Share what kind of Android apps or builds you create…"
              className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
            />
          </label>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-xs text-[#FFD700]">{editMsg}</span>
            <button
              type="submit"
              disabled={editBusy}
              className="px-5 py-2.5 rounded-xl bg-[#FFD700] hover:bg-[#f0c800] text-black text-xs font-semibold cursor-pointer"
            >
              {editBusy ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

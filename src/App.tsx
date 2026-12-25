import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Download,
  Gamepad2,
  Home,
  LayoutGrid,
  Search,
  Share2,
  Shield,
  SlidersHorizontal,
  Star,
  Upload,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppCategory, AppRecord, NotificationRecord, PublicUser } from '../shared/types.ts';
import { api, setAuthToken } from './lib/api.ts';
import { formatBytes, formatCount } from './lib/format.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import { AppCard } from './components/AppCard.tsx';
import { AppDetailModal } from './components/AppDetailModal.tsx';
import { BrandLogo, SafeImage, VerifiedBadge } from './components/BrandMark.tsx';
import { DeveloperModal } from './components/DeveloperModal.tsx';
import { NotificationsSheet } from './components/NotificationsSheet.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { UploadView } from './components/UploadView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { InstallShareModal } from './components/InstallShareModal.tsx';

type NavTab = 'home' | 'games' | 'apps' | 'upload' | 'profile';

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [categories, setCategories] = useState<AppCategory[]>([]);
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [disclaimer, setDisclaimer] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'popular' | 'latest' | 'rating' | 'name'>('popular');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [minRating, setMinRating] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  // User, notifications, modals
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [selectedDeveloper, setSelectedDeveloper] = useState<string | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      setLoadError('');
      const [catRes, appsRes] = await Promise.all([api.getCategories(), api.getApps({ sort: 'popular' })]);
      setCategories(catRes.categories);
      setApps(appsRes.apps);
      setDisclaimer(appsRes.disclaimer);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load store catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!currentUser) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore transient error
    }
  }, [currentUser]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleAuthSuccess = (user: PublicUser, token: string) => {
    setAuthToken(token);
    setCurrentUser(user);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setNotifications([]);
    setUnreadCount(0);
    setShowAdmin(false);
  };

  const handleMarkAllRead = async () => {
    await api.markAllNotificationsRead().catch(() => null);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  };

  const isFiltering =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'all' ||
    verifiedOnly ||
    minRating > 0;

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = [...apps];

    if (activeTab === 'games') {
      list = list.filter((a) => a.group === 'games');
    } else if (activeTab === 'apps') {
      list = list.filter((a) => a.group === 'apps');
    }
    if (selectedCategory !== 'all') {
      list = list.filter((a) => a.categorySlug === selectedCategory);
    }
    if (verifiedOnly) {
      list = list.filter((a) => a.uploaderVerified);
    }
    if (minRating > 0) {
      list = list.filter((a) => a.ratingAverage >= minRating);
    }
    if (q) {
      list = list.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.developerName.toLowerCase().includes(q) ||
          a.categoryName.toLowerCase().includes(q) ||
          a.description.toLowerCase().includes(q) ||
          a.packageName.toLowerCase().includes(q),
      );
    }

    switch (sortBy) {
      case 'latest':
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case 'rating':
        list.sort((a, b) => b.ratingAverage - a.ratingAverage || b.downloadsCount - a.downloadsCount);
        break;
      case 'name':
        list.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'popular':
      default:
        list.sort((a, b) => b.downloadsCount - a.downloadsCount);
        break;
    }

    return list;
  }, [apps, activeTab, selectedCategory, verifiedOnly, minRating, searchQuery, sortBy]);

  const featuredApps = useMemo(() => apps.filter((a) => a.isFeatured), [apps]);
  const heroApp = featuredApps[0] || apps[0] || null;
  const latestApps = useMemo(
    () => [...apps].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 4),
    [apps],
  );
  const popularApps = useMemo(
    () => [...apps].sort((a, b) => b.downloadsCount - a.downloadsCount).slice(0, 5),
    [apps],
  );
  const recommendedApps = useMemo(
    () => [...apps].sort((a, b) => b.ratingAverage - a.ratingAverage || b.downloadsCount - a.downloadsCount).slice(0, 4),
    [apps],
  );

  const visibleCategories = useMemo(() => {
    if (activeTab === 'games') return categories.filter((c) => c.group === 'games');
    if (activeTab === 'apps') return categories.filter((c) => c.group === 'apps');
    return categories;
  }, [categories, activeTab]);

  const switchTab = (tab: NavTab) => {
    setActiveTab(tab);
    setSelectedCategory('all');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'apps', label: 'Apps', icon: LayoutGrid },
    { id: 'upload', label: 'Upload', icon: Upload },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setVerifiedOnly(false);
    setMinRating(0);
    setSortBy('popular');
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-[#1c1c1c] pt-safe">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-14 md:h-16 flex items-center justify-between gap-6">
          {/* Brand Zone */}
          <button
            type="button"
            onClick={() => switchTab('home')}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-lg"
          >
            <BrandLogo size={32} />
            <span className="font-display font-bold tracking-tight text-sm sm:text-base text-white">
              MORRISONS MOD STORE
            </span>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 border-b-2 ${
                  activeTab === item.id
                    ? 'text-[#FFD700] border-[#FFD700]'
                    : 'text-[#A0A0A0] border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Action Zone */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowInstallHelp(true)}
              aria-label="Install or share app"
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl bg-[#151515] hover:bg-[#222222] text-xs font-medium text-[#FFD700] whitespace-nowrap cursor-pointer"
            >
              <Share2 size={14} />
              <span className="hidden sm:inline">Get App</span>
            </button>

            {currentUser?.role === 'super_admin' && (
              <button
                type="button"
                onClick={() => setShowAdmin(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FFD700] hover:bg-[#f0c800] text-xs font-semibold text-black whitespace-nowrap cursor-pointer"
              >
                <Shield size={14} />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            {currentUser ? (
              <button
                type="button"
                onClick={() => setShowNotifications(true)}
                aria-label="Notifications"
                className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#151515] hover:bg-[#222222] text-white cursor-pointer"
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#FFD700] text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchTab('profile')}
                className="px-3.5 py-2 rounded-lg bg-[#FFD700] hover:bg-[#f0c800] text-black text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pb-24 md:pb-12">
        {activeTab === 'upload' ? (
          <UploadView
            currentUser={currentUser}
            categories={categories}
            onRequireAuth={() => switchTab('profile')}
            onSubmitted={() => {
              loadNotifications();
              loadCatalog();
            }}
          />
        ) : activeTab === 'profile' ? (
          <ProfileView
            currentUser={currentUser}
            onAuthSuccess={handleAuthSuccess}
            onUserUpdated={setCurrentUser}
            onLogout={handleLogout}
            onOpenAdmin={() => setShowAdmin(true)}
            onSelectApp={setSelectedAppId}
            onGoUpload={() => switchTab('upload')}
          />
        ) : (
          <div className="py-5 md:py-7 space-y-8 md:space-y-10">
            {/* Welcome & Search Header */}
            <section className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold tracking-wider text-[#FFD700] uppercase">
                    Discover. Verify. Download.
                  </p>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-white">
                    {activeTab === 'games'
                      ? 'Android Games'
                      : activeTab === 'apps'
                        ? 'Applications & Mods'
                        : currentUser
                          ? `Welcome back, ${currentUser.displayName}`
                          : 'Free Verified Android Builds'}
                  </h1>
                  <p className="text-sm text-[#A0A0A0] max-w-xl">
                    {activeTab === 'home'
                      ? 'Every download is completely free with SHA-256 checksum verification, static APK checks, and manual moderator review.'
                      : 'Browse approved, free APK packages with integrity checksums and community ratings.'}
                  </p>
                </div>

                {/* Search Bar */}
                <div className="w-full md:w-[390px] flex items-center gap-2 shrink-0">
                  <div className="relative flex-1">
                    <Search
                      size={17}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A0A0A0] pointer-events-none"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search apps, games, developers…"
                      aria-label="Search marketplace"
                      className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#151515] border border-[#262626] focus:border-[#FFD700] focus:outline-none text-sm text-white placeholder:text-[#707070]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#A0A0A0] hover:text-white cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFilters((v) => !v)}
                    aria-label="Toggle search filters"
                    aria-expanded={showFilters}
                    className={`h-11 w-11 flex items-center justify-center rounded-xl border transition-colors shrink-0 cursor-pointer ${
                      showFilters || verifiedOnly || minRating > 0
                        ? 'bg-[#FFD700] text-black border-[#FFD700]'
                        : 'bg-[#151515] text-white border-[#262626] hover:border-[#404040]'
                    }`}
                  >
                    <SlidersHorizontal size={17} />
                  </button>
                </div>
              </div>

              {/* Filter Toolbar */}
              {showFilters && (
                <div className="p-4 rounded-2xl bg-[#151515] border border-[#262626] flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 text-[#A0A0A0]">
                    <span>Sort</span>
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="rounded-lg bg-black border border-[#262626] px-2.5 py-2 text-white text-xs focus:border-[#FFD700] focus:outline-none"
                    >
                      <option value="popular">Most Downloaded</option>
                      <option value="latest">Recently Added</option>
                      <option value="rating">Highest Rated</option>
                      <option value="name">Alphabetical</option>
                    </select>
                  </label>

                  <label className="flex items-center gap-2 text-[#A0A0A0]">
                    <span>Rating</span>
                    <select
                      value={minRating}
                      onChange={(e) => setMinRating(Number(e.target.value))}
                      className="rounded-lg bg-black border border-[#262626] px-2.5 py-2 text-white text-xs focus:border-[#FFD700] focus:outline-none"
                    >
                      <option value={0}>Any rating</option>
                      <option value={4}>4.0+ stars</option>
                      <option value={4.5}>4.5+ stars</option>
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-2 text-white cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="accent-[#FFD700] w-4 h-4"
                    />
                    <span>Verified developers only</span>
                  </label>

                  {isFiltering && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-auto text-[#FFD700] hover:underline font-medium cursor-pointer"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              )}

              {/* Category Scroller */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Categories">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === 'all'}
                  onClick={() => setSelectedCategory('all')}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === 'all'
                      ? 'bg-[#FFD700] text-black'
                      : 'bg-[#151515] text-[#A0A0A0] hover:text-white border border-[#262626]'
                  }`}
                >
                  All {activeTab === 'games' ? 'Games' : activeTab === 'apps' ? 'Apps' : 'Categories'}
                </button>
                {visibleCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === cat.slug}
                    onClick={() => setSelectedCategory(cat.slug)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedCategory === cat.slug
                        ? 'bg-[#FFD700] text-black'
                        : 'bg-[#151515] text-[#A0A0A0] hover:text-white border border-[#262626]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </section>

            {/* Loading / Error states */}
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-44 rounded-2xl bg-[#151515] border border-[#262626]" />
                ))}
              </div>
            ) : loadError ? (
              <div className="p-8 rounded-2xl bg-[#151515] border border-[#262626] text-center space-y-3">
                <p className="text-sm text-red-400">{loadError}</p>
                <button
                  type="button"
                  onClick={loadCatalog}
                  className="px-4 py-2 rounded-lg bg-[#FFD700] text-black text-xs font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : activeTab !== 'home' || isFiltering ? (
              /* Filtered / Games / Apps Directory View */
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-white">
                    {filteredApps.length} {filteredApps.length === 1 ? 'Application' : 'Applications'}
                  </h2>
                  {isFiltering && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-xs text-[#FFD700] hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {filteredApps.length === 0 ? (
                  <div className="p-12 rounded-2xl bg-[#151515] border border-[#262626] text-center space-y-2">
                    <p className="text-sm text-white font-medium">No matching applications found</p>
                    <p className="text-xs text-[#A0A0A0]">Try broadening your search query or clearing active filters.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredApps.map((app) => (
                      <AppCard key={app.id} app={app} onSelect={setSelectedAppId} />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              /* Full Home Showcase View */
              <>
                {/* Featured Applications Hero */}
                {heroApp && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg sm:text-xl font-bold text-white">Featured</h2>
                      <span className="text-xs text-[#A0A0A0]">Hand-picked &amp; free</span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                      {/* Primary Hero Banner */}
                      <button
                        type="button"
                        onClick={() => setSelectedAppId(heroApp.id)}
                        className="lg:col-span-8 relative rounded-3xl overflow-hidden bg-[#151515] border border-[#262626] text-left group min-h-[260px] sm:min-h-[300px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
                      >
                        <SafeImage
                          src="/src/assets/images/hero_featured_game_1798195507967.jpg"
                          alt={heroApp.name}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/20" />
                        <div className="relative h-full p-5 sm:p-7 flex flex-col justify-end gap-3">
                          <div className="flex items-center gap-3.5">
                            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-black border border-[#3a3a3a] shrink-0">
                              <SafeImage
                                src={heroApp.iconUrl}
                                alt={heroApp.name}
                                className="w-full h-full object-cover"
                                cropSquircle={heroApp.iconUrl.includes('nightfall') || heroApp.iconUrl.includes('vault_launcher')}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h3 className="text-2xl sm:text-3xl font-bold text-white truncate">{heroApp.name}</h3>
                                {heroApp.uploaderVerified && <VerifiedBadge size={18} />}
                              </div>
                              <p className="text-xs sm:text-sm text-[#D0D0D0] tabular-nums mt-0.5">
                                {heroApp.developerName} · {heroApp.categoryName} · v{heroApp.version} · {formatBytes(heroApp.apkSizeBytes)}
                              </p>
                            </div>
                          </div>
                          <p className="text-sm text-[#D0D0D0] max-w-xl line-clamp-2">{heroApp.description}</p>
                          <div className="flex items-center gap-4 pt-1">
                            <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#FFD700] text-black font-semibold text-xs">
                              <Download size={14} />
                              <span>Download Free APK</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs text-white font-medium tabular-nums">
                              <Star size={13} className="fill-[#FFD700] text-[#FFD700]" />
                              {heroApp.ratingAverage.toFixed(1)} · {formatCount(heroApp.downloadsCount)} downloads
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Secondary Featured List */}
                      <div className="lg:col-span-4 flex flex-col gap-3">
                        {featuredApps.slice(1, 3).map((app) => (
                          <AppCard key={app.id} app={app} onSelect={setSelectedAppId} />
                        ))}
                        {featuredApps.length < 2 && popularApps[1] && (
                          <AppCard app={popularApps[1]} onSelect={setSelectedAppId} />
                        )}
                      </div>
                    </div>
                  </section>
                )}

                {/* Latest Uploads */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg sm:text-xl font-bold text-white">Latest Uploads</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSortBy('latest');
                        switchTab('apps');
                      }}
                      className="text-xs font-medium text-[#FFD700] hover:underline cursor-pointer"
                    >
                      View all
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {latestApps.map((app) => (
                      <AppCard key={app.id} app={app} onSelect={setSelectedAppId} />
                    ))}
                  </div>
                </section>

                {/* Popular Downloads & Recommended Split */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  <div className="lg:col-span-7 space-y-4">
                    <h2 className="text-lg sm:text-xl font-bold text-white">Popular Downloads</h2>
                    <div className="space-y-2.5">
                      {popularApps.map((app) => (
                        <AppCard key={app.id} app={app} variant="row" onSelect={setSelectedAppId} />
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5 space-y-4">
                    <h2 className="text-lg sm:text-xl font-bold text-white">Recommended</h2>
                    <div className="space-y-2.5">
                      {recommendedApps.map((app) => (
                        <AppCard key={app.id} app={app} variant="row" onSelect={setSelectedAppId} />
                      ))}
                    </div>
                  </div>
                </section>

                {/* Categories Directory */}
                <section className="space-y-4">
                  <h2 className="text-lg sm:text-xl font-bold text-white">Browse Categories</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(cat.group === 'games' ? 'games' : 'apps');
                          setSelectedCategory(cat.slug);
                          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                        }}
                        className="p-4 rounded-2xl bg-[#151515] hover:bg-[#1c1c1c] border border-[#262626] text-left transition-colors cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-white">{cat.name}</p>
                        <p className="text-xs text-[#A0A0A0] mt-1 line-clamp-2">{cat.description}</p>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* Honest Security & Free Store Footer */}
            <footer className="pt-8 mt-6 border-t border-[#1c1c1c] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#A0A0A0]">
              <div className="flex items-center gap-3">
                <BrandLogo size={28} />
                <div>
                  <p className="font-semibold text-white">MORRISONS MOD STORE · Discover. Verify. Download.</p>
                  <p className="mt-0.5 max-w-2xl leading-relaxed">
                    100% Free — no subscriptions, virtual coins, or download fees.{' '}
                    {disclaimer ||
                      'Automated checks and manual review reduce risk but do not guarantee any APK is completely safe.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => switchTab('upload')}
                className="px-4 py-2.5 rounded-xl bg-[#151515] hover:bg-[#222222] border border-[#262626] text-[#FFD700] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Submit APK
              </button>
            </footer>
          </div>
        )}
      </main>

      {/* Fixed Bottom Navigation (Android Mobile First) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-black/95 backdrop-blur-md border-t border-[#1c1c1c] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[58px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#FFD700]' : 'text-[#A0A0A0] hover:text-white'
                }`}
              >
                <Icon size={20} />
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline Toast */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-5 left-4 z-50 px-3.5 py-2 rounded-xl bg-[#151515] border border-[#FFD700]/60 text-xs text-[#FFD700] flex items-center gap-2">
          <WifiOff size={14} />
          <span>Offline mode — showing cached content</span>
        </div>
      )}

      {/* Install & Share Modal */}
      {showInstallHelp && (
        <InstallShareModal
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          isIOS={isIOS}
          onInstall={install}
          onClose={() => setShowInstallHelp(false)}
        />
      )}

      {/* Modals */}
      {selectedAppId && (
        <AppDetailModal
          appId={selectedAppId}
          currentUser={currentUser}
          onClose={() => setSelectedAppId(null)}
          onOpenDeveloper={(username) => {
            setSelectedAppId(null);
            setSelectedDeveloper(username);
          }}
          onRequireAuth={() => {
            setSelectedAppId(null);
            switchTab('profile');
          }}
          onAppMutated={() => {
            loadCatalog();
            loadNotifications();
          }}
        />
      )}

      {selectedDeveloper && (
        <DeveloperModal
          username={selectedDeveloper}
          onClose={() => setSelectedDeveloper(null)}
          onSelectApp={(id) => setSelectedAppId(id)}
        />
      )}

      {showNotifications && (
        <NotificationsSheet
          notifications={notifications}
          onClose={() => setShowNotifications(false)}
          onMarkAllRead={handleMarkAllRead}
          onSelectApp={(id) => setSelectedAppId(id)}
        />
      )}

      {showAdmin && currentUser?.role === 'super_admin' && (
        <AdminDashboard
          onClose={() => setShowAdmin(false)}
          onCatalogMutated={() => {
            loadCatalog();
            loadNotifications();
          }}
        />
      )}
    </div>
  );
}

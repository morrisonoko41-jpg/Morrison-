import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Download,
  Flag,
  FolderPlus,
  RefreshCw,
  Shield,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { AdminStats, AppCategory, AppRecord, PublicUser, ReportRecord } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatBytes, formatCount, formatDate, statusLabel } from '../lib/format.ts';
import { SafeImage, VerifiedBadge } from './BrandMark.tsx';

interface AdminDashboardProps {
  onClose: () => void;
  onCatalogMutated: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onClose, onCatalogMutated }) => {
  const [tab, setTab] = useState<'apps' | 'users' | 'reports' | 'categories' | 'stats'>('apps');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [apps, setApps] = useState<AppRecord[]>([]);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [categories, setCategories] = useState<AppCategory[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [bumpingId, setBumpingId] = useState<string | null>(null);
  const [bumpVersion, setBumpVersion] = useState('');
  const [bumpChangelog, setBumpChangelog] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [newCatGroup, setNewCatGroup] = useState<'games' | 'apps'>('apps');
  const [newCatDesc, setNewCatDesc] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminDashboard();
      setStats(res.stats);
      setApps(res.apps);
      setUsers(res.users);
      setCategories(res.categories);
      setReports(res.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3000);
  };

  const handleApprove = async (id: string) => {
    try {
      await api.approveApp(id);
      flash('Application approved and published for free download.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const handleReject = async (id: string) => {
    try {
      await api.rejectApp(id, rejectReason || 'Failed review or security check.');
      setRejectingId(null);
      setRejectReason('');
      flash('Application rejected and uploader notified.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed.');
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await api.removeApp(id);
      flash('Application removed from public marketplace.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remove failed.');
    }
  };

  const handleFeature = async (app: AppRecord) => {
    try {
      await api.featureApp(app.id, !app.isFeatured);
      flash(app.isFeatured ? 'Removed from Featured.' : 'Added to Featured showcase.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Feature update failed.');
    }
  };

  const handleBumpVersion = async (id: string) => {
    if (!bumpVersion.trim()) return;
    try {
      await api.bumpVersion(id, bumpVersion.trim(), bumpChangelog.trim());
      setBumpingId(null);
      setBumpVersion('');
      setBumpChangelog('');
      flash('Version updated and downloaders notified.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleToggleVerify = async (u: PublicUser) => {
    try {
      await api.verifyDeveloper(u.id, !u.isVerifiedDeveloper);
      flash(u.isVerifiedDeveloper ? 'Developer badge removed.' : 'Developer verified with yellow badge.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleToggleSuspend = async (u: PublicUser) => {
    try {
      await api.suspendUser(u.id, !u.isSuspended);
      flash(u.isSuspended ? 'Account unsuspended.' : 'Account suspended.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCategory({ name: newCatName, group: newCatGroup, description: newCatDesc });
      setNewCatName('');
      setNewCatDesc('');
      flash('Category created.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Category error.');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await api.deleteCategory(id);
      flash('Category deleted.');
      await loadDashboard();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete category.');
    }
  };

  const handleReportStatus = async (reportId: string, status: ReportRecord['status']) => {
    try {
      await api.updateReport(reportId, status);
      flash(`Report marked ${status}.`);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report update failed.');
    }
  };

  const maxCatDownloads = Math.max(
    1,
    ...(stats?.downloadsByCategory.map((c) => c.downloads) || [1]),
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="MORRISON Super Admin Dashboard"
    >
      {/* Header */}
      <header className="px-4 sm:px-6 py-4 border-b border-[#262626] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Shield size={20} className="text-[#FFD700] shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-white truncate">MORRISON Super Admin</h1>
            <p className="text-xs text-[#A0A0A0] truncate">Server-verified marketplace moderation</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDashboard}
            aria-label="Refresh dashboard"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#151515] hover:bg-[#222222] text-white cursor-pointer"
          >
            <RefreshCw size={18} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[44px] rounded-xl bg-[#FFD700] text-black font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <X size={16} />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="px-4 sm:px-6 py-3 border-b border-[#262626] overflow-x-auto no-scrollbar shrink-0">
        <div className="flex items-center gap-2 min-w-max">
          {([
            ['apps', `Applications (${stats?.pendingApps ?? 0} pending)`],
            ['users', `Users (${stats?.totalUsers ?? 0})`],
            ['reports', `Reports (${stats?.openReports ?? 0} open)`],
            ['categories', `Categories (${categories.length})`],
            ['stats', 'Statistics'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                tab === key ? 'bg-[#FFD700] text-black' : 'bg-[#151515] text-[#A0A0A0] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Notices */}
      {(notice || error) && (
        <div className="px-4 sm:px-6 py-2.5 bg-[#151515] border-b border-[#262626] text-xs">
          {error ? <span className="text-red-400">{error}</span> : <span className="text-[#FFD700]">{notice}</span>}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-6xl mx-auto">
          {loading ? (
            <p className="py-16 text-center text-sm text-[#A0A0A0]">Loading admin console…</p>
          ) : tab === 'apps' ? (
            <div className="space-y-3">
              {apps.length === 0 ? (
                <p className="text-sm text-[#A0A0A0]">No submissions found.</p>
              ) : (
                apps.map((app) => (
                  <div
                    key={app.id}
                    className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-14 h-14 rounded-xl overflow-hidden bg-black border border-[#262626] shrink-0">
                          <SafeImage src={app.iconUrl} alt={app.name} className="w-full h-full object-cover" cropSquircle />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-semibold text-white truncate">{app.name}</h3>
                            {app.uploaderVerified && <VerifiedBadge size={14} />}
                            <span
                              className={`text-[11px] font-semibold ${
                                app.status === 'approved'
                                  ? 'text-[#FFD700]'
                                  : app.status === 'pending'
                                    ? 'text-white'
                                    : 'text-red-400'
                              }`}
                            >
                              {statusLabel(app.status)}
                            </span>
                          </div>
                          <p className="text-xs text-[#A0A0A0] mt-0.5 tabular-nums">
                            @{app.uploaderUsername} · {app.categoryName} · v{app.version} · {formatBytes(app.apkSizeBytes)} · Scan:{' '}
                            <span className={app.scanReport.riskLevel === 'flagged' ? 'text-red-400' : 'text-[#FFD700]'}>
                              {app.scanReport.riskLevel}
                            </span>
                          </p>
                          <p className="text-[11px] font-mono text-[#707070] truncate mt-0.5">
                            SHA-256: {app.sha256}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => api.inspectAdminApk(app.id, app.name).catch((e) => setError(e.message))}
                          className="px-3 py-2 rounded-lg bg-black border border-[#262626] hover:border-[#404040] text-xs text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Download size={13} />
                          <span>Inspect</span>
                        </button>
                        {app.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleApprove(app.id)}
                            className="px-3 py-2 rounded-lg bg-[#FFD700] hover:bg-[#f0c800] text-black text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Check size={14} />
                            <span>Approve</span>
                          </button>
                        )}
                        {app.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => setRejectingId(rejectingId === app.id ? null : app.id)}
                            className="px-3 py-2 rounded-lg bg-black border border-red-500/40 text-red-400 text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <X size={13} />
                            <span>Reject</span>
                          </button>
                        )}
                        {app.status === 'approved' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleFeature(app)}
                              className={`px-3 py-2 rounded-lg text-xs flex items-center gap-1 cursor-pointer border ${
                                app.isFeatured
                                  ? 'bg-[#FFD700]/15 border-[#FFD700] text-[#FFD700]'
                                  : 'bg-black border-[#262626] text-[#A0A0A0] hover:text-white'
                              }`}
                            >
                              <Star size={13} className={app.isFeatured ? 'fill-[#FFD700]' : ''} />
                              <span>{app.isFeatured ? 'Featured' : 'Feature'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setBumpingId(bumpingId === app.id ? null : app.id);
                                setBumpVersion('');
                                setBumpChangelog('');
                              }}
                              className="px-3 py-2 rounded-lg bg-black border border-[#262626] text-xs text-white cursor-pointer"
                            >
                              New Version
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemove(app.id)}
                              className="px-3 py-2 rounded-lg bg-black border border-red-500/40 text-red-400 text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {rejectingId === app.id && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-[#262626]">
                        <input
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Reason for rejection (sent to uploader)…"
                          className="flex-1 rounded-lg bg-black border border-[#262626] px-3 py-2 text-xs text-white focus:border-[#FFD700] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleReject(app.id)}
                          className="px-4 py-2 rounded-lg bg-red-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Reject
                        </button>
                      </div>
                    )}

                    {bumpingId === app.id && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-3 border-t border-[#262626]">
                        <input
                          value={bumpVersion}
                          onChange={(e) => setBumpVersion(e.target.value)}
                          placeholder="New version (e.g., 3.5.0)"
                          className="sm:w-40 rounded-lg bg-black border border-[#262626] px-3 py-2 text-xs font-mono text-white focus:border-[#FFD700] focus:outline-none"
                        />
                        <input
                          value={bumpChangelog}
                          onChange={(e) => setBumpChangelog(e.target.value)}
                          placeholder="Changelog for update notification…"
                          className="flex-1 rounded-lg bg-black border border-[#262626] px-3 py-2 text-xs text-white focus:border-[#FFD700] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleBumpVersion(app.id)}
                          className="px-4 py-2 rounded-lg bg-[#FFD700] text-black text-xs font-semibold cursor-pointer"
                        >
                          Publish Update
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : tab === 'users' ? (
            <div className="space-y-3">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="p-4 rounded-2xl bg-[#151515] border border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-black border border-[#262626] shrink-0">
                      <SafeImage src={u.avatarUrl} alt={u.displayName} className="w-full h-full object-cover" cropSquircle />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-white truncate">{u.displayName}</span>
                        {u.isVerifiedDeveloper && <VerifiedBadge size={14} />}
                        {u.isSuspended && <span className="text-[11px] font-semibold text-red-400">Suspended</span>}
                      </div>
                      <p className="text-xs text-[#A0A0A0] truncate">
                        @{u.username} · Joined {formatDate(u.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleToggleVerify(u)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer border ${
                        u.isVerifiedDeveloper
                          ? 'bg-[#FFD700]/15 border-[#FFD700] text-[#FFD700]'
                          : 'bg-black border-[#262626] text-white'
                      }`}
                    >
                      {u.isVerifiedDeveloper ? 'Unverify' : 'Verify Developer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleSuspend(u)}
                      className="px-3 py-2 rounded-lg bg-black border border-red-500/40 text-red-400 text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Ban size={13} />
                      <span>{u.isSuspended ? 'Unsuspend' : 'Suspend'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : tab === 'reports' ? (
            <div className="space-y-3">
              {reports.length === 0 ? (
                <p className="text-sm text-[#A0A0A0]">No user or copyright reports submitted yet.</p>
              ) : (
                reports.map((rpt) => (
                  <div key={rpt.id} className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-2.5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2">
                          <Flag size={14} className="text-[#FFD700]" />
                          <span className="text-sm font-semibold text-white">{rpt.appName}</span>
                          <span className="text-xs text-[#A0A0A0] uppercase font-mono">{rpt.kind}</span>
                        </div>
                        <p className="text-xs text-[#A0A0A0] mt-0.5">
                          By {rpt.reporterUsername} · {formatDate(rpt.createdAt)} · Status: <span className="text-[#FFD700]">{rpt.status}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReportStatus(rpt.id, 'resolved')}
                          className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportStatus(rpt.id, 'dismissed')}
                          className="px-3 py-1.5 rounded-lg bg-black border border-[#262626] text-xs text-[#A0A0A0] hover:text-white cursor-pointer"
                        >
                          Dismiss
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemove(rpt.appId)}
                          className="px-3 py-1.5 rounded-lg bg-black border border-red-500/40 text-red-400 text-xs cursor-pointer"
                        >
                          Remove App
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-[#D0D0D0]">{rpt.details}</p>
                    {rpt.contactEmail && <p className="text-xs text-[#A0A0A0]">Contact: {rpt.contactEmail}</p>}
                  </div>
                ))
              )}
            </div>
          ) : tab === 'categories' ? (
            <div className="space-y-6">
              <form onSubmit={handleAddCategory} className="p-4 rounded-2xl bg-[#151515] border border-[#262626] grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name"
                  className="rounded-xl bg-black border border-[#262626] px-3 py-2.5 text-sm text-white focus:border-[#FFD700] focus:outline-none"
                />
                <select
                  value={newCatGroup}
                  onChange={(e) => setNewCatGroup(e.target.value as 'games' | 'apps')}
                  className="rounded-xl bg-black border border-[#262626] px-3 py-2.5 text-sm text-white"
                >
                  <option value="apps">Apps tab</option>
                  <option value="games">Games tab</option>
                </select>
                <input
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short description"
                  className="rounded-xl bg-black border border-[#262626] px-3 py-2.5 text-sm text-white focus:border-[#FFD700] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#FFD700] hover:bg-[#f0c800] text-black font-semibold text-sm flex items-center justify-center gap-1.5 py-2.5 cursor-pointer"
                >
                  <FolderPlus size={16} />
                  <span>Add</span>
                </button>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {categories.map((cat) => (
                  <div key={cat.id} className="p-4 rounded-2xl bg-[#151515] border border-[#262626] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{cat.name}</p>
                      <p className="text-xs text-[#A0A0A0] truncate mt-0.5">{cat.group} · {cat.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat.id)}
                      aria-label={`Delete ${cat.name}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-black border border-[#262626] hover:border-red-500/40 text-[#A0A0A0] hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : stats ? (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
                <div className="p-4 rounded-2xl bg-[#151515] border border-[#262626]">
                  <p className="text-xs text-[#A0A0A0]">Total Downloads</p>
                  <p className="text-2xl font-bold text-[#FFD700] mt-1">{formatCount(stats.totalDownloads)}</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#151515] border border-[#262626]">
                  <p className="text-xs text-[#A0A0A0]">Approved Apps</p>
                  <p className="text-2xl font-bold text-white mt-1">{stats.approvedApps}</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#151515] border border-[#262626]">
                  <p className="text-xs text-[#A0A0A0]">Pending Review</p>
                  <p className="text-2xl font-bold text-white mt-1">{stats.pendingApps}</p>
                </div>
                <div className="p-4 rounded-2xl bg-[#151515] border border-[#262626]">
                  <p className="text-xs text-[#A0A0A0]">Verified Developers</p>
                  <p className="text-2xl font-bold text-white mt-1">{stats.verifiedDevelopers}</p>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
                <h3 className="text-sm font-semibold text-white">Downloads by Category</h3>
                <div className="space-y-3">
                  {stats.downloadsByCategory.map((row) => (
                    <div key={row.categoryName} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="text-white">{row.categoryName} ({row.count})</span>
                        <span className="text-[#A0A0A0]">{formatCount(row.downloads)} downloads</span>
                      </div>
                      <div className="h-2 rounded-full bg-black overflow-hidden">
                        <div
                          className="h-full bg-[#FFD700] rounded-full"
                          style={{ width: `${Math.max(2, (row.downloads / maxCatDownloads) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

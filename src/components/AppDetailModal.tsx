import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Flag,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import type { AppRecord, PublicUser, ReportRecord, ReviewRecord } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatBytes, formatCount, formatDate, formatRelativeDate, statusLabel } from '../lib/format.ts';
import { SafeImage, VerifiedBadge } from './BrandMark.tsx';

interface AppDetailModalProps {
  appId: string;
  currentUser: PublicUser | null;
  onClose: () => void;
  onOpenDeveloper: (username: string) => void;
  onRequireAuth: () => void;
  onAppMutated: () => void;
}

export const AppDetailModal: React.FC<AppDetailModalProps> = ({
  appId,
  currentUser,
  onClose,
  onOpenDeveloper,
  onRequireAuth,
  onAppMutated,
}) => {
  const [app, setApp] = useState<AppRecord | null>(null);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [updateAvailable, setUpdateAvailable] = useState<{ installedVersion: string; latestVersion: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [downloading, setDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState('');
  const [copiedHash, setCopiedHash] = useState(false);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  const [showReport, setShowReport] = useState(false);
  const [reportKind, setReportKind] = useState<ReportRecord['kind']>('malware');
  const [reportDetails, setReportDetails] = useState('');
  const [reportEmail, setReportEmail] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportDone, setReportDone] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setDownloadFeedback('');
    setReportDone('');
    api
      .getAppDetail(appId)
      .then((res) => {
        if (!active) return;
        setApp(res.app);
        setReviews(res.reviews);
        setUpdateAvailable(res.updateAvailable);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load application.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appId]);

  const handleDownload = async () => {
    if (!app) return;
    setDownloading(true);
    setDownloadFeedback('');
    try {
      const result = await api.downloadApk(app.id, `${app.name}-v${app.version}`);
      setApp((prev) => (prev ? { ...prev, downloadsCount: prev.downloadsCount + 1 } : prev));
      setUpdateAvailable(null);
      setDownloadFeedback(
        `Downloaded ${formatBytes(result.sizeBytes)}. Server verified SHA-256 checksum ${result.sha256.slice(0, 12)}….`,
      );
      onAppMutated();
    } catch (err) {
      setDownloadFeedback(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyHash = async () => {
    if (!app?.sha256) return;
    try {
      await navigator.clipboard.writeText(app.sha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!app) return;
    setReviewBusy(true);
    setReviewMsg('');
    try {
      const res = await api.postReview(app.id, rating, comment);
      setApp(res.app);
      setReviews(res.reviews);
      setComment('');
      setReviewMsg('Review saved.');
      onAppMutated();
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Could not post review.');
    } finally {
      setReviewBusy(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app) return;
    setReportBusy(true);
    try {
      const res = await api.reportApp(app.id, {
        kind: reportKind,
        details: reportDetails,
        contactEmail: reportEmail,
      });
      setReportDone(res.message);
      setReportDetails('');
      setShowReport(false);
    } catch (err) {
      setReportDone(err instanceof Error ? err.message : 'Report submission failed.');
    } finally {
      setReportBusy(false);
    }
  };

  const riskBadgeText =
    app?.scanReport.riskLevel === 'flagged'
      ? 'Flagged — High Caution'
      : app?.scanReport.riskLevel === 'caution'
        ? 'Permissions Noted'
        : 'Initial Checks Clean';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Application details"
    >
      <div className="relative w-full md:max-w-3xl max-h-[92vh] bg-[#0a0a0a] border-t md:border border-[#262626] rounded-t-3xl md:rounded-3xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626] shrink-0">
          <div className="min-w-0 pr-4">
            <h2 className="text-base font-semibold text-white truncate">
              {app ? app.name : 'Application Details'}
            </h2>
            {app && (
              <p className="text-xs text-[#A0A0A0] truncate font-mono mt-0.5">{app.packageName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#151515] hover:bg-[#222222] text-white transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-[#A0A0A0]">Loading application…</div>
          ) : error || !app ? (
            <div className="py-16 text-center text-sm text-red-400">{error || 'Application not found.'}</div>
          ) : (
            <>
              {/* Hero Summary */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-20 h-20 rounded-2xl overflow-hidden bg-black border border-[#262626] shrink-0">
                  <SafeImage
                    src={app.iconUrl}
                    alt={app.name}
                    className="w-full h-full object-cover"
                    cropSquircle={app.iconUrl.includes('nightfall') || app.iconUrl.includes('vault_launcher')}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-2xl font-bold text-white leading-tight">{app.name}</h3>
                    {app.uploaderVerified && <VerifiedBadge size={18} />}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDeveloper(app.uploaderUsername)}
                    className="text-sm text-[#FFD700] hover:underline mt-1 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{app.developerName}</span>
                    <span className="text-[#A0A0A0]">(@{app.uploaderUsername})</span>
                  </button>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#A0A0A0] mt-2 tabular-nums">
                    <span>{app.categoryName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{app.minAndroid}</span>
                    <span aria-hidden="true">·</span>
                    <span>Free</span>
                    {app.status !== 'approved' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FFD700] font-semibold">{statusLabel(app.status)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Update Available Banner */}
              {updateAvailable && (
                <div className="p-4 rounded-2xl bg-[#151515] border border-[#FFD700]/40 flex items-start gap-3">
                  <RefreshCw size={18} className="text-[#FFD700] shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <p className="font-semibold text-white">Update Available</p>
                    <p className="text-[#A0A0A0] mt-0.5">
                      You previously downloaded <span className="font-mono text-white">v{updateAvailable.installedVersion}</span>. Version{' '}
                      <span className="font-mono text-[#FFD700]">v{updateAvailable.latestVersion}</span> is ready to install free.
                    </p>
                  </div>
                </div>
              )}

              {/* Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-[#262626] text-center tabular-nums">
                <div>
                  <div className="text-base font-semibold text-white flex items-center justify-center gap-1">
                    <Star size={14} className="fill-[#FFD700] text-[#FFD700]" />
                    <span>{app.ratingAverage > 0 ? app.ratingAverage.toFixed(1) : '—'}</span>
                  </div>
                  <div className="text-[11px] text-[#A0A0A0] mt-0.5">{app.ratingCount} reviews</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-white">{formatCount(app.downloadsCount)}</div>
                  <div className="text-[11px] text-[#A0A0A0] mt-0.5">Downloads</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-white font-mono">v{app.version}</div>
                  <div className="text-[11px] text-[#A0A0A0] mt-0.5">Version</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-white">{formatBytes(app.apkSizeBytes)}</div>
                  <div className="text-[11px] text-[#A0A0A0] mt-0.5">APK size</div>
                </div>
              </div>

              {/* Primary Free Download Action */}
              <div className="space-y-2.5">
                {app.status === 'approved' ? (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDownload}
                    className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-[#FFD700] hover:bg-[#f0c800] disabled:opacity-60 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download size={18} />
                    <span>
                      {downloading
                        ? 'Verifying checksum & downloading…'
                        : updateAvailable
                          ? `Download Update (v${app.version}) — Free`
                          : `Download APK (v${app.version}) — Free`}
                    </span>
                  </button>
                ) : (
                  <div className="w-full px-4 py-3.5 rounded-xl bg-[#151515] border border-[#262626] text-sm text-[#A0A0A0] text-center">
                    {statusLabel(app.status)} — Only approved applications can be downloaded.
                  </div>
                )}

                {downloadFeedback && (
                  <p className="text-xs text-[#FFD700] font-mono break-all">{downloadFeedback}</p>
                )}
              </div>

              {/* Screenshots */}
              {app.screenshotUrls.length > 0 && (
                <section className="space-y-2.5">
                  <h4 className="text-sm font-semibold text-white">Screenshots</h4>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {app.screenshotUrls.map((shot, idx) => (
                      <div
                        key={shot + idx}
                        className="w-72 sm:w-80 aspect-video rounded-2xl overflow-hidden bg-[#151515] border border-[#262626] shrink-0"
                      >
                        <SafeImage
                          src={shot}
                          alt={`${app.name} screenshot ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* About & Changelog */}
              <section className="space-y-3">
                <h4 className="text-sm font-semibold text-white">About this application</h4>
                <p className="text-sm text-[#D0D0D0] leading-relaxed whitespace-pre-line">
                  {app.description}
                </p>
                {app.changelog && (
                  <div className="pt-2 border-t border-[#262626]">
                    <p className="text-xs font-semibold text-white">
                      What&apos;s new in <span className="font-mono">v{app.version}</span>
                      {app.previousVersion ? (
                        <span className="text-[#A0A0A0] font-normal"> · Previous v{app.previousVersion}</span>
                      ) : null}
                    </p>
                    <p className="text-sm text-[#A0A0A0] mt-1">{app.changelog}</p>
                  </div>
                )}
                <p className="text-xs text-[#A0A0A0] tabular-nums">
                  Published {formatDate(app.createdAt)} · Last updated {formatDate(app.updatedAt)} · Developer ownership declared
                </p>
              </section>

              {/* Security & Integrity Report */}
              <section className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {app.scanReport.riskLevel === 'flagged' ? (
                      <ShieldAlert size={18} className="text-red-400 shrink-0" />
                    ) : app.scanReport.riskLevel === 'caution' ? (
                      <AlertTriangle size={18} className="text-[#FFD700] shrink-0" />
                    ) : (
                      <ShieldCheck size={18} className="text-[#FFD700] shrink-0" />
                    )}
                    <div>
                      <h4 className="text-sm font-semibold text-white">Security &amp; Integrity Verification</h4>
                      <p className="text-xs text-[#A0A0A0] mt-0.5">
                        {riskBadgeText} · Scanned {formatDate(app.scanReport.scannedAt)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* SHA-256 Checksum */}
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black border border-[#262626]">
                  <div className="min-w-0">
                    <div className="text-[11px] text-[#A0A0A0]">SHA-256 Checksum</div>
                    <div className="text-[11px] font-mono text-white truncate mt-0.5">{app.sha256}</div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyHash}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#151515] hover:bg-[#222222] text-[#FFD700] shrink-0 cursor-pointer"
                    aria-label="Copy SHA-256 checksum"
                  >
                    {copiedHash ? <Check size={15} /> : <Copy size={15} />}
                  </button>
                </div>

                <div className="space-y-1.5">
                  {app.scanReport.findings.map((finding, i) => (
                    <div key={finding.code + i} className="flex items-start justify-between gap-3 text-xs">
                      <span className="text-[#D0D0D0]">{finding.title}</span>
                      <span
                        className={`shrink-0 font-mono ${
                          finding.severity === 'critical'
                            ? 'text-red-400'
                            : finding.severity === 'warning'
                              ? 'text-[#FFD700]'
                              : 'text-[#A0A0A0]'
                        }`}
                      >
                        {finding.severity}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-[#A0A0A0] leading-relaxed pt-2 border-t border-[#262626]">
                  {app.scanReport.disclaimer}
                </p>
              </section>

              {/* Ratings & Reviews */}
              <section className="space-y-4">
                <h4 className="text-sm font-semibold text-white">Ratings &amp; Reviews ({app.ratingCount})</h4>

                {app.status === 'approved' && (
                  <form onSubmit={handleReviewSubmit} className="p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-xs text-[#A0A0A0]">
                        {currentUser ? `Reviewing as @${currentUser.username}` : 'Sign in to leave a rating'}
                      </span>
                      <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            aria-label={`${star} star${star > 1 ? 's' : ''}`}
                            className="p-1 cursor-pointer"
                          >
                            <Star
                              size={18}
                              className={star <= rating ? 'fill-[#FFD700] text-[#FFD700]' : 'text-[#505050]'}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={2}
                      placeholder="Share stability, performance, or checksum notes…"
                      className="w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#606060]"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[#FFD700]">{reviewMsg}</span>
                      <button
                        type="submit"
                        disabled={reviewBusy}
                        className="px-4 py-2 rounded-lg bg-[#FFD700] hover:bg-[#f0c800] text-black text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {currentUser ? (reviewBusy ? 'Saving…' : 'Post Review') : 'Sign In to Review'}
                      </button>
                    </div>
                  </form>
                )}

                {reviews.length === 0 ? (
                  <p className="text-xs text-[#A0A0A0]">No reviews yet. Be the first to review this build.</p>
                ) : (
                  <div className="divide-y divide-[#262626]">
                    {reviews.map((rev) => (
                      <div key={rev.id} className="py-3.5 flex items-start gap-3">
                        <div className="w-9 h-9 rounded-full overflow-hidden bg-[#151515] border border-[#262626] shrink-0">
                          <SafeImage src={rev.userAvatarUrl} alt={rev.username} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-sm font-medium text-white truncate">@{rev.username}</span>
                              {rev.isVerifiedDeveloper && <VerifiedBadge size={13} />}
                            </div>
                            <span className="text-[11px] text-[#A0A0A0] shrink-0">
                              {formatRelativeDate(rev.createdAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 mt-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                size={12}
                                className={s <= rev.rating ? 'fill-[#FFD700] text-[#FFD700]' : 'text-[#353535]'}
                              />
                            ))}
                          </div>
                          <p className="text-sm text-[#D0D0D0] mt-1.5 leading-relaxed">{rev.comment}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Copyright & User Reporting */}
              <section className="pt-3 border-t border-[#262626]">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowReport((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#A0A0A0] hover:text-[#FFD700] min-h-[40px] cursor-pointer"
                  >
                    <Flag size={14} />
                    <span>Report issue or copyright claim</span>
                  </button>
                  {reportDone && <span className="text-xs text-[#FFD700]">{reportDone}</span>}
                </div>

                {showReport && (
                  <form onSubmit={handleReportSubmit} className="mt-3 p-4 rounded-2xl bg-[#151515] border border-[#262626] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-xs text-[#A0A0A0]">
                        Report type
                        <select
                          value={reportKind}
                          onChange={(e) => setReportKind(e.target.value as ReportRecord['kind'])}
                          className="mt-1 w-full rounded-xl bg-black border border-[#262626] px-3 py-2.5 text-sm text-white focus:border-[#FFD700] focus:outline-none"
                        >
                          <option value="malware">Suspicious / Malware concern</option>
                          <option value="copyright">Copyright / DMCA claim</option>
                          <option value="broken">Broken APK or crash</option>
                          <option value="misleading">Misleading description</option>
                          <option value="other">Other issue</option>
                        </select>
                      </label>
                      <label className="block text-xs text-[#A0A0A0]">
                        Contact email (optional)
                        <input
                          type="email"
                          value={reportEmail}
                          onChange={(e) => setReportEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="mt-1 w-full rounded-xl bg-black border border-[#262626] px-3 py-2.5 text-sm text-white focus:border-[#FFD700] focus:outline-none placeholder:text-[#606060]"
                        />
                      </label>
                    </div>
                    <label className="block text-xs text-[#A0A0A0]">
                      Details
                      <textarea
                        required
                        minLength={8}
                        rows={3}
                        value={reportDetails}
                        onChange={(e) => setReportDetails(e.target.value)}
                        placeholder="Describe the security concern, ownership proof, or broken behavior…"
                        className="mt-1 w-full rounded-xl bg-black border border-[#262626] px-3 py-2.5 text-sm text-white focus:border-[#FFD700] focus:outline-none placeholder:text-[#606060]"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowReport(false)}
                        className="px-4 py-2 rounded-lg bg-black border border-[#262626] text-xs text-[#A0A0A0] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={reportBusy}
                        className="px-4 py-2 rounded-lg bg-[#FFD700] hover:bg-[#f0c800] text-black text-xs font-semibold cursor-pointer"
                      >
                        {reportBusy ? 'Submitting…' : 'Submit Report'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { CheckCircle2, FileCode2, ImagePlus, ShieldCheck, Upload } from 'lucide-react';
import type { AppCategory, AppRecord, PublicUser } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatBytes } from '../lib/format.ts';

interface UploadViewProps {
  currentUser: PublicUser | null;
  categories: AppCategory[];
  onRequireAuth: () => void;
  onSubmitted: () => void;
}

export const UploadView: React.FC<UploadViewProps> = ({
  currentUser,
  categories,
  onRequireAuth,
  onSubmitted,
}) => {
  const [name, setName] = useState('');
  const [packageName, setPackageName] = useState('');
  const [developerName, setDeveloperName] = useState(currentUser?.displayName || '');
  const [version, setVersion] = useState('1.0.0');
  const [minAndroid, setMinAndroid] = useState('Android 9+');
  const [categorySlug, setCategorySlug] = useState(categories[0]?.slug || 'games');
  const [description, setDescription] = useState('');
  const [changelog, setChangelog] = useState('');
  const [ownershipDeclared, setOwnershipDeclared] = useState(false);

  const [apkFile, setApkFile] = useState<File | null>(null);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [screenshotFiles, setScreenshotFiles] = useState<File[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resultApp, setResultApp] = useState<AppRecord | null>(null);

  if (!currentUser) {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#151515] border border-[#262626] flex items-center justify-center text-[#FFD700]">
          <Upload size={28} />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-white">Submit Your Application</h1>
          <p className="text-sm text-[#A0A0A0] leading-relaxed">
            Every registered user can publish free Android builds to MORRISONS MOD STORE. Submissions are scanned and held privately until MORRISON approves them.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-6 py-3.5 rounded-xl bg-[#FFD700] hover:bg-[#f0c800] text-black font-semibold text-sm cursor-pointer"
        >
          Sign In or Register to Upload
        </button>
      </div>
    );
  }

  if (resultApp) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4 space-y-5">
        <div className="p-6 rounded-3xl bg-[#151515] border border-[#FFD700]/50 space-y-4">
          <div className="flex items-center gap-3 text-[#FFD700]">
            <CheckCircle2 size={28} />
            <div>
              <p className="text-xs font-mono tracking-wider text-[#FFD700]">SUBMISSION STATUS</p>
              <h2 className="text-xl font-bold text-white">PENDING ADMIN APPROVAL</h2>
            </div>
          </div>

          <p className="text-sm text-[#D0D0D0] leading-relaxed">
            <strong className="text-white">{resultApp.name} v{resultApp.version}</strong> has been stored in private quarantine. Uploaded APK files remain completely private and cannot be downloaded by the public until MORRISON completes review.
          </p>

          <div className="p-3.5 rounded-2xl bg-black border border-[#262626] space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[#A0A0A0]">File size</span>
              <span className="text-white font-mono">{formatBytes(resultApp.apkSizeBytes)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#A0A0A0]">Static scan status</span>
              <span className="text-[#FFD700] font-semibold uppercase">{resultApp.scanReport.riskLevel}</span>
            </div>
            <div className="pt-1 border-t border-[#262626]">
              <span className="text-[#A0A0A0] block">SHA-256 Checksum</span>
              <span className="text-white font-mono break-all text-[11px]">{resultApp.sha256}</span>
            </div>
          </div>

          <p className="text-xs text-[#A0A0A0] leading-relaxed">
            {resultApp.scanReport.disclaimer}
          </p>

          <button
            type="button"
            onClick={() => {
              setResultApp(null);
              setName('');
              setPackageName('');
              setDescription('');
              setChangelog('');
              setApkFile(null);
              setIconFile(null);
              setScreenshotFiles([]);
              setOwnershipDeclared(false);
            }}
            className="w-full py-3 rounded-xl bg-[#FFD700] hover:bg-[#f0c800] text-black font-semibold text-sm cursor-pointer"
          >
            Submit Another Application
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!apkFile) {
      setError('Select an .apk file to upload.');
      return;
    }
    if (!apkFile.name.toLowerCase().endsWith('.apk')) {
      setError('Only .apk files are allowed.');
      return;
    }
    if (!ownershipDeclared) {
      setError('Please confirm the developer ownership declaration.');
      return;
    }

    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('packageName', packageName);
      fd.append('developerName', developerName || currentUser.displayName);
      fd.append('version', version);
      fd.append('minAndroid', minAndroid);
      fd.append('categorySlug', categorySlug);
      fd.append('description', description);
      fd.append('changelog', changelog);
      fd.append('ownershipDeclared', String(ownershipDeclared));
      fd.append('apk', apkFile);
      if (iconFile) fd.append('icon', iconFile);
      for (const shot of screenshotFiles.slice(0, 4)) {
        fd.append('screenshots', shot);
      }

      const res = await api.submitApp(fd);
      setResultApp(res.app);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-6 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Upload Application</h1>
        <p className="text-sm text-[#A0A0A0] mt-1">
          Files are hashed (SHA-256), scanned for high-risk patterns, and stored privately until approved by MORRISON.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-5 sm:p-6 rounded-3xl bg-[#151515] border border-[#262626]">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-xs text-[#A0A0A0]">
            Application name *
            <input
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Hyper Tuner Pro"
              className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#606060]"
            />
          </label>
          <label className="block text-xs text-[#A0A0A0]">
            Developer name *
            <input
              required
              maxLength={80}
              value={developerName}
              onChange={(e) => setDeveloperName(e.target.value)}
              placeholder={currentUser.displayName}
              className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#606060]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block text-xs text-[#A0A0A0]">
            Version number *
            <input
              required
              maxLength={24}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0.0"
              className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#606060]"
            />
          </label>
          <label className="block text-xs text-[#A0A0A0]">
            Category *
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-[#A0A0A0]">
            Minimum Android
            <input
              maxLength={30}
              value={minAndroid}
              onChange={(e) => setMinAndroid(e.target.value)}
              placeholder="Android 9+"
              className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#606060]"
            />
          </label>
        </div>

        <label className="block text-xs text-[#A0A0A0]">
          Package ID (optional)
          <input
            maxLength={80}
            value={packageName}
            onChange={(e) => setPackageName(e.target.value)}
            placeholder="com.developer.appname"
            className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-[#606060]"
          />
        </label>

        <label className="block text-xs text-[#A0A0A0]">
          Application description *
          <textarea
            required
            minLength={10}
            maxLength={2500}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain features, modifications, compatibility, and what makes this build useful…"
            className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#606060]"
          />
        </label>

        <label className="block text-xs text-[#A0A0A0]">
          Release notes / Changelog (optional)
          <input
            maxLength={600}
            value={changelog}
            onChange={(e) => setChangelog(e.target.value)}
            placeholder="Bug fixes, performance updates, new features…"
            className="mt-1.5 w-full rounded-xl bg-black border border-[#262626] focus:border-[#FFD700] focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder:text-[#606060]"
          />
        </label>

        {/* File Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block p-4 rounded-2xl bg-black border border-dashed border-[#3a3a3a] hover:border-[#FFD700] transition-colors cursor-pointer">
            <div className="flex items-center gap-2.5 text-sm font-medium text-white">
              <FileCode2 size={18} className="text-[#FFD700]" />
              <span>APK File *</span>
            </div>
            <p className="text-xs text-[#A0A0A0] mt-1 truncate">
              {apkFile ? `${apkFile.name} (${formatBytes(apkFile.size)})` : 'Select .apk package (max 50 MB)'}
            </p>
            <input
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              className="sr-only"
              onChange={(e) => setApkFile(e.target.files?.[0] || null)}
            />
          </label>

          <label className="block p-4 rounded-2xl bg-black border border-dashed border-[#3a3a3a] hover:border-[#FFD700] transition-colors cursor-pointer">
            <div className="flex items-center gap-2.5 text-sm font-medium text-white">
              <ImagePlus size={18} className="text-[#FFD700]" />
              <span>App Icon (PNG/JPG/WebP)</span>
            </div>
            <p className="text-xs text-[#A0A0A0] mt-1 truncate">
              {iconFile ? `${iconFile.name} (${formatBytes(iconFile.size)})` : 'Square icon recommended (max 5 MB)'}
            </p>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => setIconFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        <label className="block p-4 rounded-2xl bg-black border border-dashed border-[#3a3a3a] hover:border-[#FFD700] transition-colors cursor-pointer">
          <div className="flex items-center gap-2.5 text-sm font-medium text-white">
            <ImagePlus size={18} className="text-[#A0A0A0]" />
            <span>Screenshots (up to 4)</span>
          </div>
          <p className="text-xs text-[#A0A0A0] mt-1 truncate">
            {screenshotFiles.length > 0
              ? `${screenshotFiles.length} screenshot${screenshotFiles.length > 1 ? 's' : ''} selected`
              : 'Optional gameplay or app interface previews (PNG/JPG/WebP)'}
          </p>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => setScreenshotFiles(Array.from(e.target.files || []).slice(0, 4))}
          />
        </label>

        {/* Ownership Declaration */}
        <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-black border border-[#262626] cursor-pointer">
          <input
            type="checkbox"
            checked={ownershipDeclared}
            onChange={(e) => setOwnershipDeclared(e.target.checked)}
            className="mt-1 accent-[#FFD700] w-4 h-4 shrink-0"
          />
          <span className="text-xs text-[#D0D0D0] leading-relaxed">
            <strong className="text-white">Developer ownership declaration:</strong> I confirm I own or hold legal rights to distribute this APK, it contains no malicious payloads, and it will be offered completely free on MORRISONS MOD STORE.
          </span>
        </label>

        <div className="flex items-center gap-2 text-xs text-[#A0A0A0]">
          <ShieldCheck size={15} className="text-[#FFD700] shrink-0" />
          <span>Uploads remain private until reviewed. Manual approval does not guarantee absolute safety.</span>
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[50px] rounded-xl bg-[#FFD700] hover:bg-[#f0c800] disabled:opacity-60 text-black font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Upload size={18} />
          <span>{busy ? 'Scanning & Uploading…' : 'Submit for Admin Approval'}</span>
        </button>
      </form>
    </div>
  );
};

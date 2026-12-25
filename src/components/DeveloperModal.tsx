import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { DeveloperProfileResponse } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import { formatCount, formatDate } from '../lib/format.ts';
import { AppCard } from './AppCard.tsx';
import { SafeImage, VerifiedBadge } from './BrandMark.tsx';

interface DeveloperModalProps {
  username: string;
  onClose: () => void;
  onSelectApp: (appId: string) => void;
}

export const DeveloperModal: React.FC<DeveloperModalProps> = ({ username, onClose, onSelectApp }) => {
  const [data, setData] = useState<DeveloperProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDeveloper(username)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load developer.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Developer profile"
    >
      <div className="w-full md:max-w-2xl max-h-[88vh] bg-[#0a0a0a] border-t md:border border-[#262626] rounded-t-3xl md:rounded-3xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626]">
          <h2 className="text-base font-semibold text-white">Developer Profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close developer profile"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#151515] text-white hover:bg-[#222222] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {loading ? (
            <p className="py-12 text-center text-sm text-[#A0A0A0]">Loading profile…</p>
          ) : error || !data ? (
            <p className="py-12 text-center text-sm text-red-400">{error || 'Not found.'}</p>
          ) : (
            <>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#151515] border border-[#262626] shrink-0">
                  <SafeImage
                    src={data.developer.avatarUrl}
                    alt={data.developer.displayName}
                    className="w-full h-full object-cover"
                    cropSquircle
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold text-white truncate">{data.developer.displayName}</h3>
                    {data.developer.isVerifiedDeveloper && <VerifiedBadge size={17} />}
                  </div>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">
                    @{data.developer.username} · Joined {formatDate(data.developer.createdAt)}
                  </p>
                  {data.developer.bio && (
                    <p className="text-sm text-[#D0D0D0] mt-2 leading-relaxed">{data.developer.bio}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#262626] text-center tabular-nums">
                <div>
                  <div className="text-lg font-semibold text-white">{data.apps.length}</div>
                  <div className="text-[11px] text-[#A0A0A0]">Approved apps</div>
                </div>
                <div>
                  <div className="text-lg font-semibold text-white">{formatCount(data.totalDownloads)}</div>
                  <div className="text-[11px] text-[#A0A0A0]">Total downloads</div>
                </div>
                <div>
                  <div className="text-lg font-semibold text-white">
                    {data.averageRating > 0 ? data.averageRating.toFixed(1) : '—'}
                  </div>
                  <div className="text-[11px] text-[#A0A0A0]">Avg rating</div>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-white">Published Applications</h4>
                {data.apps.length === 0 ? (
                  <p className="text-xs text-[#A0A0A0]">No approved applications yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.apps.map((app) => (
                      <AppCard
                        key={app.id}
                        app={app}
                        variant="row"
                        onSelect={(id) => {
                          onClose();
                          onSelectApp(id);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

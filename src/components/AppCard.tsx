import React from 'react';
import { Download, Star } from 'lucide-react';
import type { AppRecord } from '../../shared/types.ts';
import { formatBytes, formatCount } from '../lib/format.ts';
import { SafeImage, VerifiedBadge } from './BrandMark.tsx';

interface AppCardProps {
  app: AppRecord;
  onSelect: (appId: string) => void;
  variant?: 'grid' | 'row';
}

export const AppCard: React.FC<AppCardProps> = ({ app, onSelect, variant = 'grid' }) => {
  if (variant === 'row') {
    return (
      <button
        type="button"
        onClick={() => onSelect(app.id)}
        className="w-full min-h-[76px] flex items-center gap-3.5 px-3.5 py-3 bg-[#151515] hover:bg-[#1c1c1c] active:bg-[#222222] border border-[#262626] rounded-2xl text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
      >
        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-black border border-[#262626] shrink-0">
          <SafeImage
            src={app.iconUrl}
            alt={app.name}
            className="w-full h-full object-cover"
            cropSquircle={app.iconUrl.includes('nightfall') || app.iconUrl.includes('vault_launcher')}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[15px] font-semibold text-white truncate">{app.name}</h3>
            {app.uploaderVerified && <VerifiedBadge size={14} />}
          </div>
          <p className="text-[13px] text-[#A0A0A0] truncate mt-0.5">{app.developerName}</p>
          <div className="flex items-center gap-1.5 text-[12px] text-[#A0A0A0] mt-1 tabular-nums truncate">
            <span>{app.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">v{app.version}</span>
            <span aria-hidden="true">·</span>
            <span>{formatBytes(app.apkSizeBytes)}</span>
          </div>
        </div>

        <div className="flex flex-col items-end shrink-0 gap-1 pl-2">
          <div className="flex items-center gap-1 text-[13px] font-medium text-white tabular-nums">
            <Star size={12} className="fill-[#FFD700] text-[#FFD700]" />
            <span>{app.ratingAverage > 0 ? app.ratingAverage.toFixed(1) : 'New'}</span>
          </div>
          <div className="flex items-center gap-1 text-[12px] text-[#A0A0A0] tabular-nums">
            <Download size={12} />
            <span>{formatCount(app.downloadsCount)}</span>
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(app.id)}
      className="group flex flex-col w-full h-full p-4 bg-[#151515] hover:bg-[#1c1c1c] border border-[#262626] rounded-2xl text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700]"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-14 h-14 rounded-2xl overflow-hidden bg-black border border-[#262626] shrink-0">
          <SafeImage
            src={app.iconUrl}
            alt={app.name}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-110"
            cropSquircle={app.iconUrl.includes('nightfall') || app.iconUrl.includes('vault_launcher')}
          />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[15px] font-semibold text-white truncate">{app.name}</h3>
            {app.uploaderVerified && <VerifiedBadge size={14} />}
          </div>
          <p className="text-[13px] text-[#A0A0A0] truncate mt-0.5">{app.developerName}</p>
          <p className="text-[12px] text-[#A0A0A0] mt-1 truncate">{app.categoryName}</p>
        </div>
      </div>

      <p className="text-[13px] text-[#A0A0A0] line-clamp-2 mt-3 flex-1 leading-relaxed">
        {app.description}
      </p>

      <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#262626] text-[12px] text-[#A0A0A0] tabular-nums">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 text-white font-medium">
            <Star size={12} className="fill-[#FFD700] text-[#FFD700]" />
            {app.ratingAverage > 0 ? app.ratingAverage.toFixed(1) : 'New'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatCount(app.downloadsCount)}</span>
        </div>
        <span className="font-mono text-[11px] shrink-0">v{app.version} · {formatBytes(app.apkSizeBytes)}</span>
      </div>
    </button>
  );
};

import React from 'react';
import { Bell, CheckCheck, RefreshCw, ShieldCheck, X, XCircle } from 'lucide-react';
import type { NotificationRecord } from '../../shared/types.ts';
import { formatRelativeDate } from '../lib/format.ts';

interface NotificationsSheetProps {
  notifications: NotificationRecord[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onSelectApp?: (appId: string) => void;
}

export const NotificationsSheet: React.FC<NotificationsSheetProps> = ({
  notifications,
  onClose,
  onMarkAllRead,
  onSelectApp,
}) => {
  const iconFor = (type: NotificationRecord['type']) => {
    switch (type) {
      case 'approval':
        return <ShieldCheck size={16} className="text-[#FFD700] shrink-0" />;
      case 'rejection':
        return <XCircle size={16} className="text-red-400 shrink-0" />;
      case 'update':
        return <RefreshCw size={16} className="text-[#FFD700] shrink-0" />;
      default:
        return <Bell size={16} className="text-[#A0A0A0] shrink-0" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
    >
      <div className="w-full md:max-w-lg max-h-[82vh] bg-[#0a0a0a] border-t md:border border-[#262626] rounded-t-3xl md:rounded-3xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#262626]">
          <h2 className="text-base font-semibold text-white">Notifications</h2>
          <div className="flex items-center gap-2">
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#151515] hover:bg-[#222222] text-xs text-[#FFD700] cursor-pointer"
              >
                <CheckCheck size={14} />
                <span>Mark read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#151515] text-white hover:bg-[#222222] cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#262626]">
          {notifications.length === 0 ? (
            <div className="py-16 px-6 text-center text-sm text-[#A0A0A0]">
              No notifications yet. Approvals, rejections, and app updates will appear here.
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (n.appId && onSelectApp) {
                    onClose();
                    onSelectApp(n.appId);
                  }
                }}
                className={`w-full text-left px-5 py-4 flex items-start gap-3 transition-colors ${
                  n.appId ? 'hover:bg-[#151515] cursor-pointer' : 'cursor-default'
                } ${!n.read ? 'bg-[#12120a]' : ''}`}
              >
                <div className="mt-0.5">{iconFor(n.type)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white truncate">{n.title}</p>
                    <span className="text-[11px] text-[#A0A0A0] shrink-0">
                      {formatRelativeDate(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[#A0A0A0] mt-1 leading-relaxed">{n.message}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { NotificationItem } from '../../types/api';
import { DashboardTab } from './types';
import { DAX_EASE, DAX_SPRING_SNAPPY, DaxSpinner } from '../motion/MotionPrimitives';

interface NotificationsPopoverProps {
  onNavigateTab: (tab: DashboardTab) => void;
}

export function NotificationsPopover({ onNavigateTab }: NotificationsPopoverProps) {
  const { authFetch } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setItems(data.notifications || []);
      }
    } catch {
      // Ignore network hiccup
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const unreadCount = items.filter((n) => !n.isRead).length;

  const handleMarkRead = async (notif: NotificationItem) => {
    if (!notif.isRead) {
      await authFetch(`/api/notifications/${notif.id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
    }
    if (notif.actionTab) {
      onNavigateTab(notif.actionTab as DashboardTab);
      setOpen(false);
    }
  };

  const handleReadAll = async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications();
        }}
        aria-label={`Notificações${unreadCount > 0 ? ` (${unreadCount} não lidas)` : ''}`}
        aria-expanded={open}
        className="dax-btn relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-800 bg-[#161921] text-zinc-300 hover:border-zinc-600 hover:bg-[#1B1F28] hover:text-white cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key={`badge-${unreadCount}`}
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.65, opacity: 0 }}
              transition={DAX_SPRING_SNAPPY}
              className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#2563EB] px-1 font-mono text-[10px] font-bold text-white tabular-nums"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Central de notificações"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: DAX_EASE }}
            className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-zinc-800 bg-[#161921] shadow-2xl z-50 overflow-hidden origin-top-right"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <span className="text-xs font-semibold text-white">Notificações</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleReadAll}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#06B6D4] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Marcar tudo como lido
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto dax-scroll divide-y divide-zinc-800/70">
              {loading && items.length === 0 ? (
                <div className="p-6 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <DaxSpinner className="h-3.5 w-3.5 text-[#06B6D4]" />
                  <span>Carregando...</span>
                </div>
              ) : items.length === 0 ? (
                <p className="p-6 text-xs text-zinc-400 text-center">
                  Nenhuma notificação recente na sua conta.
                </p>
              ) : (
                items.map((notif, idx) => (
                  <motion.button
                    key={notif.id}
                    type="button"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(idx * 0.035, 0.22),
                      ease: DAX_EASE,
                    }}
                    onClick={() => handleMarkRead(notif)}
                    className={`w-full text-left px-4 py-3 transition-colors hover:bg-[#1B1F28]/60 cursor-pointer ${
                      notif.isRead ? 'opacity-70' : 'bg-gradient-to-br from-[#0E1E3A]/85 to-[#13161E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-white truncate">{notif.title}</p>
                      {!notif.isRead && (
                        <span className="h-2 w-2 rounded-full bg-[#06B6D4] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-zinc-300 mt-1 leading-relaxed">{notif.message}</p>
                    <p className="text-[10px] font-mono text-zinc-500 mt-1">
                      {new Date(notif.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </motion.button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

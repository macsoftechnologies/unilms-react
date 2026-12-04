import { useCallback, useEffect, useState } from 'react';
import apiClient from '../services/api';

const POLL_MS = 60 * 1000;
const NOTIF_EVENT = 'unilms_notifications_updated';

function normalizePath(p) {
  return String(p || '').split('?')[0].replace(/\/+$/, '');
}

/**
 * Tracks unread notifications per sidebar route and automatically marks
 * notifications for the currently open page as read so badges clear on visit.
 */
export function useSidebarBadges(currentPath, scope = 'college') {
  const base = scope === 'platform' ? '/platform-notifications' : '/notifications';
  const [items, setItems] = useState([]);

  const load = useCallback(async () => {
    const token = localStorage.getItem('unilms_token') || localStorage.getItem('auth_token');
    if (!token) return;
    try {
      const res = await apiClient.get(base);
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setItems(list);
    } catch {
      // Ignore transient polling failures
    }
  }, [base]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_MS);
    const onRefresh = () => load();
    window.addEventListener('focus', onRefresh);
    window.addEventListener(NOTIF_EVENT, onRefresh);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('focus', onRefresh);
      window.removeEventListener(NOTIF_EVENT, onRefresh);
    };
  }, [load]);

  // Clear unread notifications whose link matches the current page
  useEffect(() => {
    const normCurrent = normalizePath(currentPath);
    if (!normCurrent) return;
    const toMark = items.filter((n) => {
      if (n.isRead || !n.link) return false;
      const normLink = normalizePath(n.link);
      return normLink && (normCurrent === normLink || normCurrent.startsWith(`${normLink}/`));
    });
    if (toMark.length === 0) return;

    setItems((prev) =>
      prev.map((n) => (toMark.some((m) => m.id === n.id) ? { ...n, isRead: true } : n)),
    );
    Promise.all(toMark.map((n) => apiClient.patch(`${base}/${n.id}/read`).catch(() => {}))).then(() => {
      window.dispatchEvent(new Event(NOTIF_EVENT));
    });
  }, [currentPath, items, base]);

  const getBadgeCount = useCallback(
    (routePath) => {
      const target = normalizePath(routePath);
      if (!target) return 0;
      return items.filter((n) => {
        if (n.isRead || !n.link) return false;
        const link = normalizePath(n.link);
        return link === target || link.startsWith(`${target}/`);
      }).length;
    },
    [items],
  );

  return { getBadgeCount, unreadTotal: items.filter((n) => !n.isRead).length };
}

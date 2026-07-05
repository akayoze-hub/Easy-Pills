// hooks/useTimeFormat.js
// Returns a fmtTime(t) function that respects the user's 12h/24h preference.
import { useAuth } from '../services/AuthContext';

export function useFmtTime() {
  const { user } = useAuth();
  const use24 = user?.timeFormat === '24h';
  return (t) => {
    const [h, m] = t.split(':').map(Number);
    if (use24) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  };
}

// hooks/useColors.js
import { useAuth } from '../services/AuthContext';
import { lightColors, darkColors } from '../constants/theme';

export function useColors() {
  const { user } = useAuth();
  return user?.darkMode ? darkColors : lightColors;
}

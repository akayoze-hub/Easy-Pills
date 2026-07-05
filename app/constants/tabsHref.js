/**
 * Home tab group for the signed-in user (separate route groups = no ghost tab slots).
 */
export function getTabsHref(user) {
  if (user?.role === 'doctor') return '/(doctor-tabs)';
  return '/(patient-tabs)';
}

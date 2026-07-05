// Custom pager-based tab layout. See components/PagedTabs.jsx for details.
// Replaces the previous <Tabs/> from expo-router so we can swipe between
// screens and get a real full-width slide transition.
import { Redirect } from 'expo-router';
import { useAuth } from '../../services/AuthContext';
import PagedTabs from '../../components/PagedTabs';
import HomeScreen from './index';
import InventoryScreen from './inventory';
import ScheduleScreen from './schedule';
import AccessScreen from './access';
import ProfileScreen from './profile';

const TABS = [
  { name: 'home',      label: 'Home',      icon: 'home',      component: HomeScreen },
  { name: 'inventory', label: 'Inventory', icon: 'inventory', component: InventoryScreen },
  { name: 'schedule',  label: 'Schedule',  icon: 'schedule',  component: ScheduleScreen },
  { name: 'access',    label: 'Access',    icon: 'access',    component: AccessScreen },
  { name: 'profile',   label: 'Profile',   icon: 'profile',   component: ProfileScreen },
];

export default function PatientTabsLayout() {
  const { user, loading } = useAuth();

  // Role guard: if a doctor lands here (e.g. via persisted navigation state
  // after force-close), bounce them to the correct group.
  if (loading) return null;
  if (!user) return <Redirect href="/(auth)/login" />;
  if (user.role === 'doctor') return <Redirect href="/(doctor-tabs)" />;

  return <PagedTabs tabs={TABS} />;
}

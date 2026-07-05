// Custom pager-based tab layout. See components/PagedTabs.jsx for details.
import { Redirect } from 'expo-router';
import { useAuth } from '../../services/AuthContext';
import PagedTabs from '../../components/PagedTabs';
import HomeScreen from './index';
import PatientsScreen from './patients';
import ScheduleScreen from './schedule';
import ProfileScreen from './profile';

const TABS = [
  { name: 'home',     label: 'Home',     icon: 'home',     component: HomeScreen },
  { name: 'patients', label: 'Patients', icon: 'patients', component: PatientsScreen },
  { name: 'schedule', label: 'Schedule', icon: 'schedule', component: ScheduleScreen },
  { name: 'profile',  label: 'Profile',  icon: 'profile',  component: ProfileScreen },
];

export default function DoctorTabsLayout() {
  const { user, loading } = useAuth();

  // Role guard: if a non-doctor lands here, bounce them to the correct group.
  if (loading) return null;
  if (!user) return <Redirect href="/(auth)/login" />;
  if (user.role !== 'doctor') return <Redirect href="/(patient-tabs)" />;

  return <PagedTabs tabs={TABS} />;
}

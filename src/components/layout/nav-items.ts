import {
  AlertCircle,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  Settings,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    shortLabel: 'Home',
    icon: LayoutDashboard,
  },
  {
    to: '/incidents',
    label: 'Incidents',
    shortLabel: 'Incidents',
    icon: AlertCircle,
  },
  {
    to: '/overtime',
    label: 'Overtime',
    shortLabel: 'Overtime',
    icon: Clock,
  },
  {
    to: '/makeup',
    label: 'Make-Up Duties',
    shortLabel: 'Make-Up',
    icon: CheckCircle2,
  },
  {
    to: '/forecast',
    label: 'Forecast',
    shortLabel: 'Forecast',
    icon: TrendingUp,
  },
];

export const SETTINGS_NAV_ITEM: NavItem = {
  to: '/settings',
  label: 'Settings',
  shortLabel: 'Settings',
  icon: Settings,
};

export const SECONDARY_NAV_ITEMS: NavItem[] = [SETTINGS_NAV_ITEM];

export const ALL_NAV_ITEMS: NavItem[] = [...PRIMARY_NAV_ITEMS, ...SECONDARY_NAV_ITEMS];

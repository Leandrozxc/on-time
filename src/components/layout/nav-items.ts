import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Home,
  PlusCircle,
  Settings,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  matchPaths?: readonly string[];
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Home',
    shortLabel: 'Home',
    icon: Home,
  },
  {
    to: '/calendar',
    label: 'Calendar',
    shortLabel: 'Calendar',
    icon: CalendarDays,
  },
  {
    to: '/makeup',
    label: 'Log Hours',
    shortLabel: 'Log',
    icon: PlusCircle,
    matchPaths: ['/makeup', '/overtime', '/incidents'],
  },
  {
    to: '/forecast',
    label: 'Estimate',
    shortLabel: 'Estimate',
    icon: TrendingUp,
  },
];

export const LOG_SUB_ITEMS: NavItem[] = [
  {
    to: '/makeup',
    label: 'Make-Up Duty',
    shortLabel: 'Make-Up',
    icon: CheckCircle2,
  },
  {
    to: '/overtime',
    label: 'Extra Duty',
    shortLabel: 'Extra Duty',
    icon: Clock,
  },
  {
    to: '/incidents',
    label: 'Lates & Absences',
    shortLabel: 'Lates',
    icon: AlertCircle,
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

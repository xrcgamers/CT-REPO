'use client';

import {
  Activity,
  BadgeDollarSign,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardList,
  FileClock,
  HandCoins,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  Stethoscope,
  UserCog,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import {
  usePathname,
  useRouter,
} from 'next/navigation';
import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  clearStaffSession,
  getStaffSession,
  staffDisplayName,
} from '@/lib/auth';
import type {
  StaffPermission,
  StaffSession,
} from '@/types/staff';

type Item = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission?: StaffPermission;
  adminOnly?: boolean;
};

const items: Item[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
  },
  {
    href: '/calendar',
    label: 'Care Calendar',
    icon: CalendarDays,
  },
  {
    href: '/bookings',
    label: 'Bookings',
    icon: ClipboardList,
  },
  {
    href: '/live-operations',
    label: 'Live Operations',
    icon: Activity,
  },
  {
    href: '/caretakers',
    label: 'Caretakers',
    icon: Stethoscope,
  },
  {
    href: '/clients',
    label: 'Clients',
    icon: Users,
  },
  {
    href: '/contracts',
    label: 'Contracts',
    icon: BriefcaseBusiness,
    permission: 'CONTRACT_MANAGE',
  },
  {
    href: '/finance',
    label: 'Finance',
    icon: HandCoins,
    permission:
      'PAYMENT_DISPUTE_MANAGE',
  },
  {
    href: '/staff',
    label: 'Staff',
    icon: UserCog,
    permission: 'STAFF_MANAGE',
    adminOnly: true,
  },
  {
    href: '/pricing/workspace',
    label: 'Pricing Policy',
    icon: BadgeDollarSign,
    permission: 'PRICING_MANAGE',
    adminOnly: true,
  },
  {
    href: '/pricing/services',
    label: 'Service Definitions',
    icon: BookOpenCheck,
    permission: 'PRICING_MANAGE',
    adminOnly: true,
  },
  {
    href: '/safety',
    label: 'Safety & Support',
    icon: ShieldAlert,
  },
  {
    href: '/audit-logs',
    label: 'Audit Logs',
    icon: FileClock,
    permission: 'AUDIT_VIEW',
  },
];

export function StaffShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [session, setSession] =
    useState<StaffSession | null>(null);

  useEffect(() => {
    const current = getStaffSession();

    if (!current) {
      router.replace('/login');
      return;
    }

    setSession(current);
  }, [router]);

  const visibleItems = useMemo(() => {
    if (!session) {
      return [];
    }

    const permissions =
      session.user.permissions ?? [];

    const isAdministrator =
      session.user.role === 'ADMIN' ||
      session.user.role ===
        'SUPER_ADMIN';

    return items.filter((item) => {
      if (
        item.adminOnly &&
        !isAdministrator
      ) {
        return false;
      }

      if (
        item.permission &&
        !permissions.includes(
          item.permission,
        )
      ) {
        return false;
      }

      return true;
    });
  }, [session]);

  if (!session) {
    return (
      <main className="center-screen">
        <div className="muted">
          Checking session...
        </div>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <HeartHandshake size={27} />

          <div>
            <strong>Caretake</strong>
            <span>Staff Operations</span>
          </div>
        </div>

        <nav className="nav">
          {visibleItems.map((item) => {
            const Icon = item.icon;

            const active =
              pathname === item.href ||
              pathname.startsWith(
                `${item.href}/`,
              );

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${
                  active ? 'active' : ''
                }`}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="staff-card">
          <div>
            <strong>
              {staffDisplayName(
                session,
              )}
            </strong>

            <span>
              {session.user.role}
            </span>
          </div>

          <button
            className="icon-button"
            title="Sign out"
            onClick={() => {
              clearStaffSession();
              router.replace('/login');
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div>
            <h1>{title}</h1>

            {subtitle && (
              <p>{subtitle}</p>
            )}
          </div>
        </header>

        {children}
      </main>
    </div>
  );
}
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '/caretakers', label: 'Registered Caretakers' },
  { href: '/caretakers/candidates', label: 'Passed Candidates' },
  { href: '/caretakers/imports', label: 'Imports' },
];

export function CaretakerIntakeNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Caretaker management"
      style={{
        display: 'flex',
        gap: 8,
        flexWrap: 'wrap',
        marginBottom: 20,
      }}
    >
      {items.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== '/caretakers' &&
            pathname.startsWith(`${item.href}/`));

        return (
          <Link
            key={item.href}
            href={item.href}
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              textDecoration: 'none',
              border: '1px solid #d1d5db',
              fontWeight: active ? 700 : 500,
              background: active ? '#111827' : '#ffffff',
              color: active ? '#ffffff' : '#111827',
            }}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

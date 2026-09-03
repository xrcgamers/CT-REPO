import Link from 'next/link';
import {
  ClipboardList,
  UserPlus,
} from 'lucide-react';

import { StaffShell } from '@/components/staff-shell';
import { UserDirectory } from '@/components/user-directory';

export default function CaretakersPage() {
  return (
    <StaffShell
      title="Caretakers"
      subtitle="Manage registered caretakers and caretaker recruitment."
    >
      {/* Caretaker management actions */}
      <section
        className="card"
        style={{ marginBottom: 20 }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 20,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ margin: '0 0 6px 0' }}>
              Caretaker Recruitment
            </h2>

            <p
              className="muted"
              style={{ margin: 0 }}
            >
              Add real applicants, conduct interviews,
              review candidates and register approved
              caretakers.
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Link
              href="/caretakers/candidates"
              className="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                textDecoration: 'none',
              }}
            >
              <ClipboardList size={17} />
              Candidate Registry
            </Link>

            <Link
              href="/caretakers/candidates"
              className="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                textDecoration: 'none',
              }}
            >
              <UserPlus size={17} />
              Add Candidate
            </Link>
          </div>
        </div>
      </section>

      {/* Registered caretakers */}
      <section>
        <div style={{ marginBottom: 14 }}>
          <h2 style={{ margin: '0 0 5px 0' }}>
            Registered Caretakers
          </h2>

          <p
            className="muted"
            style={{ margin: 0 }}
          >
            Search registered caretakers by name,
            CT code, phone or email.
          </p>
        </div>

        <UserDirectory role="CARETAKER" />
      </section>
    </StaffShell>
  );
}
import {
  StaffShell,
} from '@/components/staff-shell';
import {
  UserDirectory,
} from '@/components/user-directory';

export default function ClientsPage() {
  return (
    <StaffShell
      title="Clients"
      subtitle="Search client accounts and review operational history."
    >
      <UserDirectory role="CLIENT" />
    </StaffShell>
  );
}

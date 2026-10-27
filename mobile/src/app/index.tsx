import { Redirect } from 'expo-router';

import { useAuth } from '@/context/auth-context';

export default function RootIndex() {
  const { ready, session } = useAuth();

  if (!ready) {
    return null;
  }

  if (!session) {
    return <Redirect href="/welcome" />;
  }

  if (session.user.role === 'CLIENT') {
    return (
      <Redirect href="/(client)/home" />
    );
  }

  if (session.user.role === 'CARETAKER') {
    return (
      <Redirect href="/(caretaker)/caretake" />
    );
  }

  return <Redirect href="/welcome" />;
}

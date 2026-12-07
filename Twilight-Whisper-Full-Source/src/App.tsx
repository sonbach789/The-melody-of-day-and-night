/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AdminPage } from './components/AdminPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicArchive } from './components/PublicArchive';
import { TwilightBackdrop } from './components/TwilightBackdrop';
import { useBackgroundSettings } from './hooks/useBackgroundSettings';
import { useTheme } from './hooks/useTheme';

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const backgroundSettings = useBackgroundSettings();
  const [route, setRoute] = useState<'home' | 'admin'>(() =>
    typeof window !== 'undefined' && isAdminPath(window.location.pathname) ? 'admin' : 'home',
  );

  // Admin bearer token held exclusively in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(isAdminPath(window.location.pathname) ? 'admin' : 'home');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((target: 'home' | 'admin') => {
    const nextPath = target === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleAuthChange = useCallback((token: string | null, username: string | null) => {
    setAdminToken(token);
    setAdminUsername(username);
  }, []);

  return (
    <ErrorBoundary>
      <TwilightBackdrop
        theme={theme}
        config={theme === 'dark' ? backgroundSettings.dark : backgroundSettings.light}
      />
      {route === 'admin' ? (
        <AdminPage
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigateHome={() => navigate('home')}
          token={adminToken}
          username={adminUsername}
          onAuthChange={handleAuthChange}
        />
      ) : (
        <PublicArchive
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigateAdmin={() => navigate('admin')}
        />
      )}
    </ErrorBoundary>
  );
}

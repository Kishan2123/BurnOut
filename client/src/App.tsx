import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.js';
import { FilterProvider } from './context/FilterContext.js';
import { AppLayout } from './components/layout/AppLayout.js';
import { LoginPage } from './pages/LoginPage.js';
import { DashboardPage } from './pages/DashboardPage.js';
import { TeamOverviewPage } from './pages/TeamOverviewPage.js';
import { WorkloadPage } from './pages/WorkloadPage.js';
import { CommunicationPage } from './pages/CommunicationPage.js';
import { RiskAnalysisPage } from './pages/RiskAnalysisPage.js';
import { AlertsPage } from './pages/AlertsPage.js';
import { ReportsPage } from './pages/ReportsPage.js';
import { PrivacyPage } from './pages/PrivacyPage.js';
import { SettingsPage } from './pages/SettingsPage.js';
import { ErrorBoundary } from './components/common/ErrorBoundary.js';

const AppContent: React.FC = () => {
  const { user, role } = useAuth();
  const [currentPath, setCurrentPath] = useState<string>(() => {
    const hash = window.location.hash.replace('#', '');
    return hash || '/dashboard';
  });

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash) {
        setCurrentPath(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (path: string) => {
    setCurrentPath(path);
    window.location.hash = path;
  };

  // Restrict Team Leader to allowed pages only
  useEffect(() => {
    const basePath = currentPath.split('?')[0];
    const allowedForTeamLeader = ['/dashboard', '/team', '/workload', '/communication', '/risk-analysis', '/settings'];
    const isTeamLeader = (role || '').toLowerCase().includes('lead');
    if (isTeamLeader && !allowedForTeamLeader.includes(basePath)) {
      navigate('/dashboard');
    }
  }, [role, currentPath]);

  // If unauthenticated or explicitly on /login
  if (!user || currentPath === '/login') {
    return <LoginPage onLoginSuccess={() => navigate('/dashboard')} />;
  }

  const basePath = currentPath.split('?')[0];
  const hashQuery = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
  const pathQuery = currentPath.includes('?') ? currentPath.split('?')[1] : '';
  const searchString = pathQuery || hashQuery || window.location.search.replace('?', '');
  const queryParams = new URLSearchParams(searchString);
  const reportIdParam = queryParams.get('reportId') || undefined;

  const renderPage = () => {
    switch (basePath) {
      case '/dashboard':
        return <DashboardPage onNavigate={navigate} />;
      case '/team':
        return <TeamOverviewPage onNavigate={navigate} />;
      case '/workload':
        return <WorkloadPage />;
      case '/communication':
        return <CommunicationPage />;
      case '/risk-analysis':
        return <RiskAnalysisPage reportId={reportIdParam} onNavigate={navigate} />;
      case '/alerts':
        return <AlertsPage onNavigate={navigate} />;
      case '/reports':
        return <ReportsPage />;
      case '/privacy':
        return <PrivacyPage />;
      case '/settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={navigate} />;
    }
  };

  return (
    <AppLayout currentPath={basePath} onNavigate={navigate}>
      <ErrorBoundary key={currentPath}>
        {renderPage()}
      </ErrorBoundary>
    </AppLayout>
  );

};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <FilterProvider>
        <AppContent />
      </FilterProvider>
    </AuthProvider>
  );
};

export default App;

import React, { useState } from 'react';
import { Sidebar } from './Sidebar.js';
import { TopNav } from './TopNav.js';
import { PrivacyNoticeBanner } from '../common/PrivacyNoticeBanner.js';

interface AppLayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ currentPath, onNavigate, children }) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="flex h-screen w-full bg-slate-50 overflow-hidden print:h-auto print:overflow-visible print:bg-white">
      {/* Sidebar */}
      <div className="print:hidden h-full flex shrink-0">
        <Sidebar
          currentPath={currentPath}
          onNavigate={onNavigate}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed(!collapsed)}
        />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden print:h-auto print:overflow-visible">
        <div className="print:hidden shrink-0">
          <TopNav onOpenAlerts={() => onNavigate('/alerts')} />
        </div>

        <main className="flex-1 min-h-0 overflow-y-auto p-6 md:p-8 print:p-0 print:overflow-visible">
          <div className="max-w-7xl mx-auto space-y-6 print:max-w-none print:m-0 print:p-0">
            <div className="print:hidden">
              <PrivacyNoticeBanner />
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { TopBar } from '@/components/TopBar';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { Dashboard } from '@/pages/Dashboard';
import { BrainMap } from '@/pages/BrainMap';
import { UploadKnowledge } from '@/pages/UploadKnowledge';
import { Insights } from '@/pages/Insights';
import { StudyPlanner } from '@/pages/StudyPlanner';
import { AskYourBrain } from '@/pages/AskYourBrain';
import { Settings } from '@/pages/Settings';
import { NotFound } from '@/pages/NotFound';
import { PrivacyPolicy } from '@/pages/PrivacyPolicy';
import { CookieConsent } from '@/components/CookieConsent';
import { useAuth } from '@/hooks/useAuth';

import { watchTheme } from '@/lib/theme';

export default function App() {
  const { user, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState(user ? 'dashboard' : 'landing');
  const [query, setQuery] = useState('');
  useEffect(() => {
    window.scrollTo(0, 0);
    if (currentPage !== 'brain-map') setQuery('');
  }, [currentPage]);
  const [signUp, setSignUp] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(watchTheme, []);

  // When auth finishes loading, redirect logged-in users to dashboard
  useEffect(() => {
    if (!loading && user && currentPage === 'landing') {
      setCurrentPage('dashboard');
    }
  }, [user, loading, currentPage]);

  // Show loading spinner while Firebase checks auth state
  if (loading) {
    return (
      <div className="min-h-screen min-h-[100dvh] app-surface flex items-center justify-center">
        <div className="glass-panel-strong rounded-2xl px-8 py-7 flex flex-col items-center gap-4">
          <div className="relative w-12 h-12">
            <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
            <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" style={{ animationDuration: '0.8s' }} />
          </div>
          <span className="text-sm text-muted-foreground">Loading Neuroweave...</span>
        </div>
      </div>
    );
  }

  // Landing page — always accessible
  if (currentPage === 'landing') {
    return (
      <div className="min-h-screen min-h-[100dvh] app-surface">
        <LandingPage 
          onGetStarted={() => { setSignUp(true); setCurrentPage('login'); }}
          onSignIn={() => { setSignUp(false); setCurrentPage('login'); }}
          onViewDemo={() => {
            const features = document.getElementById('landing-features');
            if (features) {
              features.scrollIntoView({ behavior: 'smooth' });
            }
          }}
        />
      </div>
    );
  }

  // Login page — if not authenticated
  if (currentPage === 'login' || (!user && currentPage !== 'landing')) {
    return (
      <div className="min-h-screen min-h-[100dvh] app-surface">
        <LoginPage initialSignUp={signUp} onBack={() => setCurrentPage('landing')} onSuccess={() => setCurrentPage('dashboard')} />
      </div>
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard onSearch={value => { setQuery(value); setCurrentPage('brain-map'); }} onNavigate={setCurrentPage} />;
      case 'brain-map':
        return <BrainMap query={query} setQuery={setQuery} onNavigate={setCurrentPage} />;
      case 'upload':
        return <UploadKnowledge onNavigate={setCurrentPage} />;
      case 'insights':
        return <Insights />;
      case 'planner':
        return <StudyPlanner onNavigate={setCurrentPage} />;
      case 'ask':
        return <AskYourBrain />;
      case 'settings':
        return <Settings onNavigate={setCurrentPage} />;
      case 'privacy':
        return <PrivacyPolicy />;
      case '404':
        return <NotFound onNavigate={setCurrentPage} />;
      default:
        return <NotFound onNavigate={setCurrentPage} />;
    }
  };

  // Main app layout with sidebar and topbar (authenticated)
  return (
    <div className="min-h-screen min-h-[100dvh] app-surface">
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <TopBar onSearch={value => { setQuery(value); setCurrentPage('brain-map'); }} onMenuToggle={() => setSidebarOpen(prev => !prev)} onNavigate={setCurrentPage} />
      <main
        className="relative md:ml-72 px-4 pb-4 md:px-6 xl:px-8 pt-[88px] md:pt-[100px]"
      >
        {renderPage()}
      </main>
      <CookieConsent onNavigate={setCurrentPage} />
    </div>
  );
}

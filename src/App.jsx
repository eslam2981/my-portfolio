import { useState } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import IntroScreen from './components/IntroScreen';
import Header from './components/Header';
import Footer from './components/Footer';
import Home from './pages/Home';
import NotFound from './pages/NotFound';
import { LanguageProvider } from './i18n/LanguageProvider';
import ErrorBoundary from './components/ErrorBoundary';

const INTRO_SEEN_KEY = 'portfolio_intro_seen_at';
const INTRO_REPLAY_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

function shouldShowIntro() {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  // Recruiters usually arrive from an external link: land them straight on
  // the content, never behind an intro they did not ask for.
  try {
    if (document.referrer && new URL(document.referrer).origin !== window.location.origin) {
      return false;
    }
  } catch {
    // Unparseable referrer: fall through to the stored-seen check.
  }
  // Persistent (not per-tab): once seen, it stays gone across tabs and
  // sessions for 30 days instead of replaying in every new tab.
  try {
    const seenAt = Number(localStorage.getItem(INTRO_SEEN_KEY));
    return !seenAt || Date.now() - seenAt > INTRO_REPLAY_AFTER_MS;
  } catch {
    return false;
  }
}

export default function App() {
  const [showIntro, setShowIntro] = useState(shouldShowIntro);

  const handleCompleteIntro = () => {
    setShowIntro(false);
    try {
      localStorage.setItem(INTRO_SEEN_KEY, String(Date.now()));
    } catch {
      // Storage unavailable fallback
    }
  };

  const handleReplayIntro = () => {
    setShowIntro(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <LanguageProvider>
    <BrowserRouter>
      <div className="min-h-screen bg-[#0A0C10] text-[#F3F5F9] font-sans selection:bg-[#CEFF00] selection:text-[#0A0C10]">
        {/* Opening intro screen */}
        <IntroScreen
          isOpen={showIntro}
          onComplete={handleCompleteIntro}
        />

        <Header onReplayIntro={handleReplayIntro} />
        
        <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Home />} />
          {/* Shareable language links: /ar and /en open the same home page */}
          <Route path="/ar" element={<Home />} />
          <Route path="/en" element={<Home />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </ErrorBoundary>

        <Footer onReplayIntro={handleReplayIntro} />
      </div>
    </BrowserRouter>
    </LanguageProvider>
  );
}

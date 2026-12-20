import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Menu, X, ArrowUpRight, Sparkles, Globe, Sun, Moon } from 'lucide-react';
import { currentTheme, toggleTheme } from '../theme/theme';
import { useLanguage } from '../i18n/useLanguage';
import { useScrollSpy, useEscapeKey, useDialogFocus } from '../hooks';

export default function Header({ onReplayIntro }) {
  const { t, data: portfolioData, toggleLanguage } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => currentTheme());

  useEffect(() => {
    const onTheme = (e) => setTheme(e.detail.theme);
    window.addEventListener('portfolio-theme', onTheme);
    return () => window.removeEventListener('portfolio-theme', onTheme);
  }, []);

  const themeLabel = theme === 'dark' ? t('switchToLight') : t('switchToDark');
  const themeIcon = theme === 'dark'
    ? <Sun className="w-4 h-4 text-accent" aria-hidden="true" />
    : <Moon className="w-4 h-4 text-accent" aria-hidden="true" />;
  const [isClosingMobileMenu, setIsClosingMobileMenu] = useState(false);
  const closeTimer = useRef(null);

  const navLinks = useMemo(() => [
    { label: t('work'), href: '#work', id: 'work' },
    { label: t('capabilities'), href: '#capabilities', id: 'capabilities' },
    { label: t('principles'), href: '#principles', id: 'principles' },
    { label: t('about'), href: '#about', id: 'about' },
    { label: t('contact'), href: '#contact', id: 'contact' },
  ], [t]);

  const sectionIds = useMemo(() => ['work', 'capabilities', 'principles', 'about', 'contact'], []);
  const { activeSection, isScrolled } = useScrollSpy(sectionIds, 200, 30);

  const handleOpenMobileMenu = () => {
    setIsClosingMobileMenu(false);
    setMobileMenuOpen(true);
  };

  const handleCloseMobileMenu = useCallback(() => {
    if (isClosingMobileMenu) return;
    setIsClosingMobileMenu(true);
    closeTimer.current = setTimeout(() => {
      setIsClosingMobileMenu(false);
      setMobileMenuOpen(false);
    }, 220);
  }, [isClosingMobileMenu]);

  // Close on Escape
  useEscapeKey(handleCloseMobileMenu, mobileMenuOpen && !isClosingMobileMenu);

  // Focus trap + inert background + focus return to the menu button
  const mobileDialogRef = useDialogFocus(mobileMenuOpen);

  // Scroll locking is owned solely by useDialogFocus.
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  return (
    <>
      {/* Skip link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-accent-fill focus:text-on-accent focus:font-semibold focus:rounded-md focus:shadow-lg"
      >
        {t('skip')}
      </a>

      <header
        className={`site-header fixed top-0 left-0 right-0 z-40 ${
          isScrolled ? 'is-scrolled' : ''
        }`}
        role="banner"
      >
        <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 flex items-center justify-between">
          {/* Logo */}
          <a
            href="#"
            className="group flex items-center gap-2.5 text-primary transition-opacity hover:opacity-90 min-w-0"
          >
            <span className="sr-only">{t('returnTop')}</span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-gradient-soft to-gradient-faint border border-line-bright flex items-center justify-center font-mono-code font-bold text-xs sm:text-sm tracking-wider text-accent group-hover:border-accent-line-50 transition-colors shrink-0">
              EG
            </div>
            <div className="flex flex-col min-w-0 text-start">
              <span className="font-display-title font-bold text-xs sm:text-base tracking-tight text-primary flex items-center gap-1.5 truncate">
                <span className="hidden sm:inline">{portfolioData.developer.name}</span>
                <span className="sm:hidden">{portfolioData.developer.shortName}</span>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent-fill shrink-0"></span>
              </span>
              <span className="font-mono-code text-[10px] sm:text-[11px] text-secondary tracking-wider uppercase truncate">
                {t('frontendDev')}
              </span>
            </div>
          </a>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1 bg-surface-2/80 backdrop-blur-sm border border-line-strong px-3 py-1.5 rounded-full shadow-inset-soft" aria-label={t('mainNav')}>
            {navLinks.map((link) => {
              const isActive = activeSection === link.id;
              return (
                <a
                  key={link.id}
                  href={link.href}
                  className={`px-3.5 py-1 rounded-full text-xs font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-overlay text-accent font-semibold shadow-sm'
                      : 'text-secondary hover:text-primary hover:bg-overlay-soft'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          {/* Status and CTA */}
                    <div className="hidden lg:flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-surface-2 border border-line-strong hover:border-accent-line-40 transition-all active:scale-95 cursor-pointer"
              aria-label={themeLabel}
              title={themeLabel}
            >
              {themeIcon}
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-2 border border-line-strong hover:border-accent-line-40 text-xs font-semibold text-secondary hover:text-accent transition-all active:scale-95 cursor-pointer"
              aria-label={`${t('languageName')} — ${t('switchLanguage')}`}
              title={t('switchLanguage')}
            >
              <Globe className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
              <span>{t('languageName')}</span>
            </button>

            {onReplayIntro && (
              <button
                type="button"
                onClick={onReplayIntro}
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-2 border border-line-strong hover:border-accent-line-40 text-xs font-mono-code text-secondary hover:text-accent transition-all active:scale-95 cursor-pointer"
                title={t('replayIntro')}
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span>{t('intro')}</span>
              </button>
            )}

            <div className="hidden 2xl:flex items-center gap-2 px-3 py-1 rounded-full bg-surface-2 border border-line text-xs font-mono-code text-secondary">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent-fill opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-accent-fill"></span>
              </span>
              <span>{t('availableHire')}</span>
            </div>

            <a
              href="#contact"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent-fill text-on-accent font-semibold text-xs tracking-wide transition-all hover:bg-accent-fill-hover hover:shadow-glow-lg active:scale-[0.98] whitespace-nowrap"
            >
              <span>{t('getInTouch')}</span>
              <ArrowUpRight className="w-3.5 h-3.5 rtl:-scale-x-100" aria-hidden="true" />
            </a>
          </div>

          {/* Mobile menu button */}
                    <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center justify-center px-2.5 py-2 rounded-lg bg-surface-2 border border-line-strong hover:border-accent-line-40 transition-all active:scale-95 cursor-pointer"
              aria-label={themeLabel}
              title={themeLabel}
            >
              {themeIcon}
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-2 border border-line-strong text-xs font-semibold text-secondary hover:text-accent hover:border-accent-line-40 transition-all active:scale-95 cursor-pointer"
              aria-label={`${t('languageName')} — ${t('switchLanguage')}`}
              title={t('switchLanguage')}
            >
              <Globe className="w-4 h-4 text-accent" aria-hidden="true" />
              <span>{t('languageName')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (mobileMenuOpen) {
                  handleCloseMobileMenu();
                } else {
                  handleOpenMobileMenu();
                }
              }}
              className="p-2 rounded-lg bg-surface-2 border border-line-strong text-primary hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-line flex items-center justify-center cursor-pointer transition-all active:scale-95"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-dialog"
              aria-label={mobileMenuOpen ? t('closeMenu') : t('openMenu')}
            >
              <div className="relative w-5 h-5 flex items-center justify-center">
                <span className={`absolute transition-all duration-300 ease-out transform ${mobileMenuOpen ? 'rotate-0 opacity-100 scale-100' : 'rotate-90 opacity-0 scale-75'}`}>
                  <X className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className={`absolute transition-all duration-300 ease-out transform ${mobileMenuOpen ? '-rotate-90 opacity-0 scale-75' : 'rotate-0 opacity-100 scale-100'}`}>
                  <Menu className="w-5 h-5" aria-hidden="true" />
                </span>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {(mobileMenuOpen || isClosingMobileMenu) && (
        <div
          ref={mobileDialogRef}
          tabIndex={-1}
          id="mobile-nav-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={t('mobileMenu')}
          className={`fixed inset-0 z-50 lg:hidden bg-surface-0/98 overflow-y-auto overscroll-contain select-none ${
            isClosingMobileMenu
              ? 'animate-menu-exit pointer-events-none'
              : 'animate-menu-enter'
          }`}
        >
          <div className="min-h-full flex flex-col justify-between p-4 xs:p-5 sm:p-6 max-w-lg mx-auto w-full">
            <div>
              <div className="flex items-center justify-between pb-4 sm:pb-5 border-b border-line-strong">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-md bg-accent-fill text-on-accent font-mono-code font-bold flex items-center justify-center text-xs shrink-0">
                    EG
                  </div>
                  <span className="font-display-title font-bold text-primary text-sm sm:text-base truncate">
                    {portfolioData.developer.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCloseMobileMenu}
                  className="p-1.5 sm:p-2 rounded-lg bg-surface-2 text-secondary hover:text-primary transition-colors cursor-pointer shrink-0"
                  aria-label={t('closeNav')}
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
                </button>
              </div>

              <nav className="mt-4 sm:mt-6 flex flex-col gap-1.5 sm:gap-2.5" aria-label={t('mobileNav')}>
                {navLinks.map((link, idx) => (
                  <a
                    key={link.id}
                    href={link.href}
                    onClick={handleCloseMobileMenu}
                    style={{ animationDelay: `${idx * 40 + 40}ms` }}
                    className="animate-nav-item flex items-center justify-between py-2.5 sm:py-3 px-3.5 sm:px-4 rounded-xl text-base sm:text-lg font-medium text-primary hover:bg-overlay-soft hover:text-accent border border-transparent hover:border-line-strong transition-colors"
                  >
                    <span className="flex items-center gap-2.5 sm:gap-3">
                      <span className="font-mono-code text-xs text-muted">0{idx + 1} //</span>
                      {link.label}
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-secondary rtl:-scale-x-100" aria-hidden="true" />
                  </a>
                ))}
              </nav>
            </div>

            <div 
              style={{ animationDelay: '260ms' }}
              className="animate-nav-item pt-4 sm:pt-6 border-t border-line-strong flex flex-col gap-2.5 sm:gap-3 mt-4"
            >
              <div className="flex items-center gap-2 text-xs font-mono-code text-secondary">
                <span className="w-2 h-2 rounded-full bg-accent-fill"></span>
                <span>{t('availableRoles')}</span>
              </div>
              {onReplayIntro && (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseMobileMenu();
                    onReplayIntro();
                  }}
                  className="w-full py-2 sm:py-2.5 rounded-xl bg-surface-2 border border-line-strong hover:border-accent-line-40 text-xs font-mono-code text-primary hover:text-accent flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  <span>{t('replayOpening')}</span>
                </button>
              )}
              <a
                href="#contact"
                onClick={handleCloseMobileMenu}
                className="w-full py-2.5 sm:py-3 rounded-xl bg-accent-fill text-on-accent font-bold text-center text-xs sm:text-sm shadow-glow hover:bg-accent-fill-hover transition-all"
              >
                {t('contactMe')}
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

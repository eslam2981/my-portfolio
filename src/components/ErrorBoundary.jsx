import { Component } from 'react';

/** Last-resort boundary: a render error shows a recovery screen, not a blank page. */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Portfolio render error:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const isArabic = document.documentElement.lang === 'ar';
    return (
      <main id="main-content" tabIndex={-1} className="min-h-[75vh] flex items-center justify-center px-4 py-24 text-center">
        <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-surface-1 border border-line-strong shadow-card-lg">
          <h1 className="font-display-title text-2xl font-extrabold text-primary mb-3">
            {isArabic ? 'حدث خطأ غير متوقع' : 'Something went wrong'}
          </h1>
          <p className="text-sm text-secondary mb-6 leading-relaxed">
            {isArabic ? 'أعد تحميل الصفحة أو عد إلى الرئيسية.' : 'Reload the page or head back home.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => window.location.reload()} className="px-5 py-2.5 rounded-xl bg-accent-fill text-on-accent font-bold text-xs font-mono-code">
              {isArabic ? 'إعادة التحميل' : 'Reload'}
            </button>
            <a href={isArabic ? '/ar' : '/en'} className="px-5 py-2.5 rounded-xl bg-surface-2 border border-line-strong text-primary font-bold text-xs font-mono-code">
              {isArabic ? 'العودة إلى الموقع' : 'Back to the portfolio'}
            </a>
          </div>
        </div>
      </main>
    );
  }
}

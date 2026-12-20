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
        <div className="max-w-md w-full p-6 sm:p-8 rounded-3xl bg-[#10131A] border border-white/10 shadow-2xl">
          <h1 className="font-display-title text-2xl font-extrabold text-white mb-3">
            {isArabic ? 'حدث خطأ غير متوقع' : 'Something went wrong'}
          </h1>
          <p className="text-sm text-[#9BA3B4] mb-6 leading-relaxed">
            {isArabic ? 'أعد تحميل الصفحة أو عد إلى الرئيسية.' : 'Reload the page or head back home.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => window.location.reload()} className="px-5 py-2.5 rounded-xl bg-[#CEFF00] text-[#0A0C10] font-bold text-xs font-mono-code">
              {isArabic ? 'إعادة التحميل' : 'Reload'}
            </button>
            <a href={isArabic ? '/ar' : '/en'} className="px-5 py-2.5 rounded-xl bg-[#161A23] border border-white/10 text-white font-bold text-xs font-mono-code">
              {isArabic ? 'العودة إلى الموقع' : 'Back to the portfolio'}
            </a>
          </div>
        </div>
      </main>
    );
  }
}

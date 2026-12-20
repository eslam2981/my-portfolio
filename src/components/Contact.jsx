import { useState, useEffect, useRef } from 'react';
import { Copy, Check, Send, ArrowUpRight, X, Loader2, AlertCircle } from 'lucide-react';
import { GithubIcon, LinkedinIcon } from './Icons';
import { useLanguage } from '../i18n/useLanguage';
import RobotHome from '../robot/RobotHome';

export default function Contact() {
  const { t, data: portfolioData } = useLanguage();
  const { contact, status } = portfolioData.developer;

  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyTimers = useRef([]);
  const [isToastClosing, setIsToastClosing] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: ''
  });
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  // 'idle' | 'sending' | 'error'
  const [sendState, setSendState] = useState('idle');
  const [honey, setHoney] = useState('');

  // Auto-hide success message after 6s
  useEffect(() => {
    if (!submitted) return;
    const timer = setTimeout(() => {
      setSubmitted(false);
    }, 6000);
    return () => clearTimeout(timer);
  }, [submitted]);

  useEffect(() => () => {
    copyTimers.current.forEach((timer) => clearTimeout(timer));
  }, []);

  const handleCopyEmail = async () => {
    copyTimers.current.forEach((timer) => clearTimeout(timer));
    copyTimers.current = [];
    try {
      await navigator.clipboard.writeText(contact.email);
      setCopyFailed(false);
      setCopied(true);
      setIsToastClosing(false);
      copyTimers.current.push(setTimeout(() => {
        setIsToastClosing(true);
        copyTimers.current.push(setTimeout(() => {
          setCopied(false);
          setIsToastClosing(false);
        }, 220));
      }, 2200));
    } catch {
      setCopied(false);
      setCopyFailed(true);
      copyTimers.current.push(setTimeout(() => setCopyFailed(false), 4000));
    }
  };

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = 'nameError';
    if (!formData.email.trim()) {
      errs.email = 'emailRequired';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      errs.email = 'emailInvalid';
    }
    if (!formData.message.trim() || formData.message.length < 10) {
      errs.message = 'messageError';
    }
    setErrors(errs);
    return errs;
  };

  const buildMailto = () => {
    const mailtoSubject = encodeURIComponent(formData.subject || `Inquiry from ${formData.name}`);
    const mailtoBody = encodeURIComponent(
      `Hello Eslam,\n\n${formData.message}\n\nFrom: ${formData.name}\nContact Email: ${formData.email}`
    );
    return `mailto:${contact.email}?subject=${mailtoSubject}&body=${mailtoBody}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sendState === 'sending') return;
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      const firstInvalid = ['name', 'email', 'message'].find((field) => validationErrors[field]);
      document.getElementById(`contact-${firstInvalid}`)?.focus();
      return;
    }

    // Honeypot: real visitors never see or fill this field
    if (honey) {
      setSubmitted(true);
      return;
    }

    setSendState('sending');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`https://formsubmit.co/ajax/${contact.email}`, {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          subject: formData.subject || '(no subject)',
          message: formData.message,
          _subject: `Portfolio inquiry: ${formData.subject || formData.name}`,
          _replyto: formData.email,
          _template: 'table',
          // Captcha stays off for the AJAX flow; the honeypot is the spam trap.
          _captcha: 'false',
          _honey: honey
        })
      });
      const data = await res.json().catch(() => ({}));
      const ok = res.ok && String(data.success) !== 'false';
      if (!ok) throw new Error(data.message || 'Request failed');

      setFormData({ name: '', email: '', subject: '', message: '' });
      setErrors({});
      setSendState('idle');
      setSubmitted(true);
    } catch {
      setSendState('error');
    } finally {
      clearTimeout(timeout);
    }
  };

  return (
    <section id="contact" data-robot-zone="contact" className="py-16 sm:py-28 relative bg-[#0A0C10] border-t border-white/[0.08]" aria-label={t('contactAria')}>
      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10">
        
        {/* Header */}
        <div className="reveal flex flex-col lg:flex-row lg:items-end justify-between mb-12 sm:mb-16 gap-4 sm:gap-6 text-start">
          <div className="max-w-2xl xl:max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 font-mono-code text-[11px] sm:text-xs text-[#CEFF00] mb-2 uppercase tracking-widest">
              <span>{t('contactKicker')}</span>
              <span className="text-[#8E96A7]">—</span>
              <span className="text-[#9BA3B4]">{t('contactSub')}</span>
            </div>
            <h2 className="font-display-title text-2xl xs:text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight mb-3">
              <span data-robot-target data-robot-effect="underline">{t('contactTitle')}</span>
            </h2>
            <p className="text-xs sm:text-sm md:text-base text-[#9BA3B4] font-normal leading-relaxed">
              {t('contactIntro')}
            </p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#161A23] border border-white/10 text-xs font-mono-code text-[#10B981] lg:self-end shrink-0">
            <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse"></span>
            <span>{status.label}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 text-start items-start">
          
          {/* Contact info */}
          <div className="reveal lg:col-span-5 space-y-6">
            <div className="rounded-3xl bg-[#10131A] border border-white/10 p-3.5 sm:p-8 space-y-5 sm:space-y-6 shadow-xl">
              <div>
                <span className="font-mono-code text-xs text-[#CEFF00] uppercase tracking-wider block mb-2">
                  {t('directChannel')}
                </span>
                <h3 className="font-display-title text-lg sm:text-2xl font-bold text-white mb-2">
                  {t('openRole')}
                </h3>
                <p className="text-xs sm:text-sm text-[#9BA3B4] leading-relaxed">
                  {t('evaluating')}
                </p>
              </div>

              {/* Email card */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-[#0A0C10] border border-white/10 space-y-3">
                <span className="text-[11px] font-mono-code text-[#8E96A7] uppercase tracking-wider block">
                  {t('primaryEmail')}
                </span>
                
                <div className="flex flex-row items-center justify-between gap-2 p-2 rounded-xl bg-[#161A23] border border-white/[0.08]">
                  <span dir="ltr" className="font-mono-code text-xs sm:text-sm text-white truncate font-medium py-1 px-1 text-start min-w-0 flex-1">
                    {contact.email}
                  </span>
                  
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="px-3 py-2 rounded-lg bg-[#0A0C10] border border-white/10 text-[#CEFF00] hover:bg-[#CEFF00] hover:text-[#0A0C10] transition-all inline-flex w-auto items-center justify-center gap-1.5 text-xs font-mono-code shrink-0 cursor-pointer"
                    aria-label={t('copyEmail')}
                    title={t('copyEmail')}
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-green-400" aria-hidden="true" />
                        <span className="text-green-400 font-bold">{t('copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t('copy')}</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-col gap-1.5 pt-1 text-[11px] font-mono-code text-[#9BA3B4]">
                  <div className="flex items-center gap-2">
                    <span className="text-[#8E96A7]">{t('location')}</span>
                    <span className="text-white">{contact.location}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[#8E96A7]">{t('phone')}</span>
                    <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`} dir="ltr" className="text-[#CEFF00] hover:underline">
                      {contact.phone}
                    </a>
                  </div>
                </div>

                {copyFailed && (
                  <p role="alert" className="text-[11px] font-mono-code text-red-400">
                    {t('copyFailed')} <span dir="ltr">{contact.email}</span>
                  </p>
                )}
                <div className="flex items-start gap-2 text-[11px] font-mono-code text-[#10B981]">
                  <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span dir="ltr" className="break-all text-start">{contact.email}</span>
                </div>
              </div>

              {/* Social profiles */}
              <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                <span className="text-[11px] font-mono-code text-[#8E96A7] uppercase tracking-wider block">
                  {t('profiles')}
                </span>
                
                <div className="flex flex-col gap-2">
                  <a
                    href={contact.github}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-[#0A0C10] border border-white/10 text-xs font-mono-code text-white hover:border-[#CEFF00] hover:text-[#CEFF00] transition-colors gap-2"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <GithubIcon className="w-4 h-4 text-[#CEFF00] shrink-0" aria-hidden="true" />
                      <span className="truncate text-[11px] sm:text-xs">GitHub ({contact.githubHandle})</span>
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8E96A7] shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                  </a>

                  <a
                    href={contact.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-[#0A0C10] border border-white/10 text-xs font-mono-code text-white hover:border-[#CEFF00] hover:text-[#CEFF00] transition-colors gap-2"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <LinkedinIcon className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
                      <span className="truncate text-[11px] sm:text-xs">LinkedIn ({contact.linkedinHandle})</span>
                    </span>
                    <ArrowUpRight className="w-4 h-4 text-[#8E96A7] shrink-0 rtl:-scale-x-100" aria-hidden="true" />
                  </a>
                </div>
              </div>

            </div>

            {/* desktop: the robot's resting spot at Contact, beside the form it points at */}
            <RobotHome className="hidden lg:block h-[260px]" aria-hidden="true" />
          </div>

          {/* Contact form */}
          <div className="reveal lg:col-span-7 rounded-3xl bg-[#10131A] border border-white/10 p-3.5 sm:p-8 shadow-xl">
            <div className="mb-6 pb-4 border-b border-white/[0.08]">
              <h3 className="font-display-title text-lg sm:text-xl font-bold text-white mb-1">
                {t('compose')}
              </h3>
              <p className="text-xs text-[#9BA3B4] font-mono-code">
                {t('composeSub')}
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-5" aria-busy={sendState === 'sending'}>
              {/* Honeypot (spam trap), hidden from people and screen readers */}
              <input
                type="text"
                name="_honey"
                value={honey}
                onChange={(e) => setHoney(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Name */}
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-mono-code text-[#F3F5F9] mb-1.5">
                    {t('yourName')} <span className="text-[#CEFF00]">*</span>
                  </label>
                  <input
                    type="text"
                    id="contact-name"
                    data-robot-target
                    data-robot-effect="highlight"
                    name="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                    aria-required="true"
                    aria-invalid={!!errors.name}
                    aria-describedby={errors.name ? 'name-error' : undefined}
                    placeholder={t('namePlaceholder')}
                    className={`w-full px-4 py-2.5 rounded-xl bg-[#0A0C10] border text-base sm:text-sm text-white placeholder-[#8E96A7] focus:outline-none focus:border-[#CEFF00] transition-colors ${
                      errors.name ? 'border-red-500/80' : 'border-white/10'
                    }`}
                  />
                  {errors.name && (
                    <span id="name-error" role="alert" className="text-[11px] font-mono-code text-red-400 mt-1 block">
                      {t(errors.name)}
                    </span>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-mono-code text-[#F3F5F9] mb-1.5">
                    {t('yourEmail')} <span className="text-[#CEFF00]">*</span>
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    id="contact-email"
                    data-robot-target
                    data-robot-effect="highlight"
                    name="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                    aria-required="true"
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    placeholder={t('emailPlaceholder')}
                    className={`w-full px-4 py-2.5 rounded-xl bg-[#0A0C10] border text-base sm:text-sm text-white placeholder-[#8E96A7] focus:outline-none focus:border-[#CEFF00] transition-colors ${
                      errors.email ? 'border-red-500/80' : 'border-white/10'
                    }`}
                  />
                  {errors.email && (
                    <span id="email-error" role="alert" className="text-[11px] font-mono-code text-red-400 mt-1 block">
                      {t(errors.email)}
                    </span>
                  )}
                </div>
              </div>

              {/* Subject */}
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-mono-code text-[#F3F5F9] mb-1.5">
                  {t('subject')}
                </label>
                <input
                  type="text"
                  id="contact-subject"
                  name="subject"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  placeholder={t('subjectPlaceholder')}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#0A0C10] border border-white/10 text-base sm:text-sm text-white placeholder-[#8E96A7] focus:outline-none focus:border-[#CEFF00] transition-colors"
                />
              </div>

              {/* Message */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="contact-message" className="text-xs font-mono-code text-[#F3F5F9]">
                    {t('messageDetails')} <span className="text-[#CEFF00]">*</span>
                  </label>
                  <span className="text-[10px] font-mono-code text-[#8E96A7]">
                    {formData.message.length} {t('chars')}
                  </span>
                </div>
                <textarea
                  id="contact-message"
                  data-robot-target
                  data-robot-effect="highlight"
                  name="message"
                  rows={4}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  required
                  aria-required="true"
                  aria-invalid={!!errors.message}
                  aria-describedby={errors.message ? 'message-error' : undefined}
                  placeholder={t('messagePlaceholder')}
                  className={`w-full px-4 py-2.5 rounded-xl bg-[#0A0C10] border text-base sm:text-sm text-white placeholder-[#8E96A7] focus:outline-none focus:border-[#CEFF00] transition-colors resize-y ${
                    errors.message ? 'border-red-500/80' : 'border-white/10'
                  }`}
                />
                {errors.message && (
                  <span id="message-error" role="alert" className="text-[11px] font-mono-code text-red-400 mt-1 block">
                    {t(errors.message)}
                  </span>
                )}
              </div>

              {/* Submit */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button
                  type="submit"
                  data-robot-target
                  data-robot-effect="pulse"
                  disabled={sendState === 'sending'}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#CEFF00] text-[#0A0C10] font-bold text-xs tracking-wider uppercase transition-all hover:bg-[#d8ff33] hover:shadow-[0_0_25px_rgba(206,255,0,0.35)] active:scale-[0.98] disabled:opacity-70 disabled:cursor-wait"
                >
                  {sendState === 'sending' ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true" />
                  )}
                  <span>{sendState === 'sending' ? t('sending') : t('sendMessage')}</span>
                </button>

                <span className="text-[11px] font-mono-code text-[#8E96A7]">
                  {t('directDelivery')} <span dir="ltr">{contact.email}</span>
                </span>
              </div>

              {/* Error banner, with the email-app route as a backup */}
              {sendState === 'error' && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-mono-code text-red-300 flex items-start gap-3" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    {t('sendError')}{' '}
                    <a href={buildMailto()} className="underline text-white hover:text-[#CEFF00]">
                      {t('emailApp')}
                    </a>{' '}
                    {t('orEmail', { email: contact.email })}
                  </p>
                </div>
              )}

              {/* Feedback banner */}
              <div
                className="accordion-wrapper"
                data-open={submitted ? 'true' : 'false'}
                inert={!submitted}
              >
                <div className="accordion-inner">
                  <div className="pt-2">
                    <div className="p-3.5 rounded-xl bg-green-500/10 border border-green-500/30 text-xs font-mono-code text-green-300 flex items-start justify-between gap-3" role="status" aria-live="polite">
                      <p className="leading-relaxed">
                        {t('sentThanks')}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSubmitted(false)}
                        className="p-1 rounded-md text-green-300 hover:text-white hover:bg-green-500/20 transition-colors shrink-0 cursor-pointer"
                        aria-label={t('dismiss')}
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

            </form>
          </div>

          {/* phones / tablets: the robot rests under the form and points up at it */}
          <RobotHome className="h-44 lg:hidden" aria-hidden="true" />
        </div>

      </div>

      {/* Copied toast */}
      {copied && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 end-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#161A23] border border-[#CEFF00]/40 shadow-[0_10px_35px_rgba(0,0,0,0.6),0_0_20px_rgba(206,255,0,0.2)] transition-all duration-200 ${
            isToastClosing
              ? 'opacity-0 translate-y-4 scale-95 ease-in pointer-events-none'
              : 'opacity-100 translate-y-0 scale-100 ease-out animate-scale-in'
          }`}
        >
          <div className="w-7 h-7 rounded-lg bg-[#CEFF00]/10 border border-[#CEFF00]/30 flex items-center justify-center text-[#CEFF00] shrink-0">
            <Check className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="text-xs font-mono-code font-bold text-white block">{t('emailCopied')}</span>
            <span dir="ltr" className="text-[11px] font-mono-code text-[#9BA3B4] block text-start">{contact.email}</span>
          </div>
        </div>
      )}
    </section>
  );
}

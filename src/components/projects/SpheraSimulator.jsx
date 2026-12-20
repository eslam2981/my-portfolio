import { useState } from 'react';
import { ExternalLink, Heart, MessageSquare, Send } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage';

/** Mini feed simulator for Sphera Social */
export default function SpheraSimulator({ project }) {
  const { t, data: portfolioData } = useLanguage();
  const demoUrl = project.caseStudy.links.demo;
  const demoDomain = demoUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const [spheraLikes, setSpheraLikes] = useState(128);
  const [spheraLiked, setSpheraLiked] = useState(false);
  /** @type {[Array<{id:string,user?:string,userKey?:string,text?:string,textKey?:string,timeKey:string}>, import('react').Dispatch<import('react').SetStateAction<Array<{id:string,user?:string,userKey?:string,text?:string,textKey?:string,timeKey:string}>>>]} */
  const [spheraComments, setSpheraComments] = useState([
    { id: 'c1', user: 'Karim Ahmed', textKey: 'comment1', timeKey: 'comment1Time' },
    { id: 'c2', user: 'Nour El-Din', textKey: 'comment2', timeKey: 'comment2Time' }
  ]);
  const [newCommentText, setNewCommentText] = useState('');

  const handleSpheraLike = () => {
    if (spheraLiked) {
      setSpheraLikes(prev => prev - 1);
      setSpheraLiked(false);
    } else {
      setSpheraLikes(prev => prev + 1);
      setSpheraLiked(true);
    }
  };

  const handleAddComment = (e) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;
    const comment = {
      id: `c_${Date.now()}`,
      userKey: 'youVisitor',
      text: newCommentText.trim(),
      timeKey: 'justNow'
    };
    setSpheraComments(prev => [comment, ...prev]);
    setNewCommentText('');
  };

  return (
    <div className="rounded-2xl bg-surface-0 border border-line-strong p-3.5 sm:p-5 shadow-inset-soft text-start">
      {/* Simulator header */}
      <div className="flex flex-col xs:flex-row items-start xs:items-center justify-between pb-3 border-b border-line mb-4 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-gradient-to-tr from-accent-fill to-info-to flex items-center justify-center text-on-accent font-bold text-xs font-mono-code shrink-0">
            S
          </div>
          <span className="font-mono-code text-xs text-primary font-semibold truncate whitespace-nowrap">
            {t('spheraSim')}
          </span>
        </div>

        <a
          href={demoUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface-2 border border-line-strong text-[10px] sm:text-[11px] font-mono-code text-accent hover:underline shrink-0 whitespace-nowrap"
          title={demoDomain}
        >
          <span>{demoDomain}</span>
          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
        </a>
      </div>

      {/* Post preview */}
      <div className="p-3 sm:p-4 rounded-xl bg-surface-2 border border-line space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-from to-indigo-600 text-primary font-bold text-xs flex items-center justify-center shrink-0">
              EG
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-primary flex items-center gap-1.5 flex-wrap">
                <span className="whitespace-nowrap">{t('portraitAlt').split(' ').slice(0, 2).join(' ')}</span>
                <span className="text-[10px] text-accent font-mono-code font-normal whitespace-nowrap">{portfolioData.developer.contact.githubHandle}</span>
              </div>
              <span className="text-[10px] font-mono-code text-muted block whitespace-nowrap">{t('alexandriaAgo')}</span>
            </div>
          </div>
          <span className="text-[10px] font-mono-code px-2 py-0.5 rounded bg-surface-0 text-secondary border border-line-faint shrink-0 whitespace-nowrap">
            {t('public')}
          </span>
        </div>

        <p className="text-xs text-primary leading-relaxed">
          {t('spheraPost')}
        </p>

        {/* Actions */}
        <div className="flex items-center gap-4 pt-2 border-t border-line-soft text-xs font-mono-code">
          <button
            type="button"
            onClick={handleSpheraLike}
            aria-pressed={spheraLiked}
            aria-label={t('likePost')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all ${
              spheraLiked
                ? 'bg-danger-soft border-danger-line-strong text-danger font-bold'
                : 'bg-surface-0 border-line-strong text-secondary hover:text-primary'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${spheraLiked ? 'fill-danger text-danger' : ''}`} aria-hidden="true" />
            <span>{spheraLikes}</span>
          </button>

          <div className="flex items-center gap-1.5 text-secondary">
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{spheraComments.length} {t('comments')}</span>
          </div>
        </div>

        {/* Comments */}
        <div className="pt-2 border-t border-line-soft space-y-2">
          <span className="text-[10px] font-mono-code uppercase tracking-wider text-muted block">
            {t('liveThread')}
          </span>
          
          <div className="space-y-1.5 max-h-[110px] overflow-y-auto pe-1">
            {spheraComments.map(c => (
              <div key={c.id} className="p-2 rounded-lg bg-surface-0 text-[11px] font-mono-code animate-smooth-in">
                <div className="flex items-center justify-between text-secondary mb-0.5">
                  <span className="text-accent font-semibold">{c.userKey ? t(c.userKey) : c.user}</span>
                  <span className="text-muted text-[9px]">{t(c.timeKey)}</span>
                </div>
                <p className="text-primary text-xs">{c.textKey ? t(c.textKey) : c.text}</p>
              </div>
            ))}
          </div>

          {/* Comment input */}
          <form onSubmit={handleAddComment} className="flex gap-2 pt-1">
            <input
              type="text"
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              aria-label={t('commentPlaceholder')}
              placeholder={t('commentPlaceholder')}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-surface-0 border border-line-strong text-base sm:text-xs text-primary placeholder-placeholder focus:outline-none focus:border-accent-line"
            />
            <button
              type="submit"
              aria-label={t('sendComment')}
              className="px-3 py-1.5 rounded-lg bg-accent-fill text-on-accent font-bold text-xs font-mono-code hover:bg-accent-fill-hover"
            >
              <Send className="w-3.5 h-3.5 rtl:-scale-x-100" aria-hidden="true" />
            </button>
          </form>
        </div>

      </div>

      <div className="mt-3 pt-2 border-t border-line-faint flex items-center justify-between text-[10px] font-mono-code text-muted">
        <span>{t('testingState')}</span>
        <span className="text-status-ok">{t('operational')}</span>
      </div>

    </div>
  );
}

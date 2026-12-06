import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { can3D, isLite, prefersReducedMotion, useIdle, useStage } from './shared';
import { getSkillGraph } from './skillGraph';

const TechGraphCanvas = lazy(() => import('./TechGraphCanvas'));

/**
 * Interactive 3D skill graph for the Capabilities section. Lime nodes = "Strong" skills, titanium =
 * academic / diploma / track, rings = categories (the robot's chest graph language).
 * Hover (or tap) a node — or a skill row in the list below — to light it, its links and the projects that used it.
 * Hidden entirely when WebGL is not available (the list below carries the same information).
 */
export default function TechGraph({ active, setActive }) {
  const graph = getSkillGraph();
  const [hostRef, near, visible] = useStage('60% 0px', '140% 0px');
  const idle = useIdle();
  const [pinned, setPinned] = useState(null);
  const hudRef = useRef([]);
  const [ok] = useState(() => can3D());
  const lite = useMemo(() => isLite(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);

  const onHover = useCallback(
    (id) => {
      if (id) setActive({ id, source: 'graph' });
      else setActive(pinned ? { id: pinned, source: 'graph' } : null);
    },
    [setActive, pinned],
  );
  const onSelect = useCallback(
    (id) => {
      setPinned(id);
      setActive(id ? { id, source: 'graph' } : null);
    },
    [setActive],
  );

  if (!ok) return null;
  const node = active?.id ? graph.byId[active.id] : null;
  const links = node ? [...graph.neighbours[node.id]].map((id) => graph.byId[id]).filter((n) => n.kind === 'skill') : [];
  const hubOf = node?.kind === 'skill' ? graph.hubs.find((h) => h.ci === node.ci) : null;

  return (
    <div className="reveal grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 mb-10 sm:mb-14 text-left">
      <div
        ref={hostRef}
        className="lg:col-span-8 relative h-[600px] sm:h-[480px] lg:h-[500px] rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(206,255,0,0.045),transparent_62%)] overflow-hidden select-none"
        style={{ touchAction: 'pan-y', cursor: 'grab' }}
      >
        {idle && near && (
          <Suspense fallback={null}>
            <TechGraphCanvas graph={graph} active={active} onHover={onHover} onSelect={onSelect} visible={visible} lite={lite} reduced={reduced} hostRef={hostRef} hudRef={hudRef} />
          </Suspense>
        )}
        <div ref={(el) => (hudRef.current[0] = el)} className="pointer-events-none absolute left-4 top-3.5 font-mono-code text-[10px] sm:text-[11px] uppercase tracking-widest text-[#8E96A7]">
          skill_graph <span className="text-[#CEFF00]">/</span> {graph.skills.length} nodes
        </div>
        <div ref={(el) => (hudRef.current[1] = el)} className="pointer-events-none absolute right-4 bottom-3 font-mono-code text-[10px] text-[#8E96A7]">
          {lite ? 'tap a node · swipe to rotate' : 'hover a node · drag to rotate'}
        </div>
      </div>

      <aside className="lg:col-span-4 rounded-3xl bg-[#10131A] border border-white/10 p-4 sm:p-6 flex flex-col gap-4 min-h-[220px]" aria-live="polite">
        {!node && (
          <>
            <div className="font-mono-code text-[11px] uppercase tracking-widest text-[#CEFF00]">How to read it</div>
            <p className="text-xs sm:text-sm text-[#9BA3B4] leading-relaxed">
              Every node is a skill from the list below, grouped around its category ring. Lines join skills that shipped together in the same projects. Pick one to see where it was used.
            </p>
            <ul className="space-y-2 text-[11px] font-mono-code text-[#9BA3B4]">
              <li className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-[#CEFF00] shadow-[0_0_10px_rgba(206,255,0,0.6)]" /> Strong — used in shipped work</li>
              <li className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-[#8C929B]" /> Academic, diploma or training track</li>
              <li className="flex items-center gap-2"><span className="w-3 h-3 rounded-full border-2 border-[#CEFF00]" /> Category</li>
            </ul>
          </>
        )}
        {node && node.kind === 'hub' && (
          <>
            <div className="font-mono-code text-[11px] uppercase tracking-widest text-[#CEFF00]">Category</div>
            <h3 className="font-display-title text-lg sm:text-xl font-bold text-white">{node.name}</h3>
            <div className="flex flex-wrap gap-1.5">
              {graph.skills
                .filter((s) => s.ci === node.ci)
                .map((s) => (
                  <span key={s.id} className="px-2 py-1 rounded bg-[#0A0C10] border border-white/10 text-[11px] font-mono-code text-[#F3F5F9]">{s.label}</span>
                ))}
            </div>
          </>
        )}
        {node && node.kind === 'skill' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-code text-[11px] uppercase tracking-widest text-[#8E96A7]">{hubOf?.label}</span>
              <span className={`text-[10px] font-mono-code px-2 py-0.5 rounded uppercase font-semibold tracking-wider ${node.strong ? 'bg-[#CEFF00]/10 text-[#CEFF00] border border-[#CEFF00]/30' : 'bg-white/5 text-[#C9CFDA] border border-white/15'}`}>{node.level}</span>
            </div>
            <h3 className="font-display-title text-lg sm:text-xl font-bold text-white break-words">{node.name}</h3>
            <p className="text-xs text-[#9BA3B4] leading-relaxed">
              <span className="text-[#8E96A7] font-mono-code">Evidence: </span>
              {node.evidence}
            </p>
            <div>
              <div className="font-mono-code text-[10px] uppercase tracking-widest text-[#8E96A7] mb-2">{node.projects.length ? 'Used in' : 'Where it comes from'}</div>
              <div className="flex flex-wrap gap-1.5">
                {node.projects.length ? (
                  node.projects.map((p) => (
                    <span key={p} className="px-2 py-1 rounded bg-[#CEFF00]/10 border border-[#CEFF00]/35 text-[11px] font-mono-code text-[#CEFF00] shadow-[0_0_12px_rgba(206,255,0,0.12)]">{p}</span>
                  ))
                ) : (
                  <span className="px-2 py-1 rounded bg-white/5 border border-white/10 text-[11px] font-mono-code text-[#C9CFDA]">Coursework & practice</span>
                )}
              </div>
            </div>
            {links.length > 0 && (
              <div>
                <div className="font-mono-code text-[10px] uppercase tracking-widest text-[#8E96A7] mb-2">Shipped together with</div>
                <div className="flex flex-wrap gap-1.5">
                  {links.map((s) => (
                    <span key={s.id} className="px-2 py-1 rounded bg-[#0A0C10] border border-white/10 text-[11px] font-mono-code text-[#F3F5F9]">{s.label}</span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

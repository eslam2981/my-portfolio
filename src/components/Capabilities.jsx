import { useEffect, useState } from 'react';
import { Code, Layout, Wrench, Compass, CheckCircle2 } from 'lucide-react';
import { portfolioData } from '../data/portfolioData';
import { getSkillGraph } from '../showcase/skillGraph';
import { emitSkill } from '../showcase/studioBus';
import { useStudioActive } from '../showcase/shared';

/**
 * Capabilities — the energy hologram lives in the single studio canvas behind this
 * section (a transparent stage window, no box around the skill list: each category
 * is a free-floating branching cluster around the chest core). Hovering a skill
 * row lights its bubble + strand in the hologram and swaps this focus card to
 * that skill's real data. Default focus: TanStack Query v5. Without WebGL the
 * list below carries the same information.
 */
const DEFAULT_SKILL = 'TanStack Query v5';

export default function Capabilities() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const studio = useStudioActive();
  const graph = getSkillGraph();
  const skillIds = graph.idByName;
  const [activeSkill, setActiveSkill] = useState(() => ({ id: skillIds[DEFAULT_SKILL], source: 'default' }));

  // DOM → hologram: the studio canvas highlights the matching bubble + strand
  useEffect(() => {
    emitSkill(activeSkill?.id ?? null);
  }, [activeSkill]);

  const categories = portfolioData.capabilities;

  const categoryIcons = {
    "Frontend Core & Frameworks": <Code className="w-4 h-4 text-[#CEFF00]" />,
    "Styling & Design Systems": <Layout className="w-4 h-4 text-[#CEFF00]" />,
    "Engineering Discipline & Tooling": <Wrench className="w-4 h-4 text-[#CEFF00]" />,
    "Active Focus & Expansion": <Compass className="w-4 h-4 text-[#CEFF00]" />
  };

  const filteredCategories = selectedCategory === 'all'
    ? categories
    : categories.filter(c => c.category === selectedCategory);

  const node = activeSkill?.id ? graph.byId[activeSkill.id] : null;
  const shown = node?.kind === 'skill' ? node : graph.byId[skillIds[DEFAULT_SKILL]];
  const links = shown ? [...graph.neighbours[shown.id]].map((id) => graph.byId[id]).filter((n) => n.kind === 'skill') : [];
  const hubOf = shown ? graph.hubs.find((h) => h.ci === shown.ci) : null;

  return (
    <section id="capabilities" data-robot-zone="capabilities" className="py-16 sm:py-28 relative border-t border-white/[0.08]" aria-label="Capabilities and Technical Focus">
      {/* robot's resting spot: right of the hologram tree, where the camera
          leaves space (focus card is top-right; the robot presents the tree
          from its right edge). */}
      <div data-robot-home aria-hidden="true" className="pointer-events-none fixed right-[32%] top-[55vh] hidden h-[300px] w-[190px] lg:block" />
      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10">
        
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-12 sm:mb-16 gap-4 sm:gap-6 text-left">
          <div className="max-w-2xl xl:max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 font-mono-code text-[11px] sm:text-xs text-[#CEFF00] mb-2 uppercase tracking-widest">
              <span>02 // Capabilities</span>
              <span className="text-[#8E96A7]">—</span>
              <span className="text-[#9BA3B4]">Evidence-Based Technical Focus</span>
            </div>
            <h2 data-robot-target className="font-display-title text-2xl xs:text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight mb-3">
              Skills anchored in real code.
            </h2>
            <p className="text-xs sm:text-sm md:text-base text-[#9BA3B4] font-normal leading-relaxed">
              No arbitrary percentage bars or vanity rankings. Every technology listed here corresponds to completed projects, diploma coursework, or active exploration.
            </p>
          </div>

          <div className="flex items-center gap-2 lg:self-end shrink-0">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#161A23] border border-white/10 text-xs font-mono-code text-[#CEFF00]">
              <span>Skills</span>
            </div>
          </div>
        </div>

        {/* Hologram stage (the 3D tree lives behind this window) + premium focus card */}
        <div className="reveal grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 mb-10 sm:mb-14 text-left">
          {/* mobile: 420px — the mobile tree shows one cluster only (~250px),
              so a 600px window left a big empty black panel below it; 420px
              hugs the tree + legend */}
          <div
            className="lg:col-span-8 relative h-[420px] sm:h-[480px] lg:h-[500px] rounded-3xl border border-white/10 overflow-hidden select-none"
            aria-hidden="true"
          >
            <div className="pointer-events-none absolute left-4 top-3.5 font-mono-code text-[10px] sm:text-[11px] uppercase tracking-widest text-[#8E96A7]">
              energy_tree <span className="text-[#CEFF00]">/</span> {graph.skills.length} nodes
            </div>
            {/* on phones the hint is hidden (no hover — the user taps a chip)
                and the legend wraps, so the two bottom labels never pile up
                on top of each other in the narrow window */}
            <div className="pointer-events-none absolute right-4 bottom-3 hidden sm:block font-mono-code text-[10px] text-[#8E96A7]">
              hover a skill in the list · the hologram follows
            </div>
            <div className="pointer-events-none absolute left-4 bottom-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-code text-[10px] text-[#8E96A7]">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#CEFF00] shadow-[0_0_10px_rgba(206,255,0,0.6)]" /> Strong</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#8C929B]" /> Academic / diploma</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full border-2 border-[#CEFF00]" /> Category</span>
            </div>
          </div>

          <aside className="lg:col-span-4 lg:self-start rounded-3xl p-[1px] bg-gradient-to-b from-[#CEFF00]/45 via-white/10 to-transparent shadow-[0_0_40px_rgba(206,255,0,0.07)] min-h-[220px]" aria-live="polite">
            <div className="rounded-3xl bg-[#0D1017]/95 p-4 sm:p-6 flex flex-col gap-4 h-full">
              <div className="h-0.5 w-10 rounded-full bg-[#CEFF00] shadow-[0_0_12px_rgba(206,255,0,0.8)]" aria-hidden="true" />
              {shown && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code text-[11px] uppercase tracking-widest text-[#8E96A7]">{hubOf?.label}</span>
                    <span className={`text-[10px] font-mono-code px-2 py-0.5 rounded uppercase font-semibold tracking-wider ${shown.strong ? 'bg-[#CEFF00]/10 text-[#CEFF00] border border-[#CEFF00]/30' : 'bg-white/5 text-[#C9CFDA] border border-white/15'}`}>{shown.level}</span>
                  </div>
                  <h3 className="font-display-title text-lg sm:text-xl font-bold text-white break-words">{shown.name}</h3>
                  <p className="text-xs text-[#9BA3B4] leading-relaxed">
                    <span className="text-[#8E96A7] font-mono-code">Evidence: </span>
                    {shown.evidence}
                  </p>
                  <div>
                    <div className="font-mono-code text-[10px] uppercase tracking-widest text-[#8E96A7] mb-2">{shown.projects.length ? 'Used in' : 'Where it comes from'}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {shown.projects.length ? (
                        shown.projects.map((p) => (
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
            </div>
          </aside>
        </div>

        {/* Filter pills — wrap so every category is visible at every width
            (a scrollable row hid the last pill off-screen at 1024) */}
        <div className="flex flex-wrap items-center gap-2 pb-4 mb-8 sm:mb-10 text-left">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-mono-code transition-all whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#CEFF00] text-[#0A0C10] font-bold shadow-[0_0_15px_rgba(206,255,0,0.3)]'
                : 'bg-[#161A23] text-[#9BA3B4] hover:text-white border border-white/[0.08]'
            }`}
          >
            All Capabilities ({categories.reduce((acc, c) => acc + c.skills.length, 0)})
          </button>

          {categories.map((cat) => (
            <button
              key={cat.category}
              type="button"
              onClick={() => setSelectedCategory(cat.category)}
              className={`px-3 py-1.5 rounded-full text-xs font-mono-code transition-all whitespace-nowrap ${
                selectedCategory === cat.category
                  ? 'bg-[#CEFF00] text-[#0A0C10] font-bold shadow-[0_0_15px_rgba(206,255,0,0.3)]'
                  : 'bg-[#161A23] text-[#9BA3B4] hover:text-white border border-white/[0.08]'
              }`}
            >
              {cat.category}
            </button>
          ))}
        </div>

        {/* Grid — in studio mode the skill list is a compact chips strip: the
            big 2-col cards would cover the hologram and break the camera
            framing. Hovering a chip lights its bubble + strand and swaps the
            focus card, same as the full list. The full list stays for the
            flat (no-WebGL) fallback. */}
        {studio ? (
          <div className="flex flex-col gap-5 text-left">
            {filteredCategories.map((group) => (
              <div key={group.category}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="p-1.5 rounded-lg bg-[#161A23] border border-white/10 shrink-0">{categoryIcons[group.category]}</span>
                  <h3 className="font-display-title text-sm sm:text-base font-bold text-white">{group.category}</h3>
                  <span className="text-[10px] font-mono-code text-[#CEFF00]">{group.skills.length} skills</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {group.skills.map((skill) => (
                    <button
                      key={skill.name}
                      type="button"
                      onMouseEnter={() => skillIds[skill.name] && setActiveSkill({ id: skillIds[skill.name], source: 'list' })}
                      onMouseLeave={() => setActiveSkill({ id: skillIds[DEFAULT_SKILL], source: 'default' })}
                      onClick={() => skillIds[skill.name] && setActiveSkill({ id: skillIds[skill.name], source: 'list' })}
                      className={`px-2.5 py-1.5 rounded-full border text-[11px] sm:text-xs font-mono-code transition-colors ${
                        activeSkill?.id === skillIds[skill.name]
                          ? 'border-[#CEFF00]/60 text-[#CEFF00] bg-[#CEFF00]/10 shadow-[0_0_14px_rgba(206,255,0,0.12)]'
                          : 'border-white/10 text-[#C9CFDA] bg-[#0A0C10] hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {skill.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 text-left">
          {filteredCategories.map((group) => (
            <div
              key={group.category}
              className="p-3.5 sm:p-8 rounded-2xl bg-[#10131A] border border-white/10 hover:border-white/20 transition-all shadow-xl flex flex-col justify-between animate-smooth-in"
            >
              <div>
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2 rounded-lg bg-[#161A23] border border-white/10 shrink-0">
                    {categoryIcons[group.category]}
                  </div>
                  <div>
                    <h3 className="font-display-title text-base sm:text-xl font-bold text-white">
                      {group.category}
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-[#9BA3B4] mb-5 sm:mb-6 leading-relaxed">
                  {group.summary}
                </p>

                {/* Skills list */}
                <div className="space-y-2.5">
                  {group.skills.map((skill) => {
                    const isCore = skill.level === 'Strong';
                    const isDiploma = skill.level === 'Diploma Verified';

                    return (
                      <div
                        key={skill.name}
                        onMouseEnter={() => skillIds[skill.name] && setActiveSkill({ id: skillIds[skill.name], source: 'list' })}
                        onMouseLeave={() => setActiveSkill({ id: skillIds[DEFAULT_SKILL], source: 'default' })}
                        className={`p-2.5 sm:p-3 rounded-xl bg-[#0A0C10] border transition-colors flex flex-col gap-2 ${
                          activeSkill?.id && activeSkill.id === skillIds[skill.name]
                            ? 'border-[#CEFF00]/50 shadow-[0_0_18px_rgba(206,255,0,0.08)]'
                            : 'border-white/[0.06] hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <CheckCircle2 className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                              isCore ? 'text-[#CEFF00]' : isDiploma ? 'text-blue-400' : 'text-purple-400'
                            }`} />
                            <span className="text-[11px] sm:text-xs font-bold text-white font-mono-code break-words">
                              {skill.name}
                            </span>
                          </div>

                          <span className={`text-[9px] sm:text-[10px] font-mono-code px-1.5 sm:px-2 py-0.5 rounded uppercase font-semibold shrink-0 whitespace-nowrap tracking-wider ${
                            isCore
                              ? 'bg-[#CEFF00]/10 text-[#CEFF00] border border-[#CEFF00]/30'
                              : isDiploma
                              ? 'bg-blue-500/10 text-blue-300 border border-blue-500/30'
                              : 'bg-purple-500/10 text-purple-300 border border-purple-500/30'
                          }`}>
                            <span className="sm:hidden">{isCore ? 'Core' : isDiploma ? 'Diploma' : 'Track'}</span>
                            <span className="hidden sm:inline">{skill.level}</span>
                          </span>
                        </div>

                        <div className="flex flex-col xs:flex-row xs:items-center gap-1 xs:gap-2 pl-5 sm:pl-6 text-[10px] sm:text-[11px] font-mono-code">
                          <span className="text-[#8E96A7] shrink-0 text-[10px]">
                            Evidence:
                          </span>
                          <span className="text-[#9BA3B4] bg-white/5 px-2 py-0.5 rounded break-words leading-relaxed text-[10px] sm:text-[11px]">
                            {skill.evidence}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Category footer */}
              <div className="mt-5 pt-3.5 border-t border-white/[0.06] flex flex-col xs:flex-row items-start xs:items-center justify-between gap-1 text-[10px] sm:text-[11px] font-mono-code text-[#8E96A7]">
                <span className="break-words">Completed training tracks</span>
                <span className="text-[#CEFF00] shrink-0 font-semibold">{group.skills.length} Demonstrated Areas</span>
              </div>

            </div>
          ))}
        </div>
        )}

      </div>
    </section>
  );
}

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUpRight, CheckCircle2, Clock, Globe, Download } from 'lucide-react';
import { portfolioData } from '../data/portfolioData';
import RobotTalk from './RobotTalk';
import RobotHome from '../robot/RobotHome';
import HeroFloor from './HeroFloor';

const cairoFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });

/** Live local time in Alexandria (Africa/Cairo), refreshed every 30 s. */
function useCairoTime() {
  const [now, setNow] = useState(() => cairoFmt.format(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(cairoFmt.format(new Date())), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function Hero() {
  const cairoTime = useCairoTime();

  return (
    <section
      id="hero"
      data-robot-zone="hero"
      className="relative min-h-screen pt-24 sm:pt-28 pb-14 sm:pb-20 flex flex-col justify-center bg-tech-grid bg-radial-gradient overflow-hidden"
      aria-label="Introduction and Signature Showcase"
    >
      {/* Ambient glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-[#CEFF00]/[0.035] blur-[140px] pointer-events-none rounded-full" aria-hidden="true" />

      {/* Studio floor: one continuous surface under the whole hero (behind the content) */}
      <HeroFloor />

      <div className="max-w-7xl xl:max-w-[1400px] 2xl:max-w-[1536px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 w-full relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 xl:gap-12 items-center">
          
          {/* Bio & details */}
          <div className="lg:col-span-7 flex flex-col gap-5 sm:gap-6 text-left">
            
            {/* Role badge */}
            <div className="inline-flex items-center gap-1.5 sm:gap-2 self-start px-2.5 sm:px-3 py-1.5 rounded-full bg-[#161A23] border border-white/10 text-[10px] sm:text-xs font-mono-code text-[#CEFF00] max-w-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#CEFF00] animate-pulse shrink-0"></span>
              <span className="text-[#F3F5F9] font-medium sm:hidden">Frontend Engineer</span>
              <span className="text-[#8E96A7] sm:hidden">•</span>
              <span className="text-[#CEFF00] sm:hidden">React 19 & DSA</span>
              
              <span className="text-[#F3F5F9] font-medium hidden sm:inline">Creative Frontend Engineer</span>
              <span className="text-[#8E96A7] hidden sm:inline">//</span>
              <span className="hidden sm:inline">React 19 & Algorithmic Problem Solver</span>
            </div>

            {/* Phones: reserved resting slot for the robot, above the headline */}
            <div className="relative md:hidden -my-2 h-80">
              <RobotHome className="absolute inset-0" />
            </div>

            {/* Headline */}
            <h1 className="font-display-title text-[22px] min-[360px]:text-[26px] sm:text-5xl lg:text-5xl xl:text-6xl font-extrabold tracking-tight text-white leading-[1.2] sm:leading-[1.12] max-w-2xl xl:max-w-3xl break-words">
              <span data-robot-target data-robot-effect="decode">Thoughtful interfaces.</span> <br />
              <span className="text-[#CEFF00]" data-robot-target data-robot-effect="ripple">Precise engineering.</span>
            </h1>

            {/* Description */}
            <p className="text-xs sm:text-base lg:text-lg text-[#9BA3B4] max-w-xl xl:max-w-2xl font-normal leading-relaxed">
              <span className="sm:hidden">
                Hi, I'm <strong className="text-white font-semibold" data-robot-target data-robot-effect="underline">{portfolioData.developer.name}</strong>. Frontend Engineer working in <span className="text-white">React 19</span>, <span className="text-white">TypeScript</span> and <span className="text-white">TanStack Query</span>.
              </span>
              <span className="hidden sm:inline">
                Hi, I'm <strong className="text-white font-semibold" data-robot-target data-robot-effect="underline">{portfolioData.developer.name}</strong>. Computing & Data Science student at Alexandria University and Frontend Engineer specializing in <span className="text-white">React 19</span>, <span className="text-white">TypeScript</span>, and <span className="text-white">TanStack Query</span>, with 200+ algorithmic problems solved on Codeforces & LeetCode.
              </span>
            </p>

            {/* Location & time */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] sm:text-xs font-mono-code text-[#9BA3B4] py-2.5 border-y border-white/[0.06]">
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#CEFF00] shrink-0" aria-hidden="true" />
                <span>Alexandria, Egypt</span>
              </div>
              <span className="text-[#8E96A7] hidden sm:inline">•</span>
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#9BA3B4] shrink-0" aria-hidden="true" />
                <span>Local Time: <span className="text-white font-semibold">{cairoTime} <span className="text-[#8E96A7] font-normal">Cairo</span></span></span>
              </div>
              <span className="text-[#8E96A7] hidden sm:inline">•</span>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" aria-hidden="true" />
                <span className="text-[#F3F5F9]">Open to Roles & Internships</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 w-full sm:w-auto">
              <a
                href="#work"
                data-robot-target
                data-robot-effect="pulse"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#CEFF00] text-[#0A0C10] font-bold text-sm tracking-wide transition-all hover:bg-[#d8ff33] hover:shadow-[0_0_30px_rgba(206,255,0,0.4)] active:scale-[0.98] w-full sm:w-auto"
              >
                <span>Explore Live Projects</span>
                <ArrowDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>

              <a
                href="#contact"
                data-robot-target
                data-robot-effect="push"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#161A23] border border-white/10 text-white font-semibold text-sm hover:bg-[#1E2330] hover:border-white/20 transition-all active:scale-[0.98] w-full sm:w-auto"
              >
                <span>Contact Me</span>
                <ArrowUpRight className="w-4 h-4 text-[#9BA3B4] shrink-0" aria-hidden="true" />
              </a>

              <a
                href="/Eslam_Gamil_Ebrahim_CV.pdf"
                download="Eslam_Gamil_Ebrahim_CV.pdf"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-transparent border border-white/10 text-[#F3F5F9] font-semibold text-sm hover:border-[#CEFF00]/50 hover:text-[#CEFF00] transition-all active:scale-[0.98] w-full sm:w-auto"
                aria-label="Download CV (PDF)"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download CV</span>
              </a>
            </div>

            {/* Tech stack */}
            <div className="pt-2">
              <span className="text-xs font-mono-code uppercase tracking-wider text-[#8E96A7] block mb-2.5">
                Main Tech Stack:
              </span>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {[
                  'React 19', 
                  'TypeScript', 
                  'TanStack Query v5', 
                  'Tailwind CSS v4', 
                  'Framer Motion', 
                  'Zod', 
                  'React Router v7', 
                  'Git'
                ].map((tech) => (
                  <span
                    key={tech}
                    className="px-2 sm:px-2.5 py-1 rounded-md bg-[#10131A] border border-white/[0.08] text-[11px] sm:text-xs font-mono-code text-[#9BA3B4] hover:text-[#CEFF00] hover:border-[#CEFF00]/30 transition-colors"
                  >
                    {tech}
                  </span>
                ))}
              </div>
              <div className="block sm:hidden pt-4">
                <RobotTalk />
              </div>
            </div>

          </div>

          {/* Desktop: the robot's resting slot (the 3D overlay itself is mounted once for the whole page) */}
          <div className="hidden md:flex lg:col-span-5 w-full max-w-full items-center justify-center">
            <div className="relative w-full max-w-[540px] h-[300px] lg:h-[620px]">
              <RobotHome className="absolute inset-0" />
            </div>
          </div>

        </div>

        {/* Scroll indicator */}
        <div className="mt-16 sm:mt-20 flex flex-col items-center justify-center gap-2 text-xs font-mono-code text-[#8E96A7]">
          <span className="uppercase tracking-widest text-[10px]">Scroll Down</span>
          <div className="w-5 h-8 rounded-full border border-white/20 flex items-start justify-center p-1">
            <span className="w-1 h-2 rounded-full bg-[#CEFF00] animate-bounce"></span>
          </div>
        </div>

      </div>
    </section>
  );
}

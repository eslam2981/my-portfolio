import { portfolioData } from '../data/portfolioData';

/**
 * Skill graph built from the site's own data (portfolioData.capabilities + projects):
 *  - one hub per capability category,
 *  - one node per skill,
 *  - a skill links to the projects that used it (by technology name or by the project named in its evidence),
 *  - two skills are linked when they were used together in at least two projects.
 */
const HUB_LABEL = {
  'Computer Science & Problem Solving': 'CS & Algorithms',
  'Front-End Core & Modern React': 'Front-End Core',
  'Styling & UI Systems': 'Styling & UI',
  'Tools, Routing & Delivery': 'Tools & Delivery',
};

const SKILL_LABEL = {
  '200+ Solved Algorithmic Problems': '200+ Problems',
  'Data Structures & Algorithms': 'DSA',
  'Object-Oriented Programming (OOP)': 'OOP',
  'JavaScript (ES6+)': 'JavaScript',
  'HTML5 & CSS3 Semantic Layouts': 'HTML5 & CSS3',
  'Tailwind CSS (v3 / v4)': 'Tailwind CSS',
  'Framer Motion & Micro-Interactions': 'Framer Motion',
  'HeroUI & Component Systems': 'HeroUI',
  'Responsive & Touch-First Design': 'Responsive UI',
  'React Router DOM v7': 'React Router',
  'Git, GitHub & Postman': 'Git & GitHub',
  'Vercel Cloud Deployment': 'Vercel',
  'DEPI & Route Academy': 'DEPI & Route',
};

function shortLabel(name) {
  if (SKILL_LABEL[name]) return SKILL_LABEL[name];
  const clean = name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  if (clean.length <= 16) return clean;
  return clean.split(/\s*(?:&|,)\s*/)[0];
}

const norm = (s) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\bv?\d+(\.\d+)*\+?\b/g, ' ')
    .replace(/[^a-z+#.]+/g, ' ')
    .trim();

const versions = (s) => s.match(/\d+/g) || [];

function sameTech(a, b) {
  const va = versions(a);
  const vb = versions(b);
  if (va.length && vb.length && !va.some((v) => vb.includes(v))) return false;
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return s.split(' ').length >= 2 && l.startsWith(s + ' ');
}

function projectKey(name) {
  return name.replace(/\s*\(.*?\)\s*/g, '').trim();
}

export function buildSkillGraph() {
  const projects = (portfolioData.projects || []).map((p) => ({
    id: p.id,
    name: projectKey(p.name),
    keys: [projectKey(p.name), projectKey(p.name).split(' ')[0]],
    tech: p.technologies || [],
  }));
  const extra = { id: 'portfolio', name: 'This portfolio', keys: ['Portfolio'], tech: [] };
  const all = [...projects, extra];

  const hubs = [];
  const skills = [];
  (portfolioData.capabilities || []).forEach((cat, ci) => {
    hubs.push({ id: `hub-${ci}`, kind: 'hub', name: cat.category, label: HUB_LABEL[cat.category] || shortLabel(cat.category), ci });
    cat.skills.forEach((sk) => {
      // every listed project is deployed on Vercel with its source on GitHub (see the Selected Work intro)
      const everywhere = /vercel|github/i.test(sk.name);
      const used = all.filter(
        (p) =>
          (everywhere && p !== extra) ||
          p.keys.some((k) => k.length > 3 && sk.evidence?.includes(k)) ||
          p.tech.some((t) => sameTech(t, sk.name)),
      );
      skills.push({
        id: `skill-${skills.length}`,
        kind: 'skill',
        ci,
        name: sk.name,
        label: shortLabel(sk.name),
        level: sk.level,
        evidence: sk.evidence,
        strong: sk.level === 'Strong',
        projects: used.map((p) => p.name),
        everywhere,
      });
    });
  });

  const nodes = [...hubs, ...skills];
  const edges = [];
  skills.forEach((s) => edges.push({ a: `hub-${s.ci}`, b: s.id, kind: 'hub' }));
  for (let i = 0; i < skills.length; i++)
    for (let j = i + 1; j < skills.length; j++) {
      const shared = skills[i].projects.filter((p) => skills[j].projects.includes(p) && p !== 'This portfolio');
      if (shared.length >= 2 && skills[i].ci !== skills[j].ci && !skills[i].everywhere && !skills[j].everywhere) edges.push({ a: skills[i].id, b: skills[j].id, kind: 'shared', shared });
    }

  // 3D layout: hubs on a tetrahedron, skills on a cap around their hub (deterministic)
  const tet = [
    [1, 1, 1],
    [-1, -1, 1],
    [-1, 1, -1],
    [1, -1, -1],
  ].map((v) => v.map((c) => c / Math.sqrt(3)));
  hubs.forEach((h, i) => {
    const d = tet[i % 4];
    h.pos = [d[0] * 1.25, d[1] * 0.8, d[2] * 1.25];
  });
  hubs.forEach((h, hi) => {
    const mine = skills.filter((s) => s.ci === h.ci);
    const d = tet[hi % 4];
    // orthonormal basis around the hub direction
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nrm = (v) => {
      const l = Math.hypot(...v);
      return v.map((c) => c / l);
    };
    const u = nrm(cross(d, up));
    const w = nrm(cross(d, u));
    mine.forEach((s, k) => {
      const a = (k / mine.length) * Math.PI * 2 + hi * 0.7;
      const rad = 0.46 + (k % 2) * 0.1;
      const out = 0.28 + (k % 3) * 0.08;
      s.pos = [0, 1, 2].map((c) => h.pos[c] + d[c] * out + (u[c] * Math.cos(a) + w[c] * Math.sin(a)) * rad);
    });
  });

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const neighbours = Object.fromEntries(nodes.map((n) => [n.id, new Set()]));
  edges.forEach((e) => {
    neighbours[e.a].add(e.b);
    neighbours[e.b].add(e.a);
  });
  const idByName = Object.fromEntries(skills.map((s) => [s.name, s.id]));
  return { nodes, hubs, skills, edges, byId, neighbours, idByName, projects: all };
}

let cached = null;
/** The graph is pure data — built once and shared (graph canvas, info panel, list rows). */
export function getSkillGraph() {
  if (!cached) cached = buildSkillGraph();
  return cached;
}

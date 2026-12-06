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

  layoutGraph({ hubs, skills }, 2);

  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const neighbours = Object.fromEntries(nodes.map((n) => [n.id, new Set()]));
  edges.forEach((e) => {
    neighbours[e.a].add(e.b);
    neighbours[e.b].add(e.a);
  });
  const idByName = Object.fromEntries(skills.map((s) => [s.name, s.id]));
  return { nodes, hubs, skills, edges, byId, neighbours, idByName, projects: all };
}

/**
 * Deterministic, overlap-free layout. Clusters sit on a 2×2 grid (wide boxes) or a tall 2×2 (narrow
 * boxes), facing the camera; skills fan out on an arc AWAY from the centre of the graph so every label
 * can be written outward (left clusters → labels on the left, right clusters → on the right).
 * Small z offsets give real depth/parallax without letting nodes slide over each other.
 * Mutates node.pos / node.out (unit 2D direction for the label) and returns the graph.
 */
const HUB_SLOT = [
  [-1, 1], // CS & Algorithms — top left
  [1, 1], // Front-End Core — top right
  [-1, -1], // Styling — bottom left
  [1, -1], // Tools — bottom right
];
export function layoutGraph(graph, aspect = 2) {
  const narrow = aspect < 1.3;
  graph.layout = narrow ? 'column' : 'grid';
  graph.hubs.forEach((h, i) => {
    const mine = graph.skills.filter((s) => s.ci === h.ci);
    const n = mine.length;
    if (narrow) {
      // phones: one column of clusters; skills split left / right, labels written outward
      h.pos = [0, (1.5 - i) * 1.3, 0];
      h.out = [0, 1];
      const left = Math.ceil(n / 2);
      mine.forEach((s, k) => {
        const onLeft = k < left;
        const m = onLeft ? left : n - left;
        const j = onLeft ? k : k - left;
        const t = m === 1 ? 0.5 : j / (m - 1);
        const dy = (0.5 - t) * 0.72;
        const dx = (onLeft ? -1 : 1) * (0.62 + 0.1 * (1 - Math.abs(t - 0.5) * 2));
        s.pos = [dx, h.pos[1] + dy, (k % 3 - 1) * 0.12];
        s.out = [onLeft ? -1 : 1, 0];
      });
      return;
    }
    const [cx, cy] = HUB_SLOT[i % 4];
    h.pos = [cx * 1.42, cy * 0.8, 0];
    h.out = [0, -1];
    // the fan opens away from the graph centre
    const centre = Math.atan2(cy * 0.55, cx);
    const span = Math.PI * 1.12;
    mine.forEach((s, k) => {
      const t = n === 1 ? 0.5 : k / (n - 1);
      const a = centre - span / 2 + span * t;
      const r = 0.56 * (k % 2 ? 1.08 : 0.94);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      s.pos = [h.pos[0] + dx * r, h.pos[1] + dy * r * 0.9, (k % 3 - 1) * 0.16];
      s.out = [dx, dy];
    });
  });
  return graph;
}

let cached = null;
/** The graph is pure data — built once and shared (graph canvas, info panel, list rows). */
export function getSkillGraph() {
  if (!cached) cached = buildSkillGraph();
  return cached;
}

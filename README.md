# Eslam Gamil — Frontend Developer

Personal portfolio of **Eslam Gamil Ebrahim**, Computing & Data Science student at Alexandria University and frontend engineer.

**Live:** https://eslam-gamil-portfolio.vercel.app/

Dark, minimal, developer-style site (background `#0A0C10`, accent lime `#CEFF00`) with real screenshots of live projects, case-study modals, a contact form that opens your email app, and an interactive 3D robot companion.

---

## Tech stack

- **React 19** + **Vite 8** (JSX)
- **Tailwind CSS v4** (CSS-first config in `src/index.css`)
- **React Router v7**
- **three.js** + **@react-three/fiber** for the robot (GLB compressed with meshopt)
- **vite-imagetools** — project screenshots are converted to WebP at build time
- **Lucide React** icons · Plus Jakarta Sans & JetBrains Mono

## Project structure

```
src/
  components/            page sections (Hero, Projects, Capabilities, Principles, About, Contact, …)
  components/projects/   project card + case-study parts
  data/portfolioData.js  all copy, projects and contact details in one place
  hooks/                 useScrollSpy, useEscapeKey, useIntroTimer
  robot/                 the 3D robot package (overlay, roaming brain, text effects, materials)
  pages/                 Home, NotFound
public/
  models/eslam-robot.glb            robot model (22 animation clips)
  images/eslam-robot-fallback.webp  static image for weak devices / reduced motion
  robots.txt, sitemap.xml
brand/og-image.jpg.b64   social preview (1200×630), written to /og.jpg at build time
```

## The robot

`RobotStage` mounts one transparent full-viewport canvas for the whole page. It is loaded only after the browser is idle, so it never delays the first paint.

- It lives in sections marked `data-robot-zone`: the hero (`hero`) and the contact section (`contact`). It leaves the hero as you scroll, stays away from *Selected Work*, and flies back in at *Contact* to point at the form.
- It rests in the visible `<RobotHome />` slot of its zone (on phones: the slot above the headline).
- It visits elements marked `data-robot-target` on its own and plays the text effect named in `data-robot-effect` (`decode`, `ripple`, `underline`, `pulse`, `push`, `bounce`, `highlight`, …). Effects only use transforms/opacity, always restore the original text, never change what screen readers hear, and are disabled with `prefers-reduced-motion`.
- It can be dragged, thrown and rotated; a gentle drop becomes its new home.
- Phones get a lighter render mode; devices without capable WebGL, data-saver users and reduced-motion users get the static image instead.

## Getting started

```bash
git clone https://github.com/eslam2981/my-portfolio.git
cd my-portfolio
npm ci
npm run dev      # local dev server
npm run build    # production build into dist/
npm run preview  # serve the production build
npm run lint
```

Deployed on **Vercel** (`vercel.json` adds the SPA rewrite and long-term caching for `/assets`).

## Contact

- **Email:** [eslamgamil214@gmail.com](mailto:eslamgamil214@gmail.com)
- **LinkedIn:** [eslam-gamil](https://www.linkedin.com/in/eslam-gamil)
- **GitHub:** [@eslam2981](https://github.com/eslam2981)
- **Location:** Alexandria, Egypt

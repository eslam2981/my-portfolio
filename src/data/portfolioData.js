export const portfolioData = {
  developer: {
    name: "Eslam Gamil Ebrahim",
    shortName: "Eslam Gamil",
    monogram: "EG // DEV",
    title: "Frontend Developer & CS Student",
    headline: "Interfaces built with care. Code that stays clean.",
    subheadline: "Computing & Data Science student at Alexandria University (GPA 3.66) and frontend developer. I build with React 19 and TypeScript, and I have solved 200+ algorithm problems on Codeforces and LeetCode.",
    location: "Alexandria, Egypt",
    timezone: "UTC+2 (EET)",
    phone: "+20 12 1173 5629",
    mainStack: ["React 19", "TypeScript", "TanStack Query v5", "Tailwind CSS v4", "Framer Motion", "Zod", "React Router v7", "Git"],
    education: {
      university: "Alexandria University",
      faculty: "Faculty of Computing and Data Science",
      department: "Data Science",
      timeline: "2024 – 2028",
      gpa: "3.66 (Excellent)",
      focus: "Data Structures, Algorithms, Object-Oriented Programming (OOP), Software Architecture"
    },
    certifications: [
      {
        institution: "Digital Egypt Pioneers Initiative (DEPI)",
        track: "React Frontend Track (2025)",
        year: "2025",
        description: "Intensive training in React and JavaScript, modern web standards, and UI/UX basics."
      },
      {
        institution: "Route Academy",
        track: "Front-End Development (React) Track",
        description: "Hands-on training in components, state management, and building React apps."
      }
    ],
    achievements: {
      problemSolving: "200+ algorithm problems solved on Codeforces and LeetCode",
      focusAreas: ["OOP", "Data Structures", "Algorithms", "REST API Consumption", "Unit Testing", "Agile Methodologies"]
    },
    status: {
      available: true,
      label: "Open to frontend roles and internships",
      type: "Remote / On-site / Hybrid"
    },
    contact: {
      email: "eslamgamil214@gmail.com",
      phone: "+20 12 1173 5629",
      github: "https://github.com/eslam2981",
      githubHandle: "@eslam2981",
      linkedin: "https://www.linkedin.com/in/eslam-gamil",
      linkedinHandle: "@eslam-gamil",
      location: "Alexandria, Egypt",
      hasCustomBackend: false
    }
  },

  projects: [
    {
      id: "freshcart", index: "04", name: "FreshCart", displayName: "FreshCart", year: "2026", badge: "Next.js store",
      tagline: "Grocery store with catalog, filters, cart and login",
      category: "E-commerce app",
      technologies: ["Next.js 16", "React 19", "TypeScript", "Tailwind CSS v4", "NextAuth"],
      status: "Live on Vercel", statusType: "live",
      description: "An online grocery store built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS v4: catalog with category and brand filters, search, sorting, pagination, product pages with reviews, a cart, and NextAuth login, all connected to a REST API.",
      highlights: ["Category, brand and sort filters with server-side pagination", "Product pages with image gallery and reviews", "Cart and authentication with NextAuth", "Typed API layer in TypeScript"],
      caseStudy: {
        summary: "A grocery store that puts the Next.js App Router, login, and a real REST API to work.",
        problem: "A store lives or dies on filtering: people need to find a product fast, trust the cart, and log in without friction.",
        role: "I built the whole frontend: pages, components, data fetching, login, and styling.",
        techDecisions: [], challenges: [],
        metrics: [],
        links: { code: "https://github.com/eslam2981/FreshCart-E-Commerce-App", demo: "https://fresh-cart-zone.vercel.app", isDemoPlaceholder: false }
      }
    },
    {
      id: "sphera-social",
      index: "01",
      name: "Sphera Social",
      displayName: "Sphera Social",
      displayTechnologies: ["React 19", "TypeScript", "Tailwind CSS v4", "TanStack Query v5", "Framer Motion", "HeroUI", "Zod", "React Hook Form", "React Router v7"],
      year: "2026",
      badge: "Social network",
      tagline: "A social network with instant likes, comments, and a feed that keeps loading",
      category: "Social network app",
      technologies: [
        "React 19", 
        "TypeScript", 
        "Tailwind CSS v4", 
        "TanStack Query v5", 
        "Framer Motion", 
        "HeroUI", 
        "React Hook Form", 
        "Zod", 
        "React Router v7", 
        "JWT Decode"
      ],
      status: "Live on Vercel",
      statusType: "live",
      description: "A social network built with React, TypeScript, and TanStack Query: JWT login, a feed that loads more as you scroll, posts with image uploads, likes and comments that update instantly, profiles with cover photos, friends, and a dark mode.",
      highlights: [
        "Feed that loads more as you scroll, cached with TanStack Query; likes react instantly",
        "JWT login, with forms validated by Zod and React Hook Form",
        "Reactions, threaded comments, follow and unfollow, and saved posts",
        "Profiles with cover photos, avatars, and each person's post history",
        "Dark mode that follows your system setting, with a manual switch"
      ],
      caseStudy: {
        summary: "I built Sphera to learn the hard parts of a social feed: likes and comments that feel instant, cache invalidation that does not go stale, and TypeScript types on every API payload.",
        problem: "On a social feed, any delay feels broken. Fetching the naive way gives you layout jumps, stale data, and scrolling that stutters on a phone.",
        role: "I designed the component structure, built the infinite feed with TanStack Query, styled it responsively with Tailwind v4 and HeroUI, and typed the API with strict TypeScript interfaces.",
        techDecisions: [
          {
            tech: "TanStack Query v5 & Axios",
            rationale: "Caching, background refetching, and optimistic likes and comments, so the UI answers the tap immediately instead of waiting on the network."
          },
          {
            tech: "TypeScript & Zod Validation",
            rationale: "Every API response is typed, and forms are validated before anything is sent, bad data gets caught at the door."
          },
          {
            tech: "Tailwind CSS v4 & Framer Motion",
            rationale: "Fast builds, small interactions that feel smooth, and theme switching without a heavy UI runtime."
          }
        ],
        challenges: [
          {
            challenge: "Keeping an endless feed light on memory",
            solution: "TanStack Query pages the feed in chunks, and feed items are recycled as they leave the screen, which keeps memory under 60MB on mobile."
          },
          {
            challenge: "Rolling back a like or comment that fails",
            solution: "Each mutation keeps the previous state, so if the request fails the UI rolls back cleanly and shows a toast explaining what happened."
          }
        ],
        metrics: [
          { label: "Deployment", value: "Live on Vercel" },
          { label: "Data Layer", value: "TanStack Query v5" },
          { label: "Types", value: "Strict TypeScript throughout" }
        ],
        links: {
          code: "https://github.com/eslam2981/Sphera-Social",
          demo: "https://sphera-social-amber.vercel.app",
          isDemoPlaceholder: false
        }
      }
    },
    {
      id: "baby-zone-store",
      index: "02",
      name: "Baby Zone (Rawaa Store)",
      displayName: "Baby Zone Store",
      displayTechnologies: ["React 19", "Tailwind CSS", "React Router v7", "Context API", "LocalStorage", "Lucide React"],
      year: "2026",
      badge: "Store + planning tools",
      tagline: "A baby and maternity store with a hospital-bag checklist and order tracking",
      category: "E-commerce app",
      technologies: [
        "React 19", 
        "JavaScript (ES6+)", 
        "Tailwind CSS", 
        "React Router DOM v7", 
        "Context API", 
        "LocalStorage Sync", 
        "Lucide React"
      ],
      status: "Live on Vercel",
      statusType: "live",
      description: "A store for baby and maternity products: 17 categories by age, a hospital-bag checklist that tracks your progress, order tracking in four stages, quick-view popups, and a cart that shows how close you are to free shipping.",
      highlights: [
        "Hospital-bag checklist with live progress, saved in the browser",
        "Order tracking in four stages: Ordered, Preparing, Out for Delivery, Delivered",
        "17 age categories, from newborn (0 months) to 6 years",
        "Cart drawer with a free-shipping progress bar and WhatsApp ordering"
      ],
      caseStudy: {
        summary: "Baby Zone is built for new parents: it sells baby products, and it helps you prepare, a hospital-bag checklist and order tracking sit next to the shop.",
        problem: "Shopping for a newborn means long checklists and guesswork: what goes in the hospital bag, and where is the order right now?",
        role: "I designed the responsive layout, built the checklist and its progress calculation, structured the category navigation, and made the order-tracking timeline.",
        techDecisions: [
          {
            tech: "React 19 & Context API",
            rationale: "Cart, wishlist, and the free-shipping threshold live in Context, no extra state library, no extra bundle weight."
          },
          {
            tech: "LocalStorage Synchronization",
            rationale: "The checklist and cart survive closing the tab, and nobody has to create an account to use them."
          },
          {
            tech: "Tailwind CSS & Mobile-First Rhythm",
            rationale: "Big, easy touch targets, because a parent holding a baby is using the phone one-handed."
          }
        ],
        challenges: [
          {
            challenge: "One progress number across three checklists",
            solution: "A selector adds up Mother, Baby, and Nursery into one percentage, while each list keeps its own progress."
          },
          {
            challenge: "Showing order status clearly",
            solution: "A step tracker component renders the shipment status, courier details, and timestamps from data, so each stage is just a state change."
          }
        ],
        metrics: [
          { label: "Deployment", value: "Live on Vercel" },
          { label: "Extra tools", value: "Hospital bag + tracking" },
          { label: "Catalog", value: "17 age categories" }
        ],
        links: {
          code: "",
          demo: "https://baby-zone-store.vercel.app",
          isDemoPlaceholder: false
        }
      }
    },
    {
      id: "nutriplan", index: "04", name: "NutriPlan", year: "2026", badge: "Recipes + nutrition",
      tagline: "Recipe discovery, nutrition estimates and a daily food log",
      category: "Frontend web app",
      technologies: ["JavaScript (ES6)", "Tailwind CSS v4", "TheMealDB API", "Open Food Facts API", "LocalStorage"],
      status: "Live demo", statusType: "live",
      description: "Find recipes, check the nutrition per serving, and look up packaged food by name or barcode. Plain JavaScript (ES6 modules and classes) with Tailwind CSS v4, data from TheMealDB and Open Food Facts, and a daily food log saved in your browser.",
      highlights: ["Recipe search and categories with step-by-step instructions", "Estimated calories and macros per serving", "Product search with Nutri-Score, Eco-Score and NOVA group", "Daily food log with progress bars saved in LocalStorage"],
      caseStudy: {
        summary: "Two public APIs and a modular, class-based JavaScript codebase, no framework.",
        problem: "Planning meals and checking a packaged food usually means bouncing between apps.",
        role: "I built the whole frontend: the modules, the API calls, the UI, and the local food log.",
        techDecisions: [], challenges: [], metrics: [],
        links: { code: "https://github.com/eslam2981/nutriplan-fitness", demo: "https://eslam2981.github.io/nutriplan-fitness/", isDemoPlaceholder: false }
      }
    },
    {
      id: "lens-studio", index: "05", name: "Lens Studio (Adasa Blog)", displayName: "Lens Studio",
      displayTechnologies: ["React 19", "Vite", "Tailwind CSS", "React Router DOM", "Vercel"], year: "2026", badge: "Photography blog",
      tagline: "An Arabic photography blog, right-to-left, with search and filters",
      category: "Frontend web app",
      technologies: ["React 19", "Vite", "Tailwind CSS", "React Router DOM"],
      status: "Live on Vercel", statusType: "live",
      description: "An Arabic photography blog in React and Tailwind CSS: dark theme, full right-to-left layout, search, category filters, grid or list view, pagination, a page for every article, and a custom 404.",
      highlights: ["Arabic throughout, right-to-left, dark theme", "Search and category filters, grid or list view", "Pagination and a route for every article"],
      caseStudy: {
        summary: "A React blog built around its articles: routing, filtering, and pagination on the client.",
        problem: "Readers need to browse and filter articles fast, in Arabic, right to left, without the layout fighting them.",
        role: "I built the whole frontend: components, routing, filtering, pagination, and styling.",
        techDecisions: [], challenges: [], metrics: [],
        links: { code: "https://github.com/eslam2981/lens-studio", demo: "https://lens-studio-alpha.vercel.app", isDemoPlaceholder: false }
      }
    }
  ],

  capabilities: [
    {
      category: "Computer Science & Problem Solving",
      summary: "From my degree at the Faculty of Computing & Data Science, and from competitive programming.",
      skills: [
        { name: "200+ algorithm problems solved", level: "Competitive programming", evidence: "Codeforces & LeetCode" },
        { name: "Data Structures & Algorithms", level: "Degree + practice", evidence: "Linked Lists, Trees, Search, Sort" },
        { name: "Object-Oriented Programming (OOP)", level: "Core", evidence: "Java University Management System" },
        { name: "C++ & Java", level: "Degree", evidence: "Alexandria University CS Curriculum" },
        { name: "Python", level: "Data + scripting", evidence: "Computing & Data Science Curriculum" }
      ]
    },
    {
      category: "Frontend core & React",
      summary: "React 19, TypeScript, and how I structure state.",
      skills: [
        { name: "React 19", level: "Strong", evidence: "Sphera Social, Baby Zone, FreshCart" },
        { name: "TypeScript", level: "Strong", evidence: "Sphera Social, typed API contracts, Zod" },
        { name: "TanStack Query v5", level: "Strong", evidence: "Sphera Social, infinite feed, cache, mutations" },
        { name: "JavaScript (ES6+)", level: "Strong", evidence: "DOM APIs, async code, closures, algorithms" },
        { name: "Semantic HTML5 & CSS3", level: "Strong", evidence: "Landmarks, responsive flexbox and grid" }
      ]
    },
    {
      category: "Styling & UI Systems",
      summary: "Tailwind CSS v4, component libraries, and responsive layouts.",
      skills: [
        { name: "Tailwind CSS (v3 / v4)", level: "Strong", evidence: "Sphera Social, Baby Zone, Portfolio" },
        { name: "Framer Motion & Micro-Interactions", level: "Strong", evidence: "Sphera Social, animations and feed" },
        { name: "HeroUI & Component Systems", level: "Strong", evidence: "Sphera Social, modals, dropdowns, nav" },
        { name: "Responsive, touch-first design", level: "Strong", evidence: "Tested from 320px phones to 4K" },
        { name: "Bootstrap 5", level: "From the diploma", evidence: "Route Academy responsive coursework" }
      ]
    },
    {
      category: "Tools, routing & shipping",
      summary: "Version control, routing, and getting sites live.",
      skills: [
        { name: "React Router DOM v7", level: "Strong", evidence: "Sphera Social and Baby Zone navigation" },
        { name: "Git, GitHub & Postman", level: "Strong", evidence: "github.com/eslam2981" },
        { name: "Deploying on Vercel", level: "Strong", evidence: "Live SPAs with route rewrites" },
        { name: "DEPI & Route Academy", level: "Certified", evidence: "MCIT DEPI (2025) & Route Diploma" }
      ]
    }
  ],

  principles: [
    {
      number: "01",
      title: "Algorithms first, then the UI",
      tagline: "My CS background shows up in how I structure state and data.",
      description: "200+ problems on Codeforces and LeetCode taught me to pick the right data structure before writing code. In the UI that means state shaped for the lookups it actually does, and no accidental O(n²) hiding in a render."
    },
    {
      number: "02",
      title: "Instant feedback, honest failures",
      tagline: "Optimistic updates and caching, and a clean rollback when the network says no.",
      description: "In Sphera Social a like appears the moment you tap, before the server answers. If the request fails, the UI rolls back and says so. Fast when it works, honest when it does not."
    },
    {
      number: "03",
      title: "Accessibility from the start",
      tagline: "Keyboard, contrast, and reduced motion are part of the design, not a patch.",
      description: "I check contrast against WCAG 2.2 AA, make sure everything works from the keyboard, keep heading order logical, and respect prefers-reduced-motion. It is much cheaper to build in than to bolt on."
    },
    {
      number: "04",
      title: "Code the next person can read",
      tagline: "Simple and readable beats clever and fragile.",
      description: "Code gets read far more than it gets written. Clear component boundaries and TypeScript types that explain themselves mean the next change, mine or someone else's, does not start with archaeology."
    },
    {
      number: "05",
      title: "Learn by shipping",
      tagline: "Every skill here came from a project that is live.",
      description: "Alexandria University, DEPI, and Route Academy gave me the structure; the projects gave me the judgment. I learn a tool by building something real with it and putting it online."
    }
  ],

  about: {
    lead: "Computing & Data Science student at Alexandria University (GPA 3.66) and frontend developer.",
    paragraphs: [
      "I study at the Faculty of Computing and Data Science, Alexandria University (2024–2028, GPA 3.66, Excellent). Data structures, algorithms, and OOP are my home ground, the frontend work sits on top of that, not instead of it.",
      "Alongside the degree I finished the DEPI React frontend track (2025), run by Egypt's Ministry of Communications, and frontend training at Route Academy. The degree taught me how things work; the training taught me how teams ship them.",
      "Competitive programming is the third leg: 200+ problems on Codeforces and LeetCode. It shows in the frontend work, thinking about re-renders, state shape, and cost before writing the component, in projects like Sphera Social, FreshCart, and Baby Zone."
    ],
    educationDetails: {
      university: "Alexandria University",
      faculty: "Faculty of Computing and Data Science",
      gpa: "3.66 / 4.00 (Grade: Excellent)",
      period: "2024 – 2028",
      highlights: [
        "Data structures and algorithm design",
        "OOP in Java, C++, and Python",
        "Databases and working with REST APIs",
        "Competitive programming: 200+ problems on Codeforces & LeetCode"
      ]
    },
    trainings: [
      {
        name: "Digital Egypt Pioneers Initiative (DEPI), MCIT Egypt",
        track: "React Frontend Track (2025)",
        focus: "Intensive training in modern React, JavaScript (ES6+), larger web apps, and UI/UX basics."
      },
      {
        name: "Route Academy",
        track: "Front-End Development (React) Track",
        focus: "Projects first: components, TypeScript, and state management learned by building."
      }
    ]
  }
};

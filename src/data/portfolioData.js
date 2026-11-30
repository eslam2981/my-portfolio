export const portfolioData = {
  developer: {
    name: "Eslam Gamil Ebrahim",
    shortName: "Eslam Gamil",
    monogram: "EG // DEV",
    title: "Front-End Developer & CS Student",
    headline: "Thoughtful interfaces. Precise engineering. Digital experiences that stand apart.",
    subheadline: "Computing & Data Science student at Alexandria University (GPA 3.66). Frontend engineer specializing in React 19, TypeScript, and modern web architectures with 200+ algorithmic problems solved on Codeforces & LeetCode.",
    location: "Alexandria, Egypt",
    timezone: "UTC+2 (EET)",
    phone: "+20 01211735629",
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
        description: "Completed intensive national initiative training in React, JavaScript, modern web standards, and UI/UX best practices."
      },
      {
        institution: "Route Academy",
        track: "Front-End Development (React) Track",
        description: "Hands-on component architecture, state management, and modern React application development."
      }
    ],
    achievements: {
      problemSolving: "Solved 200+ algorithmic problems on Codeforces and LeetCode",
      focusAreas: ["OOP", "Data Structures", "Algorithms", "REST API Consumption", "Unit Testing", "Agile Methodologies"]
    },
    status: {
      available: true,
      label: "Available for Front-End Roles & Internships",
      type: "Remote / On-site / Hybrid"
    },
    contact: {
      email: "eslamgamil214@gmail.com",
      phone: "+20 01211735629",
      github: "https://github.com/eslam2981",
      linkedin: "https://www.linkedin.com/in/eslam-gamil",
      location: "Alexandria, Egypt",
      hasCustomBackend: false
    }
  },

  projects: [
    {
      id: "freshcart", index: "04", name: "FreshCart", year: "2026", badge: "Next.js E-Commerce",
      tagline: "Grocery store with catalog, filters, cart and login",
      category: "Full E-Commerce Application",
      technologies: ["Next.js 16", "React 19", "TypeScript", "Tailwind CSS v4", "NextAuth"],
      status: "Live on Vercel", statusType: "live",
      description: "Online grocery store built with Next.js 16 (App Router), React 19, TypeScript and Tailwind CSS v4. Catalog with category and brand filters, search, sorting and pagination, product pages with reviews, cart, and NextAuth login, connected to a REST API.",
      highlights: ["Category, brand and sort filters with server-side pagination", "Product pages with image gallery and reviews", "Cart and authentication with NextAuth", "Typed API layer in TypeScript"],
      caseStudy: {
        summary: "A grocery storefront that exercises the Next.js App Router, authentication and a real REST API.",
        problem: "Shopping apps need fast filtering, a reliable cart and a clear login flow.",
        role: "Built the app end to end on the frontend: pages, components, data fetching, auth and styling.",
        techDecisions: [], challenges: [],
        metrics: [],
        links: { code: "https://github.com/eslam2981/FreshCart-E-Commerce-App", demo: "https://fresh-cart-zone.vercel.app", isDemoPlaceholder: false }
      }
    },
    {
      id: "sphera-social",
      index: "01",
      name: "Sphera Social",
      year: "2026",
      badge: "Flagship Social Network",
      tagline: "Modern Social Platform with Real-Time Interactions, Infinite Scroll & Optimistic Updates",
      category: "Full Social Network Application",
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
      description: "A feature-rich social media web application built with React, TypeScript, and TanStack Query. Features secure JWT authentication, infinite-scroll newsfeed, post creation with image uploads, real-time optimistic reactions, interactive comments, user profiles with cover banners, friend connection workflows, and full dark mode.",
      highlights: [
        "Infinite-scroll newsfeed with TanStack Query caching and optimistic UI reactions",
        "JWT authentication flow with client-side form validation using Zod and React Hook Form",
        "Interactive post reactions, nested comments thread, follow/unfollow and saved posts repository",
        "User profile views with cover banners, custom avatars, and personal post history",
        "First-class dark mode support with automatic system-preference detection and manual toggling"
      ],
      caseStudy: {
        summary: "Sphera Social was engineered to tackle real-world social feed challenges: zero perceived latency on likes/comments, efficient query invalidation, and strict TypeScript contracts across payloads.",
        problem: "Users expect instantaneous response when interacting with social feeds. Traditional client-side fetching leads to UI layout shifts, stale cache bugs, and laggy mobile scrolling.",
        role: "Frontend Engineer — Designed component hierarchy, implemented TanStack Query infinite feed queries, styled responsive layouts with Tailwind v4 & HeroUI, and enforced strict TypeScript interfaces.",
        techDecisions: [
          {
            tech: "TanStack Query v5 & Axios",
            rationale: "Automated caching, background refetching, and optimistic updates for likes and comments, delivering zero perceived latency."
          },
          {
            tech: "TypeScript & Zod Validation",
            rationale: "Ensured 100% type safety across API responses and validated complex user input forms before network transit."
          },
          {
            tech: "Tailwind CSS v4 & Framer Motion",
            rationale: "Achieved ultra-fast build times, smooth micro-interactions, fluid layout transitions, and seamless theme changes without heavy UI runtimes."
          }
        ],
        challenges: [
          {
            challenge: "Infinite Scrolling Memory & Re-render Optimization",
            solution: "Used TanStack Query infinite query pagination combined with virtualized feed item recycling to keep memory footprint under 60MB on mobile."
          },
          {
            challenge: "Optimistic Commenting & Reaction Synchronization",
            solution: "Engineered rollback handlers in mutation hooks so failed network calls seamlessly restore previous state with accessible toast warnings."
          }
        ],
        metrics: [
          { label: "Deployment", value: "Live on Vercel" },
          { label: "Data Layer", value: "TanStack Query v5" },
          { label: "Type Coverage", value: "100% Strict TypeScript" }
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
      year: "2026",
      badge: "E-Commerce & Interactive Utilities",
      tagline: "Comprehensive Kids & Maternity E-Commerce with Hospital Bag Checklist & Live Tracking",
      category: "Full E-Commerce Web Application",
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
      description: "A specialized kids and maternity e-commerce platform featuring 17 age-targeted product categories, an interactive Hospital Bag Checklist with live progress tracking, a 4-stage live order tracking system, quick-view product modals, and reactive cart management with free shipping progress meter.",
      highlights: [
        "Interactive Hospital Bag Checklist utility with live progress calculation and LocalStorage save",
        "Live 4-stage Order Tracking timeline (Ordered → Preparing → Out for Delivery → Delivered)",
        "Catalog system with 17 curated age stages from newborn (0m) to child (6y)",
        "Smart cart drawer with dynamic free-shipping progress meter and WhatsApp ordering integration"
      ],
      caseStudy: {
        summary: "Engineered specifically for expectant parents and families, Baby Zone solves both commercial shopping and parental preparation through tailored interactive utilities.",
        problem: "Parents shopping for newborns face overwhelming checklists and uncertainty about hospital preparation and shipment arrival timing.",
        role: "Frontend Engineer — Designed responsive layout, implemented hospital bag checklist calculator, structured category navigation, and built order tracking timeline.",
        techDecisions: [
          {
            tech: "React 19 & Context API",
            rationale: "Managed global cart, wishlist, and shipping threshold calculations with zero unnecessary bundle bloat."
          },
          {
            tech: "LocalStorage Synchronization",
            rationale: "Ensured checklist completion state and cart contents persist across browser tabs and sessions without forcing account login."
          },
          {
            tech: "Tailwind CSS & Mobile-First Rhythm",
            rationale: "Delivered tactile, accessible touch targets for busy parents using one-handed mobile devices."
          }
        ],
        challenges: [
          {
            challenge: "Checklist Progress Calculation Across Categories",
            solution: "Implemented an aggregate selector that calculates overall percentage while preserving distinct categories (Mother, Baby, Nursery)."
          },
          {
            challenge: "Real-Time Order Tracking Timeline",
            solution: "Built a declarative step tracker component that visualizes shipment status with dynamic courier details and timestamps."
          }
        ],
        metrics: [
          { label: "Deployment", value: "Live on Vercel" },
          { label: "Specialized Utilities", value: "Hospital Bag + Tracker" },
          { label: "Catalog Breadth", value: "17 Age Categories" }
        ],
        links: {
          code: "",
          demo: "https://baby-zone-store.vercel.app",
          isDemoPlaceholder: false
        }
      }
    },
    {
      id: "nutriplan", index: "04", name: "NutriPlan", year: "2026", badge: "Nutrition & Recipe App",
      tagline: "Recipe discovery, nutrition estimates and a daily food log",
      category: "Front-End Web Application",
      technologies: ["JavaScript (ES6)", "Tailwind CSS v4", "TheMealDB API", "Open Food Facts API", "LocalStorage"],
      status: "Live demo", statusType: "live",
      description: "Front-end web app for discovering recipes, estimating nutrition per serving and scanning packaged foods by name or barcode. Built with vanilla JavaScript (ES6 modules, OOP classes) and Tailwind CSS v4, using the TheMealDB and Open Food Facts APIs, with a LocalStorage food log.",
      highlights: ["Recipe search and categories with step-by-step instructions", "Estimated calories and macros per serving", "Product search with Nutri-Score, Eco-Score and NOVA group", "Daily food log with progress bars saved in LocalStorage"],
      caseStudy: {
        summary: "A front-end project that combines two public APIs with a modular, class-based JavaScript codebase.",
        problem: "Planning meals and checking packaged foods usually means switching between several apps.",
        role: "Built the whole front end: modules, API integration, UI and the local food log.",
        techDecisions: [], challenges: [], metrics: [],
        links: { code: "https://github.com/eslam2981/nutriplan-fitness", demo: "https://eslam2981.github.io/nutriplan-fitness/", isDemoPlaceholder: false }
      }
    },
    {
      id: "lens-studio", index: "05", name: "Lens Studio (Adasa Blog)", year: "2026", badge: "Photography Blog",
      tagline: "Arabic RTL photography blog with search, filters and article pages",
      category: "Front-End Web Application",
      technologies: ["React 18", "Vite", "Tailwind CSS", "React Router DOM"],
      status: "Live on Vercel", statusType: "live",
      description: "Arabic photography blog built with React and Tailwind CSS: dark theme, full RTL support, article search and category filters, grid and list views, pagination, dynamic article routes and a custom 404 page.",
      highlights: ["Full Arabic and RTL support with a dark theme", "Search and category filtering with grid and list views", "Pagination and dynamic routing for article pages"],
      caseStudy: {
        summary: "A content-driven React blog with client-side routing, filtering and pagination.",
        problem: "A photography blog needs fast browsing and filtering of articles, in Arabic and right to left.",
        role: "Built the whole front end: components, routing, filtering, pagination and styling.",
        techDecisions: [], challenges: [], metrics: [],
        links: { code: "https://github.com/eslam2981/lens-studio", demo: "https://lens-studio-alpha.vercel.app", isDemoPlaceholder: false }
      }
    }
  ],

  capabilities: [
    {
      category: "Computer Science & Problem Solving",
      summary: "Academic foundation from Faculty of Computing & Data Science and competitive programming.",
      skills: [
        { name: "200+ Solved Algorithmic Problems", level: "Competitive Programming", evidence: "Codeforces & LeetCode" },
        { name: "Data Structures & Algorithms", level: "Academic & Practical", evidence: "Linked Lists, Trees, Search, Sort" },
        { name: "Object-Oriented Programming (OOP)", level: "Core Foundation", evidence: "Java University Management System" },
        { name: "C++ & Java", level: "Academic Core", evidence: "Alexandria University CS Curriculum" },
        { name: "Python", level: "Data & Scripting", evidence: "Computing & Data Science Curriculum" }
      ]
    },
    {
      category: "Front-End Core & Modern React",
      summary: "Modern React 19, TypeScript, and state architectures.",
      skills: [
        { name: "React 19", level: "Strong", evidence: "Sphera Social, Baby Zone, FreshCart" },
        { name: "TypeScript", level: "Strong", evidence: "Sphera Social (100% typed contracts & Zod)" },
        { name: "TanStack Query v5", level: "Strong", evidence: "Sphera Social infinite feed, cache & mutations" },
        { name: "JavaScript (ES6+)", level: "Strong", evidence: "DOM APIs, Async, Closures, Algorithms" },
        { name: "HTML5 & CSS3 Semantic Layouts", level: "Strong", evidence: "Clean landmarks, responsive flexbox & grid" }
      ]
    },
    {
      category: "Styling & UI Systems",
      summary: "Tailwind CSS v4, component systems, and responsive design.",
      skills: [
        { name: "Tailwind CSS (v3 / v4)", level: "Strong", evidence: "Sphera Social, Baby Zone, Portfolio" },
        { name: "Framer Motion & Micro-Interactions", level: "Strong", evidence: "Sphera Social animations & feed" },
        { name: "HeroUI & Component Systems", level: "Strong", evidence: "Sphera Social modal, dropdown & nav components" },
        { name: "Responsive & Touch-First Design", level: "Strong", evidence: "Mobile-first testing (320px to 4K)" },
        { name: "Bootstrap 5", level: "Diploma Verified", evidence: "Route Academy responsive coursework" }
      ]
    },
    {
      category: "Tools, Routing & Delivery",
      summary: "Developer experience, version control, and production deployment.",
      skills: [
        { name: "React Router DOM v7", level: "Strong", evidence: "Sphera Social, Baby Zone SPA navigation" },
        { name: "Git, GitHub & Postman", level: "Strong", evidence: "Active GitHub profile (github.com/eslam2981)" },
        { name: "Vercel Cloud Deployment", level: "Strong", evidence: "Live deployed SPAs with SPA rewrites" },
        { name: "DEPI & Route Academy", level: "Certified Tracks", evidence: "MCIT DEPI (2025) & Route Diploma" }
      ]
    }
  ],

  principles: [
    {
      number: "01",
      title: "Algorithmic Rigor & Clean Structure",
      tagline: "Solid Computer Science fundamentals elevate frontend engineering.",
      description: "With 200+ solved problems on Codeforces & LeetCode and academic CS training at Alexandria University, I apply data structure efficiency, optimal time complexity, and clean OOP principles directly to UI state and data pipelines."
    },
    {
      number: "02",
      title: "Defensive State & Zero Perceived Latency",
      tagline: "Optimistic updates, smart query caching, and resilient error recovery.",
      description: "In Sphera Social, users expect instant feedback. Using TanStack Query, optimistic mutations, and defensive lifecycles, interfaces feel instantaneous while handling failures gracefully."
    },
    {
      number: "03",
      title: "Accessibility & Universal Usability",
      tagline: "The web is universal; interfaces must welcome everyone.",
      description: "Accessibility is not an afterthought added before launch. High-contrast typography (WCAG 2.2 AA), full keyboard navigability, logical heading semantics, and respect for prefers-reduced-motion are engineered from line one."
    },
    {
      number: "04",
      title: "Maintainable, Scalable Architecture",
      tagline: "Favor readable simplicity over clever, fragile abstractions.",
      description: "Code is read ten times more often than it is written. Clean component boundaries, self-documenting TypeScript contracts, and modular styling ensure that projects scale effortlessly."
    },
    {
      number: "05",
      title: "Continuous Hands-On Craftsmanship",
      tagline: "Learning through building real, tangible software.",
      description: "Formally structured through Alexandria University, the Digital Egypt Pioneers Initiative (DEPI), and Route Academy, my engineering philosophy is anchored in continuous building, benchmarking results, and raising the quality bar."
    }
  ],

  about: {
    lead: "Computing & Data Science student at Alexandria University (GPA 3.66) and Front-End Developer with strong Computer Science and Algorithmic foundations.",
    paragraphs: [
      "I am currently studying at the Faculty of Computing and Data Science, Alexandria University (2024–2028, GPA 3.66 - Excellent). My academic foundation in Data Structures, Algorithms, and Object-Oriented Programming gives me a technical depth that goes far beyond basic UI styling.",
      "To complement my academic studies with industry-standard engineering practices, I completed the intensive Digital Egypt Pioneers Initiative (DEPI) React Frontend Track (2025) backed by the Egyptian Ministry of Communications (MCIT), alongside specialized training at Route Academy. This dual foundation enables me to bridge theoretical computer science with modern React and TypeScript architecture.",
      "As a competitive programmer with over 200+ algorithmic problems solved across Codeforces and LeetCode, I approach frontend development with an algorithmic mindset: optimizing re-render lifecycles, managing complex client-side state, and building applications like Sphera Social, FreshCart, and Baby Zone Store."
    ],
    educationDetails: {
      university: "Alexandria University",
      faculty: "Faculty of Computing and Data Science",
      gpa: "3.66 / 4.00 (Grade: Excellent)",
      period: "2024 – 2028",
      highlights: [
        "Data Structures & Algorithm Design",
        "Object-Oriented Programming (Java, C++, Python)",
        "Database Systems & REST API Consumption",
        "Competitive Programming: 200+ Problems Solved on Codeforces & LeetCode"
      ]
    },
    trainings: [
      {
        name: "Digital Egypt Pioneers Initiative (DEPI) — MCIT Egypt",
        track: "React Frontend Track (2025)",
        focus: "Intensive training in modern React, JavaScript (ES6+), scalable web apps, and UI/UX best practices."
      },
      {
        name: "Route Academy",
        track: "Front-End Development (React) Track",
        focus: "Hands-on projects, component-based architecture, TypeScript, and modern state management."
      }
    ]
  }
};

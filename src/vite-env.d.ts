/// <reference types="vite/client" />
declare module '*?format=webp&quality=82' {
  const src: string;
  export default src;
}
declare module '*?format=webp&w=800&quality=82' {
  const src: string;
  export default src;
}

interface Window {
  requestIdleCallback?(callback: () => void, options?: { timeout: number }): number;
  cancelIdleCallback?(handle: number): void;
}

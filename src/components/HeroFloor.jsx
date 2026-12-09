/** Grounding floor for the hero robot: fine grid fading with distance, a soft
 *  lime hairline and a contact shadow under the robot. Its job is to ground
 *  the robot and give the hero depth — nothing decorative beyond that. */
export default function HeroFloor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] overflow-hidden">
      {/* glow pool where the hover emitter lands */}
      <div className="absolute left-1/2 bottom-[2%] h-[64%] w-[86%] -translate-x-1/2 rounded-[100%] bg-[#CEFF00]/[0.07] blur-2xl" />
      {/* fine grid, fading upward with distance */}
      <div
        className="absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_72%_95%_at_50%_100%,black_30%,transparent_78%)]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.055) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      {/* lime hairline — the floor edge */}
      <div className="absolute inset-x-[8%] bottom-[10px] h-px bg-gradient-to-r from-transparent via-[#CEFF00]/40 to-transparent" />
      {/* soft contact shadow under the robot */}
      <div className="absolute left-1/2 bottom-[4px] h-[24%] w-[52%] -translate-x-1/2 rounded-[100%] bg-black/55 blur-md" />
    </div>
  );
}

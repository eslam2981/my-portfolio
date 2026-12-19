/**
 * Full-width studio floor for the hero: ONE continuous dark glossy surface
 * under the whole section — not a patch under the robot. No grid squares,
 * no lime/yellow: a neutral dark sheen, a faint horizon edge, a soft
 * reflection streak and a contact shadow under the robot's home slot.
 * Its job is to ground the robot and give the hero depth.
 */
export default function HeroFloor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[30%] min-h-[200px] overflow-hidden">
      {/* floor surface: fades up into the background, darkens toward the bottom */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0C0E12]/85 to-[#101318]" />
      {/* horizon edge: one faint hairline across the full width */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.14] to-transparent" />
      {/* soft cool sheen on the floor, centred under the robot's home slot */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_90%_at_50%_100%,rgba(148,163,184,0.10),transparent_70%)] md:bg-[radial-gradient(ellipse_42%_90%_at_74%_100%,rgba(148,163,184,0.10),transparent_70%)] rtl:md:bg-[radial-gradient(ellipse_42%_90%_at_26%_100%,rgba(148,163,184,0.10),transparent_70%)]" />
      {/* reflection: a soft vertical streak under the robot, fading down */}
      <div className="absolute left-1/2 bottom-0 h-[85%] w-[160px] -translate-x-1/2 bg-gradient-to-b from-white/[0.05] to-transparent blur-xl md:left-[74%] rtl:md:left-[26%] md:w-[240px]" />
      {/* contact shadow under the robot */}
      <div className="absolute left-1/2 bottom-[5%] h-[30px] w-[200px] -translate-x-1/2 rounded-[100%] bg-black/60 blur-xl md:left-[74%] rtl:md:left-[26%] md:w-[300px]" />
    </div>
  );
}

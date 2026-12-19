/**
 * Hero studio scene: a cyclorama back wall + floor designed as ONE set —
 * same dark palette, same light, a soft cove where wall melts into floor —
 * so the hero reads as a real studio space behind the words, not a flat
 * page and not a pasted-on graphic.
 *
 * No geometric set pieces: depth comes only from light. A broad key-light
 * wash sits behind the robot's side (mirrored in RTL), an overhead softbox
 * falloff lights the top, and the floor carries a matching sheen plus the
 * robot's reflection + contact shadow (moved by the overlay, transform
 * only). Everything is static gradients — zero per-frame paint, no blur
 * filters, no parallax cost.
 */
export default function HeroFloor() {
  return (
    <div aria-hidden className="hero-studio pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* back wall: cyclorama falloff + key light behind the robot's side */}
      <div className="hero-studio-wall absolute inset-0" />

      {/* floor: one continuous surface under the whole hero */}
      <div className="hero-floor absolute inset-x-0 bottom-0 h-[36%] min-h-[230px] overflow-hidden">
        {/* floor body: darkens toward the viewer, melts into the wall cove */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0D1016]/85 to-[#171D29]" />
        {/* perspective sheen: light pooling on the surface, no hard seams */}
        <div className="hero-floor-plane absolute inset-x-[-30%] bottom-[-58%] h-[130%]" />
        {/* cove: the soft band of light where floor meets wall */}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/[0.07] via-white/[0.03] to-transparent" />
        {/* broad studio sheen across the surface */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_72%_95%_at_50%_108%,rgba(148,163,184,0.20),transparent_68%)]" />
        {/* reflection streak under the robot, following it (transform only) */}
        <div className="hero-floor-reflection absolute bottom-0 left-0 h-[88%] w-[190px] md:w-[260px]" />
        {/* contact shadow under the robot, following it (transform only) */}
        <div className="hero-floor-shadow absolute bottom-[4%] left-0 h-[34px] w-[210px] md:w-[320px] rounded-[100%]" />
        {/* side vignette so the floor edges fall off into the wall's dark */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(10,12,16,0.85),transparent_18%,transparent_82%,rgba(10,12,16,0.85))]" />
      </div>
    </div>
  );
}

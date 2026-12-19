/**
 * Hero studio scene: back wall + floor designed as ONE set — same dark
 * palette, same light, a clean horizon where they meet — so the robot
 * stands in a real studio instead of floating over a flat page with a
 * floor strip under it.
 *
 * The wall carries a soft light wash behind the robot's side (mirrored
 * in RTL) and falls off into vignette at the edges; the floor is a
 * perspective plane with studio seams converging to the horizon, a
 * sheen, and a reflection streak + contact shadow that follow the robot
 * (the overlay moves them by transform only). Everything is static
 * gradients: painted once, zero per-frame cost, no blur filters.
 */
export default function HeroFloor() {
  return (
    <div aria-hidden className="hero-studio pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* back wall: vertical falloff + light wash behind the robot's side */}
      <div className="hero-studio-wall absolute inset-0" />
      {/* floor: one continuous surface under the whole hero */}
      <div className="hero-floor absolute inset-x-0 bottom-0 h-[36%] min-h-[230px] overflow-hidden">
        {/* floor body: darkens toward the viewer, melts into the wall at the horizon */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0D1016]/85 to-[#171D29]" />
        {/* perspective plane: fine studio seams converging to the horizon */}
        <div className="hero-floor-plane absolute inset-x-[-30%] bottom-[-58%] h-[130%]" />
        {/* horizon: hairline + the soft band of light where floor meets wall */}
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.22] to-transparent" />
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white/[0.06] to-transparent" />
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

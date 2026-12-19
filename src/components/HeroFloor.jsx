/**
 * Studio floor under the whole hero: one continuous dark surface with
 * real depth — a perspective plane receding to a horizon line, a soft
 * studio sheen, and a reflection streak + contact shadow that follow
 * the robot as it roams (the overlay publishes --robot-floor-x / -k
 * on <html>; the defaults sit under the robot's home slot, mirrored
 * in RTL). Neutral dark with a whisper of lime in the reflection, so
 * text above it stays readable. Pure CSS: no extra render cost.
 */
export default function HeroFloor() {
  return (
    <div aria-hidden className="hero-floor pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[34%] min-h-[220px] overflow-hidden">
      {/* floor body: darkens toward the viewer, melts into the backdrop at the horizon */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0B0D11]/80 to-[#11141A]" />
      {/* perspective plane: fine studio seams converging to the horizon */}
      <div className="hero-floor-plane absolute inset-x-[-30%] bottom-[-58%] h-[130%]" />
      {/* horizon: hairline + the soft band of light where floor meets backdrop */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.16] to-transparent" />
      <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.045] to-transparent" />
      {/* broad studio sheen across the surface */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_95%_at_50%_108%,rgba(148,163,184,0.13),transparent_68%)]" />
      {/* reflection streak under the robot, following it */}
      <div className="hero-floor-reflection absolute bottom-0 h-[88%] w-[190px] md:w-[260px]" />
      {/* contact shadow under the robot, following it */}
      <div className="hero-floor-shadow absolute bottom-[4%] h-[34px] w-[210px] md:w-[320px] rounded-[100%]" />
      {/* side vignette so the floor edges fall off into the dark */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(10,12,16,0.85),transparent_18%,transparent_82%,rgba(10,12,16,0.85))]" />
    </div>
  );
}

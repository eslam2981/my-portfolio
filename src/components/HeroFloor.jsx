/**
 * Hero studio cyclorama: wall and floor are ONE continuous surface.
 * A single full-hero gradient runs from the dark back wall, through a
 * long curved cove, into a deep floor foreground — there is no floor
 * container edge, no horizon line and no seam anywhere. Depth comes
 * only from light: a broad key-light wash behind the robot's side
 * (mirrored in RTL), an overhead softbox falloff, and a wide
 * perspective sheen on the floor that fades out over a long distance
 * toward the cove. The robot's reflection + contact shadow follow it
 * by transform only. Everything is static gradients — zero per-frame
 * paint, no blur filters, no parallax cost.
 */
export default function HeroFloor() {
  return (
    <div aria-hidden className="hero-studio pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* the cyclorama itself: wall, cove and floor in one gradient */}
      <div className="hero-studio-wall absolute inset-0" />
      {/* deep floor sheen: a wide perspective surface whose far edge
          dissolves into the cove over a long fade — never a line */}
      <div className="hero-floor-plane absolute inset-x-[-25%] bottom-[-16%] h-[78%]" />
      {/* reflection streak under the robot, following it (transform only) */}
      <div className="hero-floor-reflection absolute bottom-0 left-0 h-[46%] w-[190px] md:w-[260px]" />
      {/* contact shadow under the robot, following it (transform only) */}
      <div className="hero-floor-shadow absolute bottom-[3%] left-0 h-[34px] w-[210px] md:w-[320px] rounded-[100%]" />
    </div>
  );
}

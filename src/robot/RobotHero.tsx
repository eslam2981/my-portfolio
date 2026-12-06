import RobotShell, { type RobotShellProps } from './RobotShell';

export type RobotHeroProps = Omit<RobotShellProps, 'mode'>;

/**
 * Hero robot (right column of the hero).
 * - floats (idle_float) with random idle variations every few seconds
 * - head + eye follow the mouse (damped)
 * - waves when hovered, plays a gesture on click
 * - scroll_exit is scrubbed by the hero's scroll progress (turns, tilts, rises out; reverses on scroll up)
 */
export default function RobotHero(props: RobotHeroProps) {
  return <RobotShell mode="hero" {...props} />;
}

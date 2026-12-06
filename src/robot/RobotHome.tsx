import type { HTMLAttributes } from 'react';

/**
 * Reserved resting slot for the robot. Place it where the robot should live (e.g. on phones, between the
 * badge and the <h1>). The robot rests centred inside this element's box; hide it with CSS (display:none)
 * where you don't want a slot and the robot falls back to its default home.
 *
 *   <RobotHome className="h-56 md:hidden" />
 */
export default function RobotHome(props: HTMLAttributes<HTMLDivElement>) {
  return <div data-robot-home aria-hidden {...props} />;
}

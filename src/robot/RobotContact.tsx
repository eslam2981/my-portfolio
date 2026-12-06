import RobotShell, { type RobotShellProps } from './RobotShell';

export type RobotContactProps = Omit<RobotShellProps, 'mode' | 'sectionRef'>;

/**
 * Contact robot. Hidden until its box is ~35% in view, then:
 * contact_enter (drops in, lands) -> point_form (points to the LEFT, toward the form, looks back at the visitor) -> nod,
 * then idle + mouse tracking + random variations (incl. pointing again now and then).
 * Put it to the RIGHT of the form. If your form is on the right, pass `mirror`.
 */
export default function RobotContact(props: RobotContactProps) {
  return <RobotShell mode="contact" {...props} />;
}

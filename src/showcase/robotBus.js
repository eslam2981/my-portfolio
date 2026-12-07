/**
 * Live handle to the robot overlay (set by RobotStage through the overlay's apiRef), so other
 * 3D pieces can follow it: the hero floor's light pool, the contact paper plane.
 * `current` is null until the robot has loaded (and stays null on the static fallback).
 */
export const robotApi = { current: null };

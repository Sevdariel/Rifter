import { Duration } from 'luxon';

/** Formats milliseconds-from-game-start as m:ss (or h:mm:ss past one hour). */
export function formatGameTime(ms: number): string {
  const duration = Duration.fromMillis(ms);
  return duration.as('hours') >= 1 ? duration.toFormat('h:mm:ss') : duration.toFormat('m:ss');
}

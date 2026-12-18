/**
 * Calculators behind the labs page. They are teaching tools: each formula is the textbook one, and
 * the numbers they produce are estimates for the inputs given, not measurements of any system.
 */

/** Little's law: L = λW. Average items in a system = arrival rate × average time each item spends. */
export function littlesLaw(arrivalsPerSecond: number, secondsInSystem: number): number {
  assertNonNegative({ arrivalsPerSecond, secondsInSystem });
  return arrivalsPerSecond * secondsInSystem;
}

/** Connections a pool needs for a request rate and latency, with headroom (Little's law applied to a pool). */
export function poolSize(requestsPerSecond: number, latencySeconds: number, headroom: number): number {
  assertNonNegative({ requestsPerSecond, latencySeconds, headroom });
  return Math.ceil(littlesLaw(requestsPerSecond, latencySeconds) * headroom);
}

/** Amdahl's law: speedup when a fraction p of the work parallelises across n cores. */
export function amdahlSpeedup(parallelFraction: number, cores: number): number {
  if (parallelFraction < 0 || parallelFraction > 1) throw new RangeError('parallelFraction must be between 0 and 1');
  if (!Number.isInteger(cores) || cores < 1) throw new RangeError('cores must be a whole number of at least 1');
  return 1 / (1 - parallelFraction + parallelFraction / cores);
}

/** Allowed downtime for an availability target, given as a percentage such as 99.9. */
export function downtimeBudget(availabilityPercent: number): { perMonthMinutes: number; perYearMinutes: number } {
  if (availabilityPercent <= 0 || availabilityPercent >= 100) throw new RangeError('availability must be between 0 and 100 exclusive');
  const unavailable = 1 - availabilityPercent / 100;
  const minutesPerYear = unavailable * 365.25 * 24 * 60;
  return { perMonthMinutes: minutesPerYear / 12, perYearMinutes: minutesPerYear };
}

/**
 * Exponential backoff with full jitter: the delay before retry `attempt` (0-based) is drawn
 * uniformly from [0, min(cap, base × 2^attempt)]. The ceiling is the longest possible wait and the
 * mean is half of it.
 */
export function backoffWindow(baseMs: number, capMs: number, attempt: number): { ceilingMs: number; meanMs: number } {
  assertNonNegative({ baseMs, capMs, attempt });
  const ceilingMs = Math.min(capMs, baseMs * 2 ** attempt);
  return { ceilingMs, meanMs: ceilingMs / 2 };
}

/** Average and peak request rate from a daily volume, with a peak-to-average factor (for example 3). */
export function dailyToPeakPerSecond(requestsPerDay: number, peakToAverage: number): { average: number; peak: number } {
  assertNonNegative({ requestsPerDay, peakToAverage });
  const average = requestsPerDay / 86_400;
  return { average, peak: average * peakToAverage };
}

function assertNonNegative(values: Record<string, number>) {
  for (const [name, value] of Object.entries(values)) {
    if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be a finite number of at least 0`);
  }
}

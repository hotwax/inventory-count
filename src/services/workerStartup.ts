/** How long to wait before starting a worker again after its script failed to download. */
export const WORKER_RESTART_DELAY_MS = 2000;
/** Attempts after the first before giving up and leaving the counts pending on the device. */
export const WORKER_RESTART_ATTEMPTS = 2;

/**
 * True when a worker's error event means its script never loaded (a dropped connection while the browser
 * fetched it), not that code inside it threw. A script that fails to load fires a plain Event with no message
 * (Safari reported these as "worker crashed error=undefined"); an error thrown inside the worker is an
 * ErrorEvent with a message.
 */
export function isWorkerLoadFailure(event: Event | ErrorEvent | undefined): boolean {
  return !(event as ErrorEvent | undefined)?.message;
}

/** Describes a worker error for the log without the "undefined" a load failure used to print. */
export function describeWorkerError(event: Event | ErrorEvent | undefined): string {
  if(isWorkerLoadFailure(event)) {return "the worker script did not load";}
  const error = event as ErrorEvent;
  const where = error.filename ? ` (${error.filename}:${error.lineno}:${error.colno})` : "";

  return `${error.message}${where}`;
}

/**
 * Rejects when a call to a worker does not answer in time. A worker whose script never loaded leaves Comlink
 * calls waiting forever, which left a save spinning; with a limit the caller reports "waiting to sync" instead.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

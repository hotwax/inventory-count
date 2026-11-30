/**
 * True when a request never reached the server (the device lost its connection, or the request timed out),
 * as opposed to the server answering with an error. Store connections drop for a moment often enough that
 * these are retried and reported as a connection problem rather than as an app failure.
 */
export function isConnectionError(error: any): boolean {
  if(!error || error.response) {return false;}
  const code = error.code;
  const message = String(error.message || "");

  return code === "ERR_NETWORK" || code === "ECONNABORTED" || code === "ETIMEDOUT" ||
    message === "Network Error" || message.endsWith("Network Error") || /timeout/i.test(message);
}

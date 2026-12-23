import { createPoppy, discoveryPath, type Poppy, type PoppyOptions } from "poppy-core";

export type { PoppyOptions };

// MiniOxygen keeps the public request URL but replaces Host with its local socket.
function isLoopback(host: string) {
  const match = /^(?:127\.0\.0\.1|\[::1\]|localhost)(?::([1-9]\d{0,4}))?$/.exec(host);
  return match !== null && (!match[1] || Number(match[1]) <= 65535);
}

function handle(poppy: Poppy, request: Request) {
  const raw = request.headers.get("host");
  if (raw && isLoopback(raw.toLowerCase()) && !isLoopback(new URL(request.url).host)) {
    const headers = new Headers(request.headers);
    headers.delete("host");
    request = new Request(request.url, { method: request.method, headers });
  }
  const response = poppy.fetch(request);
  if (response?.status === 304) response.headers.delete("content-type");
  return response;
}

/** Run before your storefront handler. Returns undefined for paths you own. */
export function createPoppyHandler(options: PoppyOptions) {
  const poppy = createPoppy(options);
  return (request: Request) => handle(poppy, request);
}

/** Framework Mode server middleware. Each managed path must match a route, such as a splat. */
export function poppyMiddleware(options: PoppyOptions) {
  const poppy = createPoppy(options);
  return <T>({ request }: { request: Request }, next: () => T) => handle(poppy, request) ?? next();
}

/** Export as both loader and action on an explicit resource route. */
export function poppyLoader(options: PoppyOptions) {
  const poppy = createPoppy(options);
  return ({ request }: { request: Request }) => {
    const response = handle(poppy, request);
    if (response) return response;
    // Unlike middleware, a resource route must return a response even for an unmatched path.
    const missing = poppy.respond({ path: discoveryPath, method: request.method, host: null })!;
    return new Response(missing.body, missing);
  };
}

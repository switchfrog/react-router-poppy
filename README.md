# react-router-poppy

Publish [Personal Agent Protocol (Poppy 1.0)](https://personalagentprotocol.org/docs/1.0/spec) discovery (`/.well-known/poppy.json`) and [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728) OAuth protected-resource metadata (`/.well-known/oauth-protected-resource`) from React Router 7, React Router 8 (tested through 8.5.5), and Shopify Hydrogen storefronts.

```sh
npm install react-router-poppy
```

Built on [`poppy-core`](https://www.npmjs.com/package/poppy-core) for Node.js 22.18+, Cloudflare Workers, and Shopify Oxygen. Instead of a static `public/.well-known/poppy.json` that leaks production metadata on preview URLs, it checks `Host` per request and answers missing OAuth metadata probes with JSON `404` rather than an HTML catch-all.

## Hydrogen `server.ts` and Fetch entries

Create the handler once outside `fetch`. Pass your public domain without `https://` or `:443`. Leave out `manageOAuthRoute: true` if your app already serves `/.well-known/oauth-protected-resource`.

```ts
import { createPoppyHandler, type PoppyOptions } from "react-router-poppy";

const poppy = createPoppyHandler({
  organization: { name: "Example", domain: "example.com" },
  manageOAuthRoute: true,
} satisfies PoppyOptions);
```

Inside `fetch`, run `poppy(request)` after canonical host redirects and before opening sessions or creating the Hydrogen storefront context:

```ts
const discovery = poppy(request);
if (discovery) return discovery;
```

The same two lines work in any custom Fetch server in front of React Router. Unmanaged paths get `undefined`, so your routes and catch-alls run untouched.

### Check both routes locally

Send your configured `Host` header to your local dev server port (for example `3000` on Hydrogen or `5173` on Vite; if Vite rejects the custom host, start it with `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=example.com`):

```sh
curl -i -H 'Host: example.com' http://127.0.0.1:3000/.well-known/poppy.json
curl -i -H 'Host: example.com' http://127.0.0.1:3000/.well-known/oauth-protected-resource
```

The first request returns `200`:

```json
{
  "protocol_version": "1.0",
  "organization": { "name": "Example", "domain": "example.com" },
  "web": {}
}
```

The second returns `404` with `{"error":"not_found"}`. Personal agents probe `/.well-known/oauth-protected-resource` even when you only support signed-out browsing; a JSON `404` tells them there is no issuer, whereas a `200` rendering your homepage breaks metadata parsing.

Bare `localhost` requests and preview domains also get `404` because they do not match `example.com`. MiniOxygen is handled automatically: when MiniOxygen rewrites `Host` to its local loopback socket while `request.url` keeps your public store domain, `createPoppyHandler` matches the URL host. In production, preserve the incoming `Host` header; `X-Forwarded-Host` and `Forwarded` are ignored.

## React Router Framework Mode

If your deployment does not expose a custom Fetch entry, pick either resource routes or root server middleware. Discovery runs on the server at the origin root (`/.well-known/*`), so neither mode fits SPA Mode (`ssr: false`) or a non-root `basename` such as `"/shop"`. For those setups, run `createPoppyHandler` on the Worker or server in front of React Router.

### Resource routes (React Router 7 and 8)

Create `app/poppy.ts` outside `app/routes/` so `flatRoutes()` does not auto-register it under a second route ID, and export the handler as both `loader` and `action`:

```ts
// app/poppy.ts
import { poppyLoader, type PoppyOptions } from "react-router-poppy";

export const loader = poppyLoader({
  organization: { name: "Example", domain: "example.com" },
  manageOAuthRoute: true,
} satisfies PoppyOptions);

export const action = loader;
```

Wire the paths in `app/routes.ts` with `route` from `@react-router/dev/routes`. Omit the second line if your app owns the OAuth metadata route, and add routes for any path-scoped metadata you publish (such as `.well-known/oauth-protected-resource/mcp`):

```ts
route(".well-known/poppy.json", "poppy.ts"),
route(".well-known/oauth-protected-resource", "poppy.ts", { id: "poppy-oauth" }),
```

### Root middleware (React Router 7.15+ and 8)

React Router runs middleware only after matching a route (such as a `*` splat); unmatched paths return React Router's own `404` before middleware runs.

On React Router 8 (tested on `8.5.5`), server middleware and pass-through requests are always on. Omit `future.v8_middleware` and `future.v8_passThroughRequests` from `react-router.config.ts`, because React Router 8 rejects those removed v7 flags during the build.

On React Router 7.15+ (including Shopify Hydrogen, which currently peers on React Router 7), enable both flags in `react-router.config.ts`:

```ts
// react-router.config.ts (React Router 7.15+ only; omit future flags on React Router 8)
import type { Config } from "@react-router/dev/config";

export default {
  future: { v8_middleware: true, v8_passThroughRequests: true },
} satisfies Config;
```

`v8_passThroughRequests` stops Single Fetch from stripping `.data` ahead of middleware, preventing `/.well-known/poppy.json.data` from matching `poppy.json`. On React Router releases before 7.15, use `createPoppyHandler` or a resource route instead.

Put `poppyMiddleware` first in `app/root.tsx`, ahead of auth, session, and locale middleware:

```ts
// app/root.tsx
import { poppyMiddleware, type PoppyOptions } from "react-router-poppy";

export const middleware = [
  poppyMiddleware({
    organization: { name: "Example", domain: "example.com" },
    manageOAuthRoute: true,
  } satisfies PoppyOptions),
];
```

React Router may intercept `OPTIONS` on document routes before middleware runs. Use `createPoppyHandler` in your Fetch entry if you need every unsupported method to return the same JSON `405`.

## Advertising APIs, MCP, and OAuth

`react-router-poppy` only publishes public metadata; your storefront and APIs still issue and verify tokens. Never put secrets in `PoppyOptions`.

```ts
import { createPoppyHandler, type PoppyOptions } from "react-router-poppy";

export const poppy = createPoppyHandler({
  organization: {
    name: "Example",
    domain: "example.com",
    logo_uri: "https://example.com/logo.png",
  },
  web: {
    browser_session_endpoint: "https://example.com/poppy/join",
  },
  apis: [
    { type: "openapi", url: "https://api.example.com/openapi.json", description: "Look up orders" },
    { type: "mcp", url: "https://example.com/mcp", description: "Search the catalog" },
  ],
  oauth: {
    issuer: "https://accounts.example.com",
    scopes_supported: ["orders:read", "poppy:browser-sign-in"],
    scopes: {
      "orders:read": "Read order status and tracking",
      "poppy:browser-sign-in": "Browse signed in with the permissions you approve",
    },
    scope_hints: {
      "orders:read": { changes: "none", personal_data: true },
    },
    resourcePaths: ["/v1/orders"],
  },
} satisfies PoppyOptions);
```

With `oauth` configured, `manageOAuthRoute` defaults to `true`. `/.well-known/oauth-protected-resource` returns:

```json
{
  "resource": "https://example.com",
  "authorization_servers": ["https://accounts.example.com"],
  "scopes_supported": ["orders:read", "poppy:browser-sign-in"]
}
```

`createPoppyHandler` and `poppyMiddleware` also serve path-scoped RFC 9728 metadata automatically for same-host `mcp` APIs (here `/.well-known/oauth-protected-resource/mcp`) and any `oauth.resourcePaths` (`/.well-known/oauth-protected-resource/v1/orders`). Managed same-host MCP URLs must use a lowercase host without a query string or root trailing slash. List each protected resource URL (such as `https://example.com`, without a trailing slash) in your authorization server's `protected_resources` metadata.

## Options

`createPoppyHandler`, `poppyMiddleware`, and `poppyLoader` accept the same `PoppyOptions` from `poppy-core` and throw `PoppyConfigError` (a `TypeError` with `err.field`) at startup on invalid input:

```ts
interface PoppyOptions {
  organization: {
    name: string;
    domain: string; // dotted host or canonical IPv4; no scheme, path, localhost, or :443
    logo_uri?: string; // https:// URL
  };
  hosts?: readonly string[]; // replaces [organization.domain]; sets domain and resource per matched host
  enabled?: boolean; // default true; false returns JSON 404 on managed paths
  manageOAuthRoute?: boolean; // default true with oauth, false otherwise
  web?: {
    browser_session_endpoint?: string; // https:// base URL; no query or trailing slash
    unscoped?: boolean; // browser join grants full account access
    disabled?: boolean; // API/agent-only preference; requires apis or agent and no join URL
  };
  apis?: readonly {
    type: "openapi" | "mcp";
    url: string; // https:// URL
    description: string;
  }[];
  oauth?: {
    issuer: string; // exact https:// issuer URL; no query, fragment, or :443
    disabled?: boolean; // publish issuer identity while turning off agent sign-in
    scopes_supported?: readonly string[]; // requires manageOAuthRoute: true
    resourcePaths?: readonly string[]; // extra RFC 9728 subpaths, e.g. ["/v1/orders"]
    scopes?: Record<string, string>; // descriptions under auth.scopes in poppy.json
    scope_hints?: Record<string, {
      changes: "none" | "reversible" | "irreversible";
      personal_data: boolean;
    }>;
  };
  agent?: {
    protocols: readonly {
      type: string; // "poppy" endpoints omit query/trailing slash; "ucp" needs extensions.ucp
      endpoint: string;
      description: string;
      access?: "session" | "signed_in";
    }[];
  };
  tasks?: { endpoint: string };
  extensions?: Record<string, readonly { version: string; endpoint?: string; [key: string]: unknown }[]>;
  supported_versions?: Record<string, string>; // single-host alternate major.minor document URLs
  protocol_version?: "1.0";
}
```

Managed responses return `200`, `304` (`If-None-Match: *`), `404`, `405` (`Allow: GET, HEAD`), or `412` (non-`*` `If-Match`) with `Cache-Control: no-store`, `Vary: Host`, and `X-Content-Type-Options: nosniff`.

Check any local or deployed origin with [`poppy-conformance`](https://github.com/switchfrog/poppy-conformance):

```sh
npx poppy-conformance --url http://127.0.0.1:3000 --host example.com
```

## License

[MIT](https://github.com/switchfrog/react-router-poppy/blob/main/LICENSE)

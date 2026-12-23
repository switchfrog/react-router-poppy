import assert from "node:assert/strict";
import { request as send } from "node:http";
import { resolve } from "node:path";
import { test } from "node:test";
import { createMiniOxygen, Request as OxygenRequest } from "@shopify/mini-oxygen";
import { build } from "esbuild";
import { createRequestHandler } from "react-router";

const origin = "https://example.test";
const discovery = "/.well-known/poppy.json";
const metadata = "/.well-known/oauth-protected-resource";
const server = "fixture/build/server/index.js";

async function checkRoutes(fetch: (request: Request) => Promise<Response>, name: string) {
  const get = (path: string, init?: RequestInit) => fetch(new Request(origin + path, init));
  const document = await get(discovery + "?test");
  assert.equal(document.status, 200);
  assert.equal((await document.json()).organization.name, name);
  assert.equal(document.headers.get("set-cookie"), null);
  assert.equal(document.headers.get("x-content-type-options"), "nosniff");
  assert.match(document.headers.get("vary")!, /\bHost\b/i);
  assert.equal(document.headers.get("cache-control"), "no-store");

  const oauth = await get(metadata);
  assert.equal(oauth.status, 200, oauth.ok ? undefined : await oauth.text());
  assert.equal(oauth.headers.get("set-cookie"), "outer-session=1; HttpOnly");
  assert.equal(oauth.headers.get("cache-control"), "no-store");
  assert.equal((await oauth.json()).resource, origin);
  for (const path of [discovery, metadata]) {
    const head = await get(path, { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
    const post = await get(path, { method: "POST" });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get("allow"), "GET, HEAD");
    const denied = await fetch(new Request("https://preview.example.test" + path));
    assert.equal(denied.status, 404);
    assert.equal(denied.headers.get("cache-control"), "no-store");
    assert.deepEqual(await denied.json(), { error: "not_found" });
    assert.equal((await get(path, { headers: { "If-None-Match": "*" } })).status, 304);
    assert.equal((await get(path, { headers: { "If-Match": '"old"' } })).status, 412);
  }
  for (const path of ["/products/mug", metadata + "/mcp", discovery + "/"]) {
    const page = await get(path);
    assert.equal(await page.text(), "<h1>Storefront</h1>");
    assert.equal(page.headers.get("set-cookie"), "cart=123; HttpOnly");
  }
  const data = await get(discovery + ".data");
  assert.match(data.headers.get("content-type")!, /^text\/x-script/);
  assert.match(await data.text(), /Storefront/);
  assert.equal(await (await get("/cart", { method: "POST", body: "add" })).text(), "add");
}

test("React Router Framework Mode: root middleware and resource loader on Node", async () => {
  const app = await import(new URL("../" + server, import.meta.url).href);
  await checkRoutes(createRequestHandler(app, "production"), "Middleware");
});

test("Hydrogen Oxygen adapter on workerd: early Fetch response and app-owned OAuth", async (t) => {
  const bundle = await build({
    entryPoints: ["fixture/server.ts"],
    alias: { "virtual:react-router/server-build": resolve(server) },
    bundle: true,
    format: "esm",
    conditions: ["workerd", "worker"],
    write: false,
  });
  const worker = createMiniOxygen({
    host: "127.0.0.1",
    requestHook: null,
    workers: [
      {
        name: "store",
        modules: [{ type: "ESModule", path: "store.js", contents: bundle.outputFiles[0].text }],
      },
    ],
  });
  t.after(() => worker.dispose());
  const { workerUrl: address } = await worker.ready;
  const local = await worker.dispatchFetch(new OxygenRequest("http://example.test" + discovery));
  assert.equal(local.status, 200);
  assert.deepEqual(await local.json(), {
    protocol_version: "1.0",
    organization: { name: "Fetch", domain: "example.test" },
    web: {},
  });
  await checkRoutes(async (request) => {
    const { host, pathname, search } = new URL(request.url);
    const headers = { host, ...Object.fromEntries(request.headers) };
    const body = await request.text();
    return new Promise<Response>((resolve, reject) => {
      send(new URL(pathname + search, address), { method: request.method, headers }, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () =>
          resolve(
            new Response(data || null, {
              status: res.statusCode!,
              headers: res.headers as Record<string, string>,
            }),
          ),
        );
      })
        .on("error", reject)
        .end(body);
    });
  }, "Fetch");
});

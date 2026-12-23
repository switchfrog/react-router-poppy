export default function render(_request: Request, status: number, headers: Headers) {
  headers.set("Content-Type", "text/html");
  return new Response("<h1>Storefront</h1>", { status, headers });
}

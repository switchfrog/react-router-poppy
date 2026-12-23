export function loader() {
  return new Response("Storefront", { headers: { "Set-Cookie": "cart=123; HttpOnly" } });
}

export default function Store() {
  return null;
}

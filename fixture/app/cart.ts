export async function action({ request }: { request: Request }) {
  return new Response(await request.text());
}

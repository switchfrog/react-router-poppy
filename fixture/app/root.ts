import type { MiddlewareFunction } from "react-router";
import { poppyMiddleware } from "react-router-poppy";

export const middleware = [
  poppyMiddleware({ organization: { name: "Middleware", domain: "example.test" } }),
] satisfies MiddlewareFunction<Response>[];

export default function Root() {
  return null;
}

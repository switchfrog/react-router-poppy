import type { MiddlewareFunction } from "react-router";
import { poppyLoader } from "react-router-poppy";

export const middleware: MiddlewareFunction<Response>[] = [
  async (_, next) => {
    const response = await next();
    response.headers.append("Set-Cookie", "outer-session=1; HttpOnly");
    return response;
  },
];

export const loader = poppyLoader({
  organization: { name: "Store", domain: "example.test" },
  oauth: { issuer: "https://accounts.example.test" },
});
export const action = loader;

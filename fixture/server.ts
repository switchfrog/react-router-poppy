import { createStorefrontClient } from "@shopify/hydrogen";
import { createRequestHandler } from "@shopify/hydrogen/oxygen";
import { RouterContextProvider } from "react-router";
import { createPoppyHandler } from "react-router-poppy";
import * as build from "virtual:react-router/server-build";

const storefront = createRequestHandler({
  build,
  mode: "production",
  getLoadContext: () =>
    Object.assign(
      new RouterContextProvider(),
      createStorefrontClient({ storeDomain: "example.test", publicStorefrontToken: "fixture" }),
    ),
});
const poppy = createPoppyHandler({ organization: { name: "Fetch", domain: "example.test" } });

export default {
  fetch(request: Request) {
    return poppy(request) ?? storefront(request);
  },
};

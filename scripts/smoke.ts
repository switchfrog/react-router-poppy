import { createPoppyHandler, type PoppyOptions } from "react-router-poppy";

const config = {
  organization: { name: "Shop", domain: "shop.example", logo_uri: undefined },
  hosts: undefined,
  extensions: { "shop.example/gift": [{ version: "1", endpoint: undefined }] },
} satisfies PoppyOptions;
const response = createPoppyHandler(config)(
  new Request("https://shop.example/.well-known/poppy.json"),
);
if (response?.status !== 200 || (await response.json()).organization.name !== "Shop")
  throw new Error("Invalid discovery");

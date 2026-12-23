import { route } from "@react-router/dev/routes";

export default [
  route(".well-known/oauth-protected-resource", "metadata.ts"),
  route("cart", "cart.ts"),
  route("*", "store.ts"),
];

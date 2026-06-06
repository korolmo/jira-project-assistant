import { AsyncLocalStorage } from "node:async_hooks";

export type ForgeRequestContext = {
  apiBaseUrl: string;
  userToken: string;
};

const forgeRequestContext = new AsyncLocalStorage<ForgeRequestContext>();

export function runWithForgeRequestContext(
  context: ForgeRequestContext,
  callback: () => void,
) {
  forgeRequestContext.run(context, callback);
}

export function getForgeRequestContext(): ForgeRequestContext | undefined {
  return forgeRequestContext.getStore();
}

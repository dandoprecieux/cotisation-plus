import type { Request, Response } from "express";
import type { SsrPrefetch } from "../../client/src/ssr/prefetch";
import { appRouter } from "../routers";
import { createContext } from "./context";

export async function buildSsrPrefetch(req: Request, res: Response): Promise<SsrPrefetch> {
  const context = await createContext({ req, res } as never);
  const caller = appRouter.createCaller(context);
  return { publicCollection: (slug) => caller.collections.publicBySlug({ slug }) };
}

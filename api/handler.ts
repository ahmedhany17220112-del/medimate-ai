import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../server/routers";
import { createContext } from "../server/_core/context";
import { publicPlatformScript } from "../server/_core/publicConfig";

const app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get("/api/platform/config.js", (_req, res) => {
  res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
});

app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
  }),
);

// Vercel rewrites /api/* to this function; keep a catch-all so nested
// tRPC paths (e.g. /api/trpc/auth.me) are handled too.
app.use("/api", createExpressMiddleware({
  router: appRouter,
  createContext,
}));

export default app;

import "dotenv/config";
import express from "express";
import cors from "cors";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { registerPawaPayWebhook } from "../pawapayWebhook";
import { serveStatic } from "./vite";

export function createApp() {
  const app = express();

  // CORS
  const corsOptions = {
    origin: process.env.NODE_ENV === "production"
      ? true
      : ["http://localhost:3000", "http://localhost:5173", ".manuspre.computer", ".manus.computer"],
    credentials: true,
  };
  app.use(cors(corsOptions));

  // Body parsers
  app.use(express.json({ limit: "20mb" }));
  app.use(express.urlencoded({ limit: "20mb", extended: true }));

  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerPawaPayWebhook(app);

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  // Static files in production
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  }

  return app;
}

// Vercel serverless function export
export default createApp();

// Standalone server mode (local dev)
async function startServer() {
  const app = createApp();
  const { createServer } = await import("http");
  const net = await import("net");

  function isPortAvailable(port: number): Promise<boolean> {
    return new Promise(resolve => {
      const server = net.createServer();
      server.listen(port, () => { server.close(() => resolve(true)); });
      server.on("error", () => resolve(false));
    });
  }

  async function findAvailablePort(startPort: number = 3000): Promise<number> {
    for (let port = startPort; port < startPort + 20; port++) {
      if (await isPortAvailable(port)) return port;
    }
    throw new Error("No available port found");
  }

  const server = createServer(app);
  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);
  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);

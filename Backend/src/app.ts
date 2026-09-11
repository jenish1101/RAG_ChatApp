import cors from "cors";
import express from "express";
import { config } from "./config/index.js";
import { errorHandler } from "./middleware/error-handler.middleware.js";
import routes from "./routes/index.js";

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      framework: "langchain",
      chatModel: config.chatModel,
      embedModel: config.embedModel,
      pineconeIndex: config.pineconeIndexName,
    });
  });

  app.use("/api", routes);
  app.use(errorHandler);

  return app;
}

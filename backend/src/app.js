import express from "express";
import { config as loadConfig } from "./config.js";
import { connectDb } from "./db.js";
import { errorMiddleware, sendProblem, HttpError } from "./errors.js";
import { sessionMiddleware } from "./middleware/session.js";
import { createTokenCipher } from "./crypto/tokenCipher.js";
import { authRouter } from "./auth/routes.js";
import { createGithubAuth } from "./auth/github.js";
import { seedAdmin } from "./auth/seedAdmin.js";
import { createProjectService } from "./projects/projectService.js";
import { projectRouter } from "./projects/routes.js";
import { cloneRepository } from "./scans/cloner.js";
import { createProgressHub } from "./scans/progressHub.js";
import { createScanService } from "./scans/scanService.js";
import { scanRouter } from "./scans/routes.js";
import { createQualityService } from "./quality/qualityService.js";
import { qualityRouter } from "./quality/routes.js";
import { createChatService } from "./chat/chatService.js";
import { chatRouter } from "./chat/routes.js";
import { reportRouter } from "./reports/routes.js";
import { createDeveloperService } from "./developer/developerService.js";
import { proposalRouter } from "./developer/routes.js";

export function createApp(options = {}) {
  const settings = options.config ?? loadConfig();
  const cipher = createTokenCipher(settings.tokenKey);
  const quality = createQualityService();
  const hub = createProgressHub();
  const scans = createScanService({
    cipher,
    cloner: options.cloner ?? cloneRepository,
    hub,
    quality,
  });
  const chat = createChatService({ llm: options.llm });
  const developer = createDeveloperService({ cipher, publisher: options.publisher });
  const projects = createProjectService({ scans, chat, proposals: developer, cipher });
  const github = createGithubAuth({ settings, fetchImpl: options.fetchImpl ?? fetch });

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(sessionMiddleware());
  app.use(express.json({ limit: "32kb" }));
  app.use("/api/auth", authRouter({ github }));
  app.use("/oauth2", github.oauthRouter);
  app.use("/login/oauth2", github.callbackRouter);
  app.use("/api/projects/:projectId/scans", scanRouter(scans));
  app.use("/api/projects/:projectId/quality", qualityRouter(quality));
  app.use("/api/projects/:projectId/chat", chatRouter(chat));
  app.use("/api/projects/:projectId/report", reportRouter());
  app.use("/api/projects/:projectId/proposals", proposalRouter(developer));
  app.use("/api/projects", projectRouter(projects));
  app.use((req, res) => {
    sendProblem(res, req, new HttpError(404, "No encontrado", "No encontramos ese recurso.", "not_found"));
  });
  app.use(errorMiddleware);
  app.locals.context = { scans, settings, seedAdmin: () => seedAdmin(settings) };
  return app;
}

export async function boot(options = {}) {
  const settings = options.config ?? loadConfig();
  createTokenCipher(settings.tokenKey);
  await connectDb(settings.mongoUri);
  const app = createApp({ ...options, config: settings });
  await app.locals.context.scans.markInterrupted();
  await seedAdmin(settings);
  return app;
}

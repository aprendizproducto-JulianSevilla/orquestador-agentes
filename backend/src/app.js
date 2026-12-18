/**
 * Construye la aplicación Express y monta los routers de la API.
 * Aquí se instalan cookies de sesión, comprobaciones CSRF y errores problem+json.
 * En producción confía en el proxy de Render y permite el origen del frontend configurado.
 * Las pruebas inyectan suplentes del cloner Git, del branch publisher y del reloj.
 * @param {object} [options] Overrides opcionales del cloner, publisher y config.
 * @returns {import('express').Express} Aplicación lista para escuchar o para pruebas.
 */
import cors from "cors";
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
import { createChatIntake } from "./chat/intake.js";
import { intakeRouter } from "./chat/intakeRoutes.js";
import { chatRouter } from "./chat/routes.js";
import { sessionRouter } from "./chat/sessionRoutes.js";
import { reportRouter } from "./reports/routes.js";
import { createDeveloperService } from "./developer/developerService.js";
import { proposalRouter } from "./developer/routes.js";
import { panelRouter } from "./panel/routes.js";
import { createUserService } from "./users/userService.js";
import { userRouter } from "./users/routes.js";
import { createTaskService } from "./tasks/taskService.js";
import { taskRouter } from "./tasks/routes.js";
import { createAgentService } from "./agents/agentService.js";
import { agentRouter } from "./agents/routes.js";
import { auditRouter } from "./audit/routes.js";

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
  const intake = createChatIntake({ chat, scans });
  const developer = createDeveloperService({ cipher, publisher: options.publisher });
  const tasks = createTaskService({ developer });
  const projects = createProjectService({ scans, chat, proposals: developer, tasks, cipher });
  const agents = createAgentService({ cipher });
  const github = createGithubAuth({ settings, fetchImpl: options.fetchImpl ?? fetch });

  const app = express();
  app.disable("x-powered-by");
  if (settings.nodeEnv === "production") {
    app.set("trust proxy", 1);
  }
  app.use(cors({
    origin: settings.frontendUrl || "http://localhost:5173",
    credentials: true,
  }));
  app.use(sessionMiddleware());
  app.use(express.json({ limit: "32kb" }));
  app.use("/api/auth", authRouter({ github }));
  app.use("/oauth2", github.oauthRouter);
  app.use("/login/oauth2", github.callbackRouter);
  app.use("/api/projects/:projectId/scans", scanRouter(scans));
  app.use("/api/projects/:projectId/quality", qualityRouter(quality));
  app.use("/api/chat", intakeRouter(intake));
  app.use("/api/projects/:projectId/chat", chatRouter(chat, intake));
  app.use("/api/projects/:projectId/sessions", sessionRouter());
  app.use("/api/projects/:projectId/report", reportRouter());
  app.use("/api/projects/:projectId/proposals", proposalRouter(developer));
  app.use("/api/projects", projectRouter(projects));
  app.use("/api/panel", panelRouter());
  app.use("/api/users", userRouter(createUserService()));
  app.use("/api/tasks", taskRouter(tasks));
  app.use("/api/agents", agentRouter(agents));
  app.use("/api/audit", auditRouter());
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

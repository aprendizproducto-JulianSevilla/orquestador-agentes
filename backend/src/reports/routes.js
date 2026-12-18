/**
 * Rutas HTTP que devuelven el JSON del informe y la descarga en Markdown o PDF.
 * reportRouter no recibe argumentos y llama al servicio de informes directamente.
 * @returns {import('express').Router} Router montado bajo el proyecto.
 */
import { Router } from "express";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";
import { sendJson } from "../errors.js";
import { buildReport, downloadReport } from "./reportService.js";

export function reportRouter() {
  const router = Router({ mergeParams: true });

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await buildReport(req.params.projectId));
  }));

  router.get("/markdown", asyncHandler(async (req, res) => {
    await sendFile(req, res, "markdown");
  }));

  router.get("/pdf", asyncHandler(async (req, res) => {
    await sendFile(req, res, "pdf");
  }));

  return router;
}

async function sendFile(req, res, format) {
  const sessionId = req.session?._id ? `ses_${req.session._id}` : null;
  const download = await downloadReport(req.user, req.params.projectId, format, clientAddress(req), sessionId);
  res.status(200);
  res.set("Content-Type", download.mediaType);
  res.set("Content-Disposition", `attachment; filename="${download.filename.replaceAll('"', "")}"`);
  res.send(download.body);
}

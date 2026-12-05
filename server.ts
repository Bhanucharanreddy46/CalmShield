import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateAnalyzeInput } from "./src/lib/scamAnalyzer.ts";
import {
  analyzeWithGemini,
  GeminiAnalysisError,
} from "./src/server/geminiClient.ts";
import { createRateLimiter } from "./src/server/rateLimiter.ts";
import type { AnalyzeErrorResponse } from "./src/types/scam.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getClientIp(req: express.Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  const PORT = Number(process.env.PORT) || 3000;

  // Baseline security headers (omit X-Frame-Options to remain iframe-compatible)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), geolocation=(), microphone=(self)"
    );
    next();
  });

  // Limit JSON body size to safely accommodate base64 screenshots up to 5 MB
  app.use(express.json({ limit: "8mb" }));

  // Per-IP rate limiter for public /api/analyze requests (20 checks/min)
  const analyzeRateLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
  });

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Real-Time 3-Stage Anti-Fraud Psychological De-escalator API
  app.post("/api/analyze", async (req, res) => {
    const rateCheck = analyzeRateLimiter.check(getClientIp(req));
    if (!rateCheck.allowed) {
      res.setHeader("Retry-After", String(rateCheck.retryAfterSeconds));
      const payload: AnalyzeErrorResponse = {
        error: `Too many requests in a short time. Please wait ${rateCheck.retryAfterSeconds} seconds and tap Retry.`,
        code: "RATE_LIMITED",
        retryable: true,
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      };
      res.status(429).json(payload);
      return;
    }

    const validation = validateAnalyzeInput(req.body);
    if (!validation.valid) {
      const payload: AnalyzeErrorResponse = {
        error:
          validation.error ||
          "Please provide a message, transcript, or screenshot to check.",
        code: "INVALID_INPUT",
        retryable: false,
      };
      res.status(400).json(payload);
      return;
    }

    try {
      const analysis = await analyzeWithGemini({
        text: validation.sanitizedText,
        imageBase64: validation.sanitizedImageBase64,
        imageMimeType: validation.sanitizedImageMimeType,
      });
      res.json(analysis);
    } catch (error) {
      if (error instanceof GeminiAnalysisError) {
        if (error.retryAfterSeconds) {
          res.setHeader("Retry-After", String(error.retryAfterSeconds));
        }
        const payload: AnalyzeErrorResponse = {
          error: error.message,
          code: error.code,
          retryable: error.retryable,
          retryAfterSeconds: error.retryAfterSeconds,
        };
        res.status(error.statusCode).json(payload);
        return;
      }

      console.error(
        "CalmShield /api/analyze unexpected error:",
        error instanceof Error ? error.message : "Unknown error"
      );
      const payload: AnalyzeErrorResponse = {
        error:
          "Something went wrong while checking this message. Your input is still safe here — please tap Retry.",
        code: "UPSTREAM_ERROR",
        retryable: true,
      };
      res.status(502).json(payload);
    }
  });

  // Handle oversized payloads & malformed JSON cleanly
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && typeof err === "object" && "type" in err) {
        const errType = (err as { type?: string }).type;
        if (errType === "entity.too.large") {
          const payload: AnalyzeErrorResponse = {
            error:
              "The uploaded screenshot is too large. Please upload an image under 5 MB.",
            code: "PAYLOAD_TOO_LARGE",
            retryable: false,
          };
          res.status(413).json(payload);
          return;
        }
        if (errType === "entity.parse.failed") {
          const payload: AnalyzeErrorResponse = {
            error: "Invalid request format. Please refresh and try again.",
            code: "INVALID_INPUT",
            retryable: false,
          };
          res.status(400).json(payload);
          return;
        }
      }
      next(err);
    }
  );

  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CalmShield server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

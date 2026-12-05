import crypto from "node:crypto";
import OpenAI from "openai";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

const PORT = Number(process.env.PORT || 3000);
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const MCP_BEARER_TOKEN = process.env.MCP_BEARER_TOKEN;
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.2";

const ALLOWED_HOSTS = [
  "aipi-openai-mcp.onrender.com"
];

if (!OPENAI_API_KEY) {
  throw new Error("OPENAI_API_KEY is required");
}

if (!MCP_BEARER_TOKEN) {
  throw new Error("MCP_BEARER_TOKEN is required");
}

const openai = new OpenAI({
  apiKey: OPENAI_API_KEY
});

function safeEqual(a, b) {
  const aa = Buffer.from(a || "");
  const bb = Buffer.from(b || "");

  return (
    aa.length === bb.length &&
    crypto.timingSafeEqual(aa, bb)
  );
}

function createRequestId() {
  return crypto.randomUUID();
}

function safeLog(event, details = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    event,
    ...details
  }));
}

function buildServer() {
  const server = new McpServer({
    name: "aipi-openai-mcp",
    version: "0.2.0"
  });

  server.registerTool(
    "ask_openai",
    {
      description:
        "Ask OpenAI a general question. This proof of concept has no Brain v12 or Notion access.",

      inputSchema: z.object({
        question: z
          .string()
          .min(1)
          .max(4000)
          .describe("The user's question")
      })
    },

    async ({ question }) => {
      const requestId = createRequestId();
      const startedAt = Date.now();

      safeLog("tool_call_started", {
        requestId,
        tool: "ask_openai",
        questionLength: question.length,
        model: OPENAI_MODEL
      });

      try {
        const response = await openai.responses.create({
          model: OPENAI_MODEL,

          instructions:
            "Answer clearly and concisely. Do not claim access to Brain v12, Notion, private files, or personal memory.",

          input: question
        });

        const output =
          response.output_text ||
          "No text response returned.";

        safeLog("tool_call_succeeded", {
          requestId,
          tool: "ask_openai",
          durationMs: Date.now() - startedAt,
          outputLength: output.length
        });

        return {
          content: [
            {
              type: "text",
              text: output
            }
          ]
        };
      } catch (error) {
        safeLog("tool_call_failed", {
          requestId,
          tool: "ask_openai",
          durationMs: Date.now() - startedAt,
          errorType: error?.name || "UnknownError",
          status: error?.status || null
        });

        throw error;
      }
    }
  );

  return server;
}

const app = createMcpExpressApp({
  host: "0.0.0.0",
  allowedHosts: ALLOWED_HOSTS
});

const handler = toNodeHandler(
  createMcpHandler(buildServer)
);

app.get("/health", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "aipi-openai-mcp",
    version: "0.2.0"
  });
});

app.all(
  "/mcp",

  (req, res, next) => {
    const requestId = createRequestId();
    const startedAt = Date.now();
    const auth = req.get("authorization") || "";
    const expected = `Bearer ${MCP_BEARER_TOKEN}`;

    req.safeRequestId = requestId;
    req.safeStartedAt = startedAt;

    if (!safeEqual(auth, expected)) {
      safeLog("mcp_request_rejected", {
        requestId,
        method: req.method,
        path: req.path,
        reason: "invalid_authorization"
      });

      return res.status(401).json({
        error: "unauthorized",
        requestId
      });
    }

    safeLog("mcp_request_authorized", {
      requestId,
      method: req.method,
      path: req.path,
      mcpMethod: req.body?.method || null,
      mcpTool:
        req.body?.method === "tools/call"
          ? req.body?.params?.name || null
          : null,
      originPresent: Boolean(req.get("origin"))
    });

    res.on("finish", () => {
      safeLog("mcp_request_completed", {
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt
      });
    });

    next();
  },

  (req, res) => {
    void handler(req, res, req.body);
  }
);

app.listen(PORT, "0.0.0.0", () => {
  safeLog("service_started", {
    port: PORT,
    version: "0.2.0",
    allowedHosts: ALLOWED_HOSTS
  });
});

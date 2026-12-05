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

if (!OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is required");
if (!MCP_BEARER_TOKEN) throw new Error("MCP_BEARER_TOKEN is required");

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

function safeEqual(a, b) {
  const aa = Buffer.from(a || "");
  const bb = Buffer.from(b || "");
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}

function buildServer() {
  const server = new McpServer({ name: "aipi-openai-mcp", version: "0.1.0" });
  server.registerTool(
    "ask_openai",
    {
      description: "Ask OpenAI a general question. This proof of concept has no Brain v12 or Notion access.",
      inputSchema: z.object({
        question: z.string().min(1).max(4000).describe("The user's question")
      })
    },
    async ({ question }) => {
      const response = await openai.responses.create({
        model: OPENAI_MODEL,
        instructions: "Answer clearly and concisely. Do not claim access to Brain v12, Notion, private files, or personal memory.",
        input: question
      });
      return { content: [{ type: "text", text: response.output_text || "No text response returned." }] };
    }
  );
  return server;
}

const app = createMcpExpressApp({ host: "0.0.0.0" });
const handler = toNodeHandler(createMcpHandler(buildServer));

app.get("/health", (_req, res) => res.status(200).json({ ok: true, service: "aipi-openai-mcp" }));
app.all("/mcp", (req, res, next) => {
  const auth = req.get("authorization") || "";
  const expected = `Bearer ${MCP_BEARER_TOKEN}`;
  if (!safeEqual(auth, expected)) return res.status(401).json({ error: "unauthorized" });
  next();
}, (req, res) => void handler(req, res, req.body));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AIPI OpenAI MCP listening on port ${PORT}`);
});

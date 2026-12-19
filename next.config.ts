import type { NextConfig } from "next";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Reuse both Python development keys on the server only.
if (process.env.NODE_ENV === "development" && existsSync("rag_chatbot/.env")) {
  const keys = parseEnv(readFileSync("rag_chatbot/.env", "utf8"));
  for (const name of ["GEMINI_API_KEY_1", "GEMINI_API_KEY_2"]) {
    if (!process.env[name] && keys[name]) process.env[name] = keys[name];
  }
}

const nextConfig: NextConfig = {
  // Avoid exhausting Linux inotify watches on developer machines.
  ...(process.platform === "linux" && process.env.NODE_ENV === "development"
    ? { watchOptions: { pollIntervalMs: 1200 } }
    : {}),
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  outputFileTracingIncludes: {
    // Transformers.js resolves the native runtime dynamically on the server.
    "/api/v1/qa/chat": [
      "./node_modules/onnxruntime-node/package.json",
      "./node_modules/onnxruntime-node/dist/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/*",
      "./node_modules/onnxruntime-common/dist/cjs/**/*",
    ],
    "/api/v1/documents/[id]/download": ["./assets/**/*"],
  },
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    useTypeScriptCli: false,
    serverActions: {
      bodySizeLimit: "1mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

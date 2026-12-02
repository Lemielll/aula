import fs from "node:fs/promises";
import path from "node:path";

export function getRedisConfig() {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ""), token } : null;
}

export function getSupabaseConfig(tableEnvName, defaultTable) {
  const url = process.env.SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  const table = process.env[tableEnvName] || defaultTable;
  return url && key ? { url: url.replace(/\/+$/, ""), key, table } : null;
}

export function resolveLocalFilePath(customFilePath, defaultFilename) {
  if (customFilePath) return customFilePath;
  if (process.env.VERCEL) {
    return `/tmp/${defaultFilename}`;
  }
  return path.resolve(process.cwd(), "data", defaultFilename);
}

export async function readJsonListFromRedis(config, kvKey) {
  const response = await fetch(
    `${config.url}/get/${encodeURIComponent(kvKey)}`,
    {
      headers: { Authorization: `Bearer ${config.token}` },
    },
  );
  if (!response.ok) {
    throw new Error(`Redis read failed (HTTP ${response.status}).`);
  }
  const data = await response.json();
  if (!data?.result) return [];
  const parsed =
    typeof data.result === "string" ? JSON.parse(data.result) : data.result;
  return Array.isArray(parsed) ? parsed : [];
}

export async function writeJsonListToRedis(config, kvKey, entries) {
  const response = await fetch(
    `${config.url}/set/${encodeURIComponent(kvKey)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(entries)),
    },
  );
  if (!response.ok) {
    throw new Error(`Redis write failed (HTTP ${response.status}).`);
  }
}

export async function readJsonListFromFile(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export async function writeJsonListToFile(filePath, entries) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(entries, null, 2), "utf8");
}

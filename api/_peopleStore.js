import {
  getRedisConfig,
  readJsonListFromFile,
  readJsonListFromRedis,
  resolveLocalFilePath,
  writeJsonListToFile,
  writeJsonListToRedis,
} from "./_storageBackend.js";

const KV_USERS_KEY = "aula:users-directory:v1";

function normalizeUserEntry(input) {
  const webId = String(input?.webId || "").trim();
  if (!webId) {
    throw new Error("WebID is required.");
  }

  let parsed;
  try {
    parsed = new URL(webId);
  } catch {
    throw new Error("WebID must be a valid URL.");
  }
  if (
    parsed.protocol !== "https:" &&
    parsed.hostname !== "localhost" &&
    parsed.hostname !== "127.0.0.1"
  ) {
    throw new Error("WebID must use HTTPS.");
  }

  const fallbackName =
    parsed.hostname.split(".")[0] !== "www"
      ? parsed.hostname.split(".")[0]
      : parsed.hostname;

  return {
    webId: parsed.toString(),
    name: String(input?.name || "").trim() || fallbackName,
    avatarUrl: input?.avatarUrl || null,
    podUrl: input?.podUrl || null,
    updatedAt: new Date().toISOString(),
  };
}

export function createPeopleDirectoryStore(options = {}) {
  const redis = options.redis === undefined ? getRedisConfig() : options.redis;
  const filePath = resolveLocalFilePath(
    options.filePath,
    "aula-users-directory.json",
  );

  const storageMode = redis
    ? "upstash-kv"
    : process.env.VERCEL
      ? "ephemeral-tmp"
      : "local-file";

  async function readAll() {
    if (redis) return readJsonListFromRedis(redis, KV_USERS_KEY);
    return readJsonListFromFile(filePath);
  }

  async function writeAll(entries) {
    if (redis) return writeJsonListToRedis(redis, KV_USERS_KEY, entries);
    return writeJsonListToFile(filePath, entries);
  }

  async function listUsers({ query } = {}) {
    const entries = await readAll();
    const q = query ? String(query).trim().toLowerCase() : "";

    const filtered = entries.filter((entry) => {
      if (!q) return true;
      return `${entry.name || ""} ${entry.webId || ""}`
        .toLowerCase()
        .includes(q);
    });

    filtered.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")),
    );

    return { storageMode, users: filtered };
  }

  async function registerUser(input) {
    const entry = normalizeUserEntry(input);
    const entries = await readAll();
    const index = entries.findIndex((item) => item.webId === entry.webId);

    if (index >= 0) {
      entries[index] = {
        ...entries[index],
        ...entry,
        avatarUrl: entry.avatarUrl || entries[index].avatarUrl || null,
        podUrl: entry.podUrl || entries[index].podUrl || null,
      };
    } else {
      entries.unshift(entry);
    }

    await writeAll(entries);
    return { storageMode, user: entry };
  }

  return {
    storageMode,
    listUsers,
    registerUser,
  };
}

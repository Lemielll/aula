import {
  getRedisConfig,
  getSupabaseConfig,
  readJsonListFromFile,
  readJsonListFromRedis,
  resolveLocalFilePath,
  writeJsonListToFile,
  writeJsonListToRedis,
} from "./_storageBackend.js";

const KV_INDEX_KEY = "aula:forum-index:v1";

async function readFromSupabase(config) {
  const response = await fetch(
    `${config.url}/rest/v1/${encodeURIComponent(config.table)}?select=*&order=created_at.desc`,
    {
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(`Supabase read failed (HTTP ${response.status}).`);
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    forumUri: row.forum_uri,
    slug: row.slug,
    workId: row.work_id,
    isbn: row.isbn,
    title: row.title,
    bookTitle: row.book_title,
    bookCoverUrl: row.book_cover_url || null,
    description: row.description || "",
    creatorWebId: row.creator_web_id,
    createdAt: row.created_at,
    comments: Array.isArray(row.comments) ? row.comments : [],
  }));
}

async function upsertToSupabase(config, entry) {
  const response = await fetch(
    `${config.url}/rest/v1/${encodeURIComponent(config.table)}?on_conflict=forum_uri`,
    {
      method: "POST",
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify({
        forum_uri: entry.forumUri,
        slug: entry.slug,
        work_id: entry.workId,
        isbn: entry.isbn,
        title: entry.title,
        book_title: entry.bookTitle,
        book_cover_url: entry.bookCoverUrl || null,
        description: entry.description || "",
        creator_web_id: entry.creatorWebId,
        created_at: entry.createdAt,
        comments: entry.comments || [],
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Supabase write failed (HTTP ${response.status}).`);
  }
}

function normalizeEntry(input) {
  const workId = String(input.workId || "").trim();
  const forumUri = String(input.forumUri || "").trim();
  const title = String(input.title || "").trim();
  const bookTitle = String(input.bookTitle || "").trim();

  if (!workId || !/^OL\d+W$/i.test(workId)) {
    throw new Error("Valid Open Library WorkID (e.g. OL45804W) is required.");
  }
  if (!forumUri) {
    throw new Error("Forum Pod URI is required.");
  }
  let parsedUri;
  try {
    parsedUri = new URL(forumUri);
  } catch {
    throw new Error("Forum Pod URI must be a valid URL.");
  }
  if (
    parsedUri.protocol !== "https:" &&
    parsedUri.hostname !== "localhost" &&
    parsedUri.hostname !== "127.0.0.1"
  ) {
    throw new Error("Forum Pod URI must use HTTPS.");
  }
  if (!title) {
    throw new Error("Forum title is required.");
  }

  return {
    forumUri,
    slug: String(input.slug || "").trim(),
    workId: workId.toUpperCase(),
    isbn: String(input.isbn || "").trim(),
    title,
    bookTitle: bookTitle || "Untitled book",
    bookCoverUrl: input.bookCoverUrl || null,
    description: String(input.description || "").trim(),
    creatorWebId: String(input.creatorWebId || "").trim(),
    createdAt: input.createdAt || new Date().toISOString(),
    comments: Array.isArray(input.comments) ? input.comments : [],
  };
}

function normalizeComment(input) {
  const content = String(input?.content || "").trim();
  const authorWebId = String(input?.authorWebId || "").trim();
  if (!content) {
    throw new Error("Comment content cannot be empty.");
  }
  if (!authorWebId) {
    throw new Error("Author WebID is required.");
  }

  return {
    id: String(input.id || `comment-${Date.now()}`),
    authorWebId,
    createdAt: input.createdAt || new Date().toISOString(),
    content,
  };
}

export function createForumIndexStore(options = {}) {
  const redis = options.redis === undefined ? getRedisConfig() : options.redis;
  const supabase =
    options.supabase === undefined
      ? getSupabaseConfig("SUPABASE_FORUM_INDEX_TABLE", "forum_index")
      : options.supabase;
  const filePath = resolveLocalFilePath(
    options.filePath,
    "aula-forum-index.json",
  );

  const storageMode = redis
    ? "upstash-kv"
    : supabase
      ? "supabase"
      : process.env.VERCEL
        ? "ephemeral-tmp"
        : "local-file";

  async function readAll() {
    if (redis) return readJsonListFromRedis(redis, KV_INDEX_KEY);
    if (supabase) return readFromSupabase(supabase);
    return readJsonListFromFile(filePath);
  }

  async function writeAll(entries) {
    if (redis) return writeJsonListToRedis(redis, KV_INDEX_KEY, entries);
    return writeJsonListToFile(filePath, entries);
  }

  async function listForums({ workId, query, forumUri } = {}) {
    const entries = await readAll();
    const targetWorkId = workId ? String(workId).trim().toUpperCase() : "";
    const targetUri = forumUri ? String(forumUri).trim() : "";
    const q = query ? String(query).trim().toLowerCase() : "";

    const filtered = entries.filter((entry) => {
      if (targetUri && entry.forumUri !== targetUri) {
        return false;
      }
      if (targetWorkId && String(entry.workId).toUpperCase() !== targetWorkId) {
        return false;
      }
      if (q) {
        const haystack = [
          entry.title,
          entry.bookTitle,
          entry.isbn,
          entry.workId,
          entry.description,
          entry.creatorWebId,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });

    filtered.sort((a, b) =>
      String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
    );

    return { storageMode, forums: filtered };
  }

  async function registerForum(input) {
    const entry = normalizeEntry(input);

    if (supabase) {
      await upsertToSupabase(supabase, entry);
      return { storageMode, forum: entry };
    }

    const entries = await readAll();
    const existingIndex = entries.findIndex(
      (item) => item.forumUri === entry.forumUri,
    );

    let saved;
    if (existingIndex >= 0) {
      const existing = entries[existingIndex];
      saved = {
        ...existing,
        ...entry,
        comments: existing.comments?.length
          ? existing.comments
          : entry.comments,
      };
      entries[existingIndex] = saved;
    } else {
      saved = entry;
      entries.unshift(saved);
    }

    await writeAll(entries);
    return { storageMode, forum: saved };
  }

  async function addComment(forumUri, commentInput) {
    const targetUri = String(forumUri || "").trim();
    if (!targetUri) {
      throw new Error("Forum Pod URI is required.");
    }
    const comment = normalizeComment(commentInput);

    const entries = await readAll();
    const index = entries.findIndex((item) => item.forumUri === targetUri);
    if (index < 0) {
      throw new Error("Forum is not registered in the forum index.");
    }

    const existingComments = Array.isArray(entries[index].comments)
      ? entries[index].comments
      : [];
    const alreadyExists = existingComments.some((c) => c.id === comment.id);
    const updatedComments = alreadyExists
      ? existingComments
      : [...existingComments, comment];
    const updatedEntry = { ...entries[index], comments: updatedComments };

    if (supabase) {
      await upsertToSupabase(supabase, updatedEntry);
    } else {
      entries[index] = updatedEntry;
      await writeAll(entries);
    }

    return { storageMode, forum: updatedEntry, comment };
  }

  return {
    storageMode,
    listForums,
    registerForum,
    addComment,
  };
}

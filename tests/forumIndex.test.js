import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createForumIndexStore } from "../api/_forumIndexStore.js";
import { createForumIndexHandler } from "../api/forum-index.js";
import {
  createAndIndexForum,
  searchForumsByIsbn,
} from "../src/services/forumIndex.js";

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("forum index store registers WorkID -> forumUri mapping, filters by WorkID, and stores comments", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "aula-index-"));
  const filePath = path.join(tempDir, "forum-index.json");
  const store = createForumIndexStore({
    filePath,
    redis: null,
    supabase: null,
  });

  await store.registerForum({
    forumUri: "https://alice.example/aula/forums/fox-1.ttl",
    slug: "fox-1",
    workId: "OL45804W",
    isbn: "9780140328721",
    title: "Fox Discussion",
    bookTitle: "Fantastic Mr. Fox",
    creatorWebId: "https://alice.example/profile/card#me",
    createdAt: "2026-12-02T10:00:00.000Z",
  });

  await store.registerForum({
    forumUri: "https://bob.example/aula/forums/other-1.ttl",
    slug: "other-1",
    workId: "OL99999W",
    isbn: "9780141036144",
    title: "Other Book Discussion",
    bookTitle: "1984",
    creatorWebId: "https://bob.example/profile/card#me",
    createdAt: "2026-12-02T11:00:00.000Z",
  });

  const match = await store.listForums({ workId: "OL45804W" });
  assert.equal(match.forums.length, 1);
  assert.equal(
    match.forums[0].forumUri,
    "https://alice.example/aula/forums/fox-1.ttl",
  );

  const commentRes = await store.addComment(
    "https://alice.example/aula/forums/fox-1.ttl",
    {
      id: "c-1",
      authorWebId: "https://bob.example/profile/card#me",
      content: "Hello from Bob!",
    },
  );
  assert.equal(commentRes.forum.comments.length, 1);
  assert.equal(commentRes.forum.comments[0].content, "Hello from Bob!");

  await fs.rm(tempDir, { recursive: true, force: true });
});

test("createAndIndexForum and searchForumsByIsbn exchange ISBN for WorkID via Open Library and query the index", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "aula-handler-"));
  const store = createForumIndexStore({
    filePath: path.join(tempDir, "forum-index.json"),
    redis: null,
    supabase: null,
  });
  const handler = createForumIndexHandler(store);

  const openLibraryFetch = async (url) => {
    if (url.endsWith("/isbn/9780140328721.json")) {
      return jsonResponse({
        title: "Fantastic Mr. Fox",
        publish_date: "1988",
        works: [{ key: "/works/OL45804W" }],
      });
    }
    if (url.endsWith("/works/OL45804W.json")) {
      return jsonResponse({
        title: "Fantastic Mr. Fox",
        subjects: ["Children's stories", "Fantasy"],
        covers: [15152634],
      });
    }
    return jsonResponse({}, 404);
  };

  const indexFetch = async (url, options = {}) => {
    let statusCode = 200;
    const headers = {};
    let responseBody = "";
    const req = {
      url,
      method: options.method || "GET",
      body: options.body,
    };
    const res = {
      setHeader(k, v) {
        headers[k] = v;
      },
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        responseBody = JSON.stringify(payload);
      },
      end(body) {
        responseBody = body;
      },
    };
    Object.defineProperty(res, "statusCode", {
      get: () => statusCode,
      set: (v) => {
        statusCode = v;
      },
    });
    await handler(req, res);
    return new Response(responseBody, { status: statusCode, headers });
  };

  const created = await createAndIndexForum({
    webId: "https://alice.example/profile/card#me",
    isbn: "978-0-14-032872-1",
    title: "Bedah Buku Fantastic Mr. Fox",
    description: "Diskusi karakter",
    openLibraryFetch,
    indexFetch,
    createPodForum: async (webId, forumInput) => ({
      forumUri: "https://alice.example/aula/forums/bedah-buku.ttl",
      publicAccessConfigured: true,
      forum: {
        forumUri: "https://alice.example/aula/forums/bedah-buku.ttl",
        slug: "bedah-buku",
        ...forumInput,
        creatorWebId: webId,
        createdAt: "2026-12-02T12:00:00.000Z",
        comments: [],
      },
    }),
  });

  assert.equal(created.book.workId, "OL45804W");
  assert.equal(
    created.forum.forumUri,
    "https://alice.example/aula/forums/bedah-buku.ttl",
  );

  const search = await searchForumsByIsbn("9780140328721", {
    openLibraryFetch,
    indexFetch,
  });
  assert.equal(search.book.workId, "OL45804W");
  assert.equal(search.forums.length, 1);
  assert.equal(search.forums[0].title, "Bedah Buku Fantastic Mr. Fox");

  await fs.rm(tempDir, { recursive: true, force: true });
});

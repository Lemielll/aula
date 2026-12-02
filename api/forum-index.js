import { createForumIndexStore } from "./_forumIndexStore.js";
import { readJsonBody, sendJson } from "./_httpUtils.js";

export function createForumIndexHandler(store = createForumIndexStore()) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    try {
      if (req.method === "GET") {
        const parsedUrl = new URL(req.url || "/", "http://localhost");
        const workId = parsedUrl.searchParams.get("workId") || undefined;
        const query = parsedUrl.searchParams.get("q") || undefined;
        const forumUri = parsedUrl.searchParams.get("forumUri") || undefined;
        const result = await store.listForums({ workId, query, forumUri });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST") {
        const body = await readJsonBody(req);
        if (body?.action === "comment") {
          const result = await store.addComment(body.forumUri, body.comment);
          sendJson(res, 201, result);
          return;
        }

        const result = await store.registerForum(body);
        sendJson(res, 201, result);
        return;
      }

      res.setHeader("Allow", "GET, POST");
      sendJson(res, 405, { error: "Method not allowed." });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Forum index request failed.";
      const isValidationError =
        /required|valid|empty|cannot|registered/i.test(message);
      sendJson(res, isValidationError ? 400 : 500, { error: message });
    }
  };
}

export default createForumIndexHandler();

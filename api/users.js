import { readJsonBody, sendJson } from "./_httpUtils.js";
import { createPeopleDirectoryStore } from "./_peopleStore.js";

export function createUsersHandler(store = createPeopleDirectoryStore()) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");

    try {
      if (req.method === "GET") {
        const parsedUrl = new URL(req.url || "/", "http://localhost");
        const query = parsedUrl.searchParams.get("q") || undefined;
        const result = await store.listUsers({ query });
        sendJson(res, 200, result);
        return;
      }

      if (req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await store.registerUser(body);
        sendJson(res, 201, result);
        return;
      }

      res.setHeader("Allow", "GET, POST");
      sendJson(res, 405, { error: "Method not allowed." });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Users directory failed.";
      const isValidationError = /required|valid|HTTPS/i.test(message);
      sendJson(res, isValidationError ? 400 : 500, { error: message });
    }
  };
}

export default createUsersHandler();

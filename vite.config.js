import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import forumIndexHandler from "./api/forum-index.js";
import usersHandler from "./api/users.js";

function mountJsonApiRoute(server, route, handler) {
  server.middlewares.use(route, (req, res, next) => {
    if (req.method !== "GET" && req.method !== "POST") {
      next();
      return;
    }
    handler(req, res).catch(next);
  });
}

function aulaDevApiPlugin() {
  return {
    name: "aula-dev-api",
    configureServer(server) {
      mountJsonApiRoute(server, "/api/forum-index", forumIndexHandler);
      mountJsonApiRoute(server, "/api/users", usersHandler);
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), aulaDevApiPlugin()],
});

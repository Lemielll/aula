import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPeopleDirectoryStore } from "../api/_peopleStore.js";
import { createUsersHandler } from "../api/users.js";
import { createBooksDataset } from "../src/services/solidBooks.js";
import {
  createFollowedPeopleDataset,
  fetchTargetBookshelf,
  normalizeWebId,
  readFollowedPeopleFromDataset,
  saveFollowedPeopleToPod,
} from "../src/services/solidPeople.js";

function responseFor(url, body, status = 200, headers = {}) {
  const response = new Response(body, { status, headers });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("normalizes valid HTTPS WebIDs and rejects non-HTTPS WebIDs", () => {
  assert.equal(
    normalizeWebId(" https://budi.solidcommunity.net/profile/card#me "),
    "https://budi.solidcommunity.net/profile/card#me",
  );
  assert.throws(() => normalizeWebId("http://example.com/profile#me"));
  assert.throws(() => normalizeWebId("not-a-url"));
});

test("round-trips followed people triples through /aula/follows/people.ttl dataset", () => {
  const ownerWebId = "https://andi.example/profile/card#me";
  const followed = [
    {
      webId: "https://budi.example/profile/card#me",
      name: "Budi Santoso",
      avatarUrl: "https://budi.example/avatar.png",
      podUrl: "https://budi.example/",
      followedAt: "2026-12-02T14:00:00.000Z",
    },
  ];

  const dataset = createFollowedPeopleDataset(ownerWebId, followed);
  const parsed = readFollowedPeopleFromDataset(dataset, ownerWebId);
  assert.deepEqual(parsed, followed);
});

test("updates /aula/follows/people.ttl when unfollowing a user", async () => {
  const ownerWebId = "https://andi.example/profile/card#me";
  const documentUrl = "https://andi.example/aula/follows/people.ttl";
  let storedTurtle;
  const methods = [];

  const mockFetch = async (url, options = {}) => {
    methods.push(options.method || "GET");
    if (!options.method || options.method === "GET") {
      return storedTurtle
        ? responseFor(url, storedTurtle, 200, { "Content-Type": "text/turtle" })
        : responseFor(url, null, 404);
    }
    if (options.method === "PUT") {
      storedTurtle = options.body;
      return responseFor(url, null, 201);
    }
    if (options.method === "PATCH") {
      return responseFor(url, null, 204);
    }
    return responseFor(url, null, 405);
  };

  await saveFollowedPeopleToPod(
    documentUrl,
    ownerWebId,
    [
      {
        webId: "https://budi.example/profile/card#me",
        name: "Budi",
        followedAt: "2026-12-02T14:00:00.000Z",
      },
    ],
    mockFetch,
  );
  await saveFollowedPeopleToPod(documentUrl, ownerWebId, [], mockFetch);

  assert.deepEqual(methods, ["GET", "PUT", "GET", "PATCH"]);
});

test("fetches a followed user's bookshelf from their Solid Pod", async () => {
  const targetWebId = "https://budi.example/profile/card#me";
  const booksUrl = "https://budi.example/aula/books.ttl";

  const profileTurtle = `
    @prefix foaf: <http://xmlns.com/foaf/0.1/> .
    @prefix pim: <http://www.w3.org/ns/pim/space#> .
    <${targetWebId}>
      a foaf:Person ;
      foaf:name "Budi" ;
      pim:storage <https://budi.example/> .
  `;

  let booksTurtle;
  const { saveSolidDatasetAt } = await import("@inrupt/solid-client");
  await saveSolidDatasetAt(
    booksUrl,
    createBooksDataset([
      {
        id: "book-budi-1",
        title: "Fantastic Mr. Fox",
        isbn: "9780140328721",
        workId: "OL45804W",
        year: 1988,
        genres: ["Fantasy"],
        genre: "Fantasy",
        watchNext: true,
        added: 1,
      },
    ]),
    {
      fetch: async (url, options = {}) => {
        if (options.method === "PUT") {
          booksTurtle = options.body;
          return responseFor(url, null, 201);
        }
        return responseFor(url, null, 404);
      },
    },
  );

  const mockFetch = async (url) => {
    if (url.startsWith("https://budi.example/profile/card")) {
      return responseFor(url, profileTurtle, 200, {
        "Content-Type": "text/turtle",
      });
    }
    if (url === booksUrl) {
      return responseFor(url, booksTurtle, 200, {
        "Content-Type": "text/turtle",
      });
    }
    return responseFor(url, null, 404);
  };

  const result = await fetchTargetBookshelf(targetWebId, mockFetch);
  assert.equal(result.profile.name, "Budi");
  assert.equal(result.books.length, 1);
  assert.equal(result.books[0].title, "Fantastic Mr. Fox");
});

test("reader directory registers and searches users by name or WebID", async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "aula-users-"));
  const store = createPeopleDirectoryStore({
    filePath: path.join(tempDir, "users.json"),
    redis: null,
  });
  const handler = createUsersHandler(store);

  const postReq = {
    method: "POST",
    url: "/api/users",
    body: {
      webId: "https://citra.example/profile/card#me",
      name: "Citra Lestari",
    },
  };
  let status = 200;
  let body = "";
  const makeRes = () => ({
    setHeader() {},
    status(c) {
      status = c;
      return this;
    },
    json(p) {
      body = JSON.stringify(p);
    },
    end(b) {
      body = b;
    },
  });

  await handler(postReq, makeRes());
  assert.equal(status, 201);

  await handler({ method: "GET", url: "/api/users?q=citra" }, makeRes());
  assert.equal(status, 200);
  const parsed = JSON.parse(body);
  assert.equal(parsed.users.length, 1);
  assert.equal(parsed.users[0].webId, "https://citra.example/profile/card#me");

  await fs.rm(tempDir, { recursive: true, force: true });
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  appendCommentToForumPod,
  createFollowedForumsDataset,
  createForumDataset,
  readFollowedForumsFromDataset,
  readForumFromDataset,
  slugifyForumTitle,
} from "../src/services/solidForums.js";

function responseFor(url, body, status = 200, headers = {}) {
  const response = new Response(body, { status, headers });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("slugifies forum titles into safe Pod paths", () => {
  assert.equal(
    slugifyForumTitle("Refleksi Sosial & Kolonialisme!"),
    "refleksi-sosial-kolonialisme",
  );
  assert.equal(slugifyForumTitle("   "), "forum");
});

test("round-trips forum metadata and comments through Solid Pod RDF dataset", () => {
  const forumUri = "https://example.pod/aula/forums/fantastic-mr-fox.ttl";
  const forum = {
    forumUri,
    slug: "fantastic-mr-fox",
    title: "Fantastic Mr. Fox Discussion",
    description: "Character and humor analysis",
    isbn: "9780140328721",
    workId: "OL45804W",
    bookTitle: "Fantastic Mr. Fox",
    bookCoverUrl: "https://covers.openlibrary.org/b/id/15152634-L.jpg",
    creatorWebId: "https://alice.example/profile/card#me",
    createdAt: "2026-12-02T12:00:00.000Z",
    comments: [
      {
        id: "c-1",
        authorWebId: "https://bob.example/profile/card#me",
        content: "Great chapter on the tunnel.",
        createdAt: "2026-12-02T12:05:00.000Z",
      },
    ],
  };

  const parsed = readForumFromDataset(createForumDataset(forum), forumUri);
  assert.deepEqual(parsed, forum);
});

test("appends a comment to an existing forum Pod resource via PATCH", async () => {
  const forumUri = "https://example.pod/aula/forums/test.ttl";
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

  // Seed initial forum turtle via solid-client saveSolidDatasetAt
  const { saveSolidDatasetAt } = await import("@inrupt/solid-client");
  await saveSolidDatasetAt(
    forumUri,
    createForumDataset({
      forumUri,
      slug: "test",
      title: "Test Forum",
      isbn: "9780140328721",
      workId: "OL45804W",
      bookTitle: "Fantastic Mr. Fox",
      creatorWebId: "https://alice.example/profile/card#me",
      createdAt: "2026-12-02T12:00:00.000Z",
      comments: [],
    }),
    { fetch: mockFetch },
  );

  const updated = await appendCommentToForumPod(
    forumUri,
    {
      id: "c-99",
      authorWebId: "https://bob.example/profile/card#me",
      content: "Cross-user comment",
      createdAt: "2026-12-02T12:10:00.000Z",
    },
    mockFetch,
  );

  assert.equal(updated.comments.length, 1);
  assert.equal(updated.comments[0].content, "Cross-user comment");
  assert.deepEqual(methods, ["PUT", "GET", "PATCH"]);
});

test("round-trips followed forums through /aula/follows/forums.ttl dataset", () => {
  const followed = [
    {
      forumUri: "https://alice.example/aula/forums/mr-fox.ttl",
      title: "Mr. Fox Book Club",
      workId: "OL45804W",
      isbn: "9780140328721",
      bookTitle: "Fantastic Mr. Fox",
      bookCoverUrl: "https://covers.openlibrary.org/b/id/15152634-L.jpg",
      creatorWebId: "https://alice.example/profile/card#me",
      followedAt: "2026-12-02T12:00:00.000Z",
    },
  ];

  const parsed = readFollowedForumsFromDataset(
    createFollowedForumsDataset(followed),
  );
  assert.deepEqual(parsed, followed);
});

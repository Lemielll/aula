import assert from "node:assert/strict";
import test from "node:test";
import {
  appendCommentReferenceToForumPod,
  createFollowedForumsDataset,
  createCommentDataset,
  createForumDataset,
  fetchForumFromPod,
  readFollowedForumsFromDataset,
  readCommentFromDataset,
  readForumFromDataset,
  saveCommentToAuthorPod,
  setForumClosedOnPod,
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
    closed: false,
    comments: [
      {
        id: "c-1",
        authorWebId: "https://bob.example/profile/card#me",
        content: "Great chapter on the tunnel.",
        createdAt: "2026-12-02T12:05:00.000Z",
      },
    ],
    commentRefs: [],
    unavailableCommentCount: 0,
  };

  const parsed = readForumFromDataset(createForumDataset(forum), forumUri);
  assert.deepEqual(parsed, forum);
});

test("stores comment references in the forum Pod via PATCH", async () => {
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

  const reference = {
    id: "c-99",
    commentUri: "https://bob.example/aula/comments/c-99.ttl",
    authorWebId: "https://bob.example/profile/card#me",
    createdAt: "2026-12-02T12:10:00.000Z",
  };
  const savedReference = await appendCommentReferenceToForumPod(
    forumUri,
    reference,
    mockFetch,
  );

  assert.deepEqual(savedReference, reference);
  assert.deepEqual(methods, ["PUT", "GET", "PATCH"]);
});

test("does not append comment references to a closed forum", async () => {
  const forumUri = "https://alice.example/aula/forums/closed.ttl";
  let storedTurtle;
  const methods = [];
  const mockFetch = async (url, options = {}) => {
    methods.push(options.method || "GET");
    if (options.method === "PUT") {
      storedTurtle = options.body;
      return responseFor(url, null, 201);
    }
    if (!options.method || options.method === "GET") {
      return responseFor(url, storedTurtle, 200, {
        "Content-Type": "text/turtle",
      });
    }
    return responseFor(url, null, 204);
  };
  const { saveSolidDatasetAt } = await import("@inrupt/solid-client");
  await saveSolidDatasetAt(
    forumUri,
    createForumDataset({
      forumUri,
      slug: "closed",
      title: "Closed Forum",
      creatorWebId: "https://alice.example/profile/card#me",
      closed: true,
    }),
    { fetch: mockFetch },
  );
  methods.length = 0;

  await assert.rejects(
    appendCommentReferenceToForumPod(
      forumUri,
      {
        id: "c-1",
        commentUri: "https://bob.example/aula/comments/c-1.ttl",
        authorWebId: "https://bob.example/profile/card#me",
        createdAt: "2026-12-02T12:10:00.000Z",
      },
      mockFetch,
    ),
    /forum is closed/i,
  );
  assert.deepEqual(methods, ["GET"]);
});

test("saves comment content to the author's Pod and publishes a forum reference", async () => {
  const authorWebId = "https://bob.example/profile/card#me";
  const forumUri = "https://alice.example/aula/forums/test.ttl";
  const authorProfile = `
    @prefix pim: <http://www.w3.org/ns/pim/space#> .
    <${authorWebId}> pim:storage <https://bob.example/> .
  `;
  const resources = new Map();
  const requests = [];
  const mockFetch = async (url, options = {}) => {
    const method = options.method || "GET";
    requests.push({ url, method, body: options.body });

    if (url.startsWith(authorWebId.split("#")[0]) && method === "GET") {
      return responseFor(url, authorProfile, 200, {
        "Content-Type": "text/turtle",
      });
    }

    if (url === forumUri) {
      if (method === "PUT") {
        resources.set(url, options.body);
        return responseFor(url, null, 201);
      }
      if (method === "GET") {
        return responseFor(url, resources.get(url), 200, {
          "Content-Type": "text/turtle",
        });
      }
      if (method === "PATCH") {
        return responseFor(url, null, 204);
      }
    }

    if (url.includes("/aula/comments/") && method === "PUT") {
      resources.set(url, options.body);
      return responseFor(url, null, 201);
    }

    return responseFor(url, null, 404);
  };

  await import("@inrupt/solid-client").then(({ saveSolidDatasetAt }) =>
    saveSolidDatasetAt(
      forumUri,
      createForumDataset({
        forumUri,
        slug: "test",
        title: "Test Forum",
        creatorWebId: "https://alice.example/profile/card#me",
        comments: [],
      }),
      { fetch: mockFetch },
    ),
  );

  const accessCalls = [];
  const result = await saveCommentToAuthorPod(
    authorWebId,
    forumUri,
    "A comment from Bob",
    mockFetch,
    async (resourceUri, access) => {
      accessCalls.push({ resourceUri, access });
    },
  );

  assert.match(result.comment.commentUri, /^https:\/\/bob\.example\/aula\/comments\/comment-/);
  assert.equal(result.comment.content, "A comment from Bob");
  assert.equal(accessCalls.length, 1);
  assert.deepEqual(accessCalls[0].access, {
    read: true,
    append: false,
    write: false,
    control: false,
  });
  assert.ok(resources.has(result.comment.commentUri));
  assert.ok(
    requests.some(
      (request) =>
        request.url === forumUri &&
        request.method === "PATCH" &&
        request.body.includes(result.comment.commentUri),
    ),
  );
});

test("round-trips an individual author's comment resource", () => {
  const commentUri = "https://bob.example/aula/comments/comment-c-1.ttl";
  const comment = {
    id: "c-1",
    authorWebId: "https://bob.example/profile/card#me",
    content: "A private-Pod-owned comment",
    createdAt: "2026-12-02T12:10:00.000Z",
  };
  const dataset = createCommentDataset(comment, "https://alice.example/forum.ttl");

  assert.deepEqual(readCommentFromDataset(dataset, commentUri), {
    ...comment,
    commentUri,
    forumUri: "https://alice.example/forum.ttl",
  });
});

test("loads referenced comments from their authors' Pods and reports inaccessible ones", async () => {
  const forumUri = "https://alice.example/aula/forums/test.ttl";
  const commentUri = "https://bob.example/aula/comments/comment-c-1.ttl";
  const resources = new Map();
  const mockFetch = async (url, options = {}) => {
    const method = options.method || "GET";
    if (method === "PUT") {
      resources.set(url, options.body);
      return responseFor(url, null, 201);
    }
    if (method === "GET" && resources.has(url)) {
      return responseFor(url, resources.get(url), 200, {
        "Content-Type": "text/turtle",
      });
    }
    if (method === "GET") {
      return responseFor(url, null, 404);
    }
    return responseFor(url, null, 204);
  };
  const { saveSolidDatasetAt } = await import("@inrupt/solid-client");
  await saveSolidDatasetAt(
    forumUri,
    createForumDataset({
      forumUri,
      slug: "test",
      title: "Test Forum",
      creatorWebId: "https://alice.example/profile/card#me",
      commentRefs: [
        {
          id: "c-1",
          commentUri,
          authorWebId: "https://bob.example/profile/card#me",
          createdAt: "2026-12-02T12:10:00.000Z",
        },
        {
          id: "c-2",
          commentUri: "https://citra.example/aula/comments/comment-c-2.ttl",
          authorWebId: "https://citra.example/profile/card#me",
          createdAt: "2026-12-02T12:11:00.000Z",
        },
      ],
    }),
    { fetch: mockFetch },
  );
  await saveSolidDatasetAt(
    commentUri,
    createCommentDataset(
      {
        id: "c-1",
        authorWebId: "https://bob.example/profile/card#me",
        content: "Comment from Bob",
        createdAt: "2026-12-02T12:10:00.000Z",
      },
      forumUri,
    ),
    { fetch: mockFetch },
  );

  const forum = await fetchForumFromPod(forumUri, mockFetch, mockFetch);

  assert.equal(forum.comments.length, 1);
  assert.equal(forum.comments[0].content, "Comment from Bob");
  assert.equal(forum.unavailableCommentCount, 1);
});

test("closing a forum removes public append access and records closed state", async () => {
  const creatorWebId = "https://alice.example/profile/card#me";
  const forumUri = "https://alice.example/aula/forums/test-forum.ttl";
  const profileTurtle = `
    @prefix pim: <http://www.w3.org/ns/pim/space#> .
    <${creatorWebId}> pim:storage <https://alice.example/> .
  `;
  const resources = new Map();
  const methods = [];
  const mockFetch = async (url, options = {}) => {
    methods.push(options.method || "GET");
    if (url.startsWith(creatorWebId.split("#")[0])) {
      return responseFor(url, profileTurtle, 200, {
        "Content-Type": "text/turtle",
      });
    }
    if (url === forumUri && options.method === "PUT") {
      resources.set(url, options.body);
      return responseFor(url, null, 201);
    }
    if (url === forumUri && (!options.method || options.method === "GET")) {
      return responseFor(url, resources.get(url), 200, {
        "Content-Type": "text/turtle",
      });
    }
    if (url === forumUri && options.method === "PATCH") {
      return responseFor(url, null, 204);
    }
    return responseFor(url, null, 404);
  };

  const { saveSolidDatasetAt } = await import("@inrupt/solid-client");
  await saveSolidDatasetAt(
    forumUri,
    createForumDataset({
      forumUri,
      slug: "test-forum",
      title: "Test Forum",
      creatorWebId,
      closed: false,
    }),
    { fetch: mockFetch },
  );

  const accessCalls = [];
  const updatedForum = await setForumClosedOnPod(
    creatorWebId,
    forumUri,
    true,
    mockFetch,
    async (resourceUri, access) => {
      accessCalls.push({ resourceUri, access });
    },
  );

  assert.equal(updatedForum.closed, true);
  assert.equal(accessCalls.length, 1);
  assert.equal(accessCalls[0].resourceUri, forumUri);
  assert.equal(accessCalls[0].access.append, false);
  assert.deepEqual(methods, ["PUT", "GET", "GET", "PATCH"]);

  const reopenedForum = await setForumClosedOnPod(
    creatorWebId,
    forumUri,
    false,
    mockFetch,
    async (resourceUri, access) => {
      accessCalls.push({ resourceUri, access });
    },
  );
  assert.equal(reopenedForum.closed, false);
  assert.equal(accessCalls[1].access.append, true);

  const { getSolidDataset } = await import("@inrupt/solid-client");
  const savedForum = readForumFromDataset(
    await getSolidDataset(forumUri, { fetch: mockFetch }),
    forumUri,
  );
  assert.equal(savedForum.closed, false);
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

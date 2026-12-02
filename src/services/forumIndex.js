import { lookupOpenLibraryBook } from "./openLibrary.js";
import { createForumOnPod } from "./solidForums.js";

const FORUM_INDEX_ENDPOINT = "/api/forum-index";

async function parseJsonResponse(response) {
  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(
      payload?.error || `Forum index request failed (HTTP ${response.status}).`,
    );
  }

  return payload;
}

export async function listIndexedForums(
  { workId, query, forumUri } = {},
  fetchImpl = fetch,
) {
  const params = new URLSearchParams();
  if (workId) params.set("workId", workId);
  if (query) params.set("q", query);
  if (forumUri) params.set("forumUri", forumUri);

  const qs = params.toString();
  const url = qs ? `${FORUM_INDEX_ENDPOINT}?${qs}` : FORUM_INDEX_ENDPOINT;
  const response = await fetchImpl(url, {
    headers: { Accept: "application/json" },
  });
  return parseJsonResponse(response);
}

export async function registerForumInIndex(forumEntry, fetchImpl = fetch) {
  const response = await fetchImpl(FORUM_INDEX_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(forumEntry),
  });
  return parseJsonResponse(response);
}

export async function postCommentToIndex(
  forumUri,
  comment,
  fetchImpl = fetch,
) {
  const response = await fetchImpl(FORUM_INDEX_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      action: "comment",
      forumUri,
      comment,
    }),
  });
  return parseJsonResponse(response);
}

export async function searchForumsByIsbn(
  isbnInput,
  { openLibraryFetch = fetch, indexFetch = fetch } = {},
) {
  const book = await lookupOpenLibraryBook(isbnInput, openLibraryFetch);
  const indexResult = await listIndexedForums(
    { workId: book.workId },
    indexFetch,
  );
  return {
    book,
    forums: indexResult.forums || [],
    storageMode: indexResult.storageMode,
  };
}

export async function createAndIndexForum({
  webId,
  isbn,
  title,
  description,
  podFetch,
  openLibraryFetch = fetch,
  indexFetch = fetch,
  createPodForum = createForumOnPod,
}) {
  const trimmedTitle = String(title || "").trim();
  if (!trimmedTitle) {
    throw new Error("Enter a forum title.");
  }

  const book = await lookupOpenLibraryBook(isbn, openLibraryFetch);

  const { forumUri, forum, publicAccessConfigured } = await createPodForum(
    webId,
    {
      title: trimmedTitle,
      description,
      isbn: book.isbn,
      workId: book.workId,
      bookTitle: book.title,
      bookCoverUrl: book.coverUrl,
    },
    podFetch,
  );

  const indexResult = await registerForumInIndex(
    {
      forumUri,
      slug: forum.slug,
      workId: book.workId,
      isbn: book.isbn,
      title: forum.title,
      bookTitle: book.title,
      bookCoverUrl: book.coverUrl,
      description: forum.description,
      creatorWebId: webId,
      createdAt: forum.createdAt,
      comments: [],
    },
    indexFetch,
  );

  return {
    book,
    forum: indexResult.forum || forum,
    storageMode: indexResult.storageMode,
    publicAccessConfigured,
  };
}

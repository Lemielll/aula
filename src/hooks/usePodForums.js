import { useCallback, useEffect, useRef, useState } from "react";
import { getDefaultSession } from "@inrupt/solid-client-authn-browser";
import {
  createAndIndexForum,
  listIndexedForums,
  searchForumsByIsbn,
} from "../services/forumIndex.js";
import {
  fetchForumFromPod,
  loadFollowedForumsFromPod,
  saveCommentToAuthorPod,
  saveFollowedForumsToPod,
  setForumClosedOnPod,
} from "../services/solidForums.js";

function mergeComments(podComments = [], indexedComments = []) {
  const merged = [...podComments];
  const seen = new Set(podComments.map((comment) => comment.id));
  for (const comment of indexedComments) {
    if (!seen.has(comment.id)) {
      merged.push(comment);
      seen.add(comment.id);
    }
  }
  return merged.sort((a, b) =>
    String(a.createdAt || "").localeCompare(String(b.createdAt || "")),
  );
}

function getAuthenticatedSession(webId) {
  const session = getDefaultSession();
  if (!session.info.isLoggedIn || session.info.webId !== webId) {
    throw new Error(
      "Your Solid session expired. Sign in again to access Pod forums.",
    );
  }
  return session;
}

export function usePodForums(webId) {
  const [forums, setForums] = useState([]);
  const [followedForums, setFollowedForums] = useState([]);
  const [followsDocUrl, setFollowsDocUrl] = useState(null);
  const [storageMode, setStorageMode] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [followSaveError, setFollowSaveError] = useState(null);
  const [isbnSearchResult, setIsbnSearchResult] = useState(null);
  const [isSearchingIsbn, setIsSearchingIsbn] = useState(false);
  const [isbnSearchError, setIsbnSearchError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const followSaveQueue = useRef(Promise.resolve());
  const skipInitialFollowSave = useRef(false);

  useEffect(() => {
    let active = true;

    async function load() {
      skipInitialFollowSave.current = false;
      setIsLoading(true);
      setLoadError(null);
      setFollowSaveError(null);

      try {
        const session = getAuthenticatedSession(webId);
        const podFetch = session.fetch.bind(session);

        const [indexResult, podFollowsResult] = await Promise.all([
          listIndexedForums(),
          loadFollowedForumsFromPod(webId, podFetch),
        ]);

        if (!active) return;

        skipInitialFollowSave.current = true;
        setFollowedForums(podFollowsResult.followedForums);
        setFollowsDocUrl(podFollowsResult.documentUrl);
        setStorageMode(indexResult.storageMode || null);

        const indexed = indexResult.forums || [];
        const indexedUris = new Set(indexed.map((item) => item.forumUri));
        const missingFollowed = podFollowsResult.followedForums
          .filter((item) => !indexedUris.has(item.forumUri))
          .map((item) => ({
            ...item,
            description: "",
            comments: [],
          }));

        setForums([...indexed, ...missingFollowed]);
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load forums from the index or your Solid Pod.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [webId, loadAttempt]);

  useEffect(() => {
    if (isLoading || loadError || !followsDocUrl) {
      return undefined;
    }
    if (skipInitialFollowSave.current) {
      skipInitialFollowSave.current = false;
      return undefined;
    }

    let active = true;
    setFollowSaveError(null);
    const snapshot = followedForums;

    followSaveQueue.current = followSaveQueue.current
      .catch(() => undefined)
      .then(() => {
        if (!active) return undefined;
        const session = getAuthenticatedSession(webId);
        return saveFollowedForumsToPod(
          followsDocUrl,
          snapshot,
          session.fetch.bind(session),
        );
      })
      .catch((error) => {
        if (active) {
          setFollowSaveError(
            error instanceof Error
              ? error.message
              : "Could not save followed forums to your Solid Pod.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [followedForums, followsDocUrl, isLoading, loadError, webId]);

  const followedUriSet = new Set(
    followedForums.map((item) => item.forumUri),
  );

  const searchByIsbn = useCallback(async (isbnInput) => {
    setIsSearchingIsbn(true);
    setIsbnSearchError(null);
    try {
      const result = await searchForumsByIsbn(isbnInput);
      setIsbnSearchResult(result);
      if (result.forums.length > 0) {
        setForums((current) => {
          const byUri = new Map(current.map((f) => [f.forumUri, f]));
          for (const found of result.forums) {
            const existing = byUri.get(found.forumUri);
            byUri.set(found.forumUri, existing ? { ...existing, ...found } : found);
          }
          return Array.from(byUri.values());
        });
      }
      return result;
    } catch (error) {
      setIsbnSearchResult(null);
      const message =
        error instanceof Error
          ? error.message
          : "Could not search forums for that ISBN.";
      setIsbnSearchError(message);
      throw error;
    } finally {
      setIsSearchingIsbn(false);
    }
  }, []);

  const clearIsbnSearch = useCallback(() => {
    setIsbnSearchResult(null);
    setIsbnSearchError(null);
  }, []);

  const createForum = useCallback(
    async ({ isbn, title, description }) => {
      const session = getAuthenticatedSession(webId);
      const result = await createAndIndexForum({
        webId,
        isbn,
        title,
        description,
        podFetch: session.fetch.bind(session),
      });

      const createdForum = result.forum;
      setForums((current) => [createdForum, ...current]);
      setFollowedForums((current) => {
        if (current.some((item) => item.forumUri === createdForum.forumUri)) {
          return current;
        }
        return [
          {
            forumUri: createdForum.forumUri,
            title: createdForum.title,
            workId: createdForum.workId,
            isbn: createdForum.isbn,
            bookTitle: createdForum.bookTitle,
            bookCoverUrl: createdForum.bookCoverUrl,
            creatorWebId: createdForum.creatorWebId,
            followedAt: new Date().toISOString(),
          },
          ...current,
        ];
      });

      if (
        isbnSearchResult &&
        isbnSearchResult.book.workId === createdForum.workId
      ) {
        setIsbnSearchResult((current) =>
          current
            ? {
                ...current,
                forums: [createdForum, ...current.forums],
              }
            : current,
        );
      }

      return result;
    },
    [isbnSearchResult, webId],
  );

  const setForumClosed = useCallback(
    async (forum, closed) => {
      if (forum.creatorWebId !== webId) {
        throw new Error("Only the forum creator can change its status.");
      }

      const session = getAuthenticatedSession(webId);
      const updatedForum = await setForumClosedOnPod(
        webId,
        forum.forumUri,
        closed,
        session.fetch.bind(session),
      );
      setForums((current) =>
        current.map((item) =>
          item.forumUri === forum.forumUri
            ? { ...item, closed: updatedForum.closed }
            : item,
        ),
      );
      setIsbnSearchResult((current) =>
        current
          ? {
              ...current,
              forums: current.forums.map((item) =>
                item.forumUri === forum.forumUri
                  ? { ...item, closed: updatedForum.closed }
                  : item,
              ),
            }
          : current,
      );
    },
    [webId],
  );

  const toggleFollowForum = useCallback((forum) => {
    setFollowedForums((current) => {
      const exists = current.some((item) => item.forumUri === forum.forumUri);
      if (exists) {
        return current.filter((item) => item.forumUri !== forum.forumUri);
      }
      return [
        {
          forumUri: forum.forumUri,
          title: forum.title,
          workId: forum.workId,
          isbn: forum.isbn,
          bookTitle: forum.bookTitle,
          bookCoverUrl: forum.bookCoverUrl,
          creatorWebId: forum.creatorWebId,
          followedAt: new Date().toISOString(),
        },
        ...current,
      ];
    });
  }, []);

  const hydrateForumFromPod = useCallback(
    async (forumUri) => {
      if (!forumUri) return;
      setForums((current) =>
        current.map((item) =>
          item.forumUri === forumUri
            ? { ...item, podReadError: null }
            : item,
        ),
      );
      try {
        const session = getDefaultSession();
        const podFetch =
          session.info.isLoggedIn && session.info.webId === webId
            ? session.fetch.bind(session)
            : fetch;
        let podForum = null;
        try {
          podForum = await fetchForumFromPod(forumUri, podFetch);
        } catch {
          // Public Pod reads can fail with auth fetch on some CORS/OIDC origins; retry plain fetch
          podForum = await fetchForumFromPod(forumUri, fetch);
        }

        if (!podForum) {
          throw new Error("Forum metadata was not found in its Pod.");
        }

        setForums((current) =>
          current.map((item) =>
            item.forumUri === forumUri
              ? {
                  ...item,
                  ...podForum,
                  podReadError: null,
                  comments: mergeComments(podForum.comments, item.comments),
                }
              : item,
          ),
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Could not read forum status from its Pod.";
        setForums((current) =>
          current.map((item) =>
            item.forumUri === forumUri
              ? { ...item, podReadError: message }
              : item,
          ),
        );
      }
    },
    [webId],
  );

  const addComment = useCallback(
    async (forumUri, content) => {
      const forum = forums.find((item) => item.forumUri === forumUri);
      if (!forum) {
        throw new Error("Forum could not be found in the loaded list.");
      }
      if (forum.closed !== false) {
        if (forum.closed === true) {
          throw new Error("This forum is closed to new comments.");
        }
        throw new Error("Could not verify whether this forum is open.");
      }

      const session = getAuthenticatedSession(webId);
      const result = await saveCommentToAuthorPod(
        webId,
        forumUri,
        content,
        session.fetch.bind(session),
      );

      setForums((current) =>
        current.map((item) =>
          item.forumUri === forumUri
            ? {
                ...item,
                comments: mergeComments(item.comments, [result.comment]),
                commentRefs: [...(item.commentRefs || []), result.reference],
              }
            : item,
        ),
      );
      return result.comment;
    },
    [forums, webId],
  );

  return {
    forums: forums.map((forum) => ({
      ...forum,
      followed: followedUriSet.has(forum.forumUri),
    })),
    followedCount: followedForums.length,
    followsDocUrl,
    storageMode,
    isLoading,
    loadError,
    followSaveError,
    isbnSearchResult,
    isSearchingIsbn,
    isbnSearchError,
    searchByIsbn,
    clearIsbnSearch,
    createForum,
    setForumClosed,
    toggleFollowForum,
    hydrateForumFromPod,
    addComment,
    retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
  };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { getDefaultSession } from "@inrupt/solid-client-authn-browser";
import {
  getBooksPublicRead,
  setBooksPublicRead,
} from "../services/solidBooks.js";
import {
  fetchTargetBookshelf,
  loadFollowedPeopleFromPod,
  normalizeWebId,
  resolveTargetProfile,
  saveFollowedPeopleToPod,
} from "../services/solidPeople.js";

function getAuthenticatedSession(webId) {
  const session = getDefaultSession();
  if (!session.info.isLoggedIn || session.info.webId !== webId) {
    throw new Error(
      "Your Solid session expired. Sign in again to manage followed users.",
    );
  }
  return session;
}

export function usePodPeople(webId, booksDocumentUrl) {
  const [followedPeople, setFollowedPeople] = useState([]);
  const [followsDocUrl, setFollowsDocUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [selectedPersonWebId, setSelectedPersonWebId] = useState(null);
  const [targetBookshelf, setTargetBookshelf] = useState(null);
  const [isLoadingBookshelf, setIsLoadingBookshelf] = useState(false);
  const [bookshelfError, setBookshelfError] = useState(null);

  const [booksPublicRead, setBooksPublicReadState] = useState(null);
  const [isUpdatingBooksAccess, setIsUpdatingBooksAccess] = useState(false);

  const saveQueue = useRef(Promise.resolve());
  const skipInitialSave = useRef(false);

  useEffect(() => {
    let active = true;

    async function load() {
      skipInitialSave.current = false;
      setIsLoading(true);
      setLoadError(null);
      setSaveError(null);

      try {
        const session = getAuthenticatedSession(webId);
        const podFetch = session.fetch.bind(session);

        const podFollowsResult = await loadFollowedPeopleFromPod(
          webId,
          podFetch,
        );

        if (!active) return;

        skipInitialSave.current = true;
        setFollowedPeople(podFollowsResult.followedPeople);
        setFollowsDocUrl(podFollowsResult.documentUrl);
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load followed users from your Solid Pod.",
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
    if (!booksDocumentUrl) {
      setBooksPublicReadState(null);
      return undefined;
    }

    let active = true;
    try {
      const session = getAuthenticatedSession(webId);
      getBooksPublicRead(booksDocumentUrl, session.fetch.bind(session)).then(
        (isPublic) => {
          if (active) {
            setBooksPublicReadState(isPublic);
          }
        },
      );
    } catch {
      // Ignore if session not ready
    }

    return () => {
      active = false;
    };
  }, [booksDocumentUrl, webId]);

  useEffect(() => {
    if (isLoading || loadError || !followsDocUrl) {
      return undefined;
    }
    if (skipInitialSave.current) {
      skipInitialSave.current = false;
      return undefined;
    }

    let active = true;
    setSaveError(null);
    const snapshot = followedPeople;

    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(() => {
        if (!active) return undefined;
        const session = getAuthenticatedSession(webId);
        return saveFollowedPeopleToPod(
          followsDocUrl,
          webId,
          snapshot,
          session.fetch.bind(session),
        );
      })
      .catch((error) => {
        if (active) {
          setSaveError(
            error instanceof Error
              ? error.message
              : "Could not save followed users to your Solid Pod.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [followedPeople, followsDocUrl, isLoading, loadError, webId]);

  const loadBookshelfForPerson = useCallback(
    async (targetWebId) => {
      if (!targetWebId) {
        setSelectedPersonWebId(null);
        setTargetBookshelf(null);
        setBookshelfError(null);
        return;
      }

      setSelectedPersonWebId(targetWebId);
      setIsLoadingBookshelf(true);
      setBookshelfError(null);

      try {
        const session = getDefaultSession();
        const podFetch =
          session.info.isLoggedIn && session.info.webId === webId
            ? session.fetch.bind(session)
            : fetch;
        const result = await fetchTargetBookshelf(targetWebId, podFetch);
        setTargetBookshelf(result);
      } catch (error) {
        setTargetBookshelf(null);
        setBookshelfError(
          error instanceof Error
            ? error.message
            : "Gagal memuat rak buku pengguna target.",
        );
      } finally {
        setIsLoadingBookshelf(false);
      }
    },
    [webId],
  );

  const followByWebId = useCallback(
    async (webIdInput) => {
      const targetWebId = normalizeWebId(webIdInput);
      if (targetWebId === webId) {
        throw new Error("Anda tidak dapat mengikuti WebID Anda sendiri.");
      }

      const session = getAuthenticatedSession(webId);
      const profile = await resolveTargetProfile(
        targetWebId,
        session.fetch.bind(session),
      );

      setFollowedPeople((current) => {
        if (current.some((person) => person.webId === profile.webId)) {
          return current;
        }
        return [
          {
            ...profile,
            followedAt: new Date().toISOString(),
          },
          ...current,
        ];
      });

      await loadBookshelfForPerson(profile.webId);
      return profile;
    },
    [loadBookshelfForPerson, webId],
  );

  const unfollowPerson = useCallback(
    (targetWebId) => {
      setFollowedPeople((current) =>
        current.filter((person) => person.webId !== targetWebId),
      );
      if (selectedPersonWebId === targetWebId) {
        setSelectedPersonWebId(null);
        setTargetBookshelf(null);
      }
    },
    [selectedPersonWebId],
  );

  const toggleOwnBooksPublicRead = useCallback(async () => {
    if (!booksDocumentUrl) return;
    setIsUpdatingBooksAccess(true);
    try {
      const session = getAuthenticatedSession(webId);
      const nextValue = !booksPublicRead;
      const updated = await setBooksPublicRead(
        booksDocumentUrl,
        nextValue,
        session.fetch.bind(session),
      );
      setBooksPublicReadState(updated);
    } finally {
      setIsUpdatingBooksAccess(false);
    }
  }, [booksDocumentUrl, booksPublicRead, webId]);

  return {
    followedPeople,
    followsDocUrl,
    isLoading,
    loadError,
    saveError,
    selectedPersonWebId,
    targetBookshelf,
    isLoadingBookshelf,
    bookshelfError,
    booksPublicRead,
    isUpdatingBooksAccess,
    followByWebId,
    unfollowPerson,
    loadBookshelfForPerson,
    toggleOwnBooksPublicRead,
    retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
  };
}

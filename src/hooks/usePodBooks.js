import { useEffect, useRef, useState } from "react";
import { getDefaultSession } from "@inrupt/solid-client-authn-browser";
import {
  clearLegacyBooks,
  loadBooksFromPod,
  readLegacyBooks,
  saveBooksToPod,
} from "../services/solidBooks.js";

export function usePodBooks(webId) {
  const [books, setBooks] = useState([]);
  const [documentUrl, setDocumentUrl] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveAttempt, setSaveAttempt] = useState(0);
  const saveQueue = useRef(Promise.resolve());
  const skipInitialSave = useRef(false);

  useEffect(() => {
    let active = true;

    async function load() {
      skipInitialSave.current = false;
      setIsLoading(true);
      setBooks([]);
      setDocumentUrl(null);
      setLoadError(null);
      setSaveError(null);
      setSaveStatus("idle");

      try {
        const session = getDefaultSession();
        if (!session.info.isLoggedIn || session.info.webId !== webId) {
          throw new Error("Your Solid session expired. Sign in again to load your Pod.");
        }

        const legacyData = readLegacyBooks();
        const fetch = session.fetch.bind(session);
        const result = await loadBooksFromPod(
          webId,
          fetch,
          legacyData.books,
        );

        if (legacyData.hasStoredData) {
          try {
            clearLegacyBooks(legacyData.key);
          } catch {
            throw new Error(
              "Books were loaded from your Pod, but the old browser copy could not be cleared.",
            );
          }
        }

        if (active) {
          skipInitialSave.current = true;
          setBooks(result.books);
          setDocumentUrl(result.documentUrl);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load books from your Solid Pod.",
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
    if (isLoading || loadError || !documentUrl) {
      return undefined;
    }
    if (skipInitialSave.current) {
      skipInitialSave.current = false;
      return undefined;
    }

    let active = true;
    const session = getDefaultSession();
    if (!session.info.isLoggedIn || session.info.webId !== webId) {
      setSaveError("Your Solid session expired. Sign in again to save to your Pod.");
      setSaveStatus("error");
      return undefined;
    }

    setSaveError(null);
    setSaveStatus("saving");
    const fetch = session.fetch.bind(session);
    const snapshot = books;

    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(() => {
        if (!active) {
          return undefined;
        }
        const currentSession = getDefaultSession();
        if (
          !currentSession.info.isLoggedIn ||
          currentSession.info.webId !== webId
        ) {
          throw new Error(
            "Your Solid session changed before books could be saved.",
          );
        }
        return saveBooksToPod(documentUrl, snapshot, fetch);
      })
      .then(() => {
        if (active) {
          setSaveStatus("saved");
        }
      })
      .catch((error) => {
        if (active) {
          setSaveStatus("error");
          setSaveError(
            error instanceof Error
              ? error.message
              : "Could not save books to your Solid Pod.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [books, documentUrl, isLoading, loadError, saveAttempt, webId]);

  return {
    books,
    setBooks,
    documentUrl,
    isLoading,
    loadError,
    saveError,
    saveStatus,
    retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
    retrySave: () => setSaveAttempt((attempt) => attempt + 1),
  };
}

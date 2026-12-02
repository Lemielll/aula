import React, { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquare, Plus, X } from "lucide-react";
import { initialForums } from "../data/forumData.js";
import BrandMark from "./BrandMark.jsx";
import MediaCard from "./MediaCard.jsx";
import ForumView from "./ForumView.jsx";
import { SearchIcon } from "./Icons.jsx";
import { lookupOpenLibraryBook } from "../services/openLibrary.js";
import { usePodBooks } from "../hooks/usePodBooks.js";
import { useSolidAvatar } from "../hooks/useSolidAvatar.js";

const FORUM_STORAGE_KEY = "aula.forums.v1";

function getWebIdInitial(webId) {
  try {
    return new URL(webId).hostname.split(".")[0].charAt(0).toUpperCase() || "A";
  } catch {
    return "A";
  }
}

function loadStoredForums() {
  try {
    const raw = window.localStorage.getItem(FORUM_STORAGE_KEY);
    if (!raw) return initialForums;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : initialForums;
  } catch {
    return initialForums;
  }
}

export default function Dashboard({ webId, onLogout }) {
  const {
    books: items,
    setBooks: setItems,
    isLoading: isLoadingBooks,
    loadError,
    saveError,
    saveStatus,
    retryLoad,
    retrySave,
  } = usePodBooks(webId);
  const { avatarUrl, error: avatarError } = useSolidAvatar(webId);
  const [forums, setForums] = useState(loadStoredForums);
  const [view, setView] = useState("watch"); // 'watch' | 'collection' | 'forums'
  const [query, setQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("recent");
  const [showAccount, setShowAccount] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newIsbn, setNewIsbn] = useState("");
  const [isAddingBook, setIsAddingBook] = useState(false);
  const [addBookError, setAddBookError] = useState(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [avatarUrl]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FORUM_STORAGE_KEY, JSON.stringify(forums));
    } catch {
      // Ignore storage quota / private mode errors
    }
  }, [forums]);

  useEffect(() => {
    function handleShortcut(event) {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (
        event.key.toLowerCase() === "s" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditing &&
        !showAddModal
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }

      if (event.key === "Escape") {
        setShowAccount(false);
        setShowAddModal(false);
        searchRef.current?.blur();
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [showAddModal]);

  const genres = useMemo(() => {
    const unique = new Set(items.map((item) => item.genre));
    return ["ALL", ...Array.from(unique).sort()];
  }, [items]);

  const visibleItems = useMemo(
    () =>
      items
        .filter((item) => view === "collection" || item.watchNext)
        .filter((item) => genreFilter === "ALL" || item.genre === genreFilter)
        .filter((item) =>
          `${item.title} ${item.genre} ${item.year}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
        )
        .sort((first, second) =>
          sortBy === "title"
            ? first.title.localeCompare(second.title)
            : second.added - first.added,
        ),
    [genreFilter, items, query, sortBy, view],
  );

  function handleToggleWatchNext(id) {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, watchNext: !item.watchNext } : item,
      ),
    );
  }

  function handleRemoveItem(id) {
    setItems((current) => current.filter((item) => item.id !== id));
  }

  async function handleAddItem(event) {
    event.preventDefault();
    setIsAddingBook(true);
    setAddBookError(null);
    try {
      const book = await lookupOpenLibraryBook(newIsbn);
      if (items.some((item) => item.isbn === book.isbn)) {
        throw new Error("This ISBN is already in your book history.");
      }

      const maxAdded = items.reduce(
        (max, item) => Math.max(max, item.added || 0),
        0,
      );

      const created = {
        id: `${book.isbn}-${Date.now()}`,
        ...book,
        genre: book.genres[0] || "Uncategorized",
        added: maxAdded + 1,
        watchNext: true,
      };

      setItems((current) => [created, ...current]);
      setNewIsbn("");
      setShowAddModal(false);
    } catch (error) {
      setAddBookError(
        error instanceof Error
          ? error.message
          : "Could not look up this ISBN. Please try again.",
      );
    } finally {
      setIsAddingBook(false);
    }
  }

  function handleToggleForumFollow(forumId) {
    setForums((current) =>
      current.map((forum) =>
        forum.id === forumId ? { ...forum, followed: !forum.followed } : forum,
      ),
    );
  }

  function handleAddForum(newForum) {
    setForums((current) => [newForum, ...current]);
  }

  function handleAddComment(forumId, newComment) {
    setForums((current) =>
      current.map((forum) =>
        forum.id === forumId
          ? { ...forum, comments: [...forum.comments, newComment] }
          : forum,
      ),
    );
  }

  return (
    <main className="min-h-screen bg-[#fff7f7] px-4 pb-16 pt-3 text-[#242323] sm:px-7 lg:px-[3.6vw]">
      <header className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2">
        <a
          aria-label="Aula home"
          className="order-0 inline-flex shrink-0 items-center gap-2.5 text-[17px] font-bold tracking-tight text-stone-900 no-underline"
          href="/"
        >
          <BrandMark className="size-[43px] text-[#e85c5c]" />
          <span>Aula</span>
        </a>

        <label className="order-3 flex h-10 w-full min-w-0 items-center gap-2.5 text-stone-500 md:order-none md:h-11 md:max-w-[520px] md:flex-1">
          <SearchIcon className="size-[19px] shrink-0" />
          <input
            ref={searchRef}
            aria-label="Search your book history"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-stone-800 outline-none placeholder:text-stone-400"
            onChange={(event) => setQuery(event.target.value)}
            placeholder={'Press "s" to search books'}
            type="search"
            value={query}
          />
          {query && (
            <button
              aria-label="Clear search"
              className="grid size-7 shrink-0 place-items-center rounded-full bg-transparent text-stone-500 hover:bg-rose-100"
              onClick={() => setQuery("")}
              type="button"
            >
              <X className="size-4" />
            </button>
          )}
        </label>

        <div className="order-1 ml-auto flex items-center gap-2 sm:gap-4">
          <button
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view === "watch"
                ? "bg-rose-100 text-rose-800"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setView("watch")}
            type="button"
          >
            Reading List
          </button>
          <button
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view === "collection"
                ? "bg-rose-100 text-rose-800"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setView("collection")}
            type="button"
          >
            Book History
          </button>
          <button
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              view === "forums"
                ? "bg-[#e85c5c] text-white shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setView("forums")}
            type="button"
          >
            <MessageSquare className="size-3.5" />
            <span>Forum Diskusi</span>
          </button>
          <div className="relative">
            <button
              aria-expanded={showAccount}
              aria-label="Account menu"
              className="relative grid size-11 place-items-center overflow-hidden rounded-full border-2 border-white bg-gradient-to-br from-indigo-950 via-teal-700 to-orange-200 text-xs font-bold text-white shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
              onClick={() => setShowAccount((visible) => !visible)}
              type="button"
            >
              {avatarUrl && !avatarLoadFailed ? (
                <img
                  alt="Solid profile"
                  className="absolute inset-0 size-full object-cover"
                  onError={() => setAvatarLoadFailed(true)}
                  src={avatarUrl}
                />
              ) : (
                <span className="grid size-6 place-items-center rounded-full bg-black/25">
                  {getWebIdInitial(webId)}
                </span>
              )}
            </button>
            {showAccount && (
              <div className="absolute right-0 top-[calc(100%+10px)] z-20 w-[min(300px,calc(100vw-40px))] rounded-xl border border-rose-100 bg-white p-3 shadow-xl">
                <p className="mb-3 mt-1 break-all px-1 text-[11px] leading-relaxed text-stone-500">
                  {webId}
                </p>
                {avatarError && (
                  <p className="mb-3 px-1 text-[11px] text-stone-500" role="status">
                    {avatarError}
                  </p>
                )}
                <button
                  className="w-full rounded-lg bg-rose-50 px-3 py-2 text-left text-xs font-medium text-rose-800 hover:bg-rose-100"
                  onClick={onLogout}
                  type="button"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {(isLoadingBooks ||
        loadError ||
        saveError ||
        saveStatus === "saving") && (
        <div
          aria-live="polite"
          className={`mx-auto mt-3 flex max-w-[1440px] flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${
            loadError || saveError
              ? "bg-red-50 text-red-800"
              : "bg-white/70 text-stone-500"
          }`}
          role={loadError || saveError ? "alert" : "status"}
        >
          {isLoadingBooks ? (
            <span>Connecting to your Solid Pod...</span>
          ) : loadError ? (
            <span>Could not read the book list from your Pod.</span>
          ) : saveError ? (
            <>
              <span>Could not save your book list to the Pod: {saveError}</span>
              <button
                className="shrink-0 font-semibold underline underline-offset-2"
                onClick={retrySave}
                type="button"
              >
                Retry save
              </button>
            </>
          ) : (
            <span>Saving the books</span>
          )}
        </div>
      )}

      <section
        aria-labelledby="dashboard-title"
        className="mx-auto mt-7 max-w-[1440px]"
      >
        {view === "forums" ? (
          <ForumView
            currentWebId={webId || "https://anonymous.solidcommunity.net/profile/card#me"}
            forums={forums}
            onAddComment={handleAddComment}
            onAddForum={handleAddForum}
            onToggleFollow={handleToggleForumFollow}
          />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="m-0 text-xl font-medium tracking-tight text-stone-900" id="dashboard-title">
                  {view === "watch" ? "Reading List:" : "Book History"}
                </h1>
                <p className="mb-0 mt-1 text-[11px] text-stone-400">
                  {visibleItems.length}{" "}
                  {visibleItems.length === 1 ? "book" : "books"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <label>
                  <span className="sr-only">Filter by genre</span>
                  <select
                    className="max-w-[150px] cursor-pointer border-0 bg-transparent py-2 pl-2 pr-1 text-[13px] text-stone-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                    onChange={(event) => setGenreFilter(event.target.value)}
                    value={genreFilter}
                  >
                    {genres.map((genre) => (
                      <option key={genre} value={genre}>
                        {genre === "ALL" ? "All genres" : genre}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="sr-only">Sort books</span>
                  <select
                    className="max-w-[190px] cursor-pointer border-0 bg-transparent py-2 pl-2 pr-1 text-[13px] text-stone-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                    onChange={(event) => setSortBy(event.target.value)}
                    value={sortBy}
                  >
                    <option value="recent">Most recently read</option>
                    <option value="title">Book title A–Z</option>
                  </select>
                </label>
                <button
                  className="flex items-center gap-1.5 rounded-lg bg-[#e85c5c] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 disabled:cursor-wait disabled:opacity-50"
                  disabled={isLoadingBooks || Boolean(loadError)}
                  onClick={() => setShowAddModal(true)}
                  type="button"
                >
                  <Plus className="size-3.5" />
                  <span>Add book</span>
                </button>
              </div>
            </div>

            {isLoadingBooks ? (
              <p className="px-3 py-10 text-center text-sm text-stone-500">
                Loading your books from your Solid Pod...
              </p>
            ) : loadError ? (
              <div className="px-3 py-10 text-center">
                <p className="text-sm text-red-700">{loadError}</p>
                <button
                  className="mt-3 rounded-lg bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-900 hover:bg-rose-200"
                  onClick={retryLoad}
                  type="button"
                >
                  Retry loading Pod books
                </button>
              </div>
            ) : visibleItems.length > 0 ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-4 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-5">
                {visibleItems.map((item) => (
                  <MediaCard
                    item={item}
                    key={item.id}
                    onRemove={handleRemoveItem}
                    onToggleWatchNext={handleToggleWatchNext}
                  />
                ))}
              </div>
            ) : (
              <p className="px-3 py-10 text-center text-sm text-stone-500">
                {query.trim()
                  ? `No books match “${query}”. Try a different search.`
                  : view === "watch"
                    ? "Nothing in your Reading List yet. Switch to Book History or add a book."
                    : "No books in your history yet."}
              </p>
            )}
          </>
        )}
      </section>

      {showAddModal && (
        <div
          aria-labelledby="add-title-heading"
          aria-modal="true"
          className="fixed inset-0 z-30 grid place-items-center bg-black/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowAddModal(false);
          }}
          role="dialog"
        >
          <form
            className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-5 shadow-2xl"
            onSubmit={handleAddItem}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2
                className="m-0 text-base font-semibold text-stone-900"
                id="add-title-heading"
              >
                Add book
              </h2>
              <button
                aria-label="Close modal"
                className="grid size-7 place-items-center rounded-full text-stone-500 hover:bg-rose-50"
                onClick={() => setShowAddModal(false)}
                type="button"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  ISBN-10 or ISBN-13
                </span>
                <input
                  autoComplete="off"
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 outline-none focus:border-rose-400 disabled:bg-stone-100"
                  disabled={isAddingBook}
                  onChange={(event) => setNewIsbn(event.target.value)}
                  placeholder="e.g. 9780140328721"
                  required
                  type="text"
                  value={newIsbn}
                />
                <span className="mt-1 block text-[11px] text-stone-500">
                  Open Library will find the title, genre, year, cover and WorkID.
                </span>
              </label>
            </div>

            {addBookError && (
              <p className="mt-3 text-xs text-red-700" role="alert">
                {addBookError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-lg px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-100"
                onClick={() => setShowAddModal(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-[#e85c5c] px-4 py-2 text-xs font-semibold text-white hover:bg-rose-600 disabled:cursor-wait disabled:opacity-60"
                disabled={isAddingBook}
                type="submit"
              >
                {isAddingBook ? "Finding book..." : "Add book"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Lock,
  LockOpen,
  X,
} from "lucide-react";

function formatAuthorLabel(webId) {
  if (!webId) return "Unknown WebID";
  try {
    const parsed = new URL(webId);
    const hostParts = parsed.hostname.split(".");
    if (hostParts.length >= 2 && hostParts[0] !== "www") {
      return hostParts[0];
    }
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    return pathParts[0] || parsed.hostname;
  } catch {
    return webId;
  }
}

export default function ForumView({ currentWebId, books = [], forumState }) {
  const {
    forums,
    followedCount,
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
    retryLoad,
  } = forumState;

  const [isbnQuery, setIsbnQuery] = useState("");
  const [textFilter, setTextFilter] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [selectedForumUri, setSelectedForumUri] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create forum form state
  const [newIsbn, setNewIsbn] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  // Comment state
  const [commentInput, setCommentInput] = useState("");
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [commentError, setCommentError] = useState(null);
  const [updatingForumUri, setUpdatingForumUri] = useState(null);
  const [forumStatusError, setForumStatusError] = useState(null);

  const booksWithIsbn = useMemo(
    () => books.filter((book) => Boolean(book?.isbn)),
    [books],
  );

  const isbnFilteredForums = useMemo(
    () =>
      isbnSearchResult
        ? forums.filter(
            (forum) =>
              forum.workId?.toUpperCase() ===
              isbnSearchResult.book.workId.toUpperCase(),
          )
        : forums,
    [forums, isbnSearchResult],
  );
  const visibleForums = useMemo(() => {
    const q = textFilter.trim().toLowerCase();
    return isbnFilteredForums.filter((forum) => {
      if (activeTab === "followed" && !forum.followed) {
        return false;
      }
      if (activeTab === "created" && forum.creatorWebId !== currentWebId) {
        return false;
      }
      if (!q) return true;
      return [
        forum.title,
        forum.bookTitle,
        forum.isbn,
        forum.workId,
        forum.description,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q));
    });
  }, [activeTab, currentWebId, isbnFilteredForums, textFilter]);
  const allForumCount = isbnFilteredForums.length;
  const visibleFollowedCount = isbnSearchResult
    ? isbnFilteredForums.filter((forum) => forum.followed).length
    : followedCount;
  const createdForumCount = isbnFilteredForums.filter(
    (forum) => forum.creatorWebId === currentWebId,
  ).length;

  const selectedForum =
    visibleForums.find((forum) => forum.forumUri === selectedForumUri) ||
    visibleForums[0] ||
    null;

  useEffect(() => {
    if (selectedForum?.forumUri) {
      hydrateForumFromPod(selectedForum.forumUri);
    }
  }, [hydrateForumFromPod, selectedForum?.forumUri]);

  async function handleIsbnSearchSubmit(event) {
    event.preventDefault();
    if (!isbnQuery.trim()) {
      clearIsbnSearch();
      return;
    }
    try {
      const result = await searchByIsbn(isbnQuery);
      setActiveTab("all");
      if (result.forums.length > 0) {
        setSelectedForumUri(result.forums[0].forumUri);
      }
    } catch {
      // Error state is handled in isbnSearchError
    }
  }

  function handleResetIsbnSearch() {
    setIsbnQuery("");
    clearIsbnSearch();
  }

  function openCreateModalWithIsbn(prefillIsbn = "") {
    setCreateError(null);
    setNewIsbn(prefillIsbn || isbnSearchResult?.book?.isbn || "");
    setShowCreateModal(true);
  }

  async function handleCreateForum(event) {
    event.preventDefault();
    setCreateError(null);
    setIsCreating(true);
    try {
      const result = await createForum({
        isbn: newIsbn,
        title: newTitle,
        description: newDesc,
      });
      setSelectedForumUri(result.forum.forumUri);
      setShowCreateModal(false);
      setNewIsbn("");
      setNewTitle("");
      setNewDesc("");
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : "Gagal membuat forum di Solid Pod.",
      );
    } finally {
      setIsCreating(false);
    }
  }

  async function handleSendComment(event) {
    event.preventDefault();
    if (!commentInput.trim() || !selectedForum) return;

    setCommentError(null);
    setIsPostingComment(true);
    try {
      await addComment(selectedForum.forumUri, commentInput);
      setCommentInput("");
    } catch (error) {
      setCommentError(
        error instanceof Error
          ? error.message
          : "Gagal mengirim komentar.",
      );
    } finally {
      setIsPostingComment(false);
    }
  }

  async function handleToggleForumClosed(forum) {
    if (!forum.closed && !window.confirm(
      `Tutup forum "${forum.title}"? Pengguna tidak dapat mengirim komentar baru, tetapi komentar yang ada tetap tersimpan.`,
    )) {
      return;
    }

    const nextClosed = !forum.closed;
    setForumStatusError(null);
    setUpdatingForumUri(forum.forumUri);
    try {
      await setForumClosed(forum, nextClosed);
    } catch (error) {
      setForumStatusError(
        error instanceof Error
          ? error.message
          : "Gagal mengubah status forum.",
      );
    } finally {
      setUpdatingForumUri(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Create Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rose-100 pb-4">
        <div>
          <h1 className="m-0 text-xl font-medium tracking-tight text-stone-900">
            Forum Diskusi Literatur
          </h1>
          <p className="mt-1 text-xs text-stone-500">
            Cari forum dengan ISBN.
          </p>
        </div>

        <button
          className="flex items-center gap-1.5 rounded-lg bg-[#e85c5c] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
          onClick={() => openCreateModalWithIsbn("")}
          type="button"
        >
          <Plus className="size-3.5" />
          <span>Buat Forum Baru</span>
        </button>
      </div>

      {/* Status & Error Banners */}
      {followSaveError && (
        <div
          className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800"
          role="alert"
        >
          Gagal menyimpan daftar follow forum ke Solid Pod: {followSaveError}
        </div>
      )}

      {/* Search Forum by ISBN -> Open Library WorkID -> Indeks Forum */}
      <div className="rounded-xl border border-rose-100 bg-white p-4 shadow-sm">
        <form
          className="flex flex-wrap items-center gap-2.5"
          onSubmit={handleIsbnSearchSubmit}
        >
          <label className="relative flex-1 min-w-[220px]">
            <span className="sr-only">Cari forum berdasarkan ISBN buku</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <input
              className="w-full rounded-lg border border-stone-200 bg-white py-2 pl-9 pr-8 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none"
              disabled={isSearchingIsbn}
              onChange={(event) => setIsbnQuery(event.target.value)}
              placeholder="Masukkan ISBN-10 / ISBN-13"
              type="text"
              value={isbnQuery}
            />
            {(isbnQuery || isbnSearchResult) && (
              <button
                aria-label="Reset pencarian ISBN"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                onClick={handleResetIsbnSearch}
                type="button"
              >
                <X className="size-3.5" />
              </button>
            )}
          </label>
          <button
            className="flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:cursor-wait disabled:opacity-60"
            disabled={isSearchingIsbn}
            type="submit"
          >
            <Search className="size-3.5" />
            <span>{isSearchingIsbn ? "Mencari WorkID..." : "Cari via ISBN"}</span>
          </button>
        </form>

        {isbnSearchError && (
          <p className="mt-2.5 text-xs text-red-700" role="alert">
            {isbnSearchError}
          </p>
        )}

        {isbnSearchResult && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-100 bg-[#fff7f7] p-3">
            <div className="flex items-center gap-3 min-w-0">
              {isbnSearchResult.book.coverUrl && (
                <img
                  alt={isbnSearchResult.book.title}
                  className="h-12 w-8 shrink-0 rounded object-cover shadow-sm"
                  src={isbnSearchResult.book.coverUrl}
                />
              )}
              <div className="min-w-0">
                <p className="m-0 truncate text-xs font-semibold text-stone-900">
                  {isbnSearchResult.book.title}
                </p>
                <p className="mt-0.5 text-[11px] text-stone-600">
                  ISBN {isbnSearchResult.book.isbn} ditukar ke WorkID{" "}
                  <a
                    className="font-mono font-semibold text-rose-700 underline underline-offset-2"
                    href={`https://openlibrary.org/works/${encodeURIComponent(isbnSearchResult.book.workId)}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {isbnSearchResult.book.workId}
                  </a>{" "}
                  · Ditemukan {visibleForums.length} forum
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                className="flex items-center gap-1 rounded-lg bg-[#e85c5c] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-600"
                onClick={() =>
                  openCreateModalWithIsbn(isbnSearchResult.book.isbn)
                }
                type="button"
              >
                <Plus className="size-3" />
                <span>Buat Forum Buku Ini</span>
              </button>
              {/* <button
                className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-600 hover:bg-stone-50"
                onClick={handleResetIsbnSearch}
                type="button"
              >
                Tampilkan Semua
              </button> */}
            </div>
          </div>
        )}
      </div>

      {/* Filter Tabs & Local Text Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap rounded-lg bg-stone-200/60 p-1 text-xs font-medium">
          <button
            className={`rounded-md px-3 py-1.5 transition ${
              activeTab === "all"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setActiveTab("all")}
            type="button"
          >
            Semua Forum ({allForumCount})
          </button>
          <button
            className={`rounded-md px-3 py-1.5 transition ${
              activeTab === "followed"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setActiveTab("followed")}
            type="button"
          >
            Forum yang Diikuti ({visibleFollowedCount})
          </button>
          <button
            className={`rounded-md px-3 py-1.5 transition ${
              activeTab === "created"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setActiveTab("created")}
            type="button"
          >
            Forum yang Saya Buat ({createdForumCount})
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            className="w-full sm:w-60 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none"
            onChange={(event) => setTextFilter(event.target.value)}
            placeholder="Filter daftar forum..."
            type="search"
            value={textFilter}
          />
          <button
            aria-label="Muat ulang daftar forum"
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            onClick={retryLoad}
            title="Muat ulang forum"
            type="button"
          >
            <RefreshCw className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
          Memuat Indeks Forum dan daftar follow dari Solid Pod Anda...
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-xs text-red-700" role="alert">
            {loadError}
          </p>
          <button
            className="mt-3 rounded-lg bg-rose-100 px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-200"
            onClick={retryLoad}
            type="button"
          >
            Coba Lagi
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Forum List (Left Column) */}
          <div className="space-y-3 lg:col-span-5">
            {visibleForums.length === 0 ? (
              <div className="rounded-xl border border-stone-200 bg-white p-6 text-center space-y-3">
                <p className="text-xs text-stone-500">
                  {isbnSearchResult
                    ? `Belum ada forum di Indeks Forum untuk WorkID ${isbnSearchResult.book.workId} (${isbnSearchResult.book.title}).`
                    : activeTab === "followed"
                      ? "Anda belum mengikuti forum diskusi apa pun."
                      : activeTab === "created"
                        ? "Anda belum membuat forum diskusi."
                      : "Belum ada forum diskusi yang terdaftar di Indeks Forum."}
                </p>
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#e85c5c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-600"
                  onClick={() =>
                    openCreateModalWithIsbn(isbnSearchResult?.book?.isbn || "")
                  }
                  type="button"
                >
                  <Plus className="size-3.5" />
                  <span>Buat Forum Pertama</span>
                </button>
              </div>
            ) : (
              visibleForums.map((forum) => {
                const isSelected = selectedForum?.forumUri === forum.forumUri;
                return (
                  <div
                    key={forum.forumUri}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      isSelected
                        ? "border-[#e85c5c] bg-white shadow-md ring-1 ring-[#e85c5c]"
                        : "border-stone-200 bg-white/75 hover:border-stone-300 hover:bg-white"
                    }`}
                    onClick={() => setSelectedForumUri(forum.forumUri)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-block rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        {forum.bookTitle || "Buku"}
                      </span>
                      <button
                        className={`flex items-center gap-1 shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                          forum.followed
                            ? "bg-stone-100 text-stone-600 hover:bg-stone-200"
                            : "bg-rose-100 text-rose-700 hover:bg-rose-200"
                        }`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleFollowForum(forum);
                        }}
                        title={
                          forum.followed ? "Unfollow Forum" : "Follow Forum"
                        }
                        type="button"
                      >
                        {forum.followed ? (
                          <>
                            <Check className="size-3" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <Plus className="size-3" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    </div>

                    <h3 className="mt-2 text-sm font-semibold text-stone-900 leading-snug">
                      {forum.title}
                    </h3>
                    {forum.closed === true && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                        <Lock className="size-3" />
                        Forum ditutup
                      </span>
                    )}

                    {forum.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                        {forum.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-stone-400">
                      {forum.isbn && <span>ISBN: {forum.isbn}</span>}
                      {forum.workId && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-stone-500">
                            {forum.workId}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>
                        {(forum.comments || []).length} komentar
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Selected Forum Detail & Discussion Feed (Right Column) */}
          <div className="lg:col-span-7">
            {selectedForum ? (
              <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm space-y-5">
                <div className="border-b border-stone-100 pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-1.5 rounded-md bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                        <BookOpen className="size-3.5 text-stone-500" />
                        <span>{selectedForum.bookTitle}</span>
                      </span>
                      {selectedForum.workId && (
                        <a
                          className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-1 text-[10px] font-mono font-medium text-violet-700 hover:bg-violet-100"
                          href={`https://openlibrary.org/works/${encodeURIComponent(selectedForum.workId)}`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <span>WorkID: {selectedForum.workId}</span>
                          <ExternalLink className="size-2.5" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          selectedForum.followed
                            ? "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                            : "bg-[#e85c5c] text-white hover:bg-rose-600"
                        }`}
                        onClick={() => toggleFollowForum(selectedForum)}
                        type="button"
                      >
                        {selectedForum.followed ? (
                          <>
                            <Check className="size-3.5" />
                            <span>Following (Pod)</span>
                          </>
                        ) : (
                          <>
                            <Plus className="size-3.5" />
                            <span>Follow Forum</span>
                          </>
                        )}
                      </button>
                      {selectedForum.creatorWebId === currentWebId &&
                        typeof selectedForum.closed === "boolean" && (
                          <button
                            className="flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-wait disabled:opacity-60"
                            disabled={updatingForumUri === selectedForum.forumUri}
                            onClick={() => handleToggleForumClosed(selectedForum)}
                            type="button"
                          >
                            {selectedForum.closed ? (
                              <LockOpen className="size-3.5" />
                            ) : (
                              <Lock className="size-3.5" />
                            )}
                            <span>
                              {updatingForumUri === selectedForum.forumUri
                                ? "Memperbarui..."
                                : selectedForum.closed
                                  ? "Buka Kembali"
                                  : "Tutup Forum"}
                            </span>
                          </button>
                        )}
                    </div>
                  </div>

                  <div className="mt-3 flex gap-4">
                    {selectedForum.bookCoverUrl && (
                      <img
                        alt={`Sampul ${selectedForum.bookTitle}`}
                        className="h-20 w-14 shrink-0 rounded object-cover shadow-sm"
                        src={selectedForum.bookCoverUrl}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <h2 className="m-0 text-lg font-bold text-stone-900">
                        {selectedForum.title}
                      </h2>
                      <p className="mt-1.5 text-xs text-stone-600 leading-relaxed">
                        {selectedForum.description || "Tidak ada deskripsi topik."}
                      </p>
                    </div>
                  </div>

                  {/* Pod Resource Metadata */}
                  <div className="mt-4 rounded-lg bg-stone-50 p-2.5 text-[11px] text-stone-500 space-y-1">
                    <div className="flex items-center gap-1.5 truncate">
                      <strong className="shrink-0 text-stone-700">
                        Pod Resource:
                      </strong>
                      <a
                        className="truncate font-mono text-[10px] text-rose-700 underline underline-offset-2"
                        href={selectedForum.forumUri}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {selectedForum.forumUri}
                      </a>
                    </div>
                    {selectedForum.creatorWebId && (
                      <div className="truncate">
                        <strong className="text-stone-700">Pembuat:</strong>{" "}
                        <span className="font-mono text-[10px] text-stone-600">
                          {selectedForum.creatorWebId}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {forumStatusError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">
                    {forumStatusError}
                  </p>
                )}

                {/* Discussion Feed / Comments */}
                <div>
                  <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
                    <MessageSquare className="size-3.5" />
                    <span>
                      Diskusi Lintas Pengguna ({(selectedForum.comments || []).length})
                    </span>
                  </h4>

                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {!selectedForum.comments ||
                    selectedForum.comments.length === 0 ? (
                      <p className="py-4 text-center text-xs text-stone-400 italic">
                        Belum ada komentar di forum ini. Jadilah yang pertama berdiskusi.
                      </p>
                    ) : (
                      selectedForum.comments.map((comment) => (
                        <div
                          key={comment.id}
                          className="rounded-lg bg-stone-50 border border-stone-100 p-3 text-xs"
                        >
                          <div className="flex items-center justify-between text-[10px] text-stone-400 mb-1">
                            <span className="font-semibold text-stone-700">
                              {comment.authorWebId === currentWebId
                                ? `${formatAuthorLabel(comment.authorWebId)} (Anda)`
                                : formatAuthorLabel(comment.authorWebId)}
                            </span>
                            {comment.createdAt && (
                              <span>
                                {new Date(comment.createdAt).toLocaleString(
                                  "id-ID",
                                  {
                                    dateStyle: "short",
                                    timeStyle: "short",
                                  },
                                )}
                              </span>
                            )}
                          </div>
                          <p className="text-stone-800 leading-relaxed">
                            {comment.content}
                          </p>
                          {comment.authorWebId && (
                            <p className="mt-1 font-mono text-[9px] text-stone-400 truncate">
                              {comment.authorWebId}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {selectedForum.unavailableCommentCount > 0 && (
                    <p className="mt-2 text-[11px] text-amber-700" role="status">
                      {selectedForum.unavailableCommentCount} komentar tidak dapat dibaca dari Pod penulisnya.
                    </p>
                  )}

                  {commentError && (
                    <p className="mt-2 text-xs text-red-700" role="alert">
                      {commentError}
                    </p>
                  )}

                  {selectedForum.closed === true ? (
                    <p className="mt-4 rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600">
                      Forum ini ditutup oleh pembuatnya. Komentar baru tidak dapat dikirim.
                    </p>
                  ) : selectedForum.closed === false ? (
                    <form className="mt-4 flex gap-2" onSubmit={handleSendComment}>
                      <input
                        className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none disabled:bg-stone-100"
                        disabled={isPostingComment}
                        onChange={(event) => setCommentInput(event.target.value)}
                        placeholder="Tulis pendapat atau pertanyaanmu..."
                        type="text"
                        value={commentInput}
                      />
                      <button
                        className="flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 focus:outline-none disabled:cursor-wait disabled:opacity-60"
                        disabled={isPostingComment || !commentInput.trim()}
                        type="submit"
                      >
                        <span>{isPostingComment ? "Mengirim..." : "Kirim"}</span>
                        <Send className="size-3.5" />
                      </button>
                    </form>
                  ) : (
                    <p
                      className="mt-4 rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600"
                      role={selectedForum.podReadError ? "alert" : "status"}
                    >
                      {selectedForum.podReadError
                        ? `Status forum tidak dapat dibaca dari Pod pembuat: ${selectedForum.podReadError} Komentar dinonaktifkan demi keamanan.`
                        : "Memeriksa status forum dari Pod pembuat..."}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-xs text-stone-500">
                Pilih forum di sebelah kiri atau cari berdasarkan ISBN untuk mulai berdiskusi.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Buat Forum Baru */}
      {showCreateModal && (
        <div
          aria-labelledby="create-forum-heading"
          aria-modal="true"
          className="fixed inset-0 z-30 grid place-items-center bg-black/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isCreating) {
              setShowCreateModal(false);
            }
          }}
          role="dialog"
        >
          <form
            className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-5 shadow-2xl"
            onSubmit={handleCreateForum}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3
                className="m-0 text-base font-bold text-stone-900"
                id="create-forum-heading"
              >
                Buat Forum Diskusi Literatur
              </h3>
              <button
                aria-label="Tutup modal"
                className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-rose-50"
                disabled={isCreating}
                onClick={() => setShowCreateModal(false)}
                type="button"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              {booksWithIsbn.length > 0 && (
                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-stone-600">
                    Pilih cepat dari rak buku Anda:
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                    {booksWithIsbn.map((book) => (
                      <button
                        key={book.id}
                        className={`rounded-md border px-2 py-1 text-[11px] transition ${
                          newIsbn === book.isbn
                            ? "border-[#e85c5c] bg-rose-50 font-semibold text-rose-800"
                            : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300"
                        }`}
                        onClick={() => setNewIsbn(book.isbn)}
                        type="button"
                      >
                        {book.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  ISBN-10 atau ISBN-13 Buku *
                </span>
                <input
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400 disabled:bg-stone-100"
                  disabled={isCreating}
                  onChange={(event) => setNewIsbn(event.target.value)}
                  placeholder="cth: 9780140328721"
                  required
                  type="text"
                  value={newIsbn}
                />
                <span className="mt-1 block text-[11px] text-stone-500">
                  Open Library akan menukar ISBN ini menjadi WorkID &amp; judul buku otomatis.
                </span>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  Judul Forum Diskusi *
                </span>
                <input
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400 disabled:bg-stone-100"
                  disabled={isCreating}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="cth: Analisis Karakter & Pesan Moral"
                  required
                  type="text"
                  value={newTitle}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  Deskripsi / Topik Bahasan
                </span>
                <textarea
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400 disabled:bg-stone-100"
                  disabled={isCreating}
                  onChange={(event) => setNewDesc(event.target.value)}
                  placeholder="Jelaskan topik yang ingin dibahas dalam forum ini..."
                  rows={3}
                  value={newDesc}
                />
              </label>

              <div className="rounded-lg bg-stone-50 p-2.5 text-[10px] text-stone-500 leading-relaxed">
                Forum akan disimpan ke Pod Anda (<code>aula/forums/&lt;slug&gt;.ttl</code>) dan otomatis didaftarkan ke Indeks Forum (<code>WorkID → URI Forum</code>).
              </div>
            </div>

            {createError && (
              <p className="mt-3 text-xs text-red-700" role="alert">
                {createError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
                disabled={isCreating}
                onClick={() => setShowCreateModal(false)}
                type="button"
              >
                Batal
              </button>
              <button
                className="rounded-lg bg-[#e85c5c] px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-600 disabled:cursor-wait disabled:opacity-60"
                disabled={isCreating}
                type="submit"
              >
                {isCreating ? "Menyimpan ke Pod..." : "Simpan ke Pod & Indeks"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

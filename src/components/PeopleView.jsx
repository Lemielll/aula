import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ExternalLink,
  Globe,
  Lock,
  RefreshCw,
  Search,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import MediaCard from "./MediaCard.jsx";
import { fallbackNameFromWebId } from "../services/solidPeople.js";

function PersonAvatar({ person }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (person.name || fallbackNameFromWebId(person.webId))
    .charAt(0)
    .toUpperCase();

  return (
    <div className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-rose-400 to-violet-600 text-xs font-bold text-white shadow-sm">
      {person.avatarUrl && !imgFailed ? (
        <img
          alt={person.name || person.webId}
          className="absolute inset-0 size-full object-cover"
          onError={() => setImgFailed(true)}
          src={person.avatarUrl}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export default function PeopleView({
  currentWebId,
  booksDocumentUrl,
  peopleState,
}) {
  const {
    followedPeople,
    directoryUsers,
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
    refreshDirectory,
    retryLoad,
  } = peopleState;

  const [webIdInput, setWebIdInput] = useState("");
  const [isFollowing, setIsFollowing] = useState(false);
  const [followError, setFollowError] = useState(null);
  const [directoryFilter, setDirectoryFilter] = useState("");

  const followedSet = useMemo(
    () => new Set(followedPeople.map((person) => person.webId)),
    [followedPeople],
  );

  const discoverableUsers = useMemo(() => {
    const q = directoryFilter.trim().toLowerCase();
    return directoryUsers.filter((user) => {
      if (user.webId === currentWebId) return false;
      if (!q) return true;
      return `${user.name || ""} ${user.webId || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [currentWebId, directoryFilter, directoryUsers]);

  async function handleFollowSubmit(event) {
    event.preventDefault();
    if (!webIdInput.trim()) return;

    setFollowError(null);
    setIsFollowing(true);
    try {
      await followByWebId(webIdInput);
      setWebIdInput("");
    } catch (error) {
      setFollowError(
        error instanceof Error
          ? error.message
          : "Gagal mengikuti WebID tersebut.",
      );
    } finally {
      setIsFollowing(false);
    }
  }

  async function handleQuickFollow(targetWebId) {
    setFollowError(null);
    setIsFollowing(true);
    try {
      await followByWebId(targetWebId);
    } catch (error) {
      setFollowError(
        error instanceof Error
          ? error.message
          : "Gagal mengikuti pengguna tersebut.",
      );
    } finally {
      setIsFollowing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rose-100 pb-4">
        <div>
          <h1 className="m-0 text-xl font-medium tracking-tight text-stone-900">
            Jejaring Pembaca &amp; Rak Buku
          </h1>
          <p className="mt-1 text-xs text-stone-500">
            Follow pengguna via Solid WebID (disimpan sebagai triples di{" "}
            <code>aula/follows/people.ttl</code>) dan lihat isi rak buku mereka langsung dari Pod target.
          </p>
        </div>

        {booksDocumentUrl && booksPublicRead !== null && (
          <button
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
              booksPublicRead
                ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            }`}
            disabled={isUpdatingBooksAccess}
            onClick={toggleOwnBooksPublicRead}
            title="Izinkan pengguna lain membaca aula/books.ttl Anda"
            type="button"
          >
            {booksPublicRead ? (
              <>
                <Globe className="size-3.5" />
                <span>Rak Buku Anda: Publik</span>
              </>
            ) : (
              <>
                <Lock className="size-3.5" />
                <span>Rak Buku Anda: Privat (Klik untuk Publik)</span>
              </>
            )}
          </button>
        )}
      </div>

      {saveError && (
        <div
          className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800"
          role="alert"
        >
          Gagal menyimpan daftar follow ke Solid Pod: {saveError}
        </div>
      )}

      {/* Follow by WebID Input */}
      <div className="rounded-xl border border-rose-100 bg-white p-4 shadow-sm space-y-3">
        <form
          className="flex flex-wrap items-center gap-2.5"
          onSubmit={handleFollowSubmit}
        >
          <label className="relative flex-1 min-w-[240px]">
            <span className="sr-only">Masukkan WebID pengguna target</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <input
              className="w-full rounded-lg border border-stone-200 bg-white py-2 pl-9 pr-3 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none disabled:bg-stone-100"
              disabled={isFollowing}
              onChange={(event) => setWebIdInput(event.target.value)}
              placeholder="Masukkan Solid WebID pengguna untuk di-follow (cth: https://budi.solidcommunity.net/profile/card#me)..."
              type="url"
              value={webIdInput}
            />
          </label>
          <button
            className="flex items-center gap-1.5 rounded-lg bg-[#e85c5c] px-4 py-2 text-xs font-semibold text-white hover:bg-rose-600 disabled:cursor-wait disabled:opacity-60"
            disabled={isFollowing || !webIdInput.trim()}
            type="submit"
          >
            <UserPlus className="size-3.5" />
            <span>{isFollowing ? "Memproses..." : "Follow WebID"}</span>
          </button>
        </form>

        {followError && (
          <p className="text-xs text-red-700" role="alert">
            {followError}
          </p>
        )}

        {/* Directory Discovery */}
        {directoryUsers.length > 0 && (
          <div className="border-t border-stone-100 pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-stone-600">
                Pembaca Terdaftar di Aula ({discoverableUsers.length}):
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  className="w-48 rounded-md border border-stone-200 px-2.5 py-1 text-[11px] text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none"
                  onChange={(event) => setDirectoryFilter(event.target.value)}
                  placeholder="Cari nama atau WebID..."
                  type="search"
                  value={directoryFilter}
                />
                <button
                  aria-label="Muat ulang direktori pembaca"
                  className="grid size-7 place-items-center rounded-md border border-stone-200 text-stone-500 hover:bg-stone-50"
                  onClick={refreshDirectory}
                  type="button"
                >
                  <RefreshCw className="size-3" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {discoverableUsers.map((user) => {
                const isAlreadyFollowed = followedSet.has(user.webId);
                return (
                  <div
                    key={user.webId}
                    className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50/70 px-2.5 py-1.5 text-xs"
                  >
                    <PersonAvatar person={user} />
                    <div className="min-w-0 max-w-[170px]">
                      <p className="m-0 truncate text-[11px] font-semibold text-stone-800">
                        {user.name}
                      </p>
                      <p className="m-0 truncate font-mono text-[9px] text-stone-400">
                        {user.webId}
                      </p>
                    </div>
                    {isAlreadyFollowed ? (
                      <button
                        className="ml-1 flex items-center gap-1 rounded bg-stone-200/70 px-2 py-1 text-[10px] font-semibold text-stone-600 hover:bg-stone-200"
                        onClick={() => loadBookshelfForPerson(user.webId)}
                        type="button"
                      >
                        <Check className="size-3" />
                        <span>Lihat Rak</span>
                      </button>
                    ) : (
                      <button
                        className="ml-1 flex items-center gap-1 rounded bg-rose-100 px-2 py-1 text-[10px] font-semibold text-rose-800 hover:bg-rose-200 disabled:opacity-50"
                        disabled={isFollowing}
                        onClick={() => handleQuickFollow(user.webId)}
                        type="button"
                      >
                        <UserPlus className="size-3" />
                        <span>Follow</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Main Master-Detail Content */}
      {isLoading ? (
        <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
          Memuat daftar pengguna yang diikuti dari Pod Anda...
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
          {/* Followed People List */}
          <div className="space-y-3 lg:col-span-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="m-0 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                <Users className="size-3.5" />
                <span>Mengikuti ({followedPeople.length})</span>
              </h2>
              {followsDocUrl && (
                <a
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-rose-700 underline underline-offset-2"
                  href={followsDocUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  <span>people.ttl</span>
                  <ExternalLink className="size-2.5" />
                </a>
              )}
            </div>

            {followedPeople.length === 0 ? (
              <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
                Anda belum mem-follow pengguna lain. Masukkan WebID di atas untuk mengikuti dan melihat rak buku mereka.
              </div>
            ) : (
              followedPeople.map((person) => {
                const isSelected = selectedPersonWebId === person.webId;
                return (
                  <div
                    key={person.webId}
                    className={`cursor-pointer rounded-xl border p-3.5 transition ${
                      isSelected
                        ? "border-[#e85c5c] bg-white shadow-md ring-1 ring-[#e85c5c]"
                        : "border-stone-200 bg-white/80 hover:border-stone-300 hover:bg-white"
                    }`}
                    onClick={() => loadBookshelfForPerson(person.webId)}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <PersonAvatar person={person} />
                        <div className="min-w-0">
                          <p className="m-0 truncate text-sm font-semibold text-stone-900">
                            {person.name}
                          </p>
                          <p className="m-0 truncate font-mono text-[10px] text-stone-400">
                            {person.webId}
                          </p>
                        </div>
                      </div>

                      <button
                        aria-label={`Unfollow ${person.name}`}
                        className="flex shrink-0 items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-[10px] font-semibold text-stone-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        onClick={(event) => {
                          event.stopPropagation();
                          unfollowPerson(person.webId);
                        }}
                        title="Unfollow (hapus triple dari people.ttl)"
                        type="button"
                      >
                        <UserMinus className="size-3" />
                        <span>Unfollow</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Target User Bookshelf Panel */}
          <div className="lg:col-span-8">
            {!selectedPersonWebId ? (
              <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
                Pilih pengguna di sebelah kiri untuk mengambil dan menampilkan rak buku (<code>aula/books.ttl</code>) langsung dari Pod mereka.
              </div>
            ) : isLoadingBookshelf ? (
              <div className="rounded-xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
                Mengambil data rak buku dari Solid Pod target...
              </div>
            ) : bookshelfError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-xs text-red-700">
                {bookshelfError}
              </div>
            ) : targetBookshelf ? (
              <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <PersonAvatar person={targetBookshelf.profile} />
                    <div className="min-w-0">
                      <h2 className="m-0 flex items-center gap-2 text-base font-bold text-stone-900">
                        <BookOpen className="size-4 text-[#e85c5c]" />
                        <span>Rak Buku {targetBookshelf.profile.name}</span>
                      </h2>
                      <a
                        className="mt-0.5 inline-flex items-center gap-1 truncate font-mono text-[10px] text-rose-700 underline underline-offset-2"
                        href={targetBookshelf.booksUrl}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <span>{targetBookshelf.booksUrl}</span>
                        <ExternalLink className="size-2.5" />
                      </a>
                    </div>
                  </div>

                  <button
                    className="flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-600 hover:bg-stone-50"
                    onClick={() => loadBookshelfForPerson(selectedPersonWebId)}
                    type="button"
                  >
                    <RefreshCw className="size-3" />
                    <span>Refresh Feed</span>
                  </button>
                </div>

                {targetBookshelf.accessDenied ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    Rak buku pengguna ini bersifat privat (<code>403 / 401</code>). Pemilik Pod perlu mengaktifkan izin baca publik pada <code>aula/books.ttl</code> (lewat tombol <strong>Rak Buku Anda: Publik</strong> di dashboard mereka).
                  </div>
                ) : targetBookshelf.notFound ||
                  targetBookshelf.books.length === 0 ? (
                  <p className="py-8 text-center text-xs text-stone-500">
                    Pengguna ini belum memiliki buku di rak <code>aula/books.ttl</code> mereka.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4">
                    {targetBookshelf.books.map((book) => (
                      <MediaCard item={book} key={book.id} readOnly />
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

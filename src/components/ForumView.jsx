import React, { useState } from "react";
import { BookOpen, Check, MessageSquare, Plus, Send, X } from "lucide-react";

export default function ForumView({ currentWebId, forums, onToggleFollow, onAddForum, onAddComment }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'followed'
  const [selectedForumId, setSelectedForumId] = useState(forums[0]?.id || null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Form state
  const [newTitle, setNewTitle] = useState("");
  const [newBookTitle, setNewBookTitle] = useState("");
  const [newIsbn, setNewIsbn] = useState("");
  const [newDesc, setNewDesc] = useState("");

  // Comment state
  const [commentInput, setCommentInput] = useState("");

  const filteredForums = forums.filter((forum) => {
    const matchTab = activeTab === "all" || forum.followed;
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      forum.title.toLowerCase().includes(q) ||
      forum.bookTitle.toLowerCase().includes(q) ||
      forum.isbn.toLowerCase().includes(q) ||
      forum.workId.toLowerCase().includes(q);
    return matchTab && matchQuery;
  });

  const selectedForum = forums.find((f) => f.id === selectedForumId) || filteredForums[0] || null;

  function handleCreateForum(e) {
    e.preventDefault();
    if (!newTitle.trim() || !newBookTitle.trim()) return;

    // Menghasilkan WorkID tiruan atau OpenLibrary format jika ISBN diisi
    const cleanIsbn = newIsbn.replace(/[^0-9X]/gi, "");
    const workId = cleanIsbn ? `OL${Math.abs(cleanIsbn.split("").reduce((a, b) => a + b.charCodeAt(0), 0) * 12345)}W` : "OL_UNINDEXED_W";

    const newForum = {
      id: `forum-${Date.now()}`,
      slug: newTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title: newTitle.trim(),
      bookTitle: newBookTitle.trim(),
      isbn: cleanIsbn || "N/A",
      workId: workId,
      creatorWebId: currentWebId,
      creatorName: "You",
      createdAt: new Date().toISOString(),
      description: newDesc.trim() || "Tidak ada deskripsi.",
      followed: true,
      comments: [],
    };

    onAddForum(newForum);
    setSelectedForumId(newForum.id);
    setShowCreateModal(false);
    setNewTitle("");
    setNewBookTitle("");
    setNewIsbn("");
    setNewDesc("");
  }

  function handleSendComment(e) {
    e.preventDefault();
    if (!commentInput.trim() || !selectedForum) return;

    const newComment = {
      id: `comment-${Date.now()}`,
      authorWebId: currentWebId,
      authorName: "You",
      createdAt: new Date().toISOString(),
      content: commentInput.trim(),
    };

    onAddComment(selectedForum.id, newComment);
    setCommentInput("");
  }

  return (
    <div className="space-y-6">
      {/* Top Banner & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rose-100 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-stone-900">
            Forum Diskusi Literatur
          </h2>
          <p className="mt-1 text-xs text-stone-500">
            Ruang diskusi berbasis buku &amp; WorkID yang tersimpan di Pod masing-masing pembuat.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            className="flex items-center gap-1.5 rounded-lg bg-[#e85c5c] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-rose-500"
            onClick={() => setShowCreateModal(true)}
            type="button"
          >
            <Plus className="size-3.5" />
            <span>Buat Forum Baru</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg bg-stone-200/60 p-1 text-xs font-medium">
          <button
            className={`rounded-md px-3 py-1.5 transition ${
              activeTab === "all"
                ? "bg-white text-stone-900 shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setActiveTab("all")}
            type="button"
          >
            Semua Forum ({forums.length})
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
            Forum yang Diikuti ({forums.filter((f) => f.followed).length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <input
            className="w-full rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none"
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul, ISBN, atau WorkID..."
            type="search"
            value={searchQuery}
          />
          {searchQuery && (
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
              onClick={() => setSearchQuery("")}
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Forum Content: Master-Detail Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Forum List (Left Column) */}
        <div className="space-y-3 lg:col-span-5">
          {filteredForums.length === 0 ? (
            <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
              Tidak ada forum yang cocok dengan kriteria pencarian.
            </div>
          ) : (
            filteredForums.map((forum) => {
              const isSelected = selectedForum?.id === forum.id;
              return (
                <div
                  key={forum.id}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    isSelected
                      ? "border-[#e85c5c] bg-white shadow-md ring-1 ring-[#e85c5c]"
                      : "border-stone-200 bg-white/70 hover:border-stone-300 hover:bg-white"
                  }`}
                  onClick={() => setSelectedForumId(forum.id)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-block rounded bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                      {forum.bookTitle}
                    </span>
                    <button
                      className={`flex items-center gap-1 shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                        forum.followed
                          ? "bg-stone-100 text-stone-600 hover:bg-stone-200"
                          : "bg-rose-100 text-rose-700 hover:bg-rose-200"
                      }`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFollow(forum.id);
                      }}
                      title={forum.followed ? "Unfollow Forum" : "Follow Forum"}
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

                  <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                    {forum.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-stone-400">
                    <span>ISBN: {forum.isbn}</span>
                    <span>•</span>
                    <span className="font-mono text-stone-500">{forum.workId}</span>
                    <span>•</span>
                    <span>{forum.comments.length} komentar</span>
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
              {/* Forum Header Info */}
              <div className="border-b border-stone-100 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 rounded-md bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                      <BookOpen className="size-3.5 text-stone-500" />
                      <span>{selectedForum.bookTitle}</span>
                    </span>
                    <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[10px] font-mono font-medium text-violet-700">
                      WorkID: {selectedForum.workId}
                    </span>
                  </div>

                  <button
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      selectedForum.followed
                        ? "border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                        : "bg-[#e85c5c] text-white hover:bg-rose-600"
                    }`}
                    onClick={() => onToggleFollow(selectedForum.id)}
                    type="button"
                  >
                    {selectedForum.followed ? (
                      <>
                        <Check className="size-3.5" />
                        <span>Following (Tersimpan di Pod)</span>
                      </>
                    ) : (
                      <>
                        <Plus className="size-3.5" />
                        <span>Follow Forum</span>
                      </>
                    )}
                  </button>
                </div>

                <h2 className="mt-3 text-lg font-bold text-stone-900">
                  {selectedForum.title}
                </h2>

                <p className="mt-2 text-xs text-stone-600 leading-relaxed">
                  {selectedForum.description}
                </p>

                {/* Pod URI Info Box */}
                <div className="mt-3 rounded-lg bg-stone-50 p-2.5 text-[11px] text-stone-500 space-y-1">
                  <div>
                    <strong className="text-stone-700">Pod Resource:</strong>{" "}
                    <code className="text-[10px] bg-stone-200/60 px-1 py-0.5 rounded">
                      /forums/{selectedForum.slug}.ttl
                    </code>
                  </div>
                  <div className="truncate">
                    <strong className="text-stone-700">Pembuat Forum:</strong>{" "}
                    <span className="text-stone-600 font-mono text-[10px]">{selectedForum.creatorWebId}</span>
                  </div>
                </div>
              </div>

              {/* Discussion Feed / Comments Section */}
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
                  <MessageSquare className="size-3.5" />
                  <span>Diskusi Lintas Pengguna ({selectedForum.comments.length})</span>
                </h4>

                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {selectedForum.comments.length === 0 ? (
                    <p className="py-4 text-center text-xs text-stone-400 italic">
                      Belum ada komentar di forum ini. Jadilah yang pertama berdiskusi!
                    </p>
                  ) : (
                    selectedForum.comments.map((comment) => (
                      <div
                        key={comment.id}
                        className="rounded-lg bg-stone-50 border border-stone-100 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between text-[10px] text-stone-400 mb-1">
                          <span className="font-semibold text-stone-700">
                            {comment.authorName}
                          </span>
                          <span>
                            {new Date(comment.createdAt).toLocaleDateString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="text-stone-800 leading-relaxed">
                          {comment.content}
                        </p>
                        <p className="mt-1 font-mono text-[9px] text-stone-400 truncate">
                          {comment.authorWebId}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Comment Input Form */}
                <form className="mt-4 flex gap-2" onSubmit={handleSendComment}>
                  <input
                    className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-800 placeholder:text-stone-400 focus:border-rose-400 focus:outline-none"
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Tulis pendapat atau pertanyaanmu..."
                    type="text"
                    value={commentInput}
                  />
                  <button
                    className="flex items-center gap-1.5 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 focus:outline-none"
                    type="submit"
                  >
                    <span>Kirim</span>
                    <Send className="size-3.5" />
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-xs text-stone-500">
              Pilih forum di sebelah kiri untuk melihat detail diskusi.
            </div>
          )}
        </div>
      </div>

      {/* Modal Buat Forum Baru */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-30 grid place-items-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
        >
          <form
            className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-5 shadow-2xl"
            onSubmit={handleCreateForum}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="m-0 text-base font-bold text-stone-900">
                Buat Forum Diskusi Literatur
              </h3>
              <button
                className="grid size-7 place-items-center rounded-full text-stone-400 hover:bg-rose-50"
                onClick={() => setShowCreateModal(false)}
                type="button"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  Judul Forum Diskusi *
                </span>
                <input
                  autoFocus
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400"
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Analisis Karakter & Plot Twist"
                  required
                  type="text"
                  value={newTitle}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  Judul Buku Terkait *
                </span>
                <input
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400"
                  onChange={(e) => setNewBookTitle(e.target.value)}
                  placeholder="e.g. Laut Bercerita"
                  required
                  type="text"
                  value={newBookTitle}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  ISBN Buku (Untuk integrasi WorkID Open Library)
                </span>
                <input
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400"
                  onChange={(e) => setNewIsbn(e.target.value)}
                  placeholder="e.g. 9786024246945"
                  type="text"
                  value={newIsbn}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-stone-700">
                  Deskripsi / Topik Bahasan
                </span>
                <textarea
                  className="w-full rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-900 outline-none focus:border-rose-400"
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Jelaskan topik yang ingin dibahas dalam forum ini..."
                  rows={3}
                  value={newDesc}
                />
              </label>

              <div className="rounded-lg bg-stone-50 p-2 text-[10px] text-stone-500">
                Resource forum akan disimpan di Pod Anda di path <code>/forums/&lt;slug&gt;.ttl</code> dan dipetakan ke <code>WorkID</code>.
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100"
                onClick={() => setShowCreateModal(false)}
                type="button"
              >
                Batal
              </button>
              <button
                className="rounded-lg bg-[#e85c5c] px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-600"
                type="submit"
              >
                Simpan ke Pod
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

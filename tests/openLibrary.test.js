import assert from "node:assert/strict";
import test from "node:test";
import {
  lookupOpenLibraryBook,
  normalizeIsbn,
} from "../src/services/openLibrary.js";

test("normalizes valid ISBN-10 and ISBN-13 values", () => {
  assert.equal(normalizeIsbn("0-306-40615-2"), "0306406152");
  assert.equal(normalizeIsbn("978-0-306-40615-7"), "9780306406157");
});

test("rejects malformed or invalid-checksum ISBNs", () => {
  assert.throws(() => normalizeIsbn("9780306406158"), /valid ISBN/);
  assert.throws(() => normalizeIsbn("not-an-isbn"), /valid ISBN/);
});

test("looks up an ISBN and returns its book metadata and WorkID", async () => {
  const requestedUrls = [];
  const responses = [
    {
      ok: true,
      status: 200,
      json: async () => ({
        title: "Fantastic Mr. Fox",
        publish_date: "October 1, 1988",
        covers: [-1, 15152634],
        works: [{ key: "/works/OL45804W" }],
      }),
    },
    {
      ok: true,
      status: 200,
      json: async () => ({
        title: "Fantastic Mr Fox",
        subjects: ["Juvenile fiction", "Fantasy fiction", "Animals"],
      }),
    },
  ];
  const result = await lookupOpenLibraryBook(
    "978-0-306-40615-7",
    async (url) => {
      requestedUrls.push(url);
      return responses.shift();
    },
  );

  assert.deepEqual(requestedUrls, [
    "https://openlibrary.org/isbn/9780306406157.json",
    "https://openlibrary.org/works/OL45804W.json",
  ]);
  assert.deepEqual(result, {
    isbn: "9780306406157",
    workId: "OL45804W",
    title: "Fantastic Mr. Fox",
    year: 1988,
    genres: ["Fantasy", "Children's", "Fiction"],
    coverUrl: "https://covers.openlibrary.org/b/id/15152634-L.jpg?default=false",
  });
});

test("reports ISBNs with no Open Library record", async () => {
  await assert.rejects(
    lookupOpenLibraryBook("9780306406157", async () => ({
      ok: false,
      status: 404,
    })),
    /couldn’t find a book/,
  );
});

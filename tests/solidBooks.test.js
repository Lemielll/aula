import assert from "node:assert/strict";
import test from "node:test";
import {
  createBooksDataset,
  readBooksFromDataset,
  saveBooksToPod,
} from "../src/services/solidBooks.js";

function responseFor(url, body, status = 200, headers = {}) {
  const response = new Response(body, {
    status,
    headers,
  });
  Object.defineProperty(response, "url", { value: url });
  return response;
}

test("round-trips book metadata through the Solid Pod dataset", () => {
  const books = [
    {
      id: "9780140328721-123",
      title: "Fantastic Mr. Fox",
      isbn: "9780140328721",
      workId: "OL45804W",
      year: 1988,
      genres: ["Children's", "Fantasy"],
      genre: "Children's",
      coverUrl: "https://covers.openlibrary.org/b/id/15152634-L.jpg",
      watchNext: false,
      added: 4,
    },
  ];

  assert.deepEqual(readBooksFromDataset(createBooksDataset(books)), books);
});

test("updates an existing Pod resource instead of trying to recreate it", async () => {
  const documentUrl = "https://example.pod/aula/books.ttl";
  let storedTurtle;
  const methods = [];
  const fetch = async (url, options = {}) => {
    methods.push(options.method || "GET");

    if (!options.method || options.method === "GET") {
      return storedTurtle
        ? responseFor(url, storedTurtle, 200, {
            "Content-Type": "text/turtle",
          })
        : responseFor(url, null, 404);
    }

    if (options.method === "PUT") {
      storedTurtle = options.body;
      return responseFor(url, null, 201);
    }

    return responseFor(url, null, 204);
  };
  const book = {
    id: "book-1",
    title: "First title",
    genres: ["Fiction"],
    genre: "Fiction",
    added: 1,
  };

  await saveBooksToPod(documentUrl, [book], fetch);
  await saveBooksToPod(
    documentUrl,
    [{ ...book, title: "Updated title" }],
    fetch,
  );

  assert.deepEqual(methods, ["GET", "PUT", "GET", "PATCH"]);
});

test("retries a create conflict by reading and updating the existing resource", async () => {
  const documentUrl = "https://example.pod/aula/books.ttl";
  let storedTurtle;
  let firstPut = true;
  const methods = [];
  const fetch = async (url, options = {}) => {
    methods.push(options.method || "GET");

    if (!options.method || options.method === "GET") {
      return storedTurtle
        ? responseFor(url, storedTurtle, 200, {
            "Content-Type": "text/turtle",
          })
        : responseFor(url, null, 404);
    }

    if (options.method === "PUT" && firstPut) {
      firstPut = false;
      storedTurtle = options.body;
      return responseFor(url, null, 412);
    }

    if (options.method === "PATCH") {
      return responseFor(url, null, 204);
    }

    throw new Error(`Unexpected Pod request: ${options.method}`);
  };

  await saveBooksToPod(
    documentUrl,
    [
      {
        id: "book-1",
        title: "First title",
        genres: ["Fiction"],
        genre: "Fiction",
        added: 1,
      },
    ],
    fetch,
  );

  assert.deepEqual(methods, ["GET", "PUT", "GET", "PATCH"]);
});

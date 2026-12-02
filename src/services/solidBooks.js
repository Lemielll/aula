import {
  addBoolean,
  addInteger,
  addStringNoLocale,
  addUrl,
  buildThing,
  createSolidDataset,
  createThing,
  FetchError,
  getBoolean,
  getInteger,
  getPodUrlAll,
  getSolidDataset,
  getStringNoLocale,
  getStringNoLocaleAll,
  getThingAll,
  getUrl,
  getUrlAll,
  removeThing,
  saveSolidDatasetAt,
  setThing,
  universalAccess,
} from "@inrupt/solid-client";

export const BOOKS_PATH = "aula/books.ttl";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const SCHEMA = "https://schema.org/";
const AULA_VOCAB = "https://github.com/Lemielll/aula/vocab#";

const predicates = {
  id: `${AULA_VOCAB}id`,
  watchNext: `${AULA_VOCAB}watchNext`,
  added: `${AULA_VOCAB}addedOrder`,
  name: `${SCHEMA}name`,
  isbn: `${SCHEMA}isbn`,
  year: `${SCHEMA}datePublished`,
  genre: `${SCHEMA}genre`,
  cover: `${SCHEMA}image`,
  work: `${SCHEMA}sameAs`,
};

const legacyDemoIds = new Set([
  "glass-garden",
  "after-rain",
  "quiet-orbit",
  "paper-moons",
  "open-water",
  "signal-fires",
  "little-north",
  "blue-meridian",
  "bumi-manusia",
  "laskar-pelangi",
  "laut-bercerita",
  "sapiens",
  "atomic-habits",
  "filosofi-teras",
  "the-midnight-library",
  "dune",
]);

export function readLegacyBooks() {
  const key = "aula.bookHistory.v1";
  const raw = window.localStorage.getItem(key);
  if (!raw) {
    return { key, books: [], hasStoredData: false };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(
      "Could not read your previous browser book list for Pod migration.",
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error("Your previous browser book list has an invalid format.");
  }

  return {
    key,
    hasStoredData: true,
    books: parsed.filter((book) => book && !legacyDemoIds.has(book.id)),
  };
}

function createBookThing(book) {
  const id = String(book.id || book.isbn || crypto.randomUUID());
  const genres = Array.isArray(book.genres) && book.genres.length
    ? book.genres
    : [book.genre].filter(Boolean);

  let thing = buildThing(
    createThing({ name: `book-${encodeURIComponent(id)}` }),
  )
    .addUrl(RDF_TYPE, `${SCHEMA}Book`)
    .addStringNoLocale(predicates.id, id)
    .addStringNoLocale(predicates.name, book.title)
    .addBoolean(predicates.watchNext, book.watchNext !== false)
    .addInteger(predicates.added, Number.isInteger(book.added) ? book.added : 0);

  if (book.isbn) {
    thing = thing.addStringNoLocale(predicates.isbn, book.isbn);
  }
  if (book.year) {
    thing = thing.addStringNoLocale(predicates.year, String(book.year));
  }
  if (book.workId) {
    thing = thing.addUrl(
      predicates.work,
      `https://openlibrary.org/works/${encodeURIComponent(book.workId)}`,
    );
  }
  if (book.coverUrl) {
    thing = thing.addUrl(predicates.cover, book.coverUrl);
  }
  for (const genre of genres) {
    if (typeof genre === "string" && genre.trim()) {
      thing = thing.addStringNoLocale(predicates.genre, genre.trim());
    }
  }

  return thing.build();
}

export function createBooksDataset(books) {
  return replaceBooksInDataset(createSolidDataset(), books);
}

function replaceBooksInDataset(dataset, books) {
  const withoutBooks = getThingAll(dataset)
    .filter((thing) => getUrlAll(thing, RDF_TYPE).includes(`${SCHEMA}Book`))
    .reduce((current, thing) => removeThing(current, thing), dataset);

  return books.reduce(
    (current, book) => setThing(current, createBookThing(book)),
    withoutBooks,
  );
}

function workIdFromThing(thing) {
  const workUrl = getUrlAll(thing, predicates.work).find((url) =>
    /^https:\/\/openlibrary\.org\/works\/OL\d+W\/?$/.test(url),
  );
  return workUrl?.match(/\/(OL\d+W)\/?$/)?.[1];
}

export function readBooksFromDataset(dataset) {
  return getThingAll(dataset)
    .filter((thing) => getUrlAll(thing, RDF_TYPE).includes(`${SCHEMA}Book`))
    .map((thing, index) => {
      const isbn = getStringNoLocale(thing, predicates.isbn);
      const workId = workIdFromThing(thing);
      const genres = getStringNoLocaleAll(thing, predicates.genre);
      const title = getStringNoLocale(thing, predicates.name);
      const year = getStringNoLocale(thing, predicates.year);
      const id = getStringNoLocale(thing, predicates.id);

      return {
        id: id || isbn || workId || `pod-book-${index}`,
        title: title || "Untitled book",
        isbn,
        workId,
        year: year ? Number.parseInt(year, 10) || null : null,
        genres,
        genre: genres[0] || "Uncategorized",
        coverUrl: getUrl(thing, predicates.cover),
        watchNext: getBoolean(thing, predicates.watchNext) ?? true,
        added: getInteger(thing, predicates.added) ?? index,
      };
    });
}

function mergeBooks(podBooks, localBooks) {
  const merged = [...podBooks];
  const seen = new Set(
    podBooks.map((book) =>
      book.isbn ? `isbn:${book.isbn}` : `id:${book.id}`,
    ),
  );

  for (const book of localBooks) {
    const key = book.isbn ? `isbn:${book.isbn}` : `id:${book.id}`;
    if (!seen.has(key)) {
      merged.push(book);
      seen.add(key);
    }
  }

  return merged;
}

export async function loadBooksFromPod(webId, fetch, localBooks = []) {
  const podUrls = await getPodUrlAll(webId, { fetch });
  const podUrl = podUrls[0];
  if (!podUrl) {
    throw new Error("No Solid Pod is linked to this WebID.");
  }

  const normalizedPodUrl = podUrl.endsWith("/") ? podUrl : `${podUrl}/`;
  const documentUrl = new URL(BOOKS_PATH, normalizedPodUrl).toString();
  let dataset;
  let podBooks = [];

  try {
    dataset = await getSolidDataset(documentUrl, { fetch });
    podBooks = readBooksFromDataset(dataset);
  } catch (error) {
    if (!(error instanceof FetchError) || error.statusCode !== 404) {
      throw error;
    }
    dataset = createSolidDataset();
  }

  const books = mergeBooks(podBooks, localBooks);
  const needsMigration = books.length > podBooks.length;
  if (needsMigration) {
    await saveBooksToPod(documentUrl, books, fetch);
  }

  return { documentUrl, books };
}

export async function saveBooksToPod(documentUrl, books, fetch) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let dataset;
    try {
      dataset = await getSolidDataset(documentUrl, { fetch });
    } catch (error) {
      if (!(error instanceof FetchError) || error.statusCode !== 404) {
        throw error;
      }
      dataset = createSolidDataset();
    }

    try {
      return await saveSolidDatasetAt(
        documentUrl,
        replaceBooksInDataset(dataset, books),
        { fetch },
      );
    } catch (error) {
      if (
        !(error instanceof FetchError) ||
        error.statusCode !== 412 ||
        attempt === 2
      ) {
        throw error;
      }
    }
  }

  throw new Error("Could not save books after repeated Pod conflicts.");
}

export function clearLegacyBooks(key) {
  window.localStorage.removeItem(key);
}

export async function getBooksPublicRead(documentUrl, fetch) {
  try {
    const access = await universalAccess.getPublicAccess(documentUrl, { fetch });
    return Boolean(access?.read);
  } catch {
    return null;
  }
}

export async function setBooksPublicRead(documentUrl, isPublic, fetch) {
  const access = await universalAccess.setPublicAccess(
    documentUrl,
    { read: Boolean(isPublic) },
    { fetch },
  );
  return Boolean(access?.read);
}

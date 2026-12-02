const OPEN_LIBRARY_ISBN_ENDPOINT = "https://openlibrary.org/isbn/";
const OPEN_LIBRARY_WORK_ENDPOINT = "https://openlibrary.org";
const OPEN_LIBRARY_COVER_ENDPOINT = "https://covers.openlibrary.org/b/id/";

const genreRules = [
  [/science fiction|\bsci[- ]fi\b/i, "Science Fiction"],
  [/historical fiction/i, "Historical Fiction"],
  [/fantasy/i, "Fantasy"],
  [/mystery|detective/i, "Mystery"],
  [/thriller/i, "Thriller"],
  [/horror/i, "Horror"],
  [/romance|love stories/i, "Romance"],
  [/biograph/i, "Biography"],
  [/poetry/i, "Poetry"],
  [/drama|plays/i, "Drama"],
  [/adventure/i, "Adventure"],
  [/\bhistory\b/i, "History"],
  [/children|juvenile/i, "Children's"],
  [/non.?fiction/i, "Nonfiction"],
  [/\bfiction\b/i, "Fiction"],
];

export function normalizeIsbn(value) {
  if (typeof value !== "string") {
    throw new Error("Enter a valid ISBN-10 or ISBN-13.");
  }

  const isbn = value.replace(/[\s-]/g, "").toUpperCase();

  if (/^\d{13}$/.test(isbn)) {
    const checksum = [...isbn].reduce(
      (sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
    if (checksum % 10 === 0) {
      return isbn;
    }
  }

  if (/^\d{9}[\dX]$/.test(isbn)) {
    const checksum = [...isbn].reduce(
      (sum, digit, index) =>
        sum + (digit === "X" ? 10 : Number(digit)) * (10 - index),
      0,
    );
    if (checksum % 11 === 0) {
      return isbn;
    }
  }

  throw new Error("Enter a valid ISBN-10 or ISBN-13.");
}

async function fetchOpenLibraryJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: { Accept: "application/json" },
  });

  if (response.status === 404) {
    throw new Error("Open Library couldn’t find a book with that ISBN.");
  }
  if (!response.ok) {
    throw new Error(`Open Library lookup failed (HTTP ${response.status}).`);
  }

  return response.json();
}

function getGenres(subjects) {
  if (!Array.isArray(subjects)) {
    return [];
  }

  const normalizedSubjects = subjects.filter(
    (subject) => typeof subject === "string",
  );
  const genres = genreRules
    .filter(([pattern]) => normalizedSubjects.some((subject) => pattern.test(subject)))
    .map(([, genre]) => genre);

  return [...new Set(genres)].slice(0, 3);
}

function getPublicationYear(...dates) {
  for (const date of dates) {
    if (typeof date !== "string") {
      continue;
    }
    const match = date.match(/\b(\d{4})\b/);
    if (match) {
      return Number(match[1]);
    }
  }
  return null;
}

function getCoverUrl(...coverLists) {
  for (const covers of coverLists) {
    if (!Array.isArray(covers)) {
      continue;
    }
    const coverId = covers.find(
      (candidate) => Number.isInteger(candidate) && candidate > 0,
    );
    if (coverId) {
      return `${OPEN_LIBRARY_COVER_ENDPOINT}${coverId}-L.jpg?default=false`;
    }
  }
  return null;
}

export async function lookupOpenLibraryBook(isbnInput, fetchImpl = fetch) {
  const isbn = normalizeIsbn(isbnInput);
  const edition = await fetchOpenLibraryJson(
    `${OPEN_LIBRARY_ISBN_ENDPOINT}${encodeURIComponent(isbn)}.json`,
    fetchImpl,
  );
  const workKey = edition.works?.find(
    (work) =>
      typeof work.key === "string" && /^\/works\/OL\d+W$/.test(work.key),
  )?.key;

  if (!workKey) {
    throw new Error("Open Library returned no WorkID for that ISBN.");
  }

  const work = await fetchOpenLibraryJson(
    `${OPEN_LIBRARY_WORK_ENDPOINT}${workKey}.json`,
    fetchImpl,
  );
  const title =
    typeof edition.title === "string" && edition.title.trim()
      ? edition.title.trim()
      : typeof work.title === "string"
        ? work.title.trim()
        : "";

  if (!title) {
    throw new Error("Open Library returned no title for that ISBN.");
  }

  return {
    isbn,
    workId: workKey.slice("/works/".length),
    title,
    year: getPublicationYear(edition.publish_date, work.first_publish_date),
    genres: getGenres(work.subjects),
    coverUrl: getCoverUrl(edition.covers, work.covers),
  };
}

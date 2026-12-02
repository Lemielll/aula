import {
  addStringNoLocale,
  addUrl,
  buildThing,
  createSolidDataset,
  createThing,
  FetchError,
  getPodUrlAll,
  getSolidDataset,
  getStringNoLocale,
  getThing,
  getThingAll,
  getUrl,
  getUrlAll,
  removeThing,
  saveSolidDatasetAt,
  setThing,
  universalAccess,
} from "@inrupt/solid-client";

const FOLLOWS_FORUMS_PATH = "aula/follows/forums.ttl";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const SCHEMA = "https://schema.org/";
const AULA_VOCAB = "https://github.com/Lemielll/aula/vocab#";

const predicates = {
  forumType: `${AULA_VOCAB}Forum`,
  commentType: `${AULA_VOCAB}ForumComment`,
  followType: `${AULA_VOCAB}FollowedForum`,
  id: `${AULA_VOCAB}id`,
  slug: `${AULA_VOCAB}slug`,
  workId: `${AULA_VOCAB}workId`,
  bookTitle: `${AULA_VOCAB}bookTitle`,
  bookCover: `${AULA_VOCAB}bookCover`,
  creatorWebId: `${AULA_VOCAB}creatorWebId`,
  authorWebId: `${AULA_VOCAB}authorWebId`,
  forumUri: `${AULA_VOCAB}followsForum`,
  followedAt: `${AULA_VOCAB}followedAt`,
  name: `${SCHEMA}name`,
  description: `${SCHEMA}description`,
  isbn: `${SCHEMA}isbn`,
  sameAs: `${SCHEMA}sameAs`,
  dateCreated: `${SCHEMA}dateCreated`,
  text: `${SCHEMA}text`,
};

export function slugifyForumTitle(title) {
  const base = String(title || "forum")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "forum";
}

function workIdFromThing(thing) {
  const direct = getStringNoLocale(thing, predicates.workId);
  if (direct && /^OL\d+W$/i.test(direct)) {
    return direct.toUpperCase();
  }
  const workUrl = getUrlAll(thing, predicates.sameAs).find((url) =>
    /^https:\/\/openlibrary\.org\/works\/OL\d+W\/?$/i.test(url),
  );
  return workUrl?.match(/\/(OL\d+W)\/?$/i)?.[1]?.toUpperCase() || "";
}

function createCommentThing(comment) {
  const id = String(comment.id || `comment-${Date.now()}`);
  let thing = buildThing(
    createThing({ name: `comment-${encodeURIComponent(id)}` }),
  )
    .addUrl(RDF_TYPE, predicates.commentType)
    .addStringNoLocale(predicates.id, id)
    .addStringNoLocale(predicates.text, comment.content)
    .addStringNoLocale(
      predicates.dateCreated,
      comment.createdAt || new Date().toISOString(),
    );

  if (comment.authorWebId) {
    thing = thing.addUrl(predicates.authorWebId, comment.authorWebId);
  }
  return thing.build();
}

export function createForumDataset(forum) {
  let forumThing = buildThing(createThing({ name: "forum" }))
    .addUrl(RDF_TYPE, predicates.forumType)
    .addStringNoLocale(predicates.name, forum.title)
    .addStringNoLocale(
      predicates.dateCreated,
      forum.createdAt || new Date().toISOString(),
    );

  if (forum.slug) {
    forumThing = forumThing.addStringNoLocale(predicates.slug, forum.slug);
  }
  if (forum.description) {
    forumThing = forumThing.addStringNoLocale(
      predicates.description,
      forum.description,
    );
  }
  if (forum.isbn) {
    forumThing = forumThing.addStringNoLocale(predicates.isbn, forum.isbn);
  }
  if (forum.workId) {
    forumThing = forumThing
      .addStringNoLocale(predicates.workId, forum.workId.toUpperCase())
      .addUrl(
        predicates.sameAs,
        `https://openlibrary.org/works/${encodeURIComponent(forum.workId.toUpperCase())}`,
      );
  }
  if (forum.bookTitle) {
    forumThing = forumThing.addStringNoLocale(
      predicates.bookTitle,
      forum.bookTitle,
    );
  }
  if (forum.bookCoverUrl) {
    forumThing = forumThing.addUrl(predicates.bookCover, forum.bookCoverUrl);
  }
  if (forum.creatorWebId) {
    forumThing = forumThing.addUrl(
      predicates.creatorWebId,
      forum.creatorWebId,
    );
  }

  let dataset = setThing(createSolidDataset(), forumThing.build());
  for (const comment of forum.comments || []) {
    dataset = setThing(dataset, createCommentThing(comment));
  }
  return dataset;
}

export function readForumFromDataset(dataset, forumUri = "") {
  const things = getThingAll(dataset);
  const forumThing =
    (forumUri ? getThing(dataset, `${forumUri}#forum`) : null) ||
    things.find((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.forumType),
    );

  if (!forumThing) {
    return null;
  }

  const comments = things
    .filter((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.commentType),
    )
    .map((thing, index) => ({
      id: getStringNoLocale(thing, predicates.id) || `pod-comment-${index}`,
      authorWebId: getUrl(thing, predicates.authorWebId) || "",
      content: getStringNoLocale(thing, predicates.text) || "",
      createdAt: getStringNoLocale(thing, predicates.dateCreated) || "",
    }))
    .filter((comment) => comment.content)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    forumUri,
    slug: getStringNoLocale(forumThing, predicates.slug) || "",
    title: getStringNoLocale(forumThing, predicates.name) || "Untitled forum",
    description: getStringNoLocale(forumThing, predicates.description) || "",
    isbn: getStringNoLocale(forumThing, predicates.isbn) || "",
    workId: workIdFromThing(forumThing),
    bookTitle: getStringNoLocale(forumThing, predicates.bookTitle) || "",
    bookCoverUrl: getUrl(forumThing, predicates.bookCover) || null,
    creatorWebId: getUrl(forumThing, predicates.creatorWebId) || "",
    createdAt: getStringNoLocale(forumThing, predicates.dateCreated) || "",
    comments,
  };
}

export async function resolvePrimaryPodUrl(webId, fetch) {
  const podUrls = await getPodUrlAll(webId, { fetch });
  const podUrl = podUrls[0];
  if (!podUrl) {
    throw new Error("No Solid Pod is linked to this WebID.");
  }
  return podUrl.endsWith("/") ? podUrl : `${podUrl}/`;
}

export async function createForumOnPod(webId, forumInput, fetch) {
  const podBaseUrl = await resolvePrimaryPodUrl(webId, fetch);
  const baseSlug = slugifyForumTitle(forumInput.title);
  const uniqueSuffix = Date.now().toString(36);
  const slug = `${baseSlug}-${uniqueSuffix}`;
  const forumUri = new URL(`aula/forums/${slug}.ttl`, podBaseUrl).toString();

  const forum = {
    forumUri,
    slug,
    title: forumInput.title.trim(),
    description: (forumInput.description || "").trim(),
    isbn: forumInput.isbn,
    workId: forumInput.workId,
    bookTitle: forumInput.bookTitle,
    bookCoverUrl: forumInput.bookCoverUrl || null,
    creatorWebId: webId,
    createdAt: new Date().toISOString(),
    comments: [],
  };

  await saveSolidDatasetAt(forumUri, createForumDataset(forum), { fetch });

  let publicAccessConfigured = false;
  try {
    await universalAccess.setPublicAccess(
      forumUri,
      { read: true, append: true },
      { fetch },
    );
    publicAccessConfigured = true;
  } catch {
    // Some Solid providers restrict programmatic ACL changes; forum still remains stored on creator's Pod.
  }

  return { forumUri, forum, publicAccessConfigured };
}

export async function fetchForumFromPod(forumUri, fetchImpl = fetch) {
  const dataset = await getSolidDataset(forumUri, { fetch: fetchImpl });
  return readForumFromDataset(dataset, forumUri);
}

export async function appendCommentToForumPod(forumUri, comment, fetchImpl) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const dataset = await getSolidDataset(forumUri, { fetch: fetchImpl });
    const updated = setThing(dataset, createCommentThing(comment));

    try {
      await saveSolidDatasetAt(forumUri, updated, { fetch: fetchImpl });
      return readForumFromDataset(updated, forumUri);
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

  throw new Error("Could not save comment after repeated Pod conflicts.");
}

function createFollowedForumThing(forum) {
  const key = encodeURIComponent(forum.forumUri);
  let thing = buildThing(createThing({ name: `follow-${key}` }))
    .addUrl(RDF_TYPE, predicates.followType)
    .addUrl(predicates.forumUri, forum.forumUri)
    .addStringNoLocale(
      predicates.followedAt,
      forum.followedAt || new Date().toISOString(),
    );

  if (forum.title) {
    thing = thing.addStringNoLocale(predicates.name, forum.title);
  }
  if (forum.workId) {
    thing = thing
      .addStringNoLocale(predicates.workId, forum.workId.toUpperCase())
      .addUrl(
        predicates.sameAs,
        `https://openlibrary.org/works/${encodeURIComponent(forum.workId.toUpperCase())}`,
      );
  }
  if (forum.isbn) {
    thing = thing.addStringNoLocale(predicates.isbn, forum.isbn);
  }
  if (forum.bookTitle) {
    thing = thing.addStringNoLocale(predicates.bookTitle, forum.bookTitle);
  }
  if (forum.bookCoverUrl) {
    thing = thing.addUrl(predicates.bookCover, forum.bookCoverUrl);
  }
  if (forum.creatorWebId) {
    thing = thing.addUrl(predicates.creatorWebId, forum.creatorWebId);
  }

  return thing.build();
}

function replaceFollowedForumsInDataset(dataset, followedForums) {
  const withoutFollows = getThingAll(dataset)
    .filter((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.followType),
    )
    .reduce((current, thing) => removeThing(current, thing), dataset);

  return followedForums.reduce(
    (current, forum) => setThing(current, createFollowedForumThing(forum)),
    withoutFollows,
  );
}

export function createFollowedForumsDataset(followedForums) {
  return replaceFollowedForumsInDataset(createSolidDataset(), followedForums);
}

export function readFollowedForumsFromDataset(dataset) {
  return getThingAll(dataset)
    .filter((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.followType),
    )
    .map((thing) => {
      const forumUri = getUrl(thing, predicates.forumUri);
      if (!forumUri) return null;
      return {
        forumUri,
        title: getStringNoLocale(thing, predicates.name) || "Untitled forum",
        workId: workIdFromThing(thing),
        isbn: getStringNoLocale(thing, predicates.isbn) || "",
        bookTitle: getStringNoLocale(thing, predicates.bookTitle) || "",
        bookCoverUrl: getUrl(thing, predicates.bookCover) || null,
        creatorWebId: getUrl(thing, predicates.creatorWebId) || "",
        followedAt: getStringNoLocale(thing, predicates.followedAt) || "",
      };
    })
    .filter(Boolean);
}

export async function loadFollowedForumsFromPod(webId, fetch) {
  const podBaseUrl = await resolvePrimaryPodUrl(webId, fetch);
  const documentUrl = new URL(FOLLOWS_FORUMS_PATH, podBaseUrl).toString();

  try {
    const dataset = await getSolidDataset(documentUrl, { fetch });
    return {
      documentUrl,
      followedForums: readFollowedForumsFromDataset(dataset),
    };
  } catch (error) {
    if (error instanceof FetchError && error.statusCode === 404) {
      return { documentUrl, followedForums: [] };
    }
    throw error;
  }
}

export async function saveFollowedForumsToPod(
  documentUrl,
  followedForums,
  fetch,
) {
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
        replaceFollowedForumsInDataset(dataset, followedForums),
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

  throw new Error("Could not save followed forums after repeated Pod conflicts.");
}

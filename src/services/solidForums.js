import {
  addBoolean,
  addStringNoLocale,
  addUrl,
  buildThing,
  createSolidDataset,
  createThing,
  deleteSolidDataset,
  FetchError,
  getPodUrlAll,
  getSolidDataset,
  getBoolean,
  getStringNoLocale,
  getThing,
  getThingAll,
  getUrl,
  getUrlAll,
  removeThing,
  saveSolidDatasetAt,
  setBoolean,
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
  commentReferenceType: `${AULA_VOCAB}ForumCommentReference`,
  followType: `${AULA_VOCAB}FollowedForum`,
  closed: `${AULA_VOCAB}closed`,
  commentUri: `${AULA_VOCAB}commentUri`,
  inReplyTo: `${AULA_VOCAB}inReplyTo`,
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

function createCommentReferenceThing(reference) {
  let thing = buildThing(
    createThing({
      name: `comment-reference-${encodeURIComponent(reference.id)}`,
    }),
  )
    .addUrl(RDF_TYPE, predicates.commentReferenceType)
    .addStringNoLocale(predicates.id, reference.id)
    .addUrl(predicates.commentUri, reference.commentUri)
    .addStringNoLocale(
      predicates.dateCreated,
      reference.createdAt || new Date().toISOString(),
    );

  if (reference.authorWebId) {
    thing = thing.addUrl(predicates.authorWebId, reference.authorWebId);
  }
  return thing.build();
}

export function readCommentFromDataset(dataset, commentUri = "") {
  const things = getThingAll(dataset);
  const commentThing =
    (commentUri ? getThing(dataset, `${commentUri}#comment`) : null) ||
    things.find((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.commentType),
    );

  if (!commentThing) {
    return null;
  }

  const content = getStringNoLocale(commentThing, predicates.text);
  if (!content) {
    return null;
  }

  return {
    id: getStringNoLocale(commentThing, predicates.id) || commentUri,
    commentUri,
    forumUri: getUrl(commentThing, predicates.inReplyTo) || "",
    authorWebId: getUrl(commentThing, predicates.authorWebId) || "",
    content,
    createdAt: getStringNoLocale(commentThing, predicates.dateCreated) || "",
  };
}

export function createCommentDataset(comment, forumUri) {
  const commentThing = createCommentThing(comment);
  const withForumLink = addUrl(commentThing, predicates.inReplyTo, forumUri);
  return setThing(createSolidDataset(), withForumLink);
}

async function removeCommentResource(commentUri, fetchImpl) {
  try {
    await deleteSolidDataset(commentUri, { fetch: fetchImpl });
  } catch (error) {
    if (!(error instanceof FetchError) || error.statusCode !== 404) {
      throw error;
    }
  }
}

export function createForumDataset(forum) {
  let forumThing = buildThing(createThing({ name: "forum" }))
    .addUrl(RDF_TYPE, predicates.forumType)
    .addBoolean(predicates.closed, forum.closed === true)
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
  for (const reference of forum.commentRefs || []) {
    dataset = setThing(dataset, createCommentReferenceThing(reference));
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

  const commentRefs = things
    .filter((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.commentReferenceType),
    )
    .map((thing) => ({
      id: getStringNoLocale(thing, predicates.id) || "",
      commentUri: getUrl(thing, predicates.commentUri) || "",
      authorWebId: getUrl(thing, predicates.authorWebId) || "",
      createdAt: getStringNoLocale(thing, predicates.dateCreated) || "",
    }))
    .filter((reference) => reference.id && reference.commentUri);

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
    closed: getBoolean(forumThing, predicates.closed) ?? false,
    comments,
    commentRefs,
    unavailableCommentCount: 0,
  };
}

export async function resolvePrimaryPodUrl(webId, fetch) {
  const webIdProfile = await getSolidDataset(webId, { fetch });
  const podUrls = await getPodUrlAll(webId, {
    fetch,
    webIdProfile,
  });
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
    closed: false,
    comments: [],
    commentRefs: [],
  };

  await saveSolidDatasetAt(forumUri, createForumDataset(forum), { fetch });

  try {
    await universalAccess.setPublicAccess(
      forumUri,
      { read: true, append: true, write: false, control: false },
      { fetch },
    );
  } catch (error) {
    try {
      await deleteSolidDataset(forumUri, { fetch });
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error
          ? cleanupError.message
          : "Unknown cleanup error.";
      throw new Error(
        `Could not configure public forum access, and the forum resource could not be removed: ${cleanupMessage}`,
      );
    }
    throw new Error(
      `Could not configure public read and append access for the forum: ${
        error instanceof Error ? error.message : "Unknown access-control error."
      }`,
    );
  }

  return { forumUri, forum, publicAccessConfigured: true };
}

export async function fetchForumFromPod(
  forumUri,
  fetchImpl = fetch,
  publicFetch = fetch,
) {
  const dataset = await getSolidDataset(forumUri, { fetch: fetchImpl });
  const forum = readForumFromDataset(dataset, forumUri);
  if (!forum) {
    return null;
  }

  const results = await Promise.allSettled(
    forum.commentRefs.map(async (reference) => {
      let commentDataset;
      if (!isCommentResourceUri(reference.commentUri)) {
        throw new Error("Comment reference is not a valid public Pod resource.");
      }
      commentDataset = await getSolidDataset(reference.commentUri, {
        fetch: publicFetch,
      });
      const comment = readCommentFromDataset(
        commentDataset,
        reference.commentUri,
      );
      if (
        !comment ||
        comment.forumUri !== forumUri ||
        comment.id !== reference.id ||
        comment.authorWebId !== reference.authorWebId
      ) {
        throw new Error("Comment resource does not match its forum reference.");
      }
      return comment;
    }),
  );
  const referencedComments = results
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);
  const unavailableCommentCount = results.filter(
    (result) => result.status === "rejected",
  ).length;
  const commentsById = new Map(
    [...forum.comments, ...referencedComments].map((comment) => [
      comment.id,
      comment,
    ]),
  );

  return {
    ...forum,
    comments: [...commentsById.values()].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    ),
    unavailableCommentCount,
  };
}

function forumUriBelongsToPod(forumUri, podUrl) {
  const targetUrl = new URL(forumUri);
  const normalizedPodUrl = podUrl.endsWith("/") ? podUrl : `${podUrl}/`;
  const forumsContainer = new URL("aula/forums/", normalizedPodUrl);
  const fileName = targetUrl.pathname.slice(forumsContainer.pathname.length);

  return (
    targetUrl.protocol === "https:" &&
    targetUrl.origin === forumsContainer.origin &&
    targetUrl.pathname.startsWith(forumsContainer.pathname) &&
    /^[a-z0-9-]+\.ttl$/i.test(fileName) &&
    !targetUrl.search &&
    !targetUrl.hash
  );
}

function isCommentResourceUri(commentUri) {
  try {
    const url = new URL(commentUri);
    return (
      url.protocol === "https:" &&
      !url.search &&
      !url.hash &&
      /\/aula\/comments\/comment-[a-z0-9-]+\.ttl$/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

async function getOwnerForumDataset(webId, forumUri, fetchImpl) {
  try {
    new URL(forumUri);
  } catch {
    throw new Error("Forum URI is invalid.");
  }

  const webIdProfile = await getSolidDataset(webId, { fetch: fetchImpl });
  const podUrls = await getPodUrlAll(webId, {
    fetch: fetchImpl,
    webIdProfile,
  });
  if (!podUrls.some((candidate) => forumUriBelongsToPod(forumUri, candidate))) {
    throw new Error("Only the forum creator can change forum settings.");
  }

  const dataset = await getSolidDataset(forumUri, { fetch: fetchImpl });
  const forum = readForumFromDataset(dataset, forumUri);
  if (!forum || forum.creatorWebId !== webId) {
    throw new Error("This forum is not owned by the signed-in WebID.");
  }
  return { dataset, forum };
}

export async function setForumClosedOnPod(
  webId,
  forumUri,
  closed,
  fetchImpl,
  setPublicAccess = universalAccess.setPublicAccess,
) {
  const { dataset, forum } = await getOwnerForumDataset(
    webId,
    forumUri,
    fetchImpl,
  );
  const forumThing =
    getThing(dataset, `${forumUri}#forum`) ||
    getThingAll(dataset).find((thing) =>
      getUrlAll(thing, RDF_TYPE).includes(predicates.forumType),
    );
  if (!forumThing) {
    throw new Error("Forum metadata is missing from its Pod resource.");
  }

  const updatedForumThing = setBoolean(
    forumThing,
    predicates.closed,
    closed,
  );
  const updatedDataset = setThing(dataset, updatedForumThing);
  const fetchOptions = { fetch: fetchImpl };
  const previousAppend = !forum.closed;

  if (closed) {
    await setPublicAccess(
      forumUri,
      { read: true, append: false, write: false, control: false },
      fetchOptions,
    );
    try {
      await saveSolidDatasetAt(forumUri, updatedDataset, fetchOptions);
    } catch (error) {
      try {
        await setPublicAccess(
          forumUri,
          {
            read: true,
            append: previousAppend,
            write: false,
            control: false,
          },
          fetchOptions,
        );
      } catch (restoreError) {
        const restoreMessage =
          restoreError instanceof Error
            ? restoreError.message
            : "Unknown access-control error.";
        throw new Error(
          `Could not update forum status, and access permissions could not be restored: ${restoreMessage}`,
        );
      }
      throw error;
    }
  } else {
    await saveSolidDatasetAt(forumUri, updatedDataset, fetchOptions);
    try {
      await setPublicAccess(
        forumUri,
        { read: true, append: true, write: false, control: false },
        fetchOptions,
      );
    } catch (error) {
      try {
        const restoredThing = setBoolean(
          forumThing,
          predicates.closed,
          forum.closed,
        );
        await saveSolidDatasetAt(
          forumUri,
          setThing(dataset, restoredThing),
          fetchOptions,
        );
      } catch (restoreError) {
        const restoreMessage =
          restoreError instanceof Error
            ? restoreError.message
            : "Unknown Pod update error.";
        throw new Error(
          `Could not reopen forum, and its closed status could not be restored: ${restoreMessage}`,
        );
      }
      throw error;
    }
  }

  return { ...forum, closed };
}

export async function appendCommentReferenceToForumPod(
  forumUri,
  reference,
  fetchImpl,
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const dataset = await getSolidDataset(forumUri, { fetch: fetchImpl });
    const forum = readForumFromDataset(dataset, forumUri);
    if (!forum) {
      throw new Error("Forum metadata could not be read from its Pod.");
    }
    if (forum.closed) {
      throw new Error("This forum is closed to new comments.");
    }

    const existingReference = forum.commentRefs.find(
      (item) => item.id === reference.id,
    );
    if (existingReference) {
      return existingReference;
    }
    const updated = setThing(
      dataset,
      createCommentReferenceThing(reference),
    );

    try {
      await saveSolidDatasetAt(forumUri, updated, { fetch: fetchImpl });
      return reference;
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

  throw new Error("Could not add comment reference after repeated Pod conflicts.");
}

export async function saveCommentToAuthorPod(
  webId,
  forumUri,
  content,
  fetchImpl,
  setPublicAccess = universalAccess.setPublicAccess,
) {
  const comment = {
    id: `comment-${Date.now()}-${crypto.randomUUID()}`,
    forumUri,
    authorWebId: webId,
    createdAt: new Date().toISOString(),
    content: content.trim(),
  };
  if (!comment.content) {
    throw new Error("Comment cannot be empty.");
  }

  const podBaseUrl = await resolvePrimaryPodUrl(webId, fetchImpl);
  const commentUri = new URL(
    `aula/comments/${encodeURIComponent(comment.id)}.ttl`,
    podBaseUrl,
  ).toString();
  await saveSolidDatasetAt(
    commentUri,
    createCommentDataset(comment, forumUri),
    { fetch: fetchImpl },
  );

  try {
    await setPublicAccess(
      commentUri,
      { read: true, append: false, write: false, control: false },
      { fetch: fetchImpl },
    );
  } catch (error) {
    try {
      await removeCommentResource(commentUri, fetchImpl);
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error
          ? cleanupError.message
          : "Unknown cleanup error.";
      throw new Error(
        `Could not publish the comment for reading, and its private Pod copy could not be removed: ${cleanupMessage}`,
      );
    }
    throw error;
  }

  const reference = {
    id: comment.id,
    commentUri,
    authorWebId: webId,
    createdAt: comment.createdAt,
  };

  try {
    await appendCommentReferenceToForumPod(
      forumUri,
      reference,
      fetchImpl,
    );
  } catch (error) {
    try {
      await removeCommentResource(commentUri, fetchImpl);
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error
          ? cleanupError.message
          : "Unknown cleanup error.";
      throw new Error(
        `Could not link the comment to the forum, and its Pod copy could not be removed: ${cleanupMessage}`,
      );
    }
    throw error;
  }

  return { comment: { ...comment, commentUri }, reference };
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

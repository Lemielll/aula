import {
  addStringNoLocale,
  addUrl,
  buildThing,
  createSolidDataset,
  createThing,
  FetchError,
  getPodUrlAll,
  getProfileAll,
  getSolidDataset,
  getStringNoLocale,
  getThing,
  getThingAll,
  getUrl,
  getUrlAll,
  removeThing,
  saveSolidDatasetAt,
  setThing,
} from "@inrupt/solid-client";
import { BOOKS_PATH, readBooksFromDataset } from "./solidBooks.js";
import { findSolidProfileAvatar } from "./solidProfile.js";

const FOLLOWS_PEOPLE_PATH = "aula/follows/people.ttl";
const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const FOAF_NAME = "http://xmlns.com/foaf/0.1/name";
const FOAF_NICK = "http://xmlns.com/foaf/0.1/nick";
const VCARD_FN = "http://www.w3.org/2006/vcard/ns#fn";
const SCHEMA = "https://schema.org/";
const AULA_VOCAB = "https://github.com/Lemielll/aula/vocab#";

const predicates = {
  follows: `${AULA_VOCAB}follows`,
  followedPersonType: `${AULA_VOCAB}FollowedPerson`,
  targetWebId: `${AULA_VOCAB}targetWebId`,
  followedAt: `${AULA_VOCAB}followedAt`,
  podUrl: `${AULA_VOCAB}podUrl`,
  name: `${SCHEMA}name`,
  avatarUrl: `${SCHEMA}image`,
};

export function normalizeWebId(value) {
  let parsed;
  try {
    parsed = new URL(String(value || "").trim());
  } catch {
    throw new Error("Masukkan URL WebID yang valid.");
  }

  const isLocalHttp =
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error("URL WebID harus menggunakan HTTPS.");
  }

  return parsed.toString();
}

export function fallbackNameFromWebId(webId) {
  try {
    const parsed = new URL(webId);
    const hostParts = parsed.hostname.split(".");
    if (hostParts.length >= 2 && hostParts[0] !== "www") {
      return hostParts[0];
    }
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    return pathParts[0] || parsed.hostname;
  } catch {
    return webId || "Pembaca Solid";
  }
}

async function fetchWithPublicFallback(podFetch, runner) {
  try {
    return await runner(podFetch);
  } catch (error) {
    if (podFetch && podFetch !== fetch) {
      return runner(fetch);
    }
    throw error;
  }
}

export async function resolveTargetProfile(webIdInput, podFetch = fetch) {
  const webId = normalizeWebId(webIdInput);
  let name = fallbackNameFromWebId(webId);
  let avatarUrl = null;
  let podUrl = null;
  let webIdProfile;

  try {
    webIdProfile = await fetchWithPublicFallback(podFetch, (activeFetch) =>
      getSolidDataset(webId, { fetch: activeFetch }),
    );
  } catch {
    webIdProfile = undefined;
  }

  try {
    const { webIdProfile: resolvedProfile, altProfileAll } =
      await fetchWithPublicFallback(podFetch, (activeFetch) =>
        getProfileAll(webId, {
          fetch: activeFetch,
          ...(webIdProfile ? { webIdProfile } : {}),
        }),
      );
    webIdProfile = resolvedProfile;
    const datasets = [resolvedProfile, ...altProfileAll];
    for (const dataset of datasets) {
      const thing = getThing(dataset, webId);
      if (!thing) continue;
      const foundName =
        getStringNoLocale(thing, FOAF_NAME) ||
        getStringNoLocale(thing, VCARD_FN) ||
        getStringNoLocale(thing, FOAF_NICK);
      if (foundName && foundName.trim()) {
        name = foundName.trim();
        break;
      }
    }
    avatarUrl = findSolidProfileAvatar(datasets, webId);
  } catch {
    // Keep fallback name if target profile is unreachable
  }

  try {
    const podUrls = await fetchWithPublicFallback(podFetch, (activeFetch) =>
      getPodUrlAll(webId, {
        fetch: activeFetch,
        ...(webIdProfile ? { webIdProfile } : {}),
      }),
    );
    if (podUrls[0]) {
      podUrl = podUrls[0].endsWith("/") ? podUrls[0] : `${podUrls[0]}/`;
    }
  } catch {
    // Derive pod root from WebID path as fallback if profile has no pim:storage
  }

  if (!podUrl) {
    const parsed = new URL(webId);
    const profileIdx = parsed.pathname.indexOf("/profile/");
    const basePath =
      profileIdx !== -1 ? `${parsed.pathname.slice(0, profileIdx)}/` : "/";
    podUrl = `${parsed.origin}${basePath}`;
  }

  return { webId, name, avatarUrl, podUrl };
}

export async function fetchTargetBookshelf(targetWebId, podFetch = fetch) {
  const profile = await resolveTargetProfile(targetWebId, podFetch);
  const booksUrl = new URL(BOOKS_PATH, profile.podUrl).toString();

  try {
    const dataset = await fetchWithPublicFallback(podFetch, (activeFetch) =>
      getSolidDataset(booksUrl, { fetch: activeFetch }),
    );
    return {
      profile,
      booksUrl,
      books: readBooksFromDataset(dataset),
      accessDenied: false,
      notFound: false,
    };
  } catch (error) {
    if (error instanceof FetchError && error.statusCode === 404) {
      return {
        profile,
        booksUrl,
        books: [],
        accessDenied: false,
        notFound: true,
      };
    }
    if (
      error instanceof FetchError &&
      (error.statusCode === 401 || error.statusCode === 403)
    ) {
      return {
        profile,
        booksUrl,
        books: [],
        accessDenied: true,
        notFound: false,
      };
    }
    throw error;
  }
}

export function createFollowedPeopleDataset(ownerWebId, followedPeople) {
  return replaceFollowedPeopleInDataset(
    createSolidDataset(),
    ownerWebId,
    followedPeople,
  );
}

function replaceFollowedPeopleInDataset(dataset, ownerWebId, followedPeople) {
  const withoutOld = getThingAll(dataset)
    .filter(
      (thing) =>
        thing.url === ownerWebId ||
        getUrlAll(thing, RDF_TYPE).includes(predicates.followedPersonType),
    )
    .reduce((current, thing) => removeThing(current, thing), dataset);

  let nextDataset = withoutOld;

  if (ownerWebId && followedPeople.length > 0) {
    let ownerBuilder = buildThing(createThing({ url: ownerWebId }));
    for (const person of followedPeople) {
      ownerBuilder = ownerBuilder.addUrl(predicates.follows, person.webId);
    }
    nextDataset = setThing(nextDataset, ownerBuilder.build());
  }

  for (const person of followedPeople) {
    let personBuilder = buildThing(
      createThing({ name: `person-${encodeURIComponent(person.webId)}` }),
    )
      .addUrl(RDF_TYPE, predicates.followedPersonType)
      .addUrl(predicates.targetWebId, person.webId)
      .addStringNoLocale(
        predicates.followedAt,
        person.followedAt || new Date().toISOString(),
      );

    if (person.name) {
      personBuilder = personBuilder.addStringNoLocale(
        predicates.name,
        person.name,
      );
    }
    if (person.avatarUrl) {
      personBuilder = personBuilder.addUrl(
        predicates.avatarUrl,
        person.avatarUrl,
      );
    }
    if (person.podUrl) {
      personBuilder = personBuilder.addUrl(predicates.podUrl, person.podUrl);
    }

    nextDataset = setThing(nextDataset, personBuilder.build());
  }

  return nextDataset;
}

export function readFollowedPeopleFromDataset(dataset, ownerWebId = "") {
  const things = getThingAll(dataset);
  const metadataByWebId = new Map();

  for (const thing of things) {
    if (!getUrlAll(thing, RDF_TYPE).includes(predicates.followedPersonType)) {
      continue;
    }
    const targetWebId = getUrl(thing, predicates.targetWebId);
    if (!targetWebId) continue;

    metadataByWebId.set(targetWebId, {
      webId: targetWebId,
      name:
        getStringNoLocale(thing, predicates.name) ||
        fallbackNameFromWebId(targetWebId),
      avatarUrl: getUrl(thing, predicates.avatarUrl) || null,
      podUrl: getUrl(thing, predicates.podUrl) || null,
      followedAt: getStringNoLocale(thing, predicates.followedAt) || "",
    });
  }

  const ownerThing = ownerWebId
    ? getThing(dataset, ownerWebId)
    : things.find((thing) => getUrlAll(thing, predicates.follows).length > 0);

  const followTripleTargets = ownerThing
    ? getUrlAll(ownerThing, predicates.follows)
    : [];

  const result = [];
  const seen = new Set();

  for (const targetWebId of followTripleTargets) {
    if (seen.has(targetWebId)) continue;
    seen.add(targetWebId);
    result.push(
      metadataByWebId.get(targetWebId) || {
        webId: targetWebId,
        name: fallbackNameFromWebId(targetWebId),
        avatarUrl: null,
        podUrl: null,
        followedAt: "",
      },
    );
  }

  for (const [targetWebId, meta] of metadataByWebId.entries()) {
    if (!seen.has(targetWebId)) {
      seen.add(targetWebId);
      result.push(meta);
    }
  }

  return result;
}

export async function loadFollowedPeopleFromPod(webId, fetch) {
  const podUrls = await getPodUrlAll(webId, { fetch });
  const podUrl = podUrls[0];
  if (!podUrl) {
    throw new Error("No Solid Pod is linked to this WebID.");
  }

  const normalizedPodUrl = podUrl.endsWith("/") ? podUrl : `${podUrl}/`;
  const documentUrl = new URL(FOLLOWS_PEOPLE_PATH, normalizedPodUrl).toString();

  try {
    const dataset = await getSolidDataset(documentUrl, { fetch });
    return {
      documentUrl,
      followedPeople: readFollowedPeopleFromDataset(dataset, webId),
    };
  } catch (error) {
    if (error instanceof FetchError && error.statusCode === 404) {
      return { documentUrl, followedPeople: [] };
    }
    throw error;
  }
}

export async function saveFollowedPeopleToPod(
  documentUrl,
  ownerWebId,
  followedPeople,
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
        replaceFollowedPeopleInDataset(dataset, ownerWebId, followedPeople),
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

  throw new Error(
    "Could not save followed users after repeated Pod conflicts.",
  );
}

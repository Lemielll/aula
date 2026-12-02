import { getProfileAll, getThing, getUrlAll } from "@inrupt/solid-client";

const avatarPredicates = [
  "http://xmlns.com/foaf/0.1/img",
  "http://xmlns.com/foaf/0.1/depiction",
  "http://www.w3.org/2006/vcard/ns#hasPhoto",
  "http://www.w3.org/2006/vcard/ns#photo",
];

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function findSolidProfileAvatar(profileDatasets, webId) {
  for (const profile of profileDatasets) {
    const profileThing = getThing(profile, webId);
    if (!profileThing) {
      continue;
    }

    for (const predicate of avatarPredicates) {
      const avatarUrl = getUrlAll(profileThing, predicate).find(isHttpsUrl);
      if (avatarUrl) {
        return avatarUrl;
      }
    }
  }

  return null;
}

export async function getSolidProfileAvatar(webId, fetch) {
  const { webIdProfile, altProfileAll } = await getProfileAll(webId, { fetch });
  return findSolidProfileAvatar(
    [webIdProfile, ...altProfileAll],
    webId,
  );
}

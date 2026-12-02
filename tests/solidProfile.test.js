import assert from "node:assert/strict";
import test from "node:test";
import {
  addUrl,
  createSolidDataset,
  createThing,
  setThing,
} from "@inrupt/solid-client";
import { findSolidProfileAvatar } from "../src/services/solidProfile.js";

test("reads the HTTPS avatar URL from a Solid WebID profile", () => {
  const webId = "https://reader.solidcommunity.net/profile/card#me";
  const profileThing = addUrl(
    createThing({ url: webId }),
    "http://xmlns.com/foaf/0.1/img",
    "https://reader.solidcommunity.net/profile/avatar.jpg",
  );
  const profile = setThing(createSolidDataset(), profileThing);

  assert.equal(
    findSolidProfileAvatar([profile], webId),
    "https://reader.solidcommunity.net/profile/avatar.jpg",
  );
});

test("does not use insecure HTTP avatar URLs", () => {
  const webId = "https://reader.solidcommunity.net/profile/card#me";
  const profileThing = addUrl(
    createThing({ url: webId }),
    "http://xmlns.com/foaf/0.1/img",
    "http://reader.solidcommunity.net/profile/avatar.jpg",
  );
  const profile = setThing(createSolidDataset(), profileThing);

  assert.equal(findSolidProfileAvatar([profile], webId), null);
});

import { useEffect, useState } from "react";
import { getDefaultSession } from "@inrupt/solid-client-authn-browser";
import { getSolidProfileAvatar } from "../services/solidProfile.js";

export function useSolidAvatar(webId) {
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setAvatarUrl(null);
    setError(null);

    async function loadAvatar() {
      try {
        const session = getDefaultSession();
        if (!session.info.isLoggedIn || session.info.webId !== webId) {
          throw new Error("The Solid session is no longer active.");
        }

        const avatar = await getSolidProfileAvatar(
          webId,
          session.fetch.bind(session),
        );
        if (active) {
          setAvatarUrl(avatar);
        }
      } catch {
        if (active) {
          setError("Could not load the profile picture from your Solid profile.");
        }
      }
    }

    loadAvatar();
    return () => {
      active = false;
    };
  }, [webId]);

  return { avatarUrl, error };
}

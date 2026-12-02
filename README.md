# Aula

A React app with browser-based Solid-OIDC authentication and a simple media
dashboard.

## Run locally

```sh
npm install
npm run dev
```

The login form defaults to the SolidCommunity provider at
`https://solidcommunity.net`. Users can change the provider URL if they use a
different Solid identity provider. The app redirects to the selected provider
and handles the OIDC callback at the app root.

No client secret or backend auth server is needed. The Solid authentication
session is managed by `@inrupt/solid-client-authn-browser` in the browser.

After sign-in, the dashboard reads the user's books from
`aula/books.ttl` in their Solid Pod. Adding a book uses its ISBN to retrieve
metadata from Open Library, then saves the book and its Reading List state to
the Pod. Existing browser-stored books are migrated on first load. The
dashboard reports Pod read/write errors instead of silently switching to
browser-only book storage.

### Discussion Forums & Forum Index

- Creating a forum resolves the book's ISBN to an Open Library `WorkID`, saves
  the forum resource as RDF Turtle in the creator's Solid Pod at
  `aula/forums/<slug>.ttl`, and automatically registers the `WorkID -> forumUri`
  mapping in `/api/forum-index`.
- Searching forums accepts an ISBN, exchanges it for a `WorkID` via Open Library,
  and queries `/api/forum-index` for matching forums.
- Followed forums are stored in the user's Solid Pod at
  `aula/follows/forums.ttl`.
- New comment content is stored in each author's Pod at `aula/comments/`; a
  reference to each comment is appended to the forum resource in its creator's
  Pod. Comment resources are publicly readable so participants can load them.
- Only a forum's creator can close or reopen it. Closing removes public append
  access to the forum resource and prevents new comments; existing discussions
  remain available.
- There is no public reader directory. Users connect only by entering a Solid
  WebID; followed readers are stored in the user's Solid Pod at
  `aula/follows/people.ttl` (`<myWebID> aula:follows <targetWebID>`), and
  readers can inspect followed users' `aula/books.ttl` bookshelves directly.
- For persistent production hosting of `/api/forum-index` on Vercel, configure
  either Upstash/Vercel KV (`KV_REST_API_URL` +
  `KV_REST_API_TOKEN`) or Supabase (`SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY`). Locally, `vite` stores the index under `data/`.

The Solid account must have a linked Pod and grant the app permission to read
and write the `aula` container. Pod storage is tied to the signed-in WebID.

## Code layout

- `src/hooks/useSolidAuth.js` owns Solid OIDC session restore, sign-in, and sign-out.
- `src/components/` contains the sign-in, dashboard, media card, icons, and brand components.
- `src/data/mediaItems.js` contains the sample dashboard entries.
- Styling uses Tailwind CSS v4 utilities. `src/styles.css` only imports Tailwind, and
  `vite.config.js` enables the Tailwind Vite plugin.

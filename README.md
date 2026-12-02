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
browser-only book storage. Forum data remains local to the browser.

The Solid account must have a linked Pod and grant the app permission to read
and write the `aula` container. Pod storage is tied to the signed-in WebID.

## Code layout

- `src/hooks/useSolidAuth.js` owns Solid OIDC session restore, sign-in, and sign-out.
- `src/components/` contains the sign-in, dashboard, media card, icons, and brand components.
- `src/data/mediaItems.js` contains the sample dashboard entries.
- Styling uses Tailwind CSS v4 utilities. `src/styles.css` only imports Tailwind, and
  `vite.config.js` enables the Tailwind Vite plugin.

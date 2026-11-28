# NerizpsAI — simple GitHub Pages version

This is a static website. It does not need Node.js, `server.js`, a backend host, Google sign-in, or a database.

## Put it on GitHub Pages

1. Download and extract this ZIP.
2. Open your existing GitHub repository.
3. Upload these four files into the repository's published root: `index.html`, `style.css`, `app.js`, and `README.md`.
4. Commit the changes and wait for GitHub Pages to publish.
5. Open your website, paste your own Gemini API key into the key box, and press **Save key**.
6. Choose a model and send a message.

## API key note

The key is kept in `sessionStorage` in the current browser tab/session and sent directly from the browser to Google's Gemini API. It is not sent to a NerizpsAI backend. Do not put your API key into the GitHub repository or share it in public. Anyone with access to the browser session can potentially inspect it, so use this only on a website you trust. Google may apply its own API quotas and billing rules.

## Important

This is a static browser-only app. It requires an internet connection and a valid Gemini API key. GitHub Pages only hosts the files; Gemini generates the answers through Google's API.

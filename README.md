# Landing page draft

Working draft of a landing page, plus the survey page the hang tag's QR code opens (`/opinion`). The landing page has no form, only a WhatsApp link (`wa.me`). The survey stores answers, and an email address if the visitor ticks the consent box, in a Cloudflare D1 database. All pages are marked `noindex`, both in the HTML and as an `X-Robots-Tag` header.

Static HTML and CSS, no build step and no JavaScript in the browser. A Cloudflare Worker named `nosadia` serves `public/` as static assets at https://nosadia.com; its script `src/index.js` only receives the survey. Cloudflare redeploys it on every `git push` to `main`; `wrangler.jsonc` holds its settings, and the build log is in the dashboard under Workers & Pages → nosadia.

- `public/index.html`: the landing page. A strict Content-Security-Policy blocks inline styles and scripts, so all styling lives in `public/style.css`.
- `public/opinion.html`: survey page at `/opinion`: a short version of the landing page, then twelve questions. The form posts to `/api/opinion`. The email field appears only when the consent box is ticked (CSS `:has`).
- `public/gracias.html`, `public/gracias-descuento.html`: thank-you pages. The second shows the discount code `OPINION20` and is shown when an email was stored.
- `src/index.js`: checks and stores a survey post in the D1 table `opinions` (database `nosadia-opinion`, binding `DB`), then redirects to a thank-you page. It creates the table itself. No IP address is stored. Change `CONSENT_VERSION` when the consent wording changes.
- Reading answers: Cloudflare dashboard → Storage & Databases → D1 → `nosadia-opinion` → table `opinions`, or `npx wrangler d1 execute nosadia-opinion --remote --command "select * from opinions"`.
- Local test: `npx wrangler dev --local`, then open http://localhost:8787/opinion. Answers go to a throwaway database in `.wrangler/`.
- `public/_headers`: HTTP headers Cloudflare adds to every response (noindex, CSP, HSTS and other security headers). The file itself isn't served. Keep its CSP in step with the `<meta>` CSP in `index.html`.
- `public/img/`: everything the page shows. Every file in it is used.
- `public/og.png`: link preview image. `og:image` and `og:url` in `index.html` are absolute nosadia.com URLs.

Branch `gh-pages` serves the old draft address, https://chiguirito.github.io/uv-jacket-draft/, through GitHub Pages. Don't edit the page there: it only forwards visitors to nosadia.com.

How the images were made, and how to deploy and check: `../landing/image-pipeline/README.md`.

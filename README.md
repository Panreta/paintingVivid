# Sunlit Gallery · 日光画廊

A calm, sunlit, static web gallery with two collections:

- **原作馆 · Original Artworks** — real paintings and sculptures. Detail views show the work, title, type, artist, year, location, a short English visual note with the Chinese note beside it, and source link.
- **诗哲画馆 · AI Paintings** — AI oil-painting studies, each paired with one verified philosophy quote or poem.

The home view is a horizontal, museum-like carousel. Opening the centered work reveals a clipped, gently animated frame with a 3D oil-painting tilt. Optional background music is synthesized in the browser with the Web Audio API.

No build step is required.

## Preview locally

From the repository root:

```bash
python3 -m http.server 8000
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000).

You can also open `index.html` directly, though a local server is more reliable for image loading.

## What you can do

- Switch between **原作馆 · Original Artworks** and **诗哲画馆 · AI Paintings** with the segmented control at the top.
- Swipe, drag, use the previous/next buttons, a trackpad, or the left/right arrow keys to move through the carousel.
- The centered work stays sharp and still. Neighboring works are softly blurred and scaled down.
- Click a neighboring work to center it. Click the centered work to open the animated view.
- In the detail view, move the pointer or touch the frame for a gentle 3D tilt, varnish sheen, and floating atmosphere.
- Use **Pause animation**, or press **Esc** / **Back to gallery** to return.
- In a detail view, **Edit · 编辑** opens GitHub’s web editor for that work’s entry in `data/artworks.js` on `main`. Saving there uses the owner’s GitHub login, commits to `main`, and redeploys Pages. No token or backend is required.
- In a detail view, **Remove · 移除** hides that work in this browser only. The choice is stored in `localStorage`, so it stays hidden after refresh and does not need a GitHub login. **Restore removed · 恢复已移除** brings hidden works back. To remove an asset from the repository itself, delete its entry and image files in a pull request.
- Use **BGM · 音乐** in the top bar to fade in or out the ambient music. It starts off, and the setting stays while you switch galleries or open a work.
- If the system setting `prefers-reduced-motion` is on, the gallery starts with animation paused.

## Project layout

```text
index.html          Gallery page
styles.css          Sunlit museum styling
app.js              Two galleries, carousel, detail view, per-work GitHub edit link, local hide/restore, 3D tilt, and canvas atmospheres
audio.js            Web Audio ambient music
data/artworks.js    Original and AI collections
images/             Full-resolution artwork images
images/thumbs/      Smaller previews for the carousel
```

## Add a new artwork

1. Copy the full image into `images/` with a clean filename, for example `images/new-work.jpg`.
2. Optionally make a smaller preview in `images/thumbs/` with the same filename.
3. Add an object to `window.GALLERIES.originals.works` or `window.GALLERIES.ai.works` in `data/artworks.js`.

Use only verified quotations and poems. Original artworks should omit philosophy and poem fields. AI paintings should include either `philosophy` or `poem`, not both.

If you skip thumbnails, set `thumb` to the same path as `image`.

## Enable GitHub Pages

1. Push this repository to GitHub.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose the branch that contains these files (for example `main`) and the `/ (root)` folder.
5. Save. The gallery will be published at `https://<user>.github.io/<repository>/`.

Because this is a static site with relative paths, it works both at a domain root and in a project subdirectory.

## Artwork sources

Each original detail view links to the artwork source. AI painting detail views link to poem sources where a public text is available. Quotations and poems are stored exactly as verified for this gallery.

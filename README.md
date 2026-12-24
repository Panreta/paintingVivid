# Sunlit Gallery · 日光画廊

A calm, sunlit, static web gallery of six paintings and sculptures. The home view is a horizontal, museum-like carousel. Opening the centered work reveals a gentle animated view with a short Chinese note, a verified philosophical quote, and a verified poem where those texts belong to the piece.

No build step is required.

## Preview locally

From the repository root:

```bash
python3 -m http.server 8000
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000).

You can also open `index.html` directly, though a local server is more reliable for image loading.

## What you can do

- Swipe, drag, use the previous/next buttons, a trackpad, or the left/right arrow keys to move through the carousel.
- The centered work stays sharp and still. Neighboring works are softly blurred and scaled down.
- Click a neighboring work to center it. Click the centered work to open the animated view.
- In the animated view, use **Pause animation**, or press **Esc** / **Back to gallery** to return.
- If the system setting `prefers-reduced-motion` is on, the gallery starts with animation paused.

## Project layout

```text
index.html          Gallery page
styles.css          Sunlit museum styling
app.js              Carousel, detail view, and canvas atmospheres
data/artworks.js    Artwork metadata, notes, quotes, and poems
images/             Full-resolution artwork images
images/thumbs/      Smaller previews for the carousel
```

## Add a new artwork

1. Copy the full image into `images/` with a clean filename, for example `images/new-work.jpg`.
2. Optionally make a smaller preview in `images/thumbs/` with the same filename.
3. Add an object to the `window.ARTWORKS` array in `data/artworks.js`.

Minimal example:

```js
{
  id: "new-work",
  title: "New Work",
  titleZh: "新作",
  type: "Oil painting · 油画",
  artist: "Artist Name",
  year: "1900",
  location: "Museum, City",
  image: "images/new-work.jpg",
  thumb: "images/thumbs/new-work.jpg",
  atmosphere: "clouds", // sea | rays | petals | silver | clouds | pollen
  note: "中文短注。",
  link: "https://example.com/source",
  philosophy: {
    attribution: "Author, Work, Year",
    en: "Verified English quotation.",
    zh: "经核对的中文译文。",
  },
  poem: {
    author: "Poet",
    title: "Poem Title",
    year: "1900",
    originalLang: "en",
    original: ["First line.", "Second line."],
    link: "https://example.com/poem",
  },
}
```

Use only verified quotations and poems. If a field does not apply, omit it.

If you skip thumbnails, set `thumb` to the same path as `image`.

## Enable GitHub Pages

1. Push this repository to GitHub.
2. Open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose the branch that contains these files (for example `main`) and the `/ (root)` folder.
5. Save. The gallery will be published at `https://<user>.github.io/<repository>/`.

Because this is a static site with relative paths, it works both at a domain root and in a project subdirectory.

## Artwork sources

Each detail view links to the artwork or poem source supplied with the collection. Quotations and poems are stored exactly as verified for this gallery.

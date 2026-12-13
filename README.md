# Ronald Abi — Brand Partners

Vanilla HTML / CSS / JS. No build step, no backend.

## Run it

Open `index.html` directly, or run a local server (better — avoids any
file:// quirks):

```bash
cd brandpartners
python3 -m http.server 5173
# → http://localhost:5173
```

Deploy: drag the folder into Netlify, or `vercel` from inside it.

## Where to put images

All images live in `/assets/` with fixed filenames, so they can be
swapped without touching any code. Missing files show a labelled
placeholder frame instead of a broken icon.

| File | Used in | Best size |
|---|---|---|
| `hero.png` | Hero portrait | 1400×1750 (4:5) |
| `about-intro.jpg` | Introduction — feature image | 1200×1500 (4:5) |
| `expertise-portrait.jpg` | Expertise — Portrait | 1200×1500 (4:5) |
| `expertise-wedding.jpg` | Expertise — Wedding | 1200×1600 (3:4) |
| `expertise-event.jpg` | Expertise — Event | 1600×900 (16:9) |
| `gallery-01.jpg` … `gallery-22.jpg` | Masonry gallery | mixed, 1600–1800px long edge |
| `brandpartners-logo.png` | BrandPartners Studio section (links to brandpartners.in) | 1536×1024 (3:2) |
| `philosophy.jpg` | Full-width Philosophy section | 2400×1350, landscape |
| `contact-portrait.jpg` | Contact — portrait of Ronald (blue suit) | 1200×1500 (4:5) |

The files above are resized web copies (JPG, quality 80). The full-size
originals are kept in `assets/originals/`, named `<slot>_<description>`,
e.g. `gallery-02_bride-scooter.png`. They are not loaded by the page, so
leave that folder out when deploying.

## Where to put text

Everything editable is a bracketed placeholder in `index.html`:

Name (RONALD ABI), tagline ("We Capture / Every Precious / Moment.") and
the About, Expertise, Studio, Philosophy and Identity copy are filled in. Still to fill:

- `[PROJECT NAME]` / `[PROJECT YEAR]` — each `<figure class="shot">` carries
  `data-title`, `data-year`, `data-tag`; the same values appear in its
  `<figcaption>`. Update both.
- Instagram: put the handle in `data-instagram` on `.contact__config` at
  the top of the `#contact` section; the card's link and label update from it.

## Logo

Two placeholders, both marked with a comment:

1. Nav — replace `<span class="nav__logo-mark">…</span>` with
   `<img src="assets/logo.svg" alt="Brand Partners" class="nav__logo-img">`
2. Title card — `.title-card__brand`

## Adding gallery images

The gallery is three columns (`.gallery__col--1/2/3`) inside `#galleryGrid`.
To add a photo:

1. Save it as `assets/gallery-20.jpg` (next free number), about 1600px on
   the long edge.
2. Copy any `<figure class="shot">` block into the **shortest** column,
   then change the image path, `width`/`height` (the photo's real size),
   `alt`, `data-tag`, `style="--o:20"` (its position in the phone layout
   and the fullscreen viewer) and the "Frame 20 / 20" readout.
3. Update the frame total in `.gallery__count` and in every readout.

Animations (all in `initGallery()` in `script.js`): aperture reveal on
scroll, columns drifting at different speeds, a slight lean with scroll
speed, the outlined word ribbon, and the viewfinder hover. On phones the
columns collapse into one list; with reduced motion everything is static.

## Colors

Single source of truth at the top of `style.css`:

```css
--black:#000000;  --red:#C8102E;  --white:#FFFFFF;
```

## Notes

- Opening sequence (~9s, Skip button included): a 3D cinema camera built in
  Three.js emerges from darkness → focus pull → push into the lens → iris
  snaps shut → white flash → title card → site. All timing lives in the
  `initIntro()` timeline in `script.js`; in DevTools you can scrub it with
  `__introTimeline.pause().seek(4.3)`. The 3D scene is disposed once the
  intro ends. Without WebGL it skips straight to click → flash → title. To play it only on the
  first visit, gate `initIntro()` with `sessionStorage`.
- `prefers-reduced-motion` disables the intro, Three.js scene and all
  scroll animation.
- Mobile (≤820px): Three.js counts drop,
  the gallery becomes an offset stack, custom cursor is off.

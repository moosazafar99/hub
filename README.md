# moosazafar.com

The deployable site. Everything in this folder is what goes live — plain
static HTML/CSS/JS, no build step.

```
index.html            home — a scroll-driven 3D flythrough of a building (see "Home page")
home/                 the home page's own CSS, JS and fallback stills
engineering/          3 real projects
experience/           work history, AECOM projects (with photos), education, tools
photography/          standalone page that points at Instagram (see below)
design/               honest "in progress" state
404.html              GitHub Pages serves this automatically on bad URLs
assets/site.css       ALL styling for every page
assets/site.js        ALL behaviour for every page
Moosa-Zafar-Resume.pdf            generated from Muhammad_Moosa_Zafar_Resume_MEP-2.docx
og.png                1200x630 link-preview card
favicon.svg           browser tab icon
sitemap.xml           lists the 4 pages for search engines
robots.txt            points crawlers at the sitemap
CNAME                 keeps the custom domain bound — see the warning below
images/               your photos go here (currently empty)
```

## Deploying

The site is on **GitHub Pages** under the account `moosazafar99`.

### How it used to be laid out

Four separate repos, each with its own subdomain:

| repo | subdomain |
|---|---|
| `hub` | moosazafar.com |
| `Engineering` | engineering.moosazafar.com |
| `Design` | design.moosazafar.com |
| `Photogrphy` *(sic)* | photography.moosazafar.com |

That is why the old main page 404'd on every section link: it used paths like
`../photography/`, which resolve against moosazafar.com, but the pages lived on
*different hosts*. The photography subdomain additionally had no valid TLS
certificate, so `https://photography.moosazafar.com` threw a browser security
warning.

### How it is laid out now

**One repo — `hub` — serves everything** at moosazafar.com/engineering/,
/design/ and /photography/. One stylesheet, one sitemap, one set of search
signals. Google treats subdomains as separate sites, so consolidating also
stops the portfolio competing with itself.

Upload the **contents** of this `deploy/` folder to the root of the `hub` repo
(not the folder itself, or the site lands at moosazafar.com/deploy/).

The other three repos keep their CNAME and serve a single redirect page each,
from `../redirects/<RepoName>/`, so links already shared to the old subdomains
still land in the right place. Do not put content in them.

### Two things not to drop

1. **`CNAME`** must stay at the repo root, containing exactly `moosazafar.com`.
   Delete it and GitHub unbinds the custom domain. Same applies to the CNAME in
   each redirect repo — that file is what holds the subdomain.
2. **`assets/`** must be uploaded too. Every page loads its CSS and JS from
   there. If you upload only `index.html`, the site loses all styling. (The
   pages are built to stay readable if `site.js` goes missing, but they cannot
   survive a missing stylesheet.)

Changes usually appear within a minute or two. GitHub Pages caches for 10
minutes (`Cache-Control: max-age=600`), so hard-refresh if you see the old page.

## Editing

**Text and content** — edit the HTML directly. The work history lives in
`experience/index.html`: copy an `<li class="tl-i">` to add a role, or an
`<article class="pcard">` to add a project. The home page's index is a list
of `<li class="xr">` rows; set `data-cat` to `eng`, `design` or `exp`.

**Project photos** in `images/work/` are from Wikimedia Commons, not mine.
Their licences require the credit, so keep the "Photo credits" section on
the Experience page in step with them, or replace them with your own. Projects live in
`engineering/index.html` as `<article class="proj">` blocks.

**Anything visual** — edit `assets/site.css` once and all four pages change.
The four pages used to carry four separate copies of the same CSS and JS,
which is why they had drifted apart.

### Bump the asset version when you change CSS or JS

Every page loads its assets with a version query:

```html
<link rel="stylesheet" href="/assets/site.css?v=1.1.1">
<script src="/assets/site.js?v=1.1.1" defer>
```

**When you edit `site.css` or `site.js`, bump that number in all five HTML
files.** GitHub Pages serves assets with `Cache-Control: max-age=600` and the
filename never changes, so without the version a returning visitor gets the new
HTML paired with their cached old stylesheet. That is not a theoretical
problem — it shipped a broken mobile layout to a real phone, with the name
visible and the photo at the wrong aspect ratio, while the server was serving
the correct CSS all along.

Changing the query string makes it a new URL, so the browser has to refetch.

### Before changing colours

The `--muted`, `--a2` and `--accent` variables at the top of `site.css` are all
at or above a 4.5:1 contrast ratio against the background in both light and
dark themes. The previous palette had `--muted` at **1.74:1** on 8px text,
which was effectively unreadable. If you darken these, check the ratio first.

Nothing on the site is set below `0.7rem` (11.2px) for the same reason.

## Home page

The home page is a cutaway architectural model of a small building, drawn
entirely in code with three.js, that the camera flies through as you scroll.
It stops at five stations:

| # | station | where in the model |
|---|---|---|
| 0 | name + one sentence | high view of the whole building |
| 1 | **Engineering** | the maker's workshop wing (3D printers, tool wall, bench) |
| 2 | **Experience** | plant room: air-handling unit and the boiler / pump plant |
| 3 | **Design & Making** | the office with the printed lamp shade |
| 4 | contact | overview |

Files:

```
index.html          all the words: one <section class="stop"> per station, plus the
                    small "Next →" captions shown between stations (.transit)
home/systems.css    layout and type
home/ui.js          maps scroll to a station number, fades the panels, drives the
                    side rail and the still images; works without WebGL
home/systems.js     the 3D building, air/water particles, camera path, equipment tags
home/workshop.js    the workshop wing's contents (printers, tools, bench, laptop)
home/still-0..4.jpg pre-rendered frames used when WebGL is unavailable, the CDN is
                    blocked, or the visitor prefers reduced motion
```

**Editing copy** — change the text inside the `<section class="stop">`
blocks and the `.transit` captions in `index.html`. Keep exactly five
`.stop` sections in order; `ui.js` and `systems.js` count on it.

**Editing the 3D** — in `home/systems.js`: the camera stops are the `KP`
(camera positions) and `KT` (look-at targets) arrays, even entries being the
stations; `FRAME` shifts the subject on screen (right on desktop, up on
phones); the equipment labels are the `TAGS` list (`s` = station number).
The workshop is placed at `WC` and its own camera view and labels come from
`workshop.js`. three.js is loaded from jsDelivr, pinned to `three@0.160.0`
through the import map in `index.html`.

**Re-baking the stills** after changing the model: open
`/?still=0` … `/?still=4` at 1600×1000 and save a screenshot of each
as `home/still-N.jpg` (the page sets `window.__stillReady` when the frame
is drawn).

Earlier home page concepts are kept privately, outside this public repo.

## The photography page

`/photography/` is deliberately **not linked from anywhere on the site** — not
from the main page tiles, not from the main page footer. It is a standalone
landing page whose only job is to send people to Instagram, and the intended
route to it is sharing the URL directly (e.g. from an Instagram bio).

It hosts no gallery on purpose. It is still listed in `sitemap.xml`, though with
no internal links pointing at it, search engines will rank it weakly — that is
the expected trade-off of an unlinked page.

## Still to do

- [ ] **Design & Making projects.** Same pattern as the engineering page.
- [ ] **Re-run `Moosa-Zafar-Resume.pdf`** whenever the source `.docx` changes — the copy
      here is a snapshot, not a live link.
- [ ] Optionally submit `https://moosazafar.com/sitemap.xml` in Google Search
      Console so the pages get indexed sooner.

## Local preview

```bash
python3 -m http.server 8099
```

Then open `http://localhost:8099`. Use a real server rather than opening the
files directly — the root-relative paths (`/assets/...`) only resolve over
HTTP, not `file://`.

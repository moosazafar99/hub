# Handoff: moosazafar.com redesign sessions (Dec 3–5, 2026)

**Where things stand right now:** the live site (`main`, commit `8782020`) is
**exactly the original site** from before this work (`7ec2606`). Every redesign
was built, one went live, and then the owner asked to put the original back.
All the redesign work survives in git, but none of it is live.

---

## 1. What was built

Everything below is on branch `ccr-c74a6410-tqk5nv` unless noted.

| What | Where | Status |
|---|---|---|
| **Experience page**: roles, five AECOM projects with photos, education, tools, photo credits | `experience/index.html` | Built; was live in `8a6c8ce`, now reverted |
| **Project photos**: Giant Mine (site + headframe), Capital Line LRT, Fort Smith, I-405 at SR 522, Low Level Bridge | `images/work/*.webp` (+ `-sm` 480×320) | From Wikimedia Commons; credits on the Experience page |
| **Home v1.7**: three section cards and a filterable "Index" list with cursor-following previews | commit `cd3c8d9` | Superseded |
| **Home v2**: gold airflow canvas behind the name, three expanding "doors", count-up numbers, spotlights | commit `66be6bc` | Superseded |
| **Concept "Living Drawing"**: a blueprint sheet that draws itself, with zoomable details | `concepts/blueprint/` | Archive |
| **Concept "Flow"**: a GPU fluid simulation that wraps around the name | `concepts/flow/` | Archive |
| **Concept "Systems"**: a three.js cutaway building tour | `concepts/systems/` | Archive; became the home page below |
| **Maker's workshop**: a 3D room with printers mid-print, tool wall, bench, gauge, scanner and a monitor showing a duct drawing | `concepts/systems/workshop.js`, `home/workshop.js` | Built |
| **3D home page**: hero → 01 Engineering (workshop) → 02 Experience (AHU + boiler plant) → 03 Design & Making (lamp room) → contact | `index.html` + `home/` on this branch | Was live in `8a6c8ce`, now reverted |
| PR #1 | github.com/moosazafar99/hub/pull/1 | Closed. The owner squash-merged it by hand as `8a6c8ce`, then had it reverted (`8782020`) |

### Two versions of the 3D home page exist, and they differ

- **`8a6c8ce` on `main` (the owner's version).** The owner revised it before
  merging:
  - recoloured from orange to the site gold
  - softened claims
  - removed text overlap between stops
  - versioned the `/home/` assets
  - left `concepts/` out
  - **This is the version to restore from.** Use `git revert 8782020` or
    `git checkout 8a6c8ce -- <paths>`.
- **This branch (the older version).** Orange accent, none of those fixes, and
  it includes `concepts/`.

---

## 2. What's unfinished

- **Nothing is pending on the live site.** It is intentionally the original.
- **Real-device performance.** The 3D, fluid and blueprint pages were only
  tested in headless Chromium with software WebGL (about 12–20 fps). Frame rate
  on real phones and laptops was never measured.
- **Design & Making page.** Still the "In progress" placeholder on every version.
- **The owner's own project photos.** The Wikimedia photos show the sites, not
  his work. Replacing them with his own photos (where allowed) was suggested,
  and that would also drop the attribution requirement.
- **Two numbers I wrote that the owner never confirmed:** "4 infrastructure
  projects" and "3 tools built and online" (Home v2's proof strip).
- **Original README "Still to do".** Re-generating the résumé PDF and
  submitting the sitemap are still open.

---

## 3. The owner's decisions, and the reasons they gave

Where no reason was stated, it says so. Don't invent one.

1. **"A more interactive front page"; the home should be catchy and route to
   Design, Engineering and Work experience.** Reason: wanted it more
   interesting.
   - Work experience gets its own page.
   - The owner asked for photos of the projects found online.
2. **Rejected a "normal front page"** and asked for unique, eye-catching design.
   Reason given: *"Current site people don't look where they should and can't
   easily tell what's important and what to look at."* So hierarchy and focal
   points mattered as much as spectacle.
3. **Rejected Home v2 as still "basic"**: *"Revolutionary is what I need. Jaw
   dropping."* Asked for sub-agents to be used.
4. **Picked concept 1 (Systems, the 3D tour)** out of three (Systems, Living
   Drawing, Flow).
   - Keep the HVAC plant for **Experience**. They called showing the lamp for
     Design "smart".
   - **Engineering** should be "a maker's one with 3D printers and tools".
   - Asked for agents again.
5. **"I like this, next steps"**: I opened PR #1.
6. **Merged it themselves** as a squash (`8a6c8ce`), with their own edits (see
   §1), keeping `concepts/` out of the public repo.
7. **"Take back the new design. I like the old one."**
   - Chose **Original site** over "original home + keep Experience" and over
     "Airflow home".
   - Chose **push to main now**. Done as `8782020`; the files match `7ec2606`
     byte for byte.
   - No reason was given for preferring the original.

Earlier preferences that came up along the way:
- When asked for "a link", the owner then said *"Just give the artifact, leave
  the link"*. They prefer the page rendered in the chat (a self-contained HTML
  file sent with display "render") over a URL.
- They didn't know what a PR was. Explain git and GitHub steps in plain words.

---

## 4. Warnings for the next session

### The repository
- **Never merge `ccr-c74a6410-tqk5nv` into `main`.** It would bring back the
  3D home page (the older orange version), the Experience page and 16 MB of
  `concepts/` the owner deliberately kept out of the public repo. It is an
  archive now.
- **Ask before changing the live home page.** The owner has now rejected or
  reverted four home designs. The original is what they chose last. Get an
  explicit yes before touching `main`, and show a preview first.
- **Use the owner's version.** To bring back anything from the 3D era, start
  from `8a6c8ce` on `main`, not from this branch.
- **The README's rules still hold.** Bump `?v=` on `site.css` and `site.js` in
  every HTML file when either changes. Keep text at 0.7rem or larger and the
  colour contrast at 4.5:1 or better. `/photography/` stays unlinked on purpose.

### Content
- **Keep AECOM wording modest.** Work is "support … under senior engineering
  review", never sole design. No client names, document numbers, colleague
  names or inspection findings.
- **Wikimedia photos need credits.** They are CC BY-SA 2.0/4.0 and CC0. If
  they come back, keep the credits section (`experience/index.html#credits`)
  and a credit or link next to every use.

### This cloud environment
- **The "hub" environment.** It's a personal cloud environment I created; it
  allows `commons.wikimedia.org`, `upload.wikimedia.org` and
  `thumb.wikimedia.org`.
- **`cdn.jsdelivr.net` is blocked here.** The 3D pages load three.js from it.
  To test them, serve three from npm (`npm pack three@0.160.0`) and intercept
  the CDN in Playwright with `page.route()`.
- **Wikimedia rate-limits this proxy hard (HTTP 429).**
  - Fetch slowly with retries.
  - Ask for thumbnail widths of 960 or 1280; other sizes return 400.
  - Thumbnails come from `thumb.wikimedia.org`.
- **`tools/shot.py` needs Python Playwright, which isn't installed.** Use Node
  Playwright (`require('playwright')`) instead. Add
  `--use-gl=swiftshader --enable-unsafe-swiftshader` for WebGL.
- **The 3D home's text fades in only near each stop's scroll centre.** A
  screenshot after `scrollIntoView({block:'start'})` looks washed out and is
  not a bug. Navigate with the page's own links, which go to the centres.

# liamsec.blog

Security portfolio and blog. Built with [Astro](https://astro.build), published to GitHub Pages on every push to `main`.

## Add content

**In the browser:** sign in at [app.pagescms.org](https://app.pagescms.org) with GitHub and open this repo. The forms are defined in `.pages.yml`. Saving commits to the repo, and the site updates a minute or two later.

**As a file:** add a Markdown file to `src/content/articles/`. The filename becomes the URL, so `kerberoasting.md` in the `blog` section is published at `/blog/kerberoasting/`.

```md
---
title: "Kerberoasting"
section: blog            # blog or ctf
date: 2026-12-29
excerpt: "One or two sentences for the article list."
tags:
  - "Active Directory"
difficulty: medium       # optional: easy, medium, hard or insane
draft: true              # true keeps it off the site and out of the chatbot
---

Article text, in Markdown.
```

| To change | Edit |
| --- | --- |
| Name, headline, intro, About section | `src/content/profile.md` (About is the text below the second `---`) |
| Certifications | `src/content/certifications/` (`featured: true` puts one on the home page and shows it large) |
| Images | `public/images/`, linked as `/images/name.png` |
| Sections | `src/config.js` and the `section` options in `.pages.yml` |
| Colours and layout | `src/styles/global.css` |

Drafts are hidden from the site, but this repo is still where they are stored: if it is public, so are they.

## Run locally

Needs Node 22.23.4 or later.

```sh
npm install
npm run dev      # http://localhost:4321, drafts included
npm run build    # same build as the live site
```

The chat in the home page terminal has its own backend: see [worker/README.md](worker/README.md).

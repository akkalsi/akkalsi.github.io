# Amrinder Kaur Kalsi · Land-Use Planner website

A single-page, static site (HTML, CSS and JavaScript, no build step). Light and dark themes, scroll animations, and a reduced-motion fallback.

## Preview locally

From this `site/` folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Publish on GitHub Pages (free, no domain needed)

The site is hosted from its own GitHub account, so it lives at the short address `https://<username>.github.io`.

1. Create a **public** repository on that account named exactly `<username>.github.io`.
2. Push the contents of this folder to its `main` branch (`index.html` must be at the root).
3. In the repository, go to **Settings → Pages**. Under *Build and deployment*, set **Source** to *Deploy from a branch*, branch `main`, folder `/ (root)`, then save.
4. After a minute or two the site is live at `https://<username>.github.io`.

To update the site later, commit the change and push to `main`. GitHub Pages republishes automatically.

## Editing content

- Text, contact details and experience are all in `index.html`.
- Colours and spacing are CSS variables at the top of `css/styles.css` (`[data-theme="light"]` and `[data-theme="dark"]`).
- Fonts (`fonts/`) match the typefaces on zed.dev/docs: iA Writer Quattro S (text), IBM Plex Serif (headings) and Lilex (monospace). They are open-licence fonts, so they can be hosted on GitHub Pages.

## Contact details used

The contact block uses the business details from her poster (email `amrinderkaurplanning@gmail.com`, phone `+1 613-797-2773`). Change them in `index.html` if needed.

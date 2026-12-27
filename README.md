# Portfolio Dashboard for Blogger

A dashboard for updating a one-page portfolio website on Blogger without editing code. You fill in simple forms, check the preview, and publish.

![The dashboard, showing the home banner form next to a phone preview](docs/dashboard.jpg)

I use it to run my own portfolio: https://satyajitdhar-portfolio.blogspot.com/

## What it does

- Forms for projects, experience, certificates, service pages, prices and contact details
- A preview of the website before you publish
- Save as draft, undo, version history and backup
- Reminders for things that need updating, such as sample projects still showing
- Makes images smaller, and lets you cover private details in a screenshot before saving it
- Publishes plain HTML, so the public page loads without the dashboard code

## Try it

You need Python 3. Nothing else has to be installed.

```
python build.py
```

Then open `dist/index.html` in a browser. This is practice mode: changes are kept in your browser and nothing goes online.

## Use it on your own blog

1. Copy `config.example.json` to `config.json`. Fill in your name, blog address, Blogger blog ID and Google OAuth client ID. The Google project needs the Blogger API and the Google Drive API turned on.
2. Run `python build.py`.
3. Back up your current Blogger theme.
4. Paste `dist/dashboard-page.html` into a Blogger page, open that page, sign in and publish your content.
5. Replace your Blogger theme with `dist/theme.xml`. Do this last, or the home page will be empty.

`config.json` is ignored by Git, so your own details are not uploaded.

## Files

| File | What it is |
|---|---|
| `src/app.js` | The dashboard |
| `src/renderer.js` | Turns the content into the public page |
| `src/default-content.json` | Sample content |
| `src/theme.xml` | The Blogger theme |
| `build.py` | Builds everything into `dist/` |

## How it was made

I planned the pages, the features and the content, and tested it on my own website. The code was written with AI tools under my direction.

Built with HTML, CSS, JavaScript, Python, the Blogger API and the Google Drive API.

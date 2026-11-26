# Mwebesa Brian Portfolio

Static portfolio site for Mwebesa Brian and SaBrian Digital Solutions. The Vercel build creates responsive, content-hashed AVIF, WebP, and JPEG image variants from the source photos.

## Run locally

Install the build dependency and generate optimized images:

```bash
npm ci
npm run build
npm test
```

Then serve the `public` directory with any static web server. Original photos are in `assets/source-images/`; generated responsive versions are in `public/_astro/optimized/`.

## Deploy to Vercel

Import this repository into Vercel with the project root set to this folder. The build command and output directory (`public`) are configured in `vercel.json`.

## Before publishing

- Confirm the public contact email and social links are the ones you want visitors to use.
- The contact link opens the visitor's email app; it does not submit to a hosted contact form.
- Review each project description and its linked repository before sharing the site.

The previous working files are excluded from this repository. Only the finished site in `public` is intended for publication.

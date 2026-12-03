---
status: accepted
---

# Cloudflare for hosting and the whole backend

The rebuild moves lizwood.world from Netlify to Cloudflare: the site runs as a Worker serving prerendered pages, the Editor login is Cloudflare Access with an emailed code, layouts and content records live in D1, and images and video live in R2 with images resized on request. The site was on a paid Netlify plan, and we moved anyway because Netlify functions cannot accept uploads over 6 MB while Liz's photos run to 14 MB, so media had to live on Cloudflare in any case; putting login, data and hosting beside it leaves one vendor instead of two, and all of it fits inside free tiers.

## Considered options

- **Netlify for the site, Cloudflare for media.** Keeps the familiar host, with Netlify Identity and Netlify Blobs or Database. Rejected because it means two vendors, and image resizing still needs the domain on Cloudflare.
- **Netlify for everything.** Rejected because photos would have to be shrunk below 6 MB before upload, so originals would not be kept.
- **Supabase for login, data and files.** Rejected because free projects pause after a week without activity and image resizing needs a paid plan.
- **MongoDB Atlas, as today.** Rejected because it covers neither login nor media.

## Consequences

- The domain's DNS moves to Cloudflare before cutover, pointing at the Netlify site until then. Access, the media address and image resizing all need the domain active on Cloudflare.
- Backend code is written as TanStack Start server functions inside the app. Each one checks that the request came through Access. Nothing in the app handles passwords.
- Visitors never read the database. Publishing in the Editor triggers a rebuild through a deploy hook, and the build reads D1 to prerender the pages.
- Previews and local development use their own database and bucket, never production's.
- The free Workers plan allows backend requests 10 milliseconds of processing. If Editor saves or uploads exceed it, the fix is the $5 a month paid plan.
- D1 keeps seven days of history on the free plan. A weekly export to R2 covers mistakes noticed later. R2 itself has no undelete.
- Image resizing is free for 5,000 new image-and-size combinations a month. Beyond that, new sizes fail until the next month unless paid for.

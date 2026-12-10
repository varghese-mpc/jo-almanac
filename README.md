# The Almanac of Jo & Varghese

A small, private web app: the reference book of us.

| Section | What it is |
|---|---|
| **Today** | Day counter, a daily "forecast", the name of the day, and *on this day* from our history. |
| **Lexicon** | Every name, dictionary-style: when it arrived, where it came from, what it means. |
| **Firsts** | A timeline of firsts with photos, plus a photo wall. |
| **Moments** | Snap a photo or write a line through the day; the other sees a badge. |
| **Notes** | Sticky notes on the fridge door for the other to find (with "seen ✓"). |
| **Records** | Stats from our WhatsApp export, worked out on the phone itself. |

Plain HTML/CSS/JS, no build step. Hosted on GitHub Pages, with data in Supabase (free tier).

## Setup (about 10 minutes)

1. **Supabase**: create a free project at <https://supabase.com>.
2. **Database**: open *SQL Editor*, paste [`supabase/schema.sql`](supabase/schema.sql), **change the two emails at the bottom** to our real ones, and run it.
3. **Login links**: under *Authentication → URL Configuration*, set **Site URL** to the GitHub Pages URL (e.g. `https://<user>.github.io/jo-almanac/`) and add it under *Redirect URLs*.
4. **Keys**: from *Project Settings → API*, copy the Project URL and the `anon` public key into [`js/config.js`](js/config.js), then commit.
5. Open the site, enter your email, and tap the magic link.

Without keys, the app runs in **preview mode** and keeps data in that browser only.

### Bulk import

Open `#/import` to paste JSON arrays of Lexicon entries, firsts, or extra forecast lines.

### Records

Records → Import chat → pick the WhatsApp export (`.txt` or `.zip`, without media). The phone reads the chat itself; only the totals are saved.

## Privacy

- The repo only holds code, so it can stay public for GitHub Pages. All personal content lives in Supabase behind login, and only the two emails in `members` can read or write.
- Photos go to a private storage bucket, are opened with short-lived signed links, and are shrunk before upload.
- `.gitignore` blocks `.txt`, `.zip` and `.pdf` files so chats or the book can't be committed by accident.

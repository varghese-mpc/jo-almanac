# The Almanac of Jo & Varghese

A small, private web app: the reference book of us.

Everything is a swipe deck: swipe right to ♥, left for next, ↺ to go back, tap to turn a card over.

| Section | What it is |
|---|---|
| **Today** | A deck of today's cards: day counter, forecast, name of the day, on this day, new notes and treasures. |
| **Dictionary** | *The Jo Dictionary*: every name as a card. Tap it to read the meaning and origin. |
| **Firsts** | Firsts as photo cards; tap the sides to flip through photos. There's also a photo wall. |
| **Moments** | A Locket-style camera, captions on photos, emoji reactions, a 🔥 streak and a history calendar. |
| **Notes** | Sticky notes for each other, with "seen ✓". |
| **Treasure** | Gifts that unlock on a date (locked chest with a countdown) or stay hidden until their day. |
| **Records** | "Our year in numbers" from the WhatsApp export. Reached from the last card on Today. |

### Treasure rules (enforced by the database, not just the app)
- **Locked chest:** she sees the title, hint and countdown. The contents can't be read until the unlock date (India time).
- **Hidden:** doesn't exist for her until its day. She only sees a count, as in "2 more hidden somewhere".
- Once its day arrives, a hidden treasure stays findable, so a missed day doesn't lose the gift.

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

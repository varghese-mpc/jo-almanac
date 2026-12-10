# Mobile UI/UX audit (pre-birthday polish, 10 Dec 2026)

Ranked by impact. Status: DONE unless noted.

1. Deck cards pushed controls below the fold on Dictionary/Moments/Find/Treasure (fixed 482px deck + content above) -> deck height now fits the remaining viewport (below header, above controls + tab bar), re-fit on resize/fonts. DONE
2. Masthead ate ~92px on every screen -> compact one-line masthead on inner screens (31px), full on Today and short phones. DONE
3. Tap targets 29-38px (small buttons, edit/delete, icon buttons, pills, seg, react bar, book close/zoom) -> 44px hit areas (visual size kept via invisible hit padding). DONE
4. Heavy animation cost on low-end Android: box-shadow "breathe" on the big card, fixed full-page gradient background, backdrop blur on tab bar, 120 gradient-filled glitter particles, pulsing box-shadow dot -> opacity-pulsed pre-painted glow, gradients on a fixed pseudo layer, opaque tab bar, pre-rendered glitter halo sprite with fewer particles (fewer + 22fps on low-end devices), glitter paused in the book. DONE
5. Tab bar icons were a mix of glyphs and emoji -> one consistent line-icon set (inline SVG, currentColor, gold glow when active). DONE
6. Blank screen while loading -> instant skeleton in index.html and on every route change. DONE
7. Developer-ish errors ("A page got stuck" + raw message, raw Supabase text in toasts, "members table") -> warm copy, Try again button, technical errors mapped to a kind toast. DONE
8. Sheets: Save/Cancel could scroll away, keyboard could cover fields -> sticky action bar, focused field scrolled into view, Escape closes, overscroll contained. DONE
9. Low contrast "tap to turn over" hint (45% opacity on gold) and dim subtitles -> raised. DONE
10. Long names/requests could overflow cards -> overflow-wrap on cards, slips, sheets. DONE
11. Toast wrapped awkwardly as a pill -> max-width + rounded block, centered. DONE
12. No focus-visible ring, no pressed states on pills/seg/icon buttons, double-tap zoom delay, text-selection/callout on chrome -> added. DONE
13. PWA: white flash/overscroll -> html background + color-scheme dark; pull-to-refresh bounce contained. DONE
14. Dead/overridden CSS (earlier body gradient, breathe keyframes, dock/tab glow dupes) -> removed. DONE
15. Not done: Permission tab label at 10px on 360px phones is small (six tabs; shortening the name would lose clarity); sheet keyboard handling on iOS relies on scrollIntoView rather than visualViewport; Varghese-only admin lines on the Treasure screen are left as-is (Jo never sees them).

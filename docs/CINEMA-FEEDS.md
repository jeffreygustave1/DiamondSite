# DiamondSite movie feeds

The homepage has three independent media experiences: DIAMOND Originals microdrama, live-action classic cinema, and original AI movies. The film feeds read the reviewed same-origin catalog at `assets/cinema-catalog.json`; append approved titles there without changing the UI. There is no fixed title-count cap. On natural completion, the player advances to the next unseen title; after the catalog is exhausted it checks once for newly available entries, then shows an honest caught-up state rather than looping the same title. Manual next/previous and the full-size viewer can revisit titles. Local storage preserves per-title positions independently. The full-size viewer moves the same video element rather than starting a second player. Vertical touch gestures in its viewing area switch titles (up next/down previous); the native controls’ bottom strip is excluded.

## Original complete AI films

**The Last Light** — 42:00, a silent limited-animation mystery/adventure told in original, landscape vector animation with English dialogue captions. The screenplay contains 24 chapters of five unique scenes, each with three unique seven-second story beats (360 beats; 120 story scenes). The whole tale runs from the initial flood warning to its resolved finale. Native H.264 MP4 segments are each 105 seconds, all are distinct and all have one video track and no audio. Chapters advance within the same film; they are not individual titles. A whole-film seek bar shows total runtime and allows seeking to any chapter. No soundtrack or protected third-party footage is added.

Source screenplay: `docs/last-light-screenplay.txt`. Renderer: `scripts/render-last-light.py` (Linux, Pillow and ffmpeg). For chapter 1: `python scripts/render-last-light.py 1 < docs/last-light-screenplay.txt > assets/ai-cinema/last-light/chapter-01.mp4`.

**The Midnight Ledger** — 21:00, complete original silent animated short film. A stopped town clock leads a librarian and a courier to discover the original public trust behind a threatened community theater. A distinct 12-chapter, 60-scene screenplay reaches its own resolved conclusion; its 12 native H.264 MP4 chapters each contain 105 seconds of unique animation and no audio. The AI feed plays this movie after The Last Light, and new reviewed titles can be added to the same catalog. Source: `docs/midnight-ledger-screenplay.txt`; renderer: `scripts/render-midnight-ledger.py`.

## Full live-action films

The following source pages document United States public-domain silent editions. On 2026-12-24, small ranged header requests verified each included stream reports a single video-only track, with the following full runtime. No modern music or other audio stream was included. Prefer a verified 480p derivative when available; only tested originals appear as fallback. The source/rights link opens the full selected film at Wikimedia for browsers that cannot decode WebM.

- [Lady of the Pavements (1929)](https://commons.wikimedia.org/wiki/File:Lady_of_the_Pavements_%281929%29.webm) — 85m 28s.
- [The Mark of Zorro (1920)](https://commons.wikimedia.org/wiki/File:The_Mark_of_Zorro_1920.webm) — 101m 44s.
- [City Girl (1930)](https://commons.wikimedia.org/wiki/File:City_Girl_%281930%29.webm) — 88m 18s.
- [Sand (1920)](https://commons.wikimedia.org/wiki/File:Sand_%281920%29.webm) — 87m 18s.
- [Enchantment (1921)](https://commons.wikimedia.org/wiki/File:Enchantment_%281921%29.webm) — 89m 11s.
- [The General (1926)](https://commons.wikimedia.org/wiki/File:The_General_%281926%29.webm) — 75m 51s.
- [The Black Pirate (1926)](https://commons.wikimedia.org/wiki/File:The_Black_Pirate_%281926%29.webm) — 94m 57s.
- [Sherlock Jr. (1924)](https://commons.wikimedia.org/wiki/File:Sherlock_Jr.%281924%29.webm) — 44m 33s.
- [Dr. Jekyll and Mr. Hyde (1920)](https://commons.wikimedia.org/wiki/File:Dr._Jekyll_and_Mr._Hyde_%281920%29.webm) — 79m 22s.
- [Kismet (1920)](https://commons.wikimedia.org/wiki/File:Kismet_%281920%29.webm) — 88m 57s.
- [Forbidden Fruit (1921)](https://commons.wikimedia.org/wiki/File:Forbidden_Fruit_%281921%29.webm) — 86m 30s.

Do not add scraped or reuploaded films without verifying the source rights and video's actual soundtrack status. A finite verified catalog cannot honestly promise an infinite supply of distinct movies.

Local AI film chapters are fetched into bounded, revocable client-side Blob URLs for reliable native seeking even if Pages static assets do not honor HTTP Range. The original catalog URL remains available in the player's data attribute. The direct URL is a sequential playback fallback when Blob fetch/creation is unavailable.

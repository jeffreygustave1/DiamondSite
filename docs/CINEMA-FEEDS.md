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

## Realistic AI creator discovery

The homepage prioritizes the YouTube creator spotlight. `assets/ai-creators.json` contains official BingeBites Drama upload IDs verified from its [YouTube creator feed](https://www.youtube.com/feeds/videos.xml?channel_id=UCrCM7u5xb9yHw94MzfqzjKg), with current watch-page duration metadata, and the creator-linked fine cut of Afro Futcha's [Six Minutes](https://afrofutcha.com/how-i-made-six-minutes-my-first-fully-ai-generated-feature-film/). Only public official still thumbnails and metadata are displayed. These are explicitly external promotional links, not embedded or playing movies; their music is unverified or credited, so no video/audio is fetched or autoplayed. The spotlight rotates still promotions while visible and can be paused.

A separate `photoreal` list in `assets/cinema-catalog.json` supports actual inline playback once a reviewed music-free authorized source file is available. Each entry requires `kind: "photoreal"`, `rights: {music: "verified-music-free", authorization: "verified-file", evidence: "..."}`, source review evidence, and approved same-origin MP4 chapters under `/assets/ai-cinema/`. This list is intentionally empty until a qualifying film is available. External YouTube URLs cannot be accepted by the inline player. Do not simulate photorealistic moving footage from still images.


### External continuous playlist and background catalog work

The official [Uploads from BingeBites Drama](https://www.youtube.com/playlist?list=UUrCM7u5xb9yHw94MzfqzjKg) playlist was verified by YouTube public HTML metadata (HTTP 200, nine distinct video IDs including the user's reference). It opens YouTube externally; playback is controlled by YouTube, not DIAMOND. The homepage has a visible direct playlist link and owner guidance for providing authorized music-free complete films. A thin adapter calls the canonical DIAMOND Core service binding for its fixed-channel public metadata catalog. Visible sessions check at most once per 15 minutes, with a transient failure fallback; source discovery, timeout and caching belong exclusively to the shared service. No database, member credentials, model call, or media request is performed. New uploads are surfaced as unreviewed external links, never automatically added to the inline playback catalog. The background task is deterministic, not AI model inference.

## Virtual per-browser schedule

Each approved inline channel stores an initial epoch per browser. While the browser is closed or hidden, no network playback occurs; reopening or returning to the video derives the current title and offset from elapsed wall-clock time. The schedule does not loop. If a channel runs out of distinct cleared content, it says Schedule ended. Manual previous/next, chapter seek or selection switches to on-demand and Return to live recomputes the current schedule. The modern 2026 live-action discovery is separate from the optional public-domain classic archive and links to official Tubi catalog pages for Kissing Is the Easy Part (1h41m) and How to Lose a Popularity Contest (1h43m). Neither is approved for inline playback; no soundtrack is fetched. Cross-product metadata discovery still belongs to canonical DIAMOND Core, not private model memory. A browser schedule is deterministic and does not claim to be a global broadcast.

Future actual modern inline live-action movies use the separate empty `modern` catalog list. Entries require kind `modern`, year ≥2026, the same verified rights fields as photoreal, and approved music-free local MP4 under `/assets/modern-cinema/`. This channel is hidden until a qualifying file exists, then uses the same clock-based full-size player as other cleared catalogs. Official provider links are never accepted as inline source files.

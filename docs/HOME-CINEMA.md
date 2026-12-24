# Homepage cinema

## DIAMOND Originals: The Glass House

Four connected 28-second animated episodes, written and rendered for DiamondSite, with original vector characters and English dialogue captions. The MP4 files have a single H.264 video track and no audio. They are not reuploads of Fruit Love Island or any other creator’s show.

The renderer is `scripts/render-diamond-drama.py` (Linux; Python with Pillow, DejaVu fonts, and ffmpeg). For example, `python scripts/render-diamond-drama.py 1 > assets/home-cinema/glass-house-01.mp4`.

## Live-action classic films

The separate movie queue streams complete silent public-domain features in 480p, with the original video as a fallback. Each original and the chosen 480p derivative returned video-only VP9 streams in header checks on 2026-12-24. The source pages document public-domain status in the United States.

- [Lady of the Pavements (1929)](https://commons.wikimedia.org/wiki/File:Lady_of_the_Pavements_(1929).webm) — 85m28s, silent surviving version.
- [The Mark of Zorro (1920)](https://commons.wikimedia.org/wiki/File:The_Mark_of_Zorro_1920.webm) — 101m44s.
- [City Girl (1930)](https://commons.wikimedia.org/wiki/File:City_Girl_(1930).webm) — 88m18s, English intertitles.

The credits/rights link opens the selected source page, including the film itself. Do not substitute unauthorized video or versions with unverified modern music tracks. Additional approved entries can be added to the data lists in `assets/home-cinema.js`.

Playback loads only when the card is visible, pauses offscreen, follows normal autoplay restrictions, and stores position in local browser storage. Drama stops when caught up; movies advance to a different film and rotate through the lineup. No server-side watch tracking is added.

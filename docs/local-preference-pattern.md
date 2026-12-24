# DIAMOND local preference pattern

- Always explain optional persistence at the control where the person selects a preference. Save only after explicit user selection; provide a clear Change/Forget action. Never request precise device location automatically on load.
- Store the least needed data in a versioned, product-specific browser-local key. For weather, save a known city identifier OR coordinates rounded to the nearest 0.1 degree after explicit permission; never the exact GPS reading, movement history, identity or timestamps. Validate data on read and restore without requesting fresh permission.
- No account sync, analytics, tracking identifier, external storage or database row for local preferences without separate authorization and purpose-specific design. A weather request sends only the coarse grid necessary to the provider, with no session credentials, using no-store.
- Private browsing documents must not load regular preference controllers or read/write the regular keys. Close/reload private session discards ephemeral state. This is app-level isolation, not an OS-browser incognito guarantee.
- If storage is unavailable, continue in memory and do not claim a preference was saved. Respect system reduced-motion and accessibility preferences; if an optional local choice is offered, make its effect explicit.
- Verify actual restored preference behavior across reload, clear/forget, storage deny, denied permissions and private isolation before release. Do not use this pattern to persist sensitive data by default or imply cross-product synchronization.

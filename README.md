# pixiv tags

A small personal page for saving pixiv tags as clickable buttons, sorting them into groups, and building multi-tag searches, because pixiv's own saved tags are pretty limiting.

It's plain HTML, CSS and JavaScript. No build step, no server, no dependencies.

**Try it:** https://midori-builds.github.io/pixiv-tags/

## Running it

Use the [hosted page](https://midori-builds.github.io/pixiv-tags/), or download / clone the repo and open `index.html` in your browser.

Your saved tags are stored per site (see [Your data](#your-data)), so the hosted page and a local copy won't share tags. Use Export / Import to move them between the two.

## Features

- **Tags as buttons:** click one to open `https://www.pixiv.net/tags/<tag>`.
- **Groups:** sort tags by series, franchise or whatever you like. Groups can be collapsed, renamed, reordered and deleted.
- **Adding tags:** click **+** at the end of a group. You can add several at once separated by commas, or paste a full pixiv tag URL and the tag is pulled out of it.
- **Edit mode:** rename or delete tags, and drag them to reorder or move them between groups.
- **Filter:** narrows the page down to matching tags and groups.
- **Search options:** Type (All, Illustration + Animation, Illustration, Animation, Comic, Novels, Collection) and Rating (Everything, All Ages, R-18). These apply to every link and are remembered.
- **Multi-select:** select several tags and combine them with `+` (and) / `OR`, mixing both if you want. Drag selected tags to reorder them.
- **Saved searches:** save any multi-tag search as its own button.
- **Settings:** language (English / 日本語), open links in the same tab or a new tab, export / import backups, and a list of keyboard shortcuts.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `M` | Multi-select on / off |
| `G` | New group |
| `E` | Edit mode on / off |
| `S` | Settings |
| `T` | Type menu (arrows + Enter) |
| `R` | Rating menu (arrows + Enter) |
| `C` | Collapse all groups |
| `X` | Expand all groups |
| `/` | Filter tags |
| `Enter` | Search selected tags |
| `Esc` | Close / cancel |

Shortcuts are ignored while you're typing in a text box.

## How multi-select builds searches

Selected tags are joined with `+` (pixiv's space, meaning "and") or `OR`. Click an operator between two tags to flip it. **All** / **Any** sets every operator at once.

| Selection | Link used |
|---|---|
| All `+` | `/tags/A B/artworks` (tag matching) |
| All `OR` | `/tags/A OR B/artworks` (tag matching) |
| Mixed | `/search?q=(A OR B) C&s_mode=tag&type=artwork&r=1` (full-text search) |

When operators are mixed, **Group** decides which operator gets the brackets:

- **Group OR** (pixiv's normal behaviour): `A + B OR C` → `A (B OR C)`
- **Group AND**: `A + B OR C` → `(A B) OR C`

The bottom bar outlines grouped tags and shows the exact query that will be sent.

### Caveats

- **Mixed searches use full-text search, not tag matching.** pixiv's `/tags/` links handle brackets unreliably, so mixed searches go through `/search?q=` instead. Full-text search matches tags that *contain* your text, not only exact matches, so `猫耳` can also bring up works tagged `猫耳メイド`. I couldn't find a way to force exact matching there.
- **Only one level of brackets.** There's no nesting like `(A OR (B C)) D`. Group OR / Group AND covers "any of these plus all of those" and "this combo or that combo", which handles most searches.
- **Collection** has no known equivalent in full-text search, so mixed searches with Type set to Collection fall back to all artworks.
- **No AI filter.** pixiv's own account setting for AI-generated works overrides whatever the URL says, so there's no toggle for it here.
- **R-18 results** need you to be logged in to pixiv with R-18 content enabled.
- These URL formats come from trial and error, not from documentation. If pixiv changes its URLs, the type and search mappings are near the top of `app.js` (`TYPES`, `RATINGS`, `SEARCH_TYPES`).

## Your data

Everything is saved in your browser's local storage: tags, groups, saved searches and settings. Nothing is sent anywhere.

That storage belongs to one browser and one location. A different browser, a different folder, or a hosted copy of the page each start empty, and clearing your browser data wipes it. Use **Settings → Export** now and then to keep a backup, and **Import** to restore it or move it somewhere else.

## Files

```
index.html   page structure
style.css    styles
i18n.js      UI text in English and Japanese
app.js       everything else
```

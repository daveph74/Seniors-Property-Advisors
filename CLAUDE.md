# SPA CMS

Seniors Property Advisors — public marketing site + CMS admin.

Stack: Laravel + React (JSX). The visual section builder is the application's own — Puck was
evaluated, never installed, and is not going to be.
Section storage is JSON-snapshot based, not normalised rows.

## Conventions

- No code comments. Clean, self-explanatory code.
- Prefer minimal, targeted diffs over structural rewrites.
- Separate data resolution from presentation in components.
- Specs live in docs/specs/. Implement the referenced workstream only.
- `docs/cms-user-guide.md` is the only document here written for the people who *use* the CMS, and
  it quotes the screens word for word — a renamed button or a reworded hint makes it wrong in the
  one place a reader cannot check against the code. Changing screen wording updates it, same rule
  as this file. It states behaviour a reader must know and nothing else: no paths, no class names.
  **The markdown is the source; `docs/cms-user-guide.html` is built from it** by `docs:guide` and is
  what staff are actually given — so edit the markdown and rebuild, never the page. The two are held
  together by `UserGuideTest`, because the drift would otherwise be silent and in the worst
  direction: the copy nobody reads being the corrected one. `App\Docs\UserGuide` renders both that
  file and `/cms/help`, which serves the same page inside the admin; one renderer, or the served page
  and the file become two designs.
- **The guide is written for a client administrator and stops there.** It does not describe Users and
  roles, Settings or Recently deleted, and does not name the roles at all — where a control is visible
  but refused it says so without saying who may. It also **names no accounts**: who currently holds a
  role is the Users screen's business, a list of colleagues is wrong the first time somebody leaves,
  and the built file is handed out as a file. `HelpController` reads nothing from the database for
  that reason, and a test pins it.
- **This file is part of the change, not a write-up of it.** Anything that adds, removes or alters a
  functionality updates `CLAUDE.md` in the *same* commit — no follow-up pass, no separate docs
  commit. A change that lands without it is incomplete.

### What that means in practice

- **Added** — a section, or a paragraph in the nearest existing one. Say why the design is the way it
  is and what breaks if somebody changes it back. An inventory of files is not documentation; this
  file has been wrong twice precisely because it listed what existed instead of what was decided.
- **Changed** — edit the sentence that is now false. Do not append a newer note beside it: two
  statements with no rule saying which wins is how "the dashboard is a prototype" and "an image field
  is a text box" both survived for several features after they stopped being true.
- **Removed** — delete the paragraph. A trap that no longer exists is worse than no note, because the
  next person spends their time avoiding it.
- **New trap found** — the traps here were each paid for once. Write it down at the moment it is
  understood, in the section it belongs to, with what the symptom looked like — the symptom is what
  the next person will search for, not the cause.

Two checks before considering a change done: does anything in this file now contradict the code, and
does anything contradict another part of this file. If something here reads like a limitation, verify
it against the code before repeating it — that is the failure mode this repository actually has.

## Commands

- `composer dev` — the server, Vite and a queue listener together, so assets rebuild and enquiry
  notification emails send without a second terminal. `queue:listen` rather than `queue:work` because
  it reloads the code on every job, and it needs no `pcntl`. `concurrently --kill-others` means one process failing stops the rest, which is why
  **`pail` is not in there**: it needs `pcntl`, XAMPP on Windows has no such extension, so it exited
  immediately and took the whole stack down with it — the symptom is `composer dev` returning code 1
  seconds after starting, naming the concurrently line rather than the command that actually failed.
  Logs are `composer logs` instead, on a machine whose PHP can run them
- `php artisan serve` — app at http://localhost:8000 (Vite only builds assets; it never serves pages)
- `npm run dev` / `npm run build` — assets. Exit `npm run dev` with Ctrl+C so it removes `public/hot`; a stale `hot` file points assets at a dead Vite server and renders a blank page
- `composer test` — clears config, then `php artisan test`
- `npm run e2e` — builds assets, then drives the CMS in a real browser (Playwright). `e2e:headed`
  shows the browser doing it, `e2e:ui` is the interactive runner, `e2e:report` opens the last report.
  Run from the project root: from inside `e2e/` Playwright finds no config and fails everything
- `./vendor/bin/pint` — PHP formatting
- `php artisan docs:guide` — rebuilds `docs/cms-user-guide.html` from the markdown guide. `--check`
  reports whether it is stale and writes nothing, which is what `UserGuideTest` runs

**Deploying is not one of these commands.** `composer dev` is a laptop convenience with no production
equivalent — a server has a release step and three processes something else keeps alive. That is
"Running it in production", further down, and it is the section to read before a first deploy: every
mistake it lists fails silently rather than loudly.

Run by hand, never scheduled or called from a migration: `content:import [--force]`, `seo:apply [--force]`,
`content:purge-deleted [--days=90] [--force]`, `enquiries:purge [--months=24] [--force]`,
`enquiries:erase {email} [--force]`, `activity:prune [--months=24] [--force]`, `media:init`,
`media:optimise [--dry-run]`, `pages:scaffold`, `security:check [--production]`, `enquiries:check-delivery [--send]`, `cms:user`. Each says
why under its own heading below; the pattern they share is that all of them either destroy something
or touch the environment, and both are somebody's decision rather than a side effect of deploying.

### Running the suite on another database

SQLite is the default because it is fast and needs nothing installed, not because it is what a server
runs. PHPUnit leaves an environment variable alone if one is already set, so the whole suite runs
against another engine without editing anything:

```sh
DB_CONNECTION=mysql DB_DATABASE=spa_cms_test DB_USERNAME=root DB_PASSWORD= php artisan test
```

**Worth doing before a release**, because the engines disagree in ways that are invisible until they
are not, and both of these were live faults found the first time it was run:

- **Reserved words.** `Like` pasted the column name into raw SQL, and the media table has a column
  called `key` — every CMS search answered with a syntax error on MySQL and worked perfectly on
  SQLite. It is wrapped by the connection's own grammar now.
- **Backslashes inside `LIKE`.** MySQL treats one as an escape character and SQLite does not, so the
  media usage scan — which looks for the `\/media\/…` spelling `json_encode` writes into a section
  tree — quietly matched nothing, and an editor would have been told a published page's picture was
  unused. Naming an `ESCAPE` character makes it a literal on both.

Nothing else in the application is engine-specific: no `DB::raw`, and the JSON columns are read
through casts rather than queried into. The browser suite reads its connection from `.env.e2e` and
only deletes a database file when there is a file to delete.

## Layout

- `routes/web.php` — `/` renders the `AgentFinder` Inertia page; `/cms/*` is the admin
- `resources/js/Pages/` — Inertia page components, mirroring the route names
- `resources/js/cms/` — admin shell: `layout/`, `builder/`, `components/`, `data/constants.js`
- `app/Content/PageContentStore.php` — the only storage seam; both CMS controllers go through it
- SQLite (`database/database.sqlite`)

## Content storage

Pages live in the `pages` table with the whole section tree as a JSON blob in the
`draft` / `published` columns — not normalised rows. Site chrome lives in `settings`
under the `globals` key; publish history in `page_revisions`, one row per publish.

`resources/content/*.json` is no longer a runtime read path. It is seeder input:
`ContentSeeder` (run from `DatabaseSeeder`, and from every test via `Tests\TestCase`)
loads it into the database, keyed on slug.

Pages are `updateOrCreate`, so re-seeding **overwrites an edited page** with the file's
version — idempotent file-to-database, not idempotent from the editor's side. The two
`settings` rows are `firstOrCreate` instead: they hold the menus, footer, SEO defaults
and the GA4/GTM ids, have no revision history, and a wholesale replace is unrecoverable.
The consequence is deliberate — a `globals.json` menu change never reaches a database
that already has the row, and `/cms/navigation` is where a running site is edited.

Adding a block type touches `PageContentStore::BLOCK_TYPES`, `resources/js/sections/childTypes.js`
and the React registry — never the database. Adding a `data` key touches nothing.
`ValidatesSectionTree::sanitiseTree()` strips tags from every string in the tree **except the keys named
in `PageContentStore::HTML_FIELDS`** — today only a `rich-text` block's `body` — which go through
`Html::cleanInline()` instead: paragraphs, bold, italic, lists and links, and nothing else. The
contract, held in PHP, the renderer and the builder's editor helper alike, is that **a body is HTML if
and only if it contains `<`**: every seeded body is plain text and keeps splitting on blank lines, and
a plain body is stored byte for byte rather than entity-encoded by a purifier it never needed. Adding
an HTML key means adding it to that constant and a case to `RichTextBodyTest`; `OwaspTest`'s a03 pins
that everything else in the tree is still stripped whole.

`php artisan content:import [--force]` migrates a legacy `storage/app/content/` overlay
into the database. Run it manually; never from a migration.

`PageContentStore::renderable()` drops inactive *and* illegal blocks; the private
`legal()` behind it can keep inactive ones. Restore needs that split — a restored
version must keep sections the editor had hidden while still dropping block types that
have since left `BLOCK_TYPES`, or the draft could never be saved again.

Publish history keeps **whole snapshots, never deltas** — restore correctness beats storage,
and a snapshot is ~9KB. Nothing prunes it. The list read must stay metadata-only: `revisions()`
selects named columns and reads the persisted `section_count`, never the `sections` blob, and a
test asserts that. Publishing an unchanged tree records no revision.

Reusable sections are **independent copies**, stored whole in `reusable_sections` with
their root type in its own column (drop legality is checked before the subtree loads).
Inserting one re-ids the subtree via `reid()`. There is no linking between copies.

### Moving a page between sites

A page travels as a **file, not a seed**: **Download as file** on the Pages list (`GET
/cms/pages/{page}/export`) and **Import page** (`POST /cms/pages/import`). That is how a page built
locally reaches a server that already has content, and it is why the code push and the content are
separate — a seed file ships with every deploy, and only loads on a fresh install anyway, where
`updateOrCreate` would overwrite whatever an editor has done since.

What the file deliberately leaves out is the design, and each omission closes a way to go wrong:

- **No `cms_id`** — the receiving site assigns its own. `content:import` trusts the file's and can
  collide; this path cannot.
- **No status** — an import is always a **draft**, so uploading a file never publishes anything.
- **No revisions or audit names** — history belongs to the site where it happened.
- **No image bytes** — only their `/media/…` addresses. `PageContentStore::mediaKeysIn()` finds them,
  and the Pages list names the ones this site's library lacks, in a banner that stays put, not a toast
  that is gone in under three seconds.

**Importing is super administrator only** (`pages.import`); downloading stays with `content.manage`. A
file is a whole section tree arriving from outside the site, which is a bigger decision than editing
one already here. The Import button is hidden, not merely refused, for everyone else, so the user guide
tells a client administrator to pass the file on rather than describing a button they cannot see.

**An address that already exists is refused**, archived pages included, and nothing is created: an
upload can never overwrite a page somebody edited. The tree goes through `ValidatesSectionTree` — the
same rules, messages and tag-stripping as a draft save, extracted from `SaveSectionsRequest` so there
is one opinion about what a legal page is rather than two, where the looser would be the way round the
stricter. Seed files (`published` rather than `sections`) import too.

## Testimonials

Their own `testimonials` table. Scope §7 closes with a constraint rather than a field — names and
images may only be published where the client has given permission — so consent is **recorded, not
validated**: `consent_confirmed_at` plus `consent_confirmed_by`, set by its own route. `scopeActive`
requires both `active` and a recorded consent, so an unconfirmed testimonial cannot reach a reader
through any path, and withdrawing permission unpublishes and unfeatures in the same move. One flag
covers the name and the photo together; splitting them was considered and judged not worth the
second failure mode.

Updates validate `sometimes|required`, so a toggle patches **one field alone**. Sending the whole
record on a single-field change lets a stale copy revert whatever else moved — turning "featured" on
switched "showing" back off, which is how that was found.

The section reads `library.testimonials` and picks in the browser: `featured`, `all`, or `chosen`
(a comma-joined list of ids, scalar so the section-tree sanitiser passes it through untouched).
`ContentLibrary::choices()` feeds the builder's picker and is builder-only. The slider is a focusable
overflow scroller with a `:focus-visible` ring — never autoplaying, since auto-rotating quotes are
worst for the readers this site is for.

`MediaController::usage()` scans testimonial and article images too. It only read section trees
before, so an article's featured image could be deleted while in use with no warning.

## FAQs

Their own `faqs` and `faq_categories` tables, read into a section the same way testimonials are —
`library.faqs` and `library.faqCategories`, picked in the browser.

The load-bearing column is **`page_slug`**, and it is nullable on purpose. Null means the question
belongs to the whole site and appears wherever a `faq-list` section is placed; a slug means it is
that page's question and nowhere else. `ContentLibrary` resolves it as *null or this page*, so the
general set and the page's own set arrive together and the section never has to ask twice. Categories
are filtered through the same rule — a category whose only questions belong to another page is not
offered, because an empty category reads as a broken filter.

Reordering is its own route for both questions and categories, and the order is a stored
`sort_order`, not the id: the whole point of the screen is that the most-asked question goes first.
Showing and hiding is `active`, with no `status` column — there is nothing to publish here separately
from the page the section sits on.

Answers are plain text through `Text::clean()`, not HTML. A question is one paragraph; the editor
that would justify HTML is the one the blog pays 140KB for.

The public `faq-list` section can show a **Browse by topic** rail when **Let readers filter by category**
is on and at least two categories have questions; turn that switch off (or pin **Category to show**) for a
single centred accordion. Its title is always **`h2.block-heading.block-heading--large`**, not
`section-head__title`, and `ownerOfTheH1()` skips `faq-list` so it never consumes the page h1. It does
not go through `SectionHead` for that reason — that helper reads the heading level — but it still takes
the **Title looks like** class, since the Content accordion offers that field on every `HEAD_CENTRED`
block and a choice that drew nothing here would be the trap "Custom CSS and heading looks" warns of.
**Category to show** still limits which questions load; categories remain in the CMS for filing and
page-specific sets.

## Blog articles

Articles are their own tables (`blog_posts`, `blog_categories`, and a pivot), not page
sections. Bodies are **HTML**, written in a what-you-see editor — the people using this are
not typing markup — and `app/Content/Html.php` is the only gate between what they type and
what a reader receives. It purifies on the way in, so a body in the database is already safe
to print, which is what lets `Pages/Article.jsx` use `dangerouslySetInnerHTML`. Its allowlist
is scope §5's editor list and nothing more; §17 excludes editing raw HTML, so nothing beyond
it should be added. `BlogTest` is what keeps that true — do not widen the allowlist without
adding a case there.

**A link may leave this site; an image may not.** `img-src` is `'self' data:` plus, when tracking is on, the Google
hosts measurement and Ads need, so a hotlinked picture would be stored, published and drawn for no reader. Handled in three places, and the
order is the design: `RichTextEditor`'s `transformPastedHTML` drops remote sources **at the paste** and
toasts how many, `SaveBlogPostRequest` refuses a body that still carries one, and
`URI.DisableExternalResources` strips it if both are bypassed.

The paste is where it belongs for an article body, because pasting is the only way one arrives — the
toolbar's image button opens the media library and there is no field for an address. Refusing the save
was tried first and was wrong: a writer pasting an article could not store their own words until they
had chased addresses they never typed, which contradicts the principle stated in `SaveBlogPostRequest`
itself — a paste "keeps their words and loses the markup… no error to decipher".

**The builder was the other path, and its box is gone.** `ImageField` carried a free text address whose
placeholder invited "a web address" — which narrowing `img-src` turned into a block that saves,
publishes and draws nothing. An image is chosen from the library now, full stop: nothing to type is a
better guarantee than a warning about what you typed. Two things moved with it, and both are the sort of
thing that gets missed — the media library's hint said "Paste this into an image field", which had
outlived its target, and `04-pages-blocks` filled image fields by typing a path, which would now land in
the "Describe the image" box in the same `.cms-field` and round-trip perfectly while asserting nothing.
Image fields are skipped there and the picker has one real test in `03-pages-builder` instead.

**`ImageField` reports a pick as one call, `onPick({ url, alt, caption })`.** It used to call `onChange`
and then `onAltChange` back to back, which is fine in the settings panel (two functional patches on two
paths) and wrong in a repeater, whose `replace()` rebuilds the list from the render-time item: the second
call overwrote the first and an uploaded team photo with no description was thrown away. A failed
thumbnail is remembered by address, not as a flag, so a dead image on one block does not mark the next
block's good image as broken.

Section trees have no server-side backstop for this, deliberately: the schema saying which keys hold an
image is in `contentFields.js` and nowhere in PHP, so one would mean the schema in two languages or
guessing by file extension. The one HTML field in a tree is the exception by construction: the Rich text
block's purifier allows no `img` at all, so an image of any origin pasted there is removed rather than
judged.

Two traps: `DisableExternalResources` must not become `DisableExternal`, which takes links with it, and
`URI.Host` has to be set from `app.url` or HTMLPurifier calls this site's own absolute address external
and strips an image the form request just allowed.

The editor is TipTap (MIT). CKEditor and TinyMCE were rejected: both are GPL-or-paid, and GPL
copyleft would reach this application. It lands in its own Vite chunk (~140KB gzipped) because Inertia
splits every page, so only the article editor pays for it. The builder's Rich text block uses a second,
smaller TipTap configuration — `InlineRichTextEditor`, bold, italic, lists and links — which
`SettingsPanel` loads with `React.lazy` the first time such a block is selected; a static import there
would pull TipTap into the builder chunk for everybody editing a heading. One trap from that file: the
effect that writes an incoming value back into the editor has to check `editor.isDestroyed` first. In
the builder the panel re-renders constantly, TipTap replaces the instance under it, and calling
`getHTML()` on the old one throws `Cannot read properties of null (reading 'cached')` — the symptom is
the whole builder going blank the moment a saved Rich text block is selected. A second trap from the same
file: **the editor is keyed on the block id**, and the value written back into it is set with
`addToHistory: false`. Without both, one TipTap instance served every Rich text block on the page and
`setContent` was recorded in its undo stack, so Ctrl+Z inside block B restored block A's text and saved
it as B's — reproduced in the browser, and it is data loss with no error.

The listing at `/blog` is an ordinary CMS page holding a `blog-list` section, so its heading
and intro stay editable. Only `/blog/{article}` is a route, which is why `articles` is a
reserved article slug and `PageContentStore::slugIsReserved()` refuses a page under `blog/`.
`published_at` is the date readers see, never a scheduler — §17 excludes scheduled publishing.

## Media

**The bytes never pass through PHP on the way in.** `POST /cms/media/sign` checks the size, the
extension and the permission and returns a presigned URL; the browser PUTs the file to storage
itself; `POST /cms/media` then records the row. Three calls where one upload would do, and the
reason is the one thing the CMS does that leaves the origin — which is also why `09-media.spec.js`
walks all three steps rather than asserting the final button, and why `connect-src` is part of the
content policy at all.

Coming **out**, they do pass through PHP: `/media/{key}` streams from the disk. That is deliberate —
the key is the only identity an image has, so a public bucket URL would be a second one — and it is
also what makes the e2e suite block `/media/` paths, since a one-request-at-a-time dev server serves
them one at a time. The response carries a year-long `immutable` cache, which holds only because a
key is a ULID and is never reused. `nosniff` and a `default-src 'none'` policy ride along with it,
because an uploaded file is the one thing here a reader supplies.

**The library never uses local disk.** `App\Content\MediaStorage` is the only seam for bytes in and
out; every row is stamped `disk: s3` on save. A `/media/…` address is this application's route, not a
file under `storage/` — thumbs use the `thumbs/` key prefix on the same bucket, which is why the URL
contains `/media/thumbs/`. Production refuses sign and store when the configured disk is not real
object storage (bucket set, no emulator endpoint). Rows marked with any other disk are not served.

- **An SVG is a document, not a picture.** It can carry script, so uploading one needs
  `media.upload_svg` — super administrator only. The headers neutralise it either way; the
  permission is about who can put one there.
- **One file per image, plus one small copy.** `ImageOptimiser` shrinks and re-encodes in place and
  keeps the format, because the extension is part of the key. A responsive set of widths would serve
  phones better and would mean several identities for one image, matched across page trees, drafts,
  revisions, articles, testimonials and chrome. The small copy lives at its own `thumb_key` and is
  served through the same route so it inherits the same headers. `media:optimise` brings images
  uploaded before any of this existed up to the same standard; re-running is safe.
- **`media:init` creates the bucket and applies CORS.** A presigned PUT is cross-origin and fails
  without it. `global-setup.mjs` runs it before seeding for exactly that reason. On a server with an
  IAM instance profile, leave `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` empty — the SDK reads
  the role the same way `MediaStorage` does for sign, store and `/media`. Keys in `.env` are only
  for hosts without a role (local floci uses dummy keys from `.env.example`).
- **The record call does not believe the browser.** `sign()` checks the name and extension, but
  `store()` re-opens the object and judges it **by its bytes** — a PHP file uploaded as `lie.jpg`
  with `image/jpeg` is refused and the object is removed — and it refuses any key this application
  did not mint, so `../../etc/passwd` is not a way in. The signing step is where the rules are
  explained; this is where they are enforced, because between the two the file was in the browser's
  hands.
- **Nothing is deleted while it is in use.** `usage()` scans section trees *and* testimonial and
  article images, and the delete route refuses with the list of what still points at it. The library
  asks before it offers the dialog, which is why blocking `**/media/**` in a test breaks the delete
  screen rather than just its thumbnails.

## Activity log

`activity_log`, written by `app/Observers/RecordsActivity.php` — **on the model, not in the
controllers**. Recording per controller stays complete only while everybody remembers, and a new
route, a command or a tinker session slips past.

Two decisions hold it together. **The verb is read back off the change, never passed in**: publish,
unpublish and archive are not events to the database, they are `status` moving, so the observer
derives which happened from `getOriginal('status')` — and for the models with no status (questions,
testimonials) from `active`, since §13 asks for published and unpublished rather than "edited" three
times running. And **deleted and destroyed are told apart**, because one is recoverable and the other
is not, and that is the whole question somebody asks of this screen.

`Activity::note()` exists for what is not a row: the menus and site wording live in one `settings`
row keyed by a string, so there is no id to point at and "edited Setting #globals" would say nothing.
`by_name` is stored as text beside `by_id` so an entry stays readable after the account is gone.

One trap: **restoring saves the row**, so `updated` fires alongside `restored` and would log an edit
nobody made. The observer returns early when `deleted_at` is the only change.

And one thing the log must **not** do: an enquiry's deletion is recorded without the sender's name.
Erasing somebody while minting a permanent copy of their name is not erasing them —
`OwaspTest::test_a09_the_log_does_not_keep_what_a_deletion_was_meant_to_remove` pins it.

## Deleted content

Content deletes are soft. `/cms/deleted` is **one screen for all three kinds** — articles, questions,
testimonials — because somebody hunting for what they deleted does not always remember what it was
filed as, and three empty bins is three places to look. `DeletedContentController::KINDS` is the
whole registry.

The screen and its restore are behind `content.restore`; `destroy()` is the only path that means it
and is behind `content.delete` — a super administrator either way, but not the same ability, so
restoring is never granted by granting a delete. Everything else is recoverable, which is what lets the list screens delete without a
scare dialog.

"Recently deleted" has to end somewhere or the words stop meaning anything: `content:purge-deleted
--days=90` reports by default and needs `--force` to act. Run by hand, never scheduled — a cron job
that quietly destroys content should be somebody's decision.

Pages are not here. They archive instead, and `/cms/pages` restores them.

## Slug changes and redirects

Renaming a **published** page or article leaves a `page_redirects` row behind, and the public
controllers check it before they 404. Three details, all easy to lose:

- **Chains are collapsed, not followed.** Renaming twice rewrites the existing rows' `to_url` to the
  new address rather than adding a hop, so a link from years ago still costs one lookup.
- **A redirect to the address being claimed is deleted**, or a page moved back to its old slug would
  redirect to itself.
- **Only published renames record anything.** A draft nobody could reach has no address worth
  preserving. `home` is refused a rename outright.

## SEO and crawlers

### The page itself is server-rendered

`resources/js/ssr.jsx` and a node process render the public site, so the delivered document carries the
heading, the copy and the links. It did not, for a long time, and the reason it went unnoticed is worth
keeping: the head tags and JSON-LD **were** always server-rendered, so sharing cards worked perfectly
while the `<body>` was an empty div and a JSON blob. Google runs JavaScript and indexed the site anyway;
Bing, LinkedIn, Slack and every AI crawler read what arrives, and what arrived was nothing. Measured on
`/how-it-works`: 8KB with no `<h1>` and no links, against 38KB with both.

Three things hold it together, and each is a way it would otherwise not work at all:

- **`app.jsx` hydrates when the server sent HTML and mounts fresh when it did not.**
  `createRoot().render()` on server-rendered nodes throws that HTML away and redraws — SSR would still
  "work" and buy nothing, which is the version of this that nobody notices. The other branch is equally
  load-bearing: the admin is never server-rendered, so it arrives as an empty div where `hydrateRoot`
  would warn.
- **The admin is excluded, by `HandleInertiaRequests::$withoutSsr`.** Nothing crawls it — `robots.txt`
  refuses it and it is behind sign-in — so rendering it twice would buy a slower response and pull the
  editor into a process with no browser to offer them.
- **`ssr.jsx` globs `./Pages/*.jsx`, one level, eagerly.** SSR needs an eager glob, and one level happens
  to be exactly the two pages a visitor can reach, because `Login` lives under `Pages/Auth/` and the
  admin under `Pages/Cms/`. A full glob would execute every admin module in node at boot — TipTap
  reaching for `document` would kill the renderer before it served one request. `SsrScopeTest` asserts
  the glob and the exclusion list still agree.

The hydration contract that keeps it honest: **nothing may touch `window`, `document` or
`localStorage` while rendering** — effects and handlers only — and a breakpoint is a CSS class, never a
measured width. A section that formats a date or reads `innerWidth` during render produces a body that
differs from what hydration wants, and React recovers by redrawing: the visible symptom is a flash, the
crawled symptom is wrong content.

Entrance animations — on **every component** now, through `resources/js/sections/Reveal.jsx`, a
wrapper the resolver and `BlockRenderer` put **outermost** around a block (outside the custom-CSS and
backdrop wrappers, so the custom-CSS scope still lands on the section and the transform sits on the
outer box); rows, columns and the banner animate their own root instead and the wrapper skips them,
because a column is a grid item and the banner already had the control in its Look group. A section
fading as one slab was tried first and reads as the page stalling, where parts staggered read as the
page arriving — which is what **Animate: Each part in turn** does (`animationScope: 'parts'`). It is CSS
over the *same* observer: the root gets `reveal-parts reveal-parts--{animation}` and is never hidden
itself; its parts — found by the classes each component already renders, listed once per type in
`PARTS` in `Reveal.jsx` and mirrored in the `:is(…)` lists in `app.css` — start hidden and reveal when the
root gains `is-in-view`, each `.1s` later than the last through `--reveal-i` from `:nth-child`, after the
Delay (`--reveal-base`). No per-item observers and no component edits; adding a type to `PARTS` means
adding its selector to those lists too, or the panel offers a choice that draws nothing. The heroes,
the banner, the CTA and the contact form were first left out as "one piece of copy", which was wrong —
each is an eyebrow, a title, a lead and a button row, and those are their parts now; the picture layers
are never parts. The banner animates its own root, so it reads `animationScope` from its Look group,
where its Animation already lives. A plain
section's parts reach **through its row into each column's blocks**, because a section built in the
builder is almost always one row of columns and "each part" of that would otherwise be the row alone;
each column's blocks count from one, so the first block of every column arrives together, then the
second, which is the reading order a row has. They live
inside that contract, and three things make them safe. **The hidden
state is scoped to `html.js`**, a class set by a nonced inline script in the head of `app.blade.php` on
public routes only, so a crawler, a reader with JavaScript off, or a browser whose observer never fires
is delivered the section fully visible — the version of this that goes wrong is a whole site at
`opacity: 0` to everything that does not scroll. The class is set from the head rather than `app.jsx`
because that runs after first paint and would show the section and then hide it. **The observer is
effect-only**: `useReveal()` — and the classes are
`.reveal`, `.reveal--fade-up`, `.reveal--delay-100` and `.reveal.is-in-view`, shared by
`ColumnContainer` and `BannerSection` — renders the same classes on the server and the client and adds
`is-in-view` from an `IntersectionObserver` inside `useEffect`.
And **the canvas never animates**:
`BlockRenderer` passes `editing`, which disables it, and the iframe document carries no `html.js`
either. The preview route is under `/cms` but is a reader's view, so `app.blade.php` gives it the class
too — an editor has to be able to judge an animation before publishing it — while the rest of the admin
still gets none. `SsrScopeTest` pins the head script and its nonce on a public page and its absence
on an admin screen; the e2e "reveals itself" test drives the preview. The `aos` package was not used: it touches
`document` at import, which the SSR renderer's eager glob would execute at boot.

Two local traps. **`public/hot` diverts SSR to Vite**, so with `composer dev` running the production path
is never exercised — if you are checking whether SSR works, that file must be out of the way, and a test
about SSR has to point Vite at a hot file that does not exist or it passes or fails on whether somebody
had a dev server open.
And **Inertia memoises the render per request scope**, so a test or a script making two page visits in
one PHP process gets the first page's HTML twice; it looks exactly like the renderer serving one page for
every address.

### The head, and the sitemap

`app/Content/Seo.php` works out the head once, on the server, and `resources/views/app.blade.php`
prints it — including the JSON-LD (Article, Organization). Two things it exists to get right:
**`og:image` has to be absolute**, and content stores media as `/media/…`, which is correct for an
`<img>` and silently useless to a crawler; and **the width and height have to be sent**, or a crawler
that has not fetched the image yet renders the small card, so the first person to share a link gets
the worse preview. The media table already knows both.

`/sitemap.xml` and `/robots.txt` are routes, not files. The list of addresses lives in
`SeoReport::sitemapUrls()` rather than in the controller, and that placement is the design: `/cms/seo`
reports *why* an address is missing from the sitemap, and a report explaining a list has to be reading
the very list it explains. A shared predicate would have left two call sites free to drift; membership
of one produced list cannot. `SitemapController` is four lines over it now, and it is **deliberately
uncached** — two queries over a few dozen rows against five ways to serve a stale sitemap.

It filters on `status` and the page's own noindex flag and nothing else — advertising a noindexed page
asks a crawler to fetch something it is then told to forget. `robots.txt` also disallows
`/blog/articles`, the load-more endpoint, which answers with article content and no page around it.

**`lastmod` is a page's last publish, never its last save.** A page has a draft, so `updated_at` moves
when somebody saves work no reader can see, and reporting that asks every crawler to re-fetch a page
that did not move. An article has no draft — editing a published one changes it live — so `updated_at`
is the honest answer there. A page with no `published_at` gets **no lastmod at all**: falling back to
`updated_at` was written first and put the draft-save time back for precisely the pages the rule
protects, and several seeded pages are in that state. Absent means "unknown", which is true and valid;
a wrong date is neither.

### What the metadata has to fit inside

Every published address carries its own title and description, and two numbers are enforced by
`SeoContentTest` rather than left to judgement: a description of **155 characters** and a rendered title
of **61**, the latter including the ` | Seniors Property Advisors` the site format appends. Neither is the
stored limit — `seo.description` allows 320 — because the question is not what may be saved but what a
search result shows before it cuts. Eleven descriptions were over the line when this was written, all of
them perfectly valid and all of them truncated mid-sentence in the one place a reader decides whether to
click.

Three more rules that file pins, each of which had gone wrong:

- **No address may inherit the site-wide description.** It exists as a fallback and was `null`, so a page
  whose own description was ever cleared shipped no description and no `og:description` at all. It has a
  value now, and a page relying on it is a finding rather than a pass — a sentence shared by twelve
  addresses tells a reader nothing about which one to open.
- **The three articles carry their own.** They had none, so each fell back to the site's — three results,
  one sentence. An article's `summary` is not reusable for this: it is a card blurb, written for a listing
  where the title sits directly above it.
- **The seed files and the database must agree.** Both were written, because `resources/content/pages/*.json`
  is the source of truth for a fresh install and the database is what serves. Applied through
  `PageContentStore::saveDetails()`, which merges the `seo` key and leaves the section tree alone — not
  through `ContentSeeder`, which is `updateOrCreate` over whole pages and would overwrite an editor's work.
### Getting metadata onto a site that already has content

`php artisan seo:apply` writes the titles and descriptions from `resources/content/pages/*.json` onto
pages that already exist, reporting unless given `--force`. It exists because the obvious way is
destructive: those files are the source of truth for a *fresh* install, and `db:seed` runs
`updateOrCreate` across the **whole page** — sections included — so on a live site it would replace
every page with the repository's version and silently undo months of editing.

So the command writes **two fields and nothing else**, through `PageContentStore::saveDetails()`, which
merges. A seed file that does not mention a sharing image is not an instruction to remove one — an image
and a canonical are per-page choices an editor made in the builder, and `ApplySeoMetadataTest` asserts
they survive. A page in the repository the site has never had is reported and stepped over rather than
created; creating one is `pages:scaffold`'s job.

The practical consequence is worth stating plainly, because it is the thing that looks like a failed
deploy: **releasing this changes nothing a reader sees.** The release step has no `db:seed`, correctly, so
the live titles and descriptions stay as they were until somebody runs `seo:apply --force`.
### The head, and what is deliberately not in it

Added because the data was already there and the tag was not: `og:site_name` and `og:locale` (`en_AU` —
Facebook assumes American otherwise), `og:image:alt` from the media row, `article:published_time` and
`article:modified_time` on articles, and **a `robots` tag on every page** rather than only on a hidden
one, because an indexable page still has a preference worth stating: `max-image-preview:large` is what
earns a full-width thumbnail in mobile results instead of a postage stamp.

That last one broke something invisible, which is the part worth remembering. Both public controllers
asked `isset($head['robots'])` to mean "is this page hidden from search", which was true only while a
robots tag existed for no other reason. Every page sends one now, so that reading would have silently
stopped **every page emitting any structured data at all** — a change no existing test would have
noticed. `Seo::isHidden()` is the question actually being asked, in one place.

Left out on purpose, all of it cargo cult for this site: `twitter:site` and `twitter:creator` (there is no
X account, and X falls back to the Open Graph tags anyway), `theme-color`, `rel=prev/next` (Google dropped
it in 2019 and there are no paginated addresses), `speakable` (news publishers only), a standalone
`WebPage` node, and font preconnect — DM Sans is bundled, so preconnecting to Google Fonts on a public
page would make it slower.

**`ProfessionalService`, not `LocalBusiness`.** Both are narrower than `Organization` and both take an
address, but `LocalBusiness` claims a place a customer can walk into, and an 1800 number with a serviced
office on level 14 is not that. `areaServed: Australia` says the true thing instead. The organisation node
carries an `@id`, and an article's `publisher` points at it rather than restating the name — two nodes
describing one business are two businesses as far as a search engine is concerned. The email is read out of
the footer's own contact column, so it cannot disagree with what a reader sees. **The ABN is deliberately
absent**: the one in the footer is a placeholder, and an identifier invented for a search engine is worse
than none.

**No `aggregateRating`, and there is a test whose whole job is to keep it that way.** The `testimonials`
table has a `rating` column, so this is the obvious place to add stars — and it is a trap twice over:
Google does not show review rich results sourced from an organisation's own first-party testimonials, and
marking up your own quote slider is the pattern that earns a manual action. The absence was already
correct; now the next person to have the idea finds out from a red test instead of from Search Console.
### Unfinished content, and four checks that were not worth making

`PublishedContentTest` fails when a published page carries text a reader would see as unfinished —
"TO BE CONFIRMED", "[X business days]", "PLACEHOLDER" and the rest. It exists because three pages already
do: `privacy-policy`, `terms-and-conditions` and `complaints`, the last of which says **in its own words**
that its timeframes are placeholders and must not be published, and is published. Nothing in the
application had an opinion: a placeholder validates, saves, publishes and is served exactly like a finished
sentence.

It **pins the exact set** rather than failing or skipping. A permanently red suite teaches people to ignore
it, and a skip would break this file's own rule that a standing skip is a standing question — so a new
placeholder anywhere fails it, and *finishing* one of the three fails it too, with the list to shorten,
which is the most useful moment to be asked. Still outstanding, and not inventable here: the ABN, the
complaint response timeframe, who handles complaints, and an effective date.

One trap: it scans the stored tree **keys included, and ignoring case**, so a block whose data key is
called `placeholder` lists every page it sits on as unfinished. The symptom is a finished page appearing
in that list with no bracketed text anywhere on it. Name the key something else.

Four things an audit flagged and the code did not need, recorded so nobody pays to find out twice:

- **`width`/`height` on every image.** The wrappers already carry `aspect-ratio` in `app.css` —
  `.hero-visual`, `.why-visual`, `.family-visual`, `.team-member__photo`, `.article-card__image`,
  `.article__hero` — so the space is reserved before the image arrives. The two rules without a ratio,
  `.block-image img` and `.text-image__media img`, belong to blocks no **indexed** page uses. The one
  page known to use an image block is `home-preview` — imported rather than seeded, and noindex — so a
  layout shift there costs no ranking. The finding came from reading the markup and not the stylesheet. Revisit both this and the
  next point if that page's design is ever promoted to the real home page.
- **An eager-loading escape hatch for `ImageBlock`.** Same reason: it would let a page opt out of lazy
  loading for its largest image, and the only page where that image is above the fold is not indexed.
- **A single-`<h1>` guard** — this one *was* worth making, once the home page had two full-bleed heroes and
  two h1s. `ownerOfTheH1` walks the whole tree in reading order and nominates the first hero or the first
  block with a heading; both hero components read `useHeadingLevel()` and render `h2` unless nominated, so
  their CSS is keyed on `.hero-full__title` and `.headline` rather than the tag. The builder canvas has to
  nominate the same way — `Builder.jsx` passes `headingLevel` through `BlockRenderer` — or every hero in
  the canvas turns into an h2 the moment the components start reading a context nobody provides.
- **Editorial internal links.** Real finding: `/how-it-works`, `/why-agent-finder`, `/faqs` and `/contact`
  have no internal links in their body at all, so nothing but the header and footer passes any authority to
  them. It is not fixable as metadata, and it is somebody's decision rather than a defect: a Rich text
  block can carry a link now, so an internal link is an editor's job in the builder rather than a code
  change — and nobody has written one yet.
### The SEO screen

`/cms/seo` is two tabs over one ability, `seo.manage` — super **and** client administrator, because a
client admin already writes every one of these fields in the page builder, so gathering them onto one
screen widens nobody's reach.

**Overview** is a row per publicly addressable URL — pages, articles, and trashed articles too, since
an address a search engine still holds is exactly what somebody comes here to explain. **A deleted row
is reported and never editable**: it has no edit link, its address is plain text rather than a button,
and the server refuses the patch anyway (`findOrFail` excludes trashed). All three, because two of them
were not enough — the row was clickable, the editor opened, and its save answered 404 while the panel
sat there looking busy. Restoring is the Deleted content screen's job, behind a different ability. What it reports
is what a crawler *receives*, not what the column holds: every row goes through `Seo::head()`, the same
function `app.blade.php` prints from. That works only because `head()` never reads the request — the
callers pass the URL — so the report hands it each row's **public** address. Get that wrong and every
row claims the admin screen is its canonical, which is the kind of report somebody acts on before
noticing. `descriptionInherited` is called out separately from "has a description": twelve addresses
sharing one site default is a finding, not a pass.

**Defaults** is the title pattern, default description and default sharing image — which used to be a
tab on `/cms/settings` and **moved rather than being copied**. Settings is `settings.manage`, so
leaving them there kept them from the person most likely to want them, and dragging Settings' gate down
would have handed out the GA4 ids and the legal wording with it.

That move gave the `site` settings row **two writers**, which this file used to describe as the thing
that must never happen. It is safe now for one reason: both go through `Site::merge()`, so a save says
which top-level keys it changes instead of asserting the whole row. `/cms/settings` replaced it
wholesale before, and a save from the SEO screen — which has no analytics ids to send — would have
cleared them, failing silently until a monthly report came back empty. `SeoEditingTest` pins both
directions.

Two fields are editable from a row, description and hide-from-search, through `PATCH /cms/seo/{kind}/{id}`
with `sometimes` on both — so a toggle patches one field alone, the rule the testimonials screen
already pays for. **The canonical and the search title are deliberately not offered here**: a canonical
typed into a list row is an address de-indexed by a fat finger, and it stays in the builder's SEO panel
where there is room to explain it. `SeoFieldRules` holds the limits for all four requests that write
these values, because a description that saves from the builder and is refused here reads as one of the
two screens being broken.

Two traps in its own table markup. `--seo` is the grid modifier and **the head row wears it too**, so
`.cms-table__row--seo` first() resolves to the header — which fails as "the row does not contain that
text" and reads as a broken save; a data row is the one that also has `.cms-table__row`. And the screen
carries **two segmented strips** — the Overview/Defaults tabs and the filter row — plus a sidebar with
its own "Pages" link, so every locator has to name the strip it means or Playwright reports a
strict-mode violation rather than clicking the wrong thing.

Two smaller things worth knowing. A page row's link is built from **`cms_id`, not `id`** — the same trap
the search palette pays for, since `CmsPageController::edit` resolves through `findByCmsId` — and
`SeoReportTest` follows the link rather than matching its shape, which is the only reason that is
caught. And filtering and search run **in PHP, not SQL**: the title after the site format, an inherited
description and sitemap membership are not columns, so `Like` cannot see them and a search pushed down
to the database would find fewer rows than the eye can see on screen. The row set is capped at
`SeoReport::CEILING`, with a `truncated` prop so the screen says so rather than quietly slowing down
every month.

There is **no CSV export**. One was built and removed: Google reads the XML, and a spreadsheet was a
workflow nobody had asked for, carrying formula-injection escaping and an export-versus-screen filter
mismatch to keep in step for it.

## Navigation

**The footer takes as many columns as the editor keeps, up to four.** `SaveNavigationRequest` always
allowed zero to four, but the screen had no way to add or remove one and `.foot-grid` was fixed at four
tracks, so the footer read as immovable. `SiteFooter` now sets `--foot-cols` from the stored count and
the grid is `1.4fr repeat(var(--foot-cols), 1fr)`; the tablet and phone rules keep their own two and
one columns. Removing a column removes its links with it, and the screen says so before the button.

## Site settings and global content

Two `settings` rows, and the split is a permissions boundary rather than a filing choice. `globals`
is wording a **client administrator** edits at `/cms/global-content` — footer blurb, announcement
bar, phone. `app/Content/Site.php` is the row behind `/cms/settings`, **super administrator only**
(`settings.manage`) — the GA4/GTM ids, the legal wording, the switches set once. Those ids are
**identifiers only**: `app.blade.php` prints Google's head snippets from them on public routes, and
GTM's noscript iframe just before `</body>`, never on `/cms/*` or login. `Site::tracking()` re-checks
the format on the way out; `SecurityHeaders` widens `frame-src` to Tag Manager only when a GTM id is
saved, because the noscript fallback loads an iframe there — GA4 alone does not need it.
Any saved tracking id also permits Google Ads by name — `ADS_HOSTS`, `ADS_SCRIPTS` and `ADS_FRAMES`
in the same file, the hosts Google's own CSP guide lists for conversions and remarketing. Tied to any
id rather than to GTM alone, because a GA4 tag that Google links to an Ads account starts sending ads
traffic with no change to the site. The symptom without them is GA4 reporting perfectly while
conversions read zero, and `Refused to connect … google.com/ccm/collect` in the console. CSP cannot
wildcard a top-level domain, and Ads pings the **visitor's** regional Google domain, so each one is
named on its own: `www.google.com.au` is the audience, and `www.google.com.ph` is there because the
marketing agency tests from the Philippines and its visits were refused. Nothing wider — no `https:`,
no `*.google.com` — is the way to fix the next blocked Google host.

A **GTM id** additionally permits the Meta Pixel (`META_SCRIPTS`, `META_HOSTS`, `META_IMAGES`) and
Google Fonts (`fonts.googleapis.com` in `style-src`, `fonts.gstatic.com` in `font-src`) — tied to Tag
Manager rather than to any id, because only a tag it injects asks for either; the site's own pages
still bundle DM Sans. The symptom without them is `Refused to load the script
'https://connect.facebook.net/…/fbevents.js'`. The pixel's two **inline** bootstrap scripts, which
the container's Custom HTML tags inject, carry no nonce, so they are allowed by hash (`META_INLINE`,
values supplied by the marketing agency). A hash is of the exact script text, so **editing that tag in
GTM — a new pixel id, even changed whitespace — breaks it again with no deploy on this side**; the
symptom is `Executing inline script violates … script-src` returning in the console, naming a new
hash, which replaces the old one rather than joining it. **The policy is this application's, not the web
server's**: a request to "update the CSP in nginx" means editing `SecurityHeaders`. Should nginx ever
add a `Content-Security-Policy` of its own, the browser enforces both, and a host must be allowed in
each — the symptom being a source plainly present in this policy and still refused.

**Microsoft Clarity** rides on the same GTM id, for the same reason: the container injects it. Its
inline bootstrap is allowed by hash (`CLARITY_INLINE`, supplied by the marketing agency, with the same
edit-the-tag-and-it-breaks trap as the pixel's), and `CLARITY_HOSTS` — `https://*.clarity.ms` and
`https://c.bing.com` — are added to `script-src`, `connect-src` and `img-src`. **The hash alone does
nothing useful**: it lets the bootstrap run, and the bootstrap's first act is loading
`www.clarity.ms/tag/…`, so the console error just moves to `Refused to load the script
'https://www.clarity.ms/…'` and the dashboard stays empty. The subdomain wildcard is the one
deliberate exception to "nothing wider": Clarity balances its collection across `a.clarity.ms` to
`z.clarity.ms`, and Microsoft's own CSP guidance names `*.clarity.ms` for that reason. It is a
wildcard over one vendor's domain, not over Google's or a whole scheme.

The SEO defaults are the exception and they live on `/cms/seo` under `seo.manage`, so this row has two
writers. That is only safe because both go through `Site::merge()`; see "The SEO screen" above for
what the wholesale write it replaced would have erased.

Nothing is stored in both. The phone number, address and copyright line live in `globals` and stay
there; a value stored twice is a value that disagrees with itself.

**Who is emailed about an enquiry is a setting, not configuration** — the Notifications tab, stored as
`notifications.enquiryRecipients` on the `site` row, typed one address per line and capped at five.
Not `.env`, because changing who hears about a new enquiry is the client's decision and should not
need a deploy. `Site::enquiryRecipients()` re-checks every address on the way out, the same second
guard `tracking()` gives the analytics ids, so a row edited by hand cannot hand the mailer garbage.
The mail server itself stays in `.env` (`MAIL_*`); an empty list means nothing is sent.

**The site has its own favicon, and Settings can replace it.** `public/favicon.svg` is the brand
pentagon, copied from `BrandMark.jsx`'s glyph (its two coloured layers only). `favicon.ico` (16, 32 and
48px) and `apple-touch-icon.png` (180px, on white, because iOS fills transparency with black) are
rendered from it in Chromium — GD cannot draw SVG — so change the SVG and re-render both, never edit the
PNGs. `app.blade.php` links the three by default, and a favicon chosen in `/cms/settings` takes the
`rel="icon"` place instead. For a long time there was no favicon at all, and it went unnoticed because
nothing failed: `favicon.ico` was a **0-byte file**, and `SettingsTest` pinned "no icon link until one
is chosen". The symptom was only the browser's blank-page icon in every tab. `SettingsTest` now checks
the files are real images.

`security:check [--production]` is the deployment list — the session cookie, debug mode, the proxy in
front, where media is really stored, and whether anything from a developer's machine came along — as a
command rather than a paragraph, because nothing reads a security review
at deploy time. It **reports and never enforces**: refusing to boot on a misconfiguration turns a
warning into an outage, and not every environment that runs it is production.

## The public site

`/` is the `AgentFinder` Inertia page; every other address falls through `/{path}` to
`PageController`, and `/blog/{article}` is the one other named content route.

The enquiry form posts to `/enquiries` and is CSRF-protected — which is why e2e fixtures are made in
`global-setup.mjs` instead of through it.

`/api/suburbs` proxies Google Places (New) so **the API key never reaches the browser**. Two modes:
`?q=` for predictions, `?place_id=` for the picked address. A Google failure degrades to an
empty-but-successful payload, never an error — the field falls back to free text, so an outage
upstream can slow the form down but can never block it.

**It looks up street addresses, not suburbs**, despite the address it answers on. Agent Finder's first
question was a suburb until the client asked for the property's own address; the route and controller
kept their names because renaming a public endpoint buys a reader nothing. The details call builds a
`street` line from the unit, number and road, and still returns the suburb, so a picked address fills
the `suburb` column the inbox list and search read. The required answer is therefore
`details.location.street`, **not** `suburb`: a typed address with no pick has no suburb to give, and
requiring one would turn a Google outage back into a closed form. Enquiries from before the change
have a suburb and no street, and `FindMyAgentOptions::place()` shows them as they were. The cache keys
were renamed with it — cached suburb results carry no street and would have been served as addresses.

**The `finder-start` block is a Start Here button and an optional note**, opening Agent Finder
through the ordinary `open-finder` action. The button is drawn the way the header draws Find My
Agent — the large primary button with the arrow chip — so the hero's call to action and the header's
read as one thing. It carried a "suburb or postcode" box once, framed with the button in a bordered
panel and handed to the form as a fallback locality; the box was removed — Step 1 asks for the
address anyway, so the form lost nothing — and the panel went with it, because with only a button
inside it framed nothing and read as a box around a box. Two remnants are deliberate: enquiries sent
while it existed carry `details.location.area`, which `StoreEnquiryRequest` still accepts and the inbox
still shows when nothing better exists, and `/api/suburbs` still answers `kind=suburb` (localities and
postcodes, cached apart from addresses), though nothing on the site asks for it now.

Locally, **every Places lookup fails with `cURL error 60`** when XAMPP's PHP has no CA bundle configured
(`curl.cainfo` in `php.ini`). The symptom is both boxes saying there is no match for anything, which reads
like a broken lookup and is really the fallback working. `storage/logs/laravel.log` names the cause.

**Every Website section, row and column can carry the same backdrop** — the six brand swatches, a
background image, its position, the overlay and the text theme — through `resources/js/sections/Backdrop.jsx`,
one module so the nine positions and eight overlays keep their single definition in `SectionContainer`'s
classes. Nothing chosen means nothing rendered: a page saved before this looks exactly as it did, and the
first swatch, **As designed**, is how an editor gets back there. Website sections are **wrapped** in a
`div.backdrop` by `SectionResolver` and `BlockRenderer`, and the CSS makes their own root transparent and
lifts it above the layers, because each section's `<section>` sets its own background and touching
sixteen components would have been sixteen chances to differ. Rows and columns are **not** wrapped: the
column is the row's grid item and carries the width and order classes, so a wrapper would break the grid
— they draw the layers inside themselves and take the classes on their own root, with padding and the
brand radius when a backdrop is set. The text theme recolours through `:is()` selectors at a specificity
that beats a section's own colour rules, which is what keeps a navy why-list legible on a pale wash — and
**excludes the interiors of white cards** (`.testimonial`, `.faq`, `.article-card`, `.card` and the rest),
because the same specificity had turned quotes, answers and card titles white on their white cards. An
image chosen with no swatch implies the theme from its overlay (navy tints → light text), or dark-text
sections sat transparent over a navy tint. Custom CSS is scoped to the block's own root **or**, when a
backdrop wrapper is present, to the root inside it, and the `<style>` sits *before* the wrapper so a
`display:` rule cannot make the stylesheet itself visible.
Excluded on purpose: **Section** (already had it), **Hero, full bleed** and **Banner** (photo-behind-copy
with their own controls), **CTA** (its own background field and photograph), and plain blocks.

**A section can carry a background image and an overlay, and a column an entrance animation**, all from the Style
accordion and all gated on `type === 'section'` rather than `has()` — the `cta` block also has a
`background` key, and a section saved before these keys existed would otherwise show no control.
The picture is drawn by `SectionContainer` the way `CtaSection` draws its photograph: an absolutely
positioned `.section-block__bg` under a `.section-block__overlay`, with the swatch colour left as the
fallback that shows until the image loads. Choosing a navy overlay flips the text theme to light and a
white one to dark, under one undo tag, the way the swatches do; choosing the image alone flips nothing.
The navy-labelled scrims match **[aspropertyadvisors.com.au](https://www.aspropertyadvisors.com.au/)** — black
under the photograph and a **flat** neutral overlay (`0.45` on "Navy", `0.58` on "Navy, strong"), not a
blue wash or a left-to-right fade. The CMS name marks light text; "Navy, fading from the left" keeps a
gradient for editors who want copy dark on one side only.
Two of the overlays are **gradients** — "fading from the left" and "fading from the bottom" — and they
exist because the first real use was a hero over a crowded photograph with the overlay set to None: a
flat tint strong enough to carry a paragraph buries the picture, and a fade puts the text on the dark
side and leaves the photo clear on the other. Light text on an image section also carries a text
shadow and pure white paragraphs, and its primary button takes the gradient background's `#3570B5`
rather than navy, which on a navy overlay was a button you could not see.
**Overlay strength** (`overlayOpacity`, 0–100) scales whichever preset is chosen by setting `opacity` on
the overlay layer, on sections and banners alike, so one number works for flat tints and gradients
without restating the gradient stops. **Absent means 100**, and 100 emits no style at all — every page
saved before the slider existed renders exactly as it did. Normalising a missing value to `0` would
strip the overlay off every such page and leave white text on a bare photograph.
`sections/overlayOpacity.js` is the one reading of the field; the builder's slider and both renderers
go through it.
**Image position** picks which part of the picture survives the crop — nine positions, mapped to
`section-block__bg--pos-*` / `banner__bg--pos-*` classes rather than an inline style, so an unknown
value falls back to centre instead of reaching the stylesheet. A background image cannot lazy-load, and that is accepted. The media library needs no change to know
about it: `mediaKeysIn()` and `MediaController::usage()` find `/media/…` by regex over the whole tree,
and `MediaTest` pins that a section background counts as in use.

`home-preview` is where that block is first used — the client's redesigned hero, built entirely out of
section, row, column and blocks. It is **data, not code**: there is no seed file for it, and each site
gets it by importing `tests/fixtures/pages/home-preview.page.json` (or a fresh download) — see "Moving a
page between sites". `HomePreviewPageTest` imports that fixture the same way and pins that it is
**noindex, out of the sitemap, and in neither menu nor footer**, and that no seed file has crept back;
`e2e/global-setup.mjs` imports and publishes it for the browser suite. `hero-preview` is the precedent
for an unlinked review page. The headline needed one thing the heading block lacked, a highlight in mid-sentence, so
headings carry an optional `headingAfter`, rendered after the highlighted words. It is a multi-line box
because headings are `white-space: pre-line`, so a line break typed inside the text is kept. One typed at
either **end** of a box is not: Laravel's `TrimStrings` middleware strips it before the save, and the
symptom is a heading that breaks in the canvas and runs together after a reload. That is what the
heading block's two switches are for — `emOnNewLine` and `afterOnNewLine` render a `<br>` before the
highlight and before the text after it, which no trim can touch. Headings also carry a `size` (standard or large). **Large borrows the
site's existing scale rather than inventing one**: an h1 takes the hero headline's 38–52px and an h2 the
website section titles' 32–48px (`h2`, `.section-head__title`). The mockup was drawn at 56px and 46px;
matching it exactly would have made this the one page on the site with its own type sizes. The rule under
the hero is a `divider` block — a thin line at the section's content width, which a section's own
background could not draw.

**A block's own `margin: 0` must come before the `.u-space-*` rules in `app.css`, never after.** Same
specificity, so whichever is later wins, and the Checklist, Benefits list and Steps strip all had their
reset below the utilities — their Space above and Space below settings had never done anything on any
page. The symptom is a spacing control that saves, reloads and changes nothing. Found by measuring this
page against its mockup; the resets now sit together, directly above the utilities.

One trap from the same page: **two navy sections stacked show a hairline seam** between them, a sliver
of the light page background, whenever the first ends on a fractional pixel — and a section's height is
set by its content, so that is most of the time. It looks exactly like a deliberate full-width rule, which
is how it was first mistaken for one. `.section-block--text-light + .section-block--text-light` overlaps
any two dark sections by a pixel, whichever dark backgrounds they are.

Sections have two backgrounds beyond flat navy, both measured off the client's mockup rather than chosen:
**Navy gradient** (135°, `#1A2846` to `#2D4A7D`) and **Deep navy** (`#0F1A30`). The mockup's networks
**Banner is the full-bleed hero with every proportion a control.** `Hero, full bleed` is the page opener:
one viewport, a 60px title, a fixed gradient, and it stays that way because the home page depends on it.
The second time that shape was wanted — a mid-page band on the same page — none of those proportions fit,
so `banner` carries the same photo-behind-copy layout with Section height, Title size (the three scales the
site already has), Text size, Overlay, Text alignment and Copy width as fields. Its overlay reuses the
section's `.section-block__overlay--*` classes so the eight tints have one definition; its text theme is
derived from the overlay (white tints give dark text) rather than stored; its title joins `HEROES` in
`headingLevel.js` and the PHP mirror in `SeededPagesTest`, so a banner at the top of a page owns the H1
and a second one renders `h2`; and `.banner--full` takes the same canvas pin as `.hero-full`.

**The Layout accordion edits one screen at a time.** Every Layout value used to be one scalar in
`data`, so a change made while looking at the Mobile canvas changed desktop too — the complaint was
"I edit mobile and tablet moves". Desktop still writes the top-level keys; Tablet and Mobile write
`data.responsive.{tablet|mobile}.{key}`, and the cascade is Desktop → Tablet → Mobile, resolved by
`resources/js/sections/responsive.js` for the panel and rendered as suffixed classes
(`section-block--compact--tablet`, `u-space-above-large--mobile`) that `app.css` scopes to
`max-width: 1080px` and `640px` — the `u-hide-*` boundaries, which the canvas widths of 820 and 420
fall inside, so the canvas needs no editing-mode logic and SSR sends the same classes. Two things
keep it honest. **The override maps name the default value** (`section-block--comfortable--mobile`,
`u-space-above-none--tablet`), because a phone set back to the default has to beat a desktop
choice, and the desktop default has no class to beat; the desktop maps keep `''` so nothing already
saved changes. And **the override rules sit after the existing `@media (max-width: 640px)` section
fallbacks**, not beside the utilities — same specificity, so a base `.section-block--compact` at
48px written later would have beaten a tablet override to Tall. Content and Style are deliberately
one value for every screen; only the `hidden` map and row `stack` were per-device before this.

**A row is a 12-track grid with the ordinary grid `gap`, and a column's width is a span of it.** Rows used
to be `grid-auto-columns: 1fr`, which could only make equal columns. Twelve divides by one, two, three, four
and six columns and by every fraction offered (quarter 3, third 4, half 6, two-thirds 8, three-quarters 9,
full 12), so a column's `data.width` becomes a `col-w-*` class and the columns left on "Equal share" split
what remains through `--auto-span`, which `RowContainer` computes from a `childBlocks` prop every Section
receives and only rows read (`autoColumnSpan`, over the **active** children only, or a switched-off column
left a hole). Five equal columns are the one shape twelve cannot make, so a row of five unsized columns gets
`row-container--five` and its own five tracks; five columns with a fraction among them fall back to twelve
and come out uneven, accepted. **Why twelve and not more:** grid gap sits between every *track*, so the
track count bounds the gutter — a 60-track version of this put 59 gaps of 32px into a 1176px row and a
single column came out 1888px wide, then a "fix" with negative margins overhung the section by 4px on
every Extra-large-gap row and by the whole gutter in a Full-width section. With twelve tracks a fraction is
`k` tracks plus `k-1` gaps, which is exactly what two halves plus one gap add up to, so edges meet the
section's content edges by construction and no margin trickery is needed. The classes are `col-w-*` rather
than `column-container--*` because the grid item differs: on the site it is the column, in the canvas it is
`.cms-col-cell`, and both carry the same names. **A row or column carries its own `u-hide-*` classes**
rather than being wrapped in the `display: contents` hide wrapper the other blocks get: every row rule is a
child selector, and with a wrapper in between a column hidden on one screen collapsed to a single track on
the others — invisible in the canvas, which styles the cell directly.
Per-screen widths ride the `responsive` map like the other Layout keys, and **a set width beats
stacking**: the stacking rule is `.row-container:not(--no-stack) > *{ grid-column: 1 / -1 }` and the
`.row-container > .col-w-X--tablet` rules sit after it at equal specificity, which is what lets a tablet
keep 2 + 1 while a phone stacks. A nested row's stacking rule has one more class and wins; per-screen
widths inside a nested row are therefore not honoured, deliberately, until somebody needs them. Text
alignment on the seven aligned blocks goes through `alignClasses()` and the same map, so a heading can be
centred on a phone only.

**Column order is per screen too, and it is CSS `order`, not a second tree.** The report that followed the
Layout work was "I moved the image column first on Tablet and Desktop moved too" — a column's position
*is* the tree, and the tree is one thing for every screen. So a column carries
`responsive.{bp}.order` (a 1-based position, `column-container--order-N--tablet`), and the row being a
grid means `order` holds both side by side and once the columns stack. Desktop order is never stored: on
Desktop, Position in row, a drag within the row and the Layers arrows all edit the tree as before; on
Tablet or Mobile the same three actions write `order` on every column of the row and leave the tree
alone (`placeColumn` in `Builder.jsx`). A drop into a *different* row is a tree move on every device —
that is structure, not layout, and cannot be per screen. Layers keeps showing tree order, with its arrows
enabled by the on-screen position; the canvas on the chosen device shows the real one.

Three rules keep that honest. **A drop target is the block the pointer is over plus a side**, not a tree
index: `dropAt` carries `anchorId` and `side`, because on Tablet the columns are displayed in override
order and stacked, so a tree index pointed at the wrong cell and the left/right half of a stacked column
decided before/after while the editor moved up and down. **Hovering somewhere the dragged thing is not
allowed clears the target** rather than leaving the last valid one live — `preventDefault()` only when
allowed, and `performDrop` refuses with no target — or the drop landed wherever the marker had last been,
possibly off screen. The page-level zones (the canvas surround, the empty-page zone and the drop-end
strip) check `canContain(null, 0, dragType)` the same way: they used to set an "end of page" target for
anything at all, so a row dragged anywhere lit the bottom marker and then refused on drop. A browser test
dragging a row over a top-level block is what caught it. And **any change to a row's column list renumbers its orders** (`renumberColumnOrders`
on add, remove, duplicate and a cross-row move): a column with no order is `order: 0` in CSS and first on
the live site while the panel calls it last.

Two more that cost a session each. **The canvas iframe has its own keyboard**: Ctrl+Z, Ctrl+Y and Escape
are listened for on the parent `window`, and a click on a block focuses the frame's document, so
`CanvasFrame` forwards those keys as a fresh event on the parent. And **clicking a Row or Column in the
Components panel wraps it** in a section (`addFromLibrary`), because the click path never checked
`canContain` and a bare row at page level saved as a validation error the editor could not see the cause
of. Restoring a version goes through the history hook's `reset`, not `commit`, or Undo brings back the
unsaved tree the restore replaced.

**Block ids must be unique across the whole page, and for a long time nothing made them so.** The
builder minted `type-N` from a counter that started at zero on every load, so a block added today took
the id of a block saved yesterday, and `patchSelected` — which finds a block by id — edited both. The
symptom is the one an editor reports: "I change one heading and another one changes too", or a row
gaining an element it was never given. Three things hold it now: `nextId()` includes a timestamp and a
random suffix so it cannot collide; `hydrate()` re-ids a duplicate as a page loads, so a page saved
with them heals on its next save; and `ValidatesSectionTree::checkIdsAreUnique()` refuses the tree by
every door, with `CmsBuilderTest::test_two_blocks_may_not_share_an_id` pinning it. The home page had
six such collisions and was repaired in place; nothing else had any.

A row's **Gap between columns** sets `--row-gap`, which is one variable doing two jobs: the space
between columns side by side and the space between them once they stack. Large and Extra large fall back
to 32px at the stacking breakpoint for that reason, and a row nested in a column keeps its tighter 16px
default unless a gap is chosen — the modifier is written `.row-container.row-container--gap-*` so it
outranks the nested-row rule. Rows also take **Space above** and **Space below** through the same
`spacingClasses()` every block uses, because two rows in one section sat 16px apart with nothing to
change it; the controls are gated on `type === 'row'` as well as the key, since rows saved before the
keys existed have none. The scale gained an **Extra large** step (80px) for the same reason — 48px is
plenty between paragraphs and not between two rows of cards.

**Full screen** is the other end of the height scale: a section fills the first viewport with the
hero-full rule (`calc(100svh - 126px)`) and centres its content, so a home hero can be built from a section
rather than the fixed hero block; on a phone it falls back to Tall's padding. The canvas pins it to 640px
beside `.hero-full`, and `CmsBuilderTest` guards both pins — the canvas measures its own height from its
content, so a viewport-height section otherwise grows without end. **That measurement is the bottom edge
of the body's children, never the body or the document's scroll height.** The frame is `about:blank`,
which is a quirks-mode document, and in quirks mode the body fills the viewport — which is the frame
itself — so those two only ever read the frame's own height back: it could grow but never shrink. The
symptom was a page-length blank below the footer after switching from Mobile back to Desktop, since
the phone layout is taller. The mockup's networks
band is also why there is a **Slim** section height (32px, 24px on a phone): Compact's 72px was the
smallest before, twice what the band carries. The mockup's finer
details — the `#79B3F2` accent, pale-blue tick circles, the framed and shadowed photo — are scoped to the
gradient background, not to dark sections generally, so choosing it brings the look and no existing navy
section changes. **The Start Here button is not the mockup's `#3D7FD6`**: white on that blue is 4.0:1,
which passes only as large text, and the button is the home hero's large one — 17px semibold, still
short of large text. `#3570B5` (5.1:1) is the nearest blue that passes at that size.

## Custom CSS and heading looks

**Custom CSS is a super administrator's ability (`styles.custom`), and the server compares rather than
trusts.** A client administrator never sees the box; if they save a page whose block already carries CSS
the value passes **only if it is byte for byte what is stored** for that block id (draft and published
both count), and any addition or change is refused with a message. Stripping it silently was considered
and rejected: an editor's save would quietly delete a super administrator's work. A reusable section
has no stored tree to compare against, so a non-privileged user is refused when the subtree carries any.
`app/Content/Css.php` names what is refused — `<` (so the tag can never be closed), `@import`,
`expression(`, `javascript:`, `behavior:`, `-moz-binding`, and a length ceiling. `url()` is not on the
list: the content policy already confines what a stylesheet may fetch. `sanitiseBlock()` captures
`data.customCss` before `strip_tags` and restores it through `Css::safe()`, the capture/restore pattern
the rich-text body uses.

**Rendering is one `<style>` per block, scoped by block id, and the scoping is done by a small splitter,
not by CSS nesting.** `splitCss()` in `customCss.jsx` separates top-level declarations from top-level
rules by brace depth. Declarations become `ROOT { … }`; each rule `sel { … }` becomes
`ROOT:is(sel), ROOT :is(sel) { … }`, so it matches the block's **own** element as well as anything inside
it. Nesting alone was tried first and `h2 { color: orange }` on a Heading block did nothing — the block's
root *is* the h2, and a nested selector only ever reaches descendants. A selector carrying a pseudo-element
cannot go inside `:is()`, so it is emitted as a plain descendant (and appended to the root when it starts
with a colon); `&` still means the root. Website sections and blocks
are wrapped in `div.cms-custom[data-cms-block]` (`display: contents`, so no box) and the rule is
`[data-cms-block="id"] > * { … }`; rows and columns are grid items that cannot be wrapped, so they take a
`blockId` prop and set the attribute on their own root, with the rule `[data-cms-block="id"] { … }`. Every
Section receives `blockId`; only those two read it. `</` is escaped to `<\/` on the way out as a second
line of defence. The site-wide stylesheet lives on `/cms/settings` under `Site.customCss`, is judged again
by `Site::customCss()` on the way out, and is printed **raw** with `{!! !!}` on public pages and the
preview only — entities are not decoded inside `<style>`, so an escaped `>` would break a selector, which
is exactly why `<` is refused at the save instead.

**"Look like" changes a heading's size, never its tag.** `data.look` on the Heading block and
`data.titleLook` on a Website section's title add `look-h1|h2|h3`. The rules are written with the tag in
the selector (`h2.look-h1`) so they tie with `h2.block-heading` on specificity and win by coming later,
and beat the `h2, .section-head__title` global outright. `ownerOfTheH1` still decides the real h1.

## Dashboard

Everything on `/cms` is counted or read at the moment the page loads. It used to render invented
figures, which is worse than an empty dashboard because it reads as fact.

## Text, layouts and diffs

- **`app/Content/Text.php` sanitises before validation, not after.** Every write path used to
  validate and strip afterwards, so a value could pass `required` and then be emptied on the way to
  the database: `<hr>` as a testimonial name passed, sanitised to nothing, and hit a NOT NULL
  constraint as a 500. The rules have to see what will really be saved.
- **`StarterLayouts`** backs the layout choice when a page is created — blank, standard, service,
  landing, blog listing. It returns a section tree, so a starter is an ordinary draft from the moment
  it exists, with nothing to migrate if the layouts change. `pages:scaffold` creates the agreed page
  list from these, **as drafts** and only where the page does not exist, so it can be re-run against
  a site people are already editing.
- **`SectionDiff::between()`** flattens both trees to paths and compares, which is what the publish
  summary and the history drawer both read. `POST /pages/{page}/changes` is the same diff answered
  for an unsaved editor state.
- **`duplicate()` copies into a draft and nothing else.** It takes the source's draft — or its
  published tree if there is no draft — plus the SEO block, and takes **no revision history**: a copy
  has not been published, so a history saying otherwise would offer restores to versions of a
  different page.

## Accounts and permissions

`/cms/*` requires an active account. Scope §2's two roles live in one place —
`app/Auth/Permissions.php` — as an ability map and a module map; the `permit:{ability}`
middleware, the `Gate` definitions in `AppServiceProvider`, and the sidebar's shared
`auth.modules` prop all read from it. Nothing else should hard-code a role name.

Client administrators create, edit, publish and unpublish content, and reach `/cms/seo` — its own
`seo.manage` ability, since the report and the two fields it patches are things they already write in
the builder. Super administrators additionally delete content, restore archived pages, import page
files (`pages.import`), manage accounts and reach settings.
Deleting anything is therefore a super-admin route — the scope never gives client users a
delete, only disable and archive.

`Tests\TestCase` signs in a super administrator for every test, so existing suites need no
auth setup; `PermissionsTest` and `AuthTest` sign in as somebody else, or nobody.

Accounts are made with `php artisan cms:user email --name= --role= [--password=]`, which
generates and prints a password when none is given (a supplied one is held to `PasswordPolicy`). `UserSeeder` creates local development
accounts with a shared password, and **refuses to run when `APP_ENV=production`** — it and
`SampleContentSeeder` share the `DevelopmentOnly` trait for that. Saying so in a docblock was not
enough: `UserSeeder` matches on email with `updateOrCreate`, so `db:seed --force` on a live site
would not have added a test account, it would have reset the real site administrator's password to a
well-known word and cleared `password_changed_at` on the way past. It reports and returns rather than
throwing, so a seed run stops being destructive without becoming an exception somebody forces.

Everyone changes their own password at `/cms/account`; only super administrators set anyone
else's. Both paths end sessions on other devices, via `auth.session` on the `/cms` group plus
`Auth::logoutOtherDevices()`. Two ordering traps live there, both covered by `AccountTest`:
the plaintext must be handed to `logoutOtherDevices()` **after** the save, and when the target
is the acting user the guard needs `Auth::setUser()` first — it caches its own instance and
would otherwise compare against the hash that was just replaced.

The session settings a deployment has to choose are in "Running it in production", with the rest of
what a server needs, rather than stated twice here.

### What a password has to be

`app/Auth/PasswordPolicy.php` states it once — ten characters, mixed case, a number, a symbol,
and not in the public breach corpus — and the two form requests plus `cms:user` all read it from
there. The command used to accept any `--password` unchecked, which made it the one way round
the rule. `resources/js/cms/passwordPolicy.js` mirrors the rules to draw the live checklist under
every field where a *new* password is typed; that copy is guidance, the PHP decides, and
`PasswordPolicyTest` runs the same five refusals through all three paths so they cannot part
company. Sign-in is deliberately not held to the policy — it verifies a password that already
exists, and refusing an old one there would lock people out of the screen that fixes it.

`users.password_changed_at` answers a different question: **was this password chosen, or issued?**
Only changing your own at `/cms/account` stamps it. A password set for somebody else at
`/cms/users`, by `cms:user`, or by `UserSeeder` leaves it null, and null is what raises the
warning strip on every CMS screen (`auth.mustChangePassword`, shared like `auth.can`). So the
seeded `password` account is told to replace it, on arrival, until it does. The strip is not
dismissible: the way to clear it is to change the password.

Two things that follow from it. The **factory stamps `now()`** — otherwise every feature and
browser test would carry the warning, and the assertions about screens would be asserting about
this. And a super admin who changes their *own* password at `/cms/users` is choosing, not being
issued, so that path stamps it when the target is the acting user — the same `is()` check the
session guard there already needs.

The layout strip is `.cms-impact-banner--global`, outside `.cms-page`, so a screen with its own
`.cms-impact-banner` now has two: the e2e tests for Settings and Global content scope theirs to
`.cms-page .cms-impact-banner` for that reason.

## Header search and the bell

Both were painted-on: an input that swallowed keystrokes and a notification dot wired to nothing.

`app/Cms/Search.php` answers `GET /cms/search` as JSON — Inertia would put every half-typed word in
the browser's history. Six sources, each capped at five, each result a link. Bodies are searched but
never returned, and an **enquiry's message is not searched at all**: somebody's account of their own
circumstances is not an index for a colleague to browse, so only the sender's name, email and suburb
match. Terms shorter than two characters search nothing.

Two traps live in that file. `LIKE` needs an explicit `ESCAPE` clause — SQLite has no default escape
character, so escaping `%` without declaring one leaves the wildcard live and searching for "50%"
matches every row. And a page's builder link must be built from **`cms_id`, not `id`**:
`CmsPageController::edit` resolves through `findByCmsId`, so a link of the right shape built from the
primary key 404s. `SearchTest` follows every link rather than pattern-matching the href, which is the
only reason that second one is caught — a regex on the URL passes happily while the link is broken.

`app/Cms/Notifications.php` feeds both the bell and the sidebar as one shared Inertia prop, and only
on `cms.*` routes — the public site shares that middleware and should not pay for the counts a page
view. It answers **two different questions, and they must not be merged**:

- **The bell** counts enquiries nobody has opened (`Enquiry::unread()`). Opening one clears it, so it
  can honestly reach zero.
- **The sidebar** counts work still outstanding — `Enquiry::outstanding()` and published pages holding
  a draft, the latter by the same rule `PageContentStore` uses for the "Unpublished changes" filter,
  so the sidebar and that screen cannot disagree. Nothing marks these read.

That split is the whole design. A badge you can clear by glancing at something must never be the one
reporting how much work is left, which is why reading an enquiry moves the bell and never the
sidebar — `NotificationsTest::test_reading_one_clears_the_badge_but_not_the_work` pins it. Both are
still derived: there is no notifications table, and `read_at` lives on the enquiry, so an enquiry read
by one person is read for the whole inbox. That is deliberate — it is a shared inbox, not a mailbox
each.

Sidebar counts key off `notifications.counts` by nav id. `constants.js` used to hardcode them empty
because it had no way to know a true figure; it still does not, which is why they come from the prop.

## Paging the admin lists

`app/Cms/Listing.php` is the seam: count, clamp, slice. Rows stay a **flat array** and the paging
facts ride alongside in a `pagination` prop — handing the front end a paginator object would rename
every list prop to `.data` for nothing. `perPage()` reads an **allowlist** (25/50/100), never the
number that arrived, or the size selector becomes a way to ask for the whole table. The page is
clamped to `1..lastPage`, so deleting the last row on the last page cannot strand anybody.

`resources/js/cms/components/Pagination.jsx` renders nothing while everything fits on the smallest
page, and must be a **sibling after** a list, never inside one — both list containers clip their
overflow to keep their rounded corners.

Two consequences that are easy to get wrong:

- **Search had to move to the server.** Both screens filtered the loaded array, which with paging
  searches one page and reports the rest as absent. `app/Cms/Like.php` holds the escaping, including
  the `ESCAPE` clause SQLite needs — and it is a scan, not an indexed lookup.
- **Deep links must not be resolved against the rows on screen.** `?open={id}` and `?selected={id}`
  send the whole record from the server, because the thing linked to is routinely on another page or
  outside the current filter.

Only Enquiries and Media page so far. Pages, Blog, FAQs, Testimonials and Users still load every row.

## Enquiries

`status` (`new` / `in_progress` / `dealt_with`) replaced `handled_at`, which was one boolean wearing a
timestamp — there was no way to show something had been picked up without claiming it was finished.
The old column was dropped rather than kept beside the new one: two columns that can disagree, with no
rule saying which wins, is how a screen reports one thing and a count another. `read_at` is a separate
question and deliberately not the same column, because read is not answered.

An enquiry opens in a modal deep-linked at `/cms/enquiries?open={id}`, the same pattern as the media
library's `?selected={id}`. Opening it marks it read, but **not on the GET** — `?open=` only decides what
is on screen, and the front end then posts `/cms/enquiries/{id}/read`, once, when an unread one is
actually put in front of somebody. (This section used to say the write happened in `index()`; it does not,
and `CmsEnquiryTest` asserts the GET leaves `read_at` alone.) The header's counter is a closure resolved
after the controller returns, so the badge falls in that same response, and the read POST names
`notifications` in its partial reload for the same reason.

Setting the status is still its own single-key route, not an `update()`. The reason has not changed:
the name, email and message are the sender's words, and a general endpoint here would be an
editable-enquiry endpoint by construction, whatever the request happened to carry.

### What the thing is called

**Agent Finder** is the service — a noun, and what the site, this file and the CMS call it.
**Find My Agent** is an instruction, and belongs only on a control a visitor presses.

The feature answered to four names before that was written down, and the one that mattered was in the
inbox: a tab reading "Find My Agent" beside "Contact form" put a verb where a noun belongs, when both
are answering the same question — where did this come from. One CMS line had invented a third, "the
agent-finder form".

Everything below the surface keeps the name it has: `find_my_agent` on a row, `open-finder` on a button,
the `AgentFinder` page, `FindMyAgentModal`, `/why-agent-finder`. Those are identifiers, and renaming
them costs a migration or a public address for nothing a reader would see — the whole point of storing a
key and resolving a label is that wording can move without data moving. "Wizard" survives in comments
and test names as a description of its shape, four steps held together by React state, not as its name.
The reference a sender quotes was already `AF-2026-00042`.

**The wizard has no consent checkbox.** It had one on step 2 and the client asked for it to go, so
sending *is* the consent: a note under the Submit button says so, with the privacy link, and
`payload()` sends `consent: true`. The server still refuses an enquiry without `consent`, and
`FindMyAgentEnquiryTest::test_nothing_is_stored_without_consent` still pins that — the rule moved from
a box to a sentence, not out of the request. The contact form section keeps its own checkbox and its
editable wording.

**On a phone the pop-up is a scrolling sheet, and four things keep it usable.** The report was "you
can't get to some fields and the scrolling moves the background". Step 2 is taller than a phone, and
the overlay was a fixed grid centring a box that could not scroll, so the title and Continue sat off
both edges with nothing able to reach them. **The overlay scrolls, not `.modal`**: an overflow on the
modal would clip the address suggestions. **It is flex with `margin: auto 0` on the box, never
`place-items: center`**, which clips the top of anything taller than the screen. **The page is locked
by pinning `body` (`position: fixed` at minus the scroll offset)** and the offset is restored on
close, because iOS Safari ignores `overflow: hidden` on the body. And below 640px the cards and
paired inputs stack, inputs are 16px (under that iOS zooms the page on every focus), and Back /
Continue stick to the bottom. The address suggestions sit **in the flow** at that width, because
floating over the stacked cards they covered House, and a tap on them counted as inside the field.
That made the next trap: `AddressAutocomplete` dismissed its list on `mousedown`, so the cards jumped
up between press and release and the tap landed on nothing — the symptom was a card that would not
select on the first tap. It dismisses on `click` now, after the card has had its own.
`e2e/public`'s "on a phone" tests pin the stacking, the reach, the font size and the page staying put.

### Which form it came from

Two forms write this table: the contact form section, and Agent Finder. `source` says which
— **a column, not a reading of `page_slug`**, because the slug records the address the form sat on, it
arrives from the browser, and both forms appear on `/contact`. Every row that predates the column did
come through the contact form, since nothing else could write here, so the backfill is a statement of
fact rather than a default nobody set.

**One route, one throttle.** Both post to `/enquiries` (`throttle:6,1`), and `StoreEnquiryRequest` turns
the wizard's extra rules on when the payload says so. A second endpoint would be a public write path
`OwaspTest` does not know exists — so its rate-limit test now sends the seventh request as a wizard
payload, which is the whole payoff of the decision.

**Neither public form asks for a consent checkbox.** Agent Finder dropped its tick box first; the
contact form followed — sending is the consent, with a note under the button and the privacy link
appended the same way the wizard does. The server still requires `consent` on a contact-form payload
and the form sends `consent: true`; the wizard `exclude`s it, so those rows store `consented` as
false because nobody was asked. The privacy policy link on step 2 of the wizard stays as its own line,
because the form still collects a name, a phone number and a home address.

**`details` holds what they picked; `message` stays what they wrote.** The wizard asks four questions
with fixed answers, and they live in a JSON column as **keys, never wording** — the labels are resolved
for the screen by `app/Enquiries/FindMyAgentOptions.php`, so re-labelling an answer never rewrites a row.
Composing them into `message` was rejected: the list snippet and the search palette both treat that
column as the sender's own account, and every wizard enquiry would have opened with the same boilerplate.
Discrete columns were rejected too — null for every contact-form row, and a migration per new question.

The catalogue exists twice, in PHP and in `resources/js/components/findMyAgentOptions.js`, because the
server validates it and the browser draws it. `FindMyAgentOptionsParityTest` reads the JavaScript and
holds it to the PHP; without that the server would refuse an answer the form had just offered.

**The wizard used to send the position of the chosen card.** An index makes the order of a JavaScript
array the meaning of every answer already stored — reorder the cards and history is silently rewritten,
with no test that could notice. `OptGrid` reports `o.value` now, and a test rejects an integer where a
key belongs so the old wire format cannot come back.

The reference the sender is told to quote is **derived, never stored**: `AF-{year}-{id}`. Nothing to keep
in step, and it leads straight back to a row this CMS can open.

### SyncID

Every enquiry from **either public form** — the contact form section and Agent Finder (`FindMyAgentModal`)
— is forwarded to SyncID immediately after it is saved locally. `app/Integrations/SyncId.php` POSTs to
`SYNCID_API_URL` — the SPA's `/api/website-lead` webhook, not the site root — with `X-Api-Key:
SYNCID_API_KEY` and `SYNCID_OFFICE_ID`. Blank URL means nothing is sent. The payload is shaped to what that endpoint
reads, and anything else is discarded on arrival, so a field added here that SyncID does not know is a
field nobody will see. `source` is a slug (`contact-form`, `agent-finder`), never the CMS label. A number
starting `04` or `+614` goes as `mobile`, anything else as `phone`. Agent Finder adds
`property_address` (the street line only, unit included), `property_suburb`, `property_state` and
`property_postcode`, and repeats the suburb, state and postcode in the plain fields, which SyncID routes
on — the wizard asks for one address, so it is both. Its three answers are not API fields, so they are
appended to `message` after the sender's notes as `Property type:`, `Timeline:` and `Best time to
call:` lines, labels resolved through `FindMyAgentOptions`. `SyncId::LIMITS` cuts each value to
SyncID's own length, which state, postcode and campaign can otherwise exceed.

**A 202 is never resent**, because a resend is a duplicate lead. `forward()` retries twice, only after
a network error or a 5xx, and that retry is not on the shared `request()`, so `enquiries:check-delivery
--send` still makes one attempt. Forwarding happens inside the visitor's request, so a SyncID that hangs
costs them up to three timeouts before the confirmation. A 401 is logged as the key or office id being
wrong, a 422 with the names of the fields SyncID refused.

Every path writes to `storage/logs/laravel.log` with `enquiry_id`, `external_id` and `source` so a missing
CRM row can be traced: skips log `reason` (`url_not_configured`, `office_id_not_configured`), the POST logs
`url` and `has_api_key`, acceptance logs HTTP `status`, and failures log at `error`. The visitor still
sees the confirmation — the local row is the record of truth.

Two traps from the first deploy: posting to `https://spa.syncid.com.au/` hits the login app and answers
419 CSRF, which `LOG_LEVEL=error` hides unless the failure is logged at `error`; and Bearer auth is wrong
— the webhook reads `X-Api-Key` against the office's `website_lead_api_key` attribute. The name is split
into `first_name` / `last_name`, `page_slug` becomes `campaign`, and the derived reference is
`external_id`. SyncID returns 202 and queues the lead — a worker on `leads` must be running or the
webhook accepts and nothing appears in the CRM.

### The inbox separates them with tabs, not badges

A segmented strip — All / Contact form / Agent Finder — and **no source badge on the rows**. The rule
it follows is already in `cms.css`: the status badge and the unread rule are as many markers as one row
should compete with, and on a source tab every row *is* that source, so the row has nothing left to say.

They are **links in a `role="group"`, not ARIA tabs**. Each one is a real address a colleague can be sent,
and pressing it fetches a page rather than swapping a panel beside you, which is what `role="tab"` would
promise. `aria-current` marks the active one.

Three things that follow, and each was a way to mislead somebody:

- **The counts are source-scoped.** They sit on the status filter, which sits inside the tab, so left
  whole they would say "waiting for a reply (12)" above three rows. The `counts` prop keeps its exact
  shape — a test pins that, and it is deliberately left untouched as proof nothing moved. Search is not
  applied to them: the pager already says what a search found.
- **`params()` has to carry `source`.** Anything missing from that object is dropped by the next visit,
  so leaving it out sends searching, paging, changing a status and opening a row all back to every form.
- **Both filters are allowlisted and echoed back normalised.** `?show=` had no allowlist: a mistyped
  value fell through to "everything" while the control showed nothing chosen. Harmless until a tab strip
  renders it as a row of unlit buttons, which reads as a broken screen rather than a bad address.

A wizard enquiry's answers print in the modal as an unboxed `<dl>` above the message, under "In their own
words". Unboxed on purpose — nothing on this screen may be edited, and a bordered field on a pale fill
reads as one you could type into; the e2e suite asserts **zero** inputs in that modal, answers and all.
Notes are optional there, so `snippet()` falls back to the picked answers rather than leaving a row as a
name and a time among rows that all carry a sentence.

### The inbox updates when somebody looks at it

The screens are server-rendered and there is no socket, so a tab left open keeps showing what it
fetched when it was opened. Reloading is what refreshes it, and that is the whole of the behaviour.

**Laravel Reverb used to close that gap and was removed deliberately** — the event, the private
channel, the Echo client and the Reverb and queue processes with it. It cost two long-lived processes,
a `connect-src` permission and 40KB of Pusher client, to save somebody pressing reload on a site whose
inbox measures in enquiries a week — and every one of its failure modes was silent: a socket blocked by
the policy, a subscription never authorised, a queue nobody was draining. If it comes back, the pieces
it needed are in this file's history — but the question to answer first is what a live inbox is worth
against two more things a server has to keep alive.

An enquiry is still saved in the request that brings it, so no background process can lose one. What
is queued is the email about it — see below — which is why a worker is back in `composer dev` and in
the process table under "Running it in production".

### Tag Manager is told when an enquiry is saved

Both forms push `{ event: 'enquiry_sent', form: 'contact-form' | 'agent-finder' }` onto
`window.dataLayer` from their `onSuccess`, through `components/announceEnquiry.js`. The form names are
the SyncID source slugs, so the outside world has one name for each form. `onSuccess` is the only
place that means "saved": a validation error goes to `onError`, and a 419 or 429 reaches neither.

It exists because the agency's only form trigger was an Element Visibility trigger on
`p.contact-form__sent`, which covers one form: Agent Finder, which brings in most enquiries, has a
different success step and was never tracked. That element arrives through an Inertia visit with
**no page reload**, so such a trigger also needs "Observe DOM changes" on (theirs had it), and it
breaks the day the confirmation's markup changes. A named event depends on neither.

When the agency reports "forms read zero", check the site before changing it. Their conversion tags
are Google Ads ones, which only count visitors who arrived from an ad click, so organic enquiries
never show there however correct the trigger is. The last time this was reported, every enquiry had
been saved, forwarded and emailed, and the only real gap was Agent Finder. **It carries the form's
name and nothing else.** The name, email and address belong to the
sender, and a data layer is read by every tag in the container. Listening for it is GTM's business,
with a Custom Event trigger on `enquiry_sent`. `e2e/public` asserts the event after a send and its
absence after a refusal.

### The team is emailed about every enquiry

`EnquiryController::store` saves the row, forwards it to SyncID, then calls
`NotifyEnquiryRecipients::for()`, which queues one job when Settings lists anybody and logs
`no_recipients` when it does not. The job mails `EnquiryReceived` — the same fields the inbox modal
shows, Agent Finder's answers included, a link to `/cms/enquiries?open={id}`, and **the sender as
reply-to**, so answering the email answers them. Contact form and Agent Finder both, because both
come through this one controller.

**Queued, and fail-open like SyncID.** A slow mail server must not hold up the visitor's confirmation,
and a failed send is logged at `error` and dropped — the row in the CMS is the record of truth, and
the job catches everything so a mail outage cannot retry itself into a flood. The symptom of a dead
worker is enquiries arriving in the CMS with nobody emailed, and rows piling up in `jobs`.

**`php artisan enquiries:check-delivery` is where to start when either delivery goes quiet.** Both fail
open, so the only symptom on a server is an empty CRM or inbox. It prints the configuration the running
application really has — warning when config is cached, since an edited `.env` then does nothing — and
names what is wrong: a blank or site-root SyncID URL, a missing key, no recipients, a `log` mailer, jobs
waiting with no worker. `--send` posts SyncID's own documented minimal lead (`office_id`, `first_name`,
`email`) through the same client `forward()` uses and sends one real email synchronously, printing the
status, body or exception. It creates a real test lead in SyncID, which is why it needs the flag.

**Its trail is `storage/logs/delivery.log`, not `laravel.log`.** Production runs at `LOG_LEVEL=error`, so
every "skipped", "sending" and "saved" line was dropped and a server doing nothing said nothing — the
symptom was an empty inbox with an empty log. `App\Logging\Delivery::log()` writes SyncID, the
notification job and every Settings save (the raw typed recipients, what validated, what the row holds
afterwards, and any refusal) to both files, and `delivery.log` keeps every level. A save that appears
in neither never reached the controller: look at the browser console, which logs `[settings]` lines.
A refused enquiry from either public form is logged as `Enquiry refused` with its source and the
**names** of the failing fields, never their values — they are a stranger's name, phone and address, and
a log file is not a place those may be copied to. An Agent Finder enquiry that saved leaves `SyncID
sending` then `accepted` or `failed`, and the email leaves `Enquiry notification queued` (naming the
queue connection and the addresses), `sending` (the mailer, transport, from address, SES region and role)
and later `sent` or `could not be sent` — `queued` with nothing after it is a worker
that is not running; one with no line at all never reached the server, and the
browser's Network tab on `POST /enquiries` says why. Beneath those, `App\Logging\AwsCalls` is attached to
both clients the SES mailer builds, so `AWS AssumeRole` and `AWS SendEmail` each log `calling` and then
`succeeded` or `failed` with the AWS request id, the error code, and on a send the recipients and the
**SES MessageId**. What none of them logs is the message itself, its subject or its reply-to: all three
carry the enquirer, who is `enquiry_id` and nothing more in this file.

**`sent` means the transport accepted the email, not that anybody received it.** The trap that prompted
the detail above: a client reported no email while the log said `sent` with one recipient, and that line
named neither the mailer nor the address — it reads the same under `MAIL_MAILER=log`, which now earns its
own `not delivered` warning. On SES, `sent` is a MessageId and nothing more; the next places to look are
the SES account's suppression list and its sending events for that id, and then the recipient's spam
folder, since the from address is a `syncid.com.au` identity. `enquiries:check-delivery --send` prints the
Message-ID and SES id of its test email for the same search.

**No confirmation email exists, and step 4 no longer claims one.** The wizard used to promise one and show
a reference that was the same five digits for everybody, while storing nothing at all. Only the team is
emailed; the sender is not. Wizard submissions are also deliberately **not** written to the activity log:
`Activity::labelFor()` falls through to `name`, and that log has no delete path, which is exactly what
`OwaspTest`'s a09 test protects against.

## Limits, and what is not kept forever

**`config/limits.php` holds every number and `app/Http/Limits.php` says why each one is that number**,
against the screen it was measured on. A limit with no reasoning beside it is one somebody tightens
later, and the symptom — a save button that stopped working — reads as a bug rather than a policy.

They are not an access control: `permit:` is that, and it runs first. These bound a runaway script, a
stolen session and a stranger with a word list, so they sit where honest use never reaches them.

**Signed-in limits key on the account, public ones on the address.** An office shares one address, so
keying the CMS on it would refuse the second person to save because of the first. `/media` keys on
whichever exists, since the library grid and the public site share that route.

Three numbers are deliberately unlike their neighbours:

- **Uploads get 180 a minute, not 60.** Each picture is a sign and then a store, so dropping forty
  images is eighty calls — the low number that looks prudent on paper ruins a real afternoon's work.
- **Media gets 600.** An image-heavy page asks for dozens at once, and a limit that bites leaves a
  reader looking at broken pictures with nothing to explain them. It exists to stop somebody walking
  the whole library, not a browser.
- **`/up` gets none at all.** A 429 on a health check is a supervisor restarting a healthy
  application — a limiter causing the outage it was added to prevent.

**A refusal has three audiences.** The admin gets its error back through Inertia, where the builder
already toasts and leaves the draft unsaved. A reader gets `errors/429.blade.php`, which says we are
busy in words and never prints the number. And `POST /enquiries` stays a **plain 429 on purpose**:
both public forms treat a request that neither succeeded nor failed as "we could not send that just
now", and a redirect would arrive as a *successful* Inertia visit and thank somebody for an enquiry
that was never saved.

**None of it means anything until a proxy is trusted.** `TRUSTED_PROXIES` is read in
`AppServiceProvider` — not in `bootstrap/app.php`, where configuration does not exist yet, and not
through `env()`, which is empty once config is cached. Without it every visitor is the proxy, six
enquiries a minute becomes six for the whole internet, and `$request->secure()` stays false so the
HSTS header this application has tested since the security review has never once been sent.
`security:check --production` fails on it.

Sign-in has its own counter in `LoginRequest`, five attempts keyed on email and address, and the decay
is **five minutes rather than the default one** — at sixty seconds, five wrong guesses buy a pause and
then five more, which is three hundred an hour for ever. `RecordSignInTrouble` logs failures and
lockouts **to the log file and never to `activity_log`**: that email is unverified, belongs to somebody
who is not a user here, and the audit table has no delete path — the same rule that keeps a deleted
enquiry's name out of it. The account id goes in when the address matches somebody real, a hash when it
does not, which still answers "one account or five hundred".

**Personal data now has an end date.** `enquiries:purge --months=24` and `activity:prune --months=24`
report by default and need `--force`, run by hand like everything else here that destroys something.
`enquiries:erase {email}` answers somebody asking to be forgotten — every row for that address,
whatever case they typed it in. All three record *that* something went without recording whose it was.
Nothing is encrypted at rest, deliberately: the inbox searches name, email, suburb and message, and an
encrypted column cannot be searched.

## The security suite

`tests/Feature/Security/OwaspTest.php` names every test by OWASP category (`test_a01_…`), and it is
one file on purpose: the alternative is a security assertion in whichever suite happened to touch the
route, where nothing says which category has no cover at all. (This sentence used to carry a count of
them, which was wrong within a fortnight — the categories are the point, not the total.)

What it holds that lives nowhere else: that **every** CMS route refuses a signed-out visitor and no
delete route is open to a client administrator (both derived, so a new route is covered the day it is
added); that a wrong password and an unknown account answer identically; that the content policy both
blocks what a policy is for **and permits the upload it signs** — the pair that caught `connect-src`
killing every upload; that a wildcard in a search stays a literal; and that the one endpoint making
an outbound request on a visitor's behalf cannot be steered.

Its A04 section is where the limits are pinned, and each test names the thing it protects rather than
the number it uses: that two editors behind one address do not share a bucket, that a page's worth of
images is not turned away, that the health check is never limited, that a refusal tells a reader when
to come back and is never mistakable for success, and that a locked-out sign-in is recorded without
the address. They set their own ceilings through `config('limits.…')`, which is how a limit is proved
in three requests instead of a hundred and twenty-one.

It is also where `security:check` is tested against a production misconfiguration, so the deployment
list cannot rot.

## Running it in production

> **Read this before the first deploy.** Everything in it fails quietly: the site renders blank, or the
> inbox stops updating, or a worker runs last week's code — and none of it raises an error anybody
> will see. `php artisan security:check --production` is the same list as a command.

**There is no production equivalent of `composer dev`, and there should not be.** That command exists
to make one laptop convenient; a server has a release step and a set of processes something else keeps
alive. Nothing here is automated yet — no pipeline and no deploy script.

The release step:

```sh
composer install --no-dev --optimize-autoloader
npm ci && npm run build
rm -f public/hot
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan view:cache
php artisan inertia:stop-ssr || true
php artisan queue:restart
php artisan security:check --production
```

And three processes, each under a supervisor that restarts them on failure and on boot — systemd or
supervisord on Linux, a service wrapper on Windows:

| what | how | what happens without it |
|---|---|---|
| the site | nginx or Apache with **PHP-FPM**, serving `public/` | `artisan serve` is PHP's built-in server: one request at a time, and it is a development tool |
| the renderer | `php artisan inertia:start-ssr` — a unit file is in `deploy/seniors-ssr.service` | the site still works, and serves a body with no heading and no links — see below, because this is the quietest failure here |
| the queue worker | `php artisan queue:work` — a unit file is in `deploy/seniors-queue.service` | enquiries still save and reach SyncID, but nobody is emailed about them; the jobs wait in the `jobs` table |

**The worker exists for the enquiry notification emails and nothing else** — see "The team is emailed
about every enquiry". An enquiry is written in the request that carries it, so a dead worker loses an
email, never an enquiry. `queue:restart` in the release step is not optional: a worker holds the code it
booted with and would keep sending last week's email. And `MAIL_MAILER` must be a real transport —
`log` is the local default, and with it every notification is "sent" into `laravel.log`.

**Production mail is `ses_cross_account`: SES in SyncID's AWS account, reached by assuming
`SES_ROLE_ARN`.** Laravel's own `ses` mailer only takes a static key and secret, and this site is given
a role to assume rather than keys to hold, so `App\Mail\SesCrossAccountTransport` builds the SES client
itself: STS assumes the role with whatever credentials the host already has — the instance profile, or
the `AWS_*` keys where there is none — and the temporary credentials are memoised and refreshed when
they expire. `MAIL_FROM_ADDRESS` has to be an identity verified in *that* account's SES, in
`SES_REGION`. Either way a fault ends as an `error` in the log from the notification job, with the
enquiry saved: a missing region or role names the variable, a role this host may not assume names STS.
Locally, the floci dummy keys cannot assume anything, so leave `MAIL_MAILER=log` there.

**Docker is not part of any of this.** `docker-compose.yml` runs `floci`, an S3-compatible emulator on
`:4566`, and it exists for a developer's machine and the browser suite — it is never deployed. A server
points `AWS_*` at real object storage instead, and the only thing that has to be true of that bucket is
the thing the emulator needed too: **CORS has to allow a presigned PUT from the site's own origin**, or
every upload fails at the browser with a message about storage being unreachable while storage is
perfectly well. `php artisan media:init` applies it and is safe to re-run — it reads whichever endpoint
is configured, so it is a deployment step against a real bucket exactly as it is a setup step locally.

The way it reaches a server anyway is `.env`. **`.env.production.example` is the file to copy**, not
`.env.example` — the local one carries `AWS_ENDPOINT=http://localhost:4566` and the emulator's dummy
credentials, and a server provisioned by copying it and filling in only the obvious blanks keeps them.
Uploads then land in a container's volume with no versioning and no backup, and **nothing looks wrong**:
the `s3` disk is configured `'throw' => false`, so storage that is not there behaves like storage that
is. `security:check --production` refuses a loopback endpoint, and refuses port 4566 on any host —
because the emulator reached over a real hostname is still the emulator, and that is the shape a
staging box takes when somebody runs floci on the server to make uploads work.

`AWS_ENDPOINT` is therefore **absent** from `.env.production.example` rather than blank-and-commented:
unset is what selects AWS. A non-AWS provider is still supported — an endpoint on a real host and port
passes.

### The first deploy, in order

The release step above assumes a server that has already run one. The first one has an order, and two of
these steps are safe to do and unsafe to skip:

1. **Copy `.env.production.example`, not `.env.example`** — the second carries the storage emulator's
   endpoint and dummy credentials, and a server that keeps them stores uploads in a container's volume
   while looking perfectly well.
2. `php artisan key:generate`, then fill in the database, the `AWS_*` values and `TRUSTED_PROXIES`.
3. `php artisan migrate --force`, then `php artisan db:seed --force` — **on an empty database only.**
   `UserSeeder` and `SampleContentSeeder` refuse to run in production, so this installs the client's pages
   and settings and nothing else. On a site that already has content this is the wrong command; see
   `seo:apply` for changing metadata on a live site.
4. `php artisan cms:user you@example.com --name="Your Name" --role=super_admin` — it prints a password.
5. `php artisan media:init` against the real bucket, which applies the CORS rules a presigned upload needs.
6. The release step, then `php artisan security:check --production` until it is silent.
7. **Server-side rendering is off in the template on purpose, and is the last thing to turn on.** Install
   `deploy/seniors-ssr.service`, `systemctl enable --now`, set `INERTIA_SSR_ENABLED=true`, re-run
   `config:cache`, and then prove it rather than believing it:

   ```sh
   curl -s https://your-domain/how-it-works | grep -c '<h1'
   ```

   One means it is working. Zero means it fell back — and the page still looks perfect in a browser, which
   is the whole reason this is the step people think they have done.

Leaving it off is a supported state, not a broken one: `security:check` passes, and everything else on the
site — the metadata, the structured data, the sitemap — is unaffected. What is lost is only that anything
which does not run JavaScript reads a blank page.
The rest, each of which fails quietly rather than loudly (no count, because this list grows):

- **`public/hot` must not exist on the server.** It is how a developer's machine says "assets are
  coming from Vite"; copied to a server, every page asks a dev server that is not there and renders
  blank, with the reason only in the browser console. Hence the `rm -f` above, and
  `security:check` fails on it — reading the hot file Laravel itself would use, not a fixed path.
- **`php artisan inertia:stop-ssr` after every release.** The renderer holds the bundle it
  started with, so without this readers are served last week's pages by a process nobody restarted. The
  gap before the supervisor brings it back renders in the browser, which is what the site did before SSR
  existed, so there is no outage in it. **`|| true` is not decoration**: the command exits 1 when there
  is no renderer to stop, which is the normal state of a first deploy and of any server running with SSR
  off — and a release script with `set -e` would abort there, having already built and migrated. Found by
  checking the exit code rather than the message; the first measurement said 0 because the pipe to `tail`
  was reporting its own success.
- **The renderer fails silently and looks fine.** A missing bundle, a dead process, or
  `INERTIA_SSR_ENABLED` never reaching the server's `.env` all end the same way: Inertia answers `null`,
  the browser draws the page, every screen looks right, and the delivered HTML quietly goes back to
  having no heading and no links. `security:check --production` fails on a missing bundle — note the
  bundle is **gitignored**, so a release that copies only tracked files loses it — `app/Listeners/RecordSsrFailure.php`
  logs every failed render with the component and the browser API that caused it, and
  `php artisan inertia:check-ssr` answers by hand. Three defences for one fault, because nothing else
  would ever tell you.
- **`SESSION_SECURE_COOKIE=true`** and a deliberate `SESSION_LIFETIME`, neither of which belongs in a
  local `.env` — see `.env.production.example`, and `security:check` again.
- **`AWS_BUCKET` must be filled** and **`AWS_ENDPOINT` left unset** on AWS. Access keys in `.env` are
  optional when the host has an IAM instance profile — blank keys with a role attached is the normal
  production shape. Without a bucket, or with a loopback emulator endpoint, uploads fail at the browser
  and the log says nothing because the disk is configured not to throw.
- **`TRUSTED_PROXIES` must name the proxy**, or every rate limit keyed on a visitor collapses onto one
  bucket and HSTS is never sent. `CACHE_STORE=file` too, on a single server: the limiter counts in the
  cache, and counting in SQLite takes a database-wide write lock on every throttled request.

## Browser tests

`e2e/` drives the **CMS admin** through Chromium. It covers what PHPUnit cannot see: that a screen
renders, that a form's save button is reachable and enabled, and that what was typed comes back
after a reload.

Its database is its own — `database/e2e.sqlite`, rebuilt from scratch by `e2e/global-setup.mjs`
on every run. `APP_ENV=e2e` must go in the **server process's environment**, not on the command
line: `php artisan serve` forwards a whitelist of variables to the server it starts and drops
`--env`, so `serve --env=e2e` quietly runs the site against the developer's own database. That is
how three test enquiries once landed in `database/database.sqlite`.

**`.env.e2e` turns server-side rendering off**, because the suite starts no renderer and Inertia's
default is on: every public page then paid a failed connection to port 13714 before falling back to the
browser — a few seconds each, logged as "The server-side render failed" — and the security spec's
23-screen walk ran out of its 45-second budget on whichever admin screen came after the public ones.
The symptom was `page.goto: net::ERR_ABORTED; maybe frame was detached?` on a screen that had nothing
wrong with it. SSR is `SsrScopeTest`'s business, in PHP, where it points Vite at a hot file that does
not exist and never at a live process.

Its **bucket** is its own too — `spa-media-e2e`, because the upload test generates objects nothing
prunes and they should not accumulate in the bucket used for development. `global-setup.mjs` runs
`media:init` **before** the seed, which creates it and applies the CORS rules a presigned PUT needs.
That ordering is the point: `MediaSeeder` swallows a storage failure with a warning, so without the
preflight a missing container let the run continue and failed several tests as though their screens
were broken. The suite has always needed `docker compose up -d`; now it says so and stops.

**That stop leaves a trap for the next run.** Global setup empties `database/e2e.sqlite` before
`media:init`, and Playwright waits for the web server to answer before it runs global setup at all —
so after an aborted run every request is a 500 for want of a `sessions` table, and the next run fails
with `Timed out waiting 60000ms from config.webServer` while the server log shows `/` answering every
few seconds. `APP_ENV=e2e php artisan migrate --force` once gets it going; global setup rebuilds it
properly from there.

**Two concurrent runs corrupt each other, and not via the port.** The port clash is the visible half
— `webServer` is `reuseExistingServer: false` deliberately, so the second run refuses to start. The
damaging half is that `npm run e2e` builds first, and Vite empties `public/build` before rewriting it:
any page the *other* run renders in that window dies with `ViteManifestNotFoundException`, which
Playwright reports as a blank screen and a missing button. If a handful of unrelated builder tests
fail with nothing in common, check whether a second build ran — `public/build/manifest.json`'s
timestamp against the run's start answers it.

Three constraints shape the suite, and all of them are load-bearing:

- **One worker.** `artisan serve` is PHP's built-in server — one request at a time, and it cannot
  fork on Windows. A second worker deadlocks the moment one page waits on an Inertia POST.
- **One sign-in.** `/login` is throttled at ten attempts a minute, so `auth.setup.js` signs in once
  and every test reuses the cookie. The tests that need a signed-out or client-administrator
  browser opt out with `test.use({ storageState: … })` and sign in themselves.
- **No media bytes unless a test is about them.** Every image is streamed out of storage by PHP,
  and against a one-request-at-a-time server a visit to the media library leaves a request per image
  in flight with everything else queued behind: measured at **46 seconds for three navigations with
  images against 2.6 without**. `e2e/fixtures.js` aborts `**/media/**` for every test; the one test
  that checks a thumbnail calls `withImages(page)` and pays for it. Nothing about production —
  a real server answers them concurrently and they carry a year-long immutable cache.

Navigation waits on `domcontentloaded`, not `load`, for the same reason. What is being asserted is
that a screen arrives and renders, and the shell being visible says that better than a load event.

Fixture data that a route would refuse is made in `global-setup.mjs` rather than through the
application — the public enquiry form is CSRF-protected and an API request context carries no token,
so posting to it would fail for a reason having nothing to do with the test.

### How it is arranged

`e2e/sidebar/` holds one numbered file per sidebar module, in sidebar order, each opening a
`describe` named after the module so the report reads the way the menu does. `e2e/cross/` holds what
spans all of them — sign-in, the search palette, the content policy. `e2e/support/` holds the parts
that are awkward enough to be worth writing once.

**The block tests are generated from the application's own schema.** `contentFields.js`,
`repeaters.js` and `COMPONENT_LIBRARY` are pure data, so `04-pages-blocks.spec.js` imports them and
writes a test per field. Add a field to a block and it is covered that day. The objection — that a
test derived from the schema agrees with the schema — is answered by what it asserts: the typed
value has to survive a save **and a reload**, which is true or false whatever the schema says.

Three things about the builder are worth knowing before touching those tests:

- **Settings fields have no `id`, `name` or associated label**, only visible text — and "Heading",
  "Highlighted heading" and "Heading level" all contain one another. `support/builder.js` matches on
  exact text for that reason; substring matching silently picks the wrong field.
- **Only the Content accordion is open on arrival.** The Layout, Style, Responsive and Advanced
  inputs do not exist in the DOM until their heading is clicked.
- **Nothing in the canvas is clicked — blocks included.** The canvas fades in, re-measures its
  height and is drawn under a CSS `scale()`, so a real click is delivered to whatever occupies the
  coordinates and Playwright's stability check never settles. `toolbar`, `selectBlock` and
  `selectLastBlock` all dispatch. The three specs that still called `.cms-block').last().click()`
  passed for as long as the fixture pages were tall enough for the geometry to agree: trimming
  Contact to a single section made one of them select nothing, and it surfaced two steps later as
  "the selected block's toolbar has no Delete button" — which reads as a broken builder rather than
  a missed click.

**A drag between blocks in the canvas is `dragBlock`, and it pauses between `dragstart` and `dragover`.**
The drop rules read the dragged type from React state, which a real browser has rendered long before its
stream of dragover events starts; fired back to back the first dragover sees nothing being dragged, refuses,
and the drop lands nowhere. That cost an afternoon of "the drag does nothing" against code that worked.

**Dropping a block inside another goes through `support/dragShim.js`.** The canvas uses the native
HTML5 drag API, which Playwright cannot drive; the shim dispatches the events itself. It works
because the builder keeps its drag state in React refs and uses `dataTransfer` only for
`effectAllowed` — the events must arrive, not carry anything. A passing drag test is weaker evidence
than a passing click test, and it is the first thing to suspect if the drag code is rewritten.

`npm run e2e:fast` skips the generated per-field tests (`@deep`); the full sweep is for before a
merge.

The public site is otherwise out of scope here; it is rendered from data the PHPUnit feature tests
already assert. **`e2e/public/` holds the one exception, and it was paid for.** Agent Finder is four
steps held together by React state, and renaming its options catalogue left one
`options={TIMES}` behind: step 3 threw a `ReferenceError` the moment anybody reached it. `npm run
build` was clean, 699 PHPUnit tests were green, the CMS suite was green, and the form was broken for
every visitor — because nothing had ever pressed the buttons. A page that only breaks when somebody
uses it needs a test that uses it.

What the suite covers beyond the screens loading: the enquiry inbox including the bell and sidebar
counts disagreeing on purpose, the search palette including that a page's link resolves through
`cms_id`, and that **no screen violates the content security policy** — a blocked script does not
error a response, so without this nobody would notice until something silently stopped working.

One more lesson from the same afternoon: **assert the effect, not the marker.** The test for the
inbox's source tabs checked `aria-current` and passed while the active tab was navy text on a navy
fill — correct in the accessibility tree, invisible on screen. Comparing the two colours for
inequality was not enough either (`rgb(27,58,105)` on `rgb(18,41,76)`), so it measures the contrast
ratio an eye would see.

That last one covers screens, and screens alone, which is why `09-media.spec.js` performs a **real
upload** and asserts each step of it: sign, a cross-origin PUT with a 2xx, the record call, and the
file still being findable after a reload. An upload is the one thing the CMS does that leaves the
origin — the browser PUTs the bytes at storage itself — so it is the one thing the screen sweep
structurally cannot see. It was worth writing: it found `connect-src` blocking every upload in every
environment, and a second violation behind that one, within a minute of first running. Asserting the
final button alone would have proved neither — that can pass on a path that never leaves the origin.

### Three traps that cost hours, written down so they do not again

**`cmsField`'s inner locator is built from the page, not from the scope.** Playwright bakes a
locator's own selector into anything used as `has:`, so building it from `scope` produced
`.cms-field >> .cms-modal .cms-field-label` — matching nothing. It worked wherever the scope
happened to be the page and failed only inside modals, which made it look like those *screens* were
broken. Five tests, one helper.

**The media fixture blocks `/media/` paths, not `**​/media/**`.** The glob also swallowed
`/cms/media/usage` — the request the library makes before it will let anything be deleted — so the
delete dialog never appeared and the test read as a broken screen.

**A switch is not inside a `.cms-field`.** `SettingsPanel` renders it as its own `.cms-toggle-row`
with its own label class, so `field()` — which searched `.cms-field` alone — resolved to nothing for
every toggle. The generated switch tests read the empty result as the block having no switch and
skipped themselves, reporting "no switch rendered" about five blocks that render one perfectly well.
They had never asserted anything, and the suite said `5 skipped` on every run for as long as they
existed.

The lesson the first two share: when a probe passes and the test fails, the difference is in the test.
The third adds the quieter half — **a skip is a test declining to answer, so a standing count of them
is a standing question.** Anything conditionally skipped must say what it looked for, or it reports a
broken harness as a property of the thing under test.

## Current state

The public site renders from the database, and the builder is functional: undo/redo,
draft and per-version preview, restore-to-draft, reusable sections, and a real change
summary on publish and in the history drawer.

**Every CMS screen is real.** The line that used to sit here said the dashboard, blog, testimonials,
navigation, global content and settings were prototypes rendering static props from `mockData.js` —
that file was deleted several features ago, and each of those screens reads and writes the database.
Puck was never installed and is not going to be; the builder is the application's own.

A note in a file nobody re-reads outlives what it describes. That is the second time this section
has been wrong in the same way, so: if something here reads like a limitation, check it against the
code before repeating it.

The builder's image fields open a real media library — `ImageField.jsx` renders `MediaLibraryModal`
and picks against `/cms/media/library`. The note that used to sit here said `onOpenMediaPicker` was a
stub that only raised a toast; that function no longer exists anywhere in the repository, and the
note outlived it by several features. Worth remembering the next time something here says "stub".

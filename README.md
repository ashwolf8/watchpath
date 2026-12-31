# WatchPath 
https://ashwolf8.github.io/watchpath/

<sub>Currently only Marvel will add more in the future</sub> 

WatchPath is an interactive movie and series watch planner designed to help you navigate connected franchises, timelines, and storylines.

Select a target movie and WatchPath builds a viewing path showing what you should watch beforehand.

## Features

- Choose a target movie
- Essential, Useful, and Completion recommendations
- Minimum, Recommended, and Completionist viewing paths
- Timeline and release-order viewing
- Movies-only, Series-only, or All-content filters
- Release dates for every title
- Estimated runtimes and remaining watch time
- Progress tracking for every target movie
- Persistent watched checkboxes
- Marvel Cinematic Universe and legacy universe support
- Upcoming movie support
- Connection confidence indicators

## Current Franchise

### Marvel

WatchPath currently supports the Marvel Cinematic Universe along with relevant legacy Marvel universes, including:

- MCU
- X-Men
- Deadpool
- Raimi Spider-Man
- The Amazing Spider-Man
- Marvel Television
- Upcoming Marvel Studios projects

More franchises may be added in the future.

## How It Works

1. Select the movie you want to watch.
2. Choose how much preparation you want.
3. Follow the recommended viewing path.
4. Mark movies and series as watched.
5. WatchPath remembers your progress in your browser.

## Progress Saving

Watch progress is currently stored locally in your browser using `localStorage`.

This means each user has their own independent progress.

## Future Plans

WatchPath is being designed to support multiple franchises in the future.

Potential additions include:

- DC
- Star Wars
- Harry Potter
- The Lord of the Rings
- Other connected movie and television franchises

---

**WatchPath**  

## Release updates

WatchPath 3.4 includes a local catalog for offline use. Both clients check the same [episode feed](https://raw.githubusercontent.com/ashwolf8/watchpath/catalog-live/episodes.json) on startup and periodically while open. Only season numbers, totals and air timestamps for locally approved series can affect the catalog. Existing watched episodes, ratings and resume positions keep their keys.

[WatchPath release check](https://github.com/ashwolf8/watchpath/actions/workflows/releases.yml) runs daily at 16:23 UTC and can also be run manually on main. The job checks TVmaze identities and aired episode numbers, retains prior counts on incomplete responses, and publishes only JSON to the catalog-live branch. It never reads account or watch data. Review warnings in the Actions summary. The feed contains modified data from [TVmaze](https://www.tvmaze.com/api) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

- Known movie dates roll over at midnight UTC. Undated and year-only releases require confirmation. A release date does not guarantee playback availability.
- Each approved series has a mapping in ios/Resources/Releases.js. Automatic season creation is limited to straightforward, matching numbering with an existing collection. Review split seasons, specials, custom anime numbering and new titles before adding them. Check dates again when distributors announce delays.
- Run `node scripts/test.mjs` from the repository root using Node 22 or newer. The live updater runs with `node scripts/releases.mjs` and writes episodes.json. A local previous.json can be supplied for continuity.

## Full catalog in WatchPath 3.5
The website and iOS app open the same online catalog. Personal bookmarks use p:catalog: plus the TMDB type and ID in the existing per-user sync store. They are separate from curated path progress. TVmaze show matches require a user choice.

The Pages workflow rebuilds at 09:17 UTC and on pushes to main. It obtains the current public non-adult TMDB movie and series ID files, matches the open Afterframe anime index, and attaches names from the Anime Offline Database. Only a tested build gets deployed. The website holds the current search cache. Generated files are excluded from repository history. The existing independent TVmaze feed remains scheduled for 16:23 UTC.

Run node scripts/test.mjs and node scripts/site.mjs with Node 22 or newer in a fresh checkout. The latter downloads the public feeds and writes _site. Deploy the contents of _site as a unit. For a retry run WatchPath catalog and website in GitHub Actions. Check the build logs for counts. TMDB exports contain original titles, not full poster and localization metadata. Coverage is broader than a single provider and listing a title does not establish playback availability.

Sources include [TMDB daily IDs](https://developer.themoviedb.org/docs/daily-id-exports), [Afterframe credits](https://www.afterframe.my/anime-data.txt) and [Anime Offline Database](https://github.com/cedya77/anime-offline-database). Adapted anime mappings are published at /catalog/data/anime.json under ODbL 1.0 and DbCL 1.0. This product uses the TMDB API but is not endorsed or certified by TMDB.

## TMDB in WatchPath 3.6
The website and iOS app share the catalog UI. The WatchPath Supabase Edge Function watchpath-metadata provides catalog reads. Keep TMDB_READ_TOKEN in production Edge Function secrets only. The public app identifier is the existing Supabase publishable key. The public function validates this key itself, with JWT verification off to support guest catalog access. It accepts a limited set of TMDB endpoints, never accepts destination URLs, and has no need for account or database access.

The browser requests visible posters in groups of up to six, caches results in memory, and requests full credits, videos and season information on demand. Select English or Arabic in the catalog. The original title index remains available when TMDB is unreachable. Movie and TV searches support the TMDB search option alongside the daily index. Watch paths open the matching record via its IMDb ID. TMDB community scores are separate from private WatchPath ratings.

## Catalog playback and episode colors in WatchPath 3.7
Use the [opt-in catalog](https://getwatchpath.com/?player=bingeapi&catalog=movie) for web playback. The regular site keeps the player disabled. Version 3.7 on iPhone enables it in the catalog. Select Play for a released movie, or choose a season and an aired episode for a show. The player uses the existing third-party provider. Coverage varies, and season zero and undated episodes are unavailable. Next and optional autoplay follow the current season. Checkpoints sync separately from watch paths and whole-title bookmarks.

Orange F means filler and purple R means recap. Episodes stay in order. An unmarked episode may have no classification. The daily release check uses [Jikan Edge](https://jikan.lucashdo.com/) to update known MyAnimeList series in scripts/anime.mjs. EpisodeTypes.js includes fallback labels and the manually reviewed [Fairy Tail guide](https://www.animefillerlist.com/shows/fairy-tail). The app and daily feed also include reviewed [Detective Conan anime-original cases](https://www.detectiveconanworld.com/wiki/List_of_anime-original_cases) through episode 1,225, using Japanese broadcast numbering. Review new series IDs and regular season offsets before adding mappings. Recap takes priority if both flags are present.

## Episode schedule in WatchPath 3.8
Open My Library → Episode schedule or the Schedule tab in the catalog. Saving a show or following a watch path includes its episodes automatically. Removing it from all those places removes it from the schedule. An episode can be listed for today even after its broadcast time. All upcoming, Today and Next 7 days use the device calendar.

The daily Pages build prepares catalog/premieres.json from the [TVmaze full schedule](https://www.tvmaze.com/api#full-schedule), adapted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Matching uses IMDb and TVDB IDs. No personal library is published. The shared catalog supplements saved series with TMDB's next episode and dated season listings through watchpath-metadata. Known times are localized. Date-only listings retain the published date. If two sources list different days, the calendar shows both. No notifications or device calendar permissions are required.

## Episode alerts in WatchPath 3.9

Choose Alert settings inside the notification inbox to manage push notifications. They remain off by default on each device. On iPhone, web users can add WatchPath to the Home Screen first. Date-only reminders arrive at 9 AM local time. Episodes of one show released together are grouped.

The iPhone app requests up to 60 upcoming notifications over 60 days using only series IDs and a time zone. It refreshes when the library changes and periodically while active. iOS delivers queued local alerts while the app is closed. Reopen it regularly to pick up new dates. Turning off alerts or switching accounts removes pending requests.

The website uses a push-only service worker. On opt-in, the backend stores the push subscription, time zone, series identifiers and a short delivery history in service-only tables. Subscription updates use an installation secret kept on the browser. Library changes sync from each browser while WatchPath is open. The backend rechecks dates every six hours, checks due alerts every five minutes, removes expired push subscriptions and expires registrations after 90 inactive days. Delivery timing depends on the device, network, browser and notification settings.

Deployment uses supabase/alerts.sql and the watchpath-alerts Edge Function. Keep the platform JWT check off for this function because it validates the project publishable key and single-use scheduler codes internally. Never publish private VAPID material or the service role key. The Web Push subject, browser origin, scheduled endpoint and project identifier must match the deployment. Preserve the private key when deploying updates.

## Notification inbox in WatchPath 3.10

The bell beside Account or Sign in opens New episodes. The badge counts unread episodes from saved series and followed paths over the last 30 days. Selecting a row opens the matching episode and marks the notification read. Mark all as read applies to the current list. Reading does not change watch progress. Read flags use p:notice: followed by the TMDB series, season and episode numbers. Guest flags stay local and account flags sync. Push permission is optional.

The daily Pages build prepares catalog/recent.json for the watch-path series in supabase/functions/watchpath-alerts/path-ids.mjs. The inbox action accepts series IDs, never account credentials, and supplements that index with live lookups through the metadata service. TVmaze times take precedence for matching episodes. Date-only listings use the last aired episode reported by TMDB. Review the path mapping when adding new shows. One Piece Heroines currently lacks a confirmed series match.

In 3.10.1, both clients have All and Unread filters. Choose the checkmark to mark a single item as read without opening it. Use the envelope in All to mark it unread again. Right-click a website row or press and hold an iPhone row for the same action. Read and unread changes sync between signed-in devices.

On iPhone in 3.10.2, swipe left across a notification to toggle its read status. Drag back before releasing to cancel. In Unread, marking a notification as read removes it from the list. To undo, switch to All and swipe it left again.

In 3.10.3, swipe right until Delete lights up on iPhone, or press and hold and choose Delete notification. On the website, use the trash button or right-click a notification. Undo is available for eight seconds after the most recent deletion. Deleting hides the notification in All and Unread and syncs across signed-in devices. It preserves the original read status for Undo and leaves the library, playback, and future alerts unchanged.

In 3.10.4, Clear all beside New episodes clears all current read and unread notifications, including those hidden by the Unread filter. Use Undo within eight seconds to restore that batch. Earlier deletions stay hidden and new notifications still arrive.

## Browsing the website

Movies, TV Shows and Anime open with individual titles. The Watch paths switch shows curated collections for that section. Selecting Titles returns to the catalog search. On a title with a confirmed match, expand Watch in order to open a related collection. A title match alone cannot establish membership, so the website checks the TMDB ID against each candidate’s IMDb ID. The section links are /?browse=movies, /?browse=shows and /?browse=anime.

## Discover in WatchPath 3.11

The website and iPhone app open on Discover. Continue Watching combines unfinished catalog playback and watch-path progress, with up to three recent titles on the homepage. My Library holds the longer list, saved paths, schedule and progress. Trending combines weekly TMDB movie and TV lists refreshed by the daily website build. New Releases uses the latest air and release dates in the tracked collection. Watch paths are available below those sections and from the category switch. On iPhone, open Movies, TV Shows or Anime in the bottom bar to browse individual titles. Verified matches offer Watch in order from their details.

## My Library in 3.12

My Library opens directly to Saved titles on the website and iPhone. Filter by Movies, TV Shows or Anime, or search by title. Anime films and series appear together in Anime and in All. The daily catalog build supplies an anime ID index for prior saves. In progress shows unfinished playback, including titles that have not been saved. Watch paths holds followed collections and their upcoming releases. Schedule and My Progress remain available in the library header.

## Episode picker in 3.13.1

On the website and iPhone, series details show numbered episodes in groups of 100, with a shorter final page when needed. Enter a number to jump to it, or use the arrows to browse. Regular episodes count up across the series. Specials stay separate. The player and saved progress continue to use the original TMDB season and episode IDs. The guide opens to the linked episode or the most recent resume point when available.

## Automatic anime labels in 3.14

The hourly [anime workflow](.github/workflows/anime.yml) scans the public series mappings produced by the daily catalog build. New sources enter the rotation automatically. Each batch checks up to 360 MyAnimeList entries through [Jikan Edge](https://jikan.lucashdo.com/docs), stopping after about eight minutes or on a rate-limit response. Incomplete or open-ended guides are due daily and completed guides every 14 days. The first pass takes multiple runs. Failed requests retain prior valid labels. Run the workflow manually to advance the queue.

The anime-live branch stores scan state in cache.json and publishes only positive episode flags in labels.json. The website and iPhone check that shared file at startup and hourly while active. Their last valid copy and the existing reviewed episode lists remain available if the source is down. No viewing or account data is needed by the updater.

Regular parts use their mapped episode offsets. Absolute guides skip specials. Overlapping or unverified mappings stay unmarked. Recap takes precedence over filler. No label means there is no verified flag for that episode. The catalog uses TMDB series IDs. Curated paths use verified IMDb links where numbering agrees. Run node scripts/anime-test.mjs and node scripts/test.mjs to test the mapping and both clients.

## Schedule and country filters in WatchPath 3.15

The shared catalog keeps saved series without a known future episode under All upcoming and Undated. It distinguishes returning shows, finished series and failed lookups. The latest season can have dated episodes even if its own first air date is missing. Movies have no episode calendar.

Movies and TV Shows use TMDB country of origin for Japan, South Korea, India and Türkiye. Arabic uses original language. Turkish TV includes both series from Türkiye and Turkish-language series from elsewhere. Select a year to narrow large lists. Outside the Turkish TV index, search applies the filter to each page of TMDB matches.

Deploy watchpath-metadata before the Pages build. The daily build runs scripts/turkish.mjs through the existing public metadata endpoint, checks both result sets, merges by series ID and includes any missing titles in the main index. If a refresh is incomplete the build requests the previous published list. No private API key is needed in Actions.

## Complete series listings in 3.15.1

The shared series resolver routes reviewed partial listings to the complete original series. The Forbidden Apple, Forbidden Fruit, Yasak Elma and التفاحة المحرمة all open the same 177 episodes. The [broadcaster identifies episode 177 as the finale](https://www.nowtv.com.tr/Yasak-Elma/bolum/177). Existing library keys stay intact. A checkpoint tied to a different cut does not automatically move to an unrelated episode. For other zero or one episode entries, longer listings with an identical original title are offered separately when available.

The grid uses the number of actual season entries. Longer season responses expand a stale summary. Playback uses original season and episode numbers. For finished series, an undated regular episode before a confirmed aired episode can be selected without inventing a date. Elif has a separate [verified 940-episode finale](https://www.kanal7.com/ozel-haber/kanal-7-elif-dizisi-940-bolum-izle-final-10-haziran-pazartesi) and an exact season layout check. Explicit future dates still block playback.

## Full catalog episode scans in 3.16

The daily site build writes series-ids.json with every TV ID including anime series. The episodes.yml workflow is scheduled every 15 minutes, with one active scan at a time. Each run processes up to 8,000 titles or 22 minutes of work. One in five slots is reserved for due rechecks when there is a backlog. GitHub may delay triggers or replace a queued run when a previous one is still active. Recent broadcasts and upcoming shows are due again the next day. Failed lookups keep previous corrections and become eligible again the next day. Unresolved differences are due in seven days, other active shows in 21 days and finished shows in 60 days. Timing depends on the queue, API limits and runner availability.

The daily episode-index.yml workflow caches a validated [TVmaze show index](https://www.tvmaze.com/api#show-index) for local IMDb and TVDB matching. Scans fall back to paced online lookups for ambiguous identifiers, conflicts, missing or expired indexes, and recent premieres missing from the index. Episode lists are fetched live. Independent queues bound concurrency and request rates. A 429 pauses the affected queue before retrying. No-op runs skip publication. The benchmark input times 48 previously checked series before processing a stratified sample of up to 120 unchecked titles. Run node scripts/episode-speed-test.mjs to check throttling, directory validation and queue fairness.

The scanner uses the public metadata function's scan operation to fetch small batches of TMDB series and season rows. The TMDB token stays in Supabase. The comparison uses [TVmaze](https://www.tvmaze.com/api) identifiers and regular episode listings under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Only aired entries with compatible numbering and broadcast history qualify. A whole additional season requires a matching air date in the primary listing for that season as well as a matching prior finale. Title-only guesses, conflicting records and specials are excluded. The site and iPhone check a shared correction file when opening a series and cache it for one hour. Live metadata takes precedence. Third-party playback availability is independent.

The episode-live branch contains status.json, state.json, review.json and 64 correction files. Positive state values are next due UTC days since epoch. Negative values mark retries. No library data is used. Deploy watchpath-metadata and publish the daily site before the first run. Run node scripts/episode-test.mjs to verify matching and queue rules. The workflow dispatch pilot input limits a run to 24 titles.

## Daily Turkish catalog checks

The scheduled site build at 09:17 UTC checks both Turkish productions and Turkish-language titles. Turkish TV discovery runs on every build. The separate movie comparison runs on the daily schedule. It splits large result sets by release year and adds verified movie IDs missing from the regular export to the shared search index. Other builds reuse that supplement for up to seven days. The full TMDB export remains the base, including undated titles that date filters may miss.

The first regular episode scan each UTC day prioritizes all Turkish TV IDs. Subsequent runs pick up remaining IDs, failed checks and new arrivals, then continue the general queue. To run only the outstanding Turkish series, dispatch episodes.yml with the turkish input enabled. The episode-live branch holds turkish.json with per-ID progress and a daily summary. Episode and date counts are active corrections, including previously verified entries. Entries in review.json can include short listings or conflicting IDs and do not necessarily represent missing episodes.

### Reviewed Turkish broadcast listings

The shared catalog and TV guide apply the historical dates in `catalog/reviewed-dates.mjs` when the series identity, season counts and premiere fields still match the reviewed layout. Automatic repairs take precedence. Existing playback keys and live episode dates are preserved. The nightly report counts the reviewed additions separately from the raw source discrepancies. A redirect uses the full series ID and does not migrate viewing history.

Episode numbers and dates were adapted from [TVmaze](https://www.tvmaze.com/api) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The adapted date tables are distributed under the same license. Each entry identifies the source show by its TVmaze ID. The tables omit specials and map historical positions to WatchPath season and episode numbers. Kim Milyoner Olmak İster uses TVmaze season 10 for TMDB season 9 after matching the season dates and 14 existing episode positions. Deniz Yıldızı keeps absolute episode numbers. The guide for [Sungurlar](https://www.tvmaze.com/shows/82293/sungurlar/episodes) is a reviewed exception to automated matching because the external IDs disagree. This exception only applies to the single-episode record with the original premiere date.

Other sources used to verify the historical corrections include the [TV8 Kadere Karşı archive](https://www.tv8.com.tr/kadere-karsi/tum-bolumler) and [its earlier episodes](https://www.tv8.com.tr/kadere-karsi/tum-bolumler?page=2), [Survivor 2020 finale](https://www.tv8.com.tr/survivor/survivor-2020-nin-sampiyonu-belli-oldu-88013-video.htm), [Survivor 2022 finale](https://www.tv8.com.tr/survivor/survivor-all-star-150-bolum-tanitimi-30-haziran-2022-final-canli-yayini-125751-video.htm), [MasterChef Türkiye finale](https://www.tv8.com.tr/masterchef-turkiye/masterchef-turkiye-all-star-altin-kupa-18012026-buyuk-final-tanitimi-167900-video.htm), [Piyasa finale](https://www.kanald.com.tr/piyasa/bolumler/piyasa-son-bolum) and [Evli ve Öfkeli finale](https://www.atv.com.tr/evli-ve-ofkeli/galeri/30-bolum-final-galerisi).

Series redirects were checked against premiere dates, matching episode coordinates, production credits or synopses. Examples include [Kurtlar Vadisi Pusu episode 261](https://www.kanald.com.tr/kurtlar-vadisi-pusu/haber/kurtlar-vadisi-pusu-261-bolum-yayinda), [Kuzey Yıldızı](https://www.showtv.com.tr/dizi/tanitim/kuzey-yildizi-ilk-ask/2595), [7YÜZ](https://www.kanald.com.tr/blutv-nin-yeni-dizisi-7yuz-22-eylul-de-sadece-blutvde), [Bir Gece Masalı](https://www.atv.com.tr/bir-gece-masali), [Yanık Koza](https://www.imdb.com/title/tt0455294/) and [Ben Bu Boşluğu Nasıl?](https://www.hbomax.com/tr/tr/show/d0692d62-0fca-4587-b22f-5acf3b0f0661). Run `node scripts/episode-test.mjs` to check historical merges, guards against upstream changes and guide redirects.

### Independent episode archive review

The site, iPhone catalog and TV interface use [archive-guides.mjs](catalog/archive-guides.mjs) for the second review of Turkish TV listings. Each entry links to its source. The guide supplies existing broadcast numbers, original air dates when available and the season layout that was checked. A different title, identifier, premiere, regular season layout or active automatic correction disables the historical entry. A date patch never creates a new playback key. Gönül Dağı keeps the original key for episode 52 while displaying it between 51 and 53.

- [Kanal D](https://www.kanald.com.tr/ayri-dunyalar/bolumler) archives were checked by title, cast and individual episode pages. [TV8](https://www.tv8.com.tr/saskinbakkal-216) supplies the original dates for Şaşkın Bakkal 216.
- The linked Turkish Wikipedia episode tables are credited to their contributors under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The adapted data retains regular episodes and converts dates to ISO format. [Sırılsıklam](https://ibrahimerkal.com.tr/filmografi/sirilsiklam-dizi-film/) and [Küçük İbo](https://www.sinefil.com/title/wk2djw8) have explicit aired ranges for each season and a corroborating series total. A total alone is insufficient.
- [TheTVDB](https://thetvdb.com/) provides additional numbered references. The Konuşanlar run starting October 2, 2026 matches the local numbering and first five dates in the [Turkish guide](https://tr.wikipedia.org/wiki/Konuşanlar). Only broadcasts through December 25 were included. Ekmek Teknesi uses only the overlapping dates from two guides.
- eTVnet listings corroborate the two four-part broadcasts. Dates and regular numbers for [Тысяча роз](https://www.tvmaze.com/shows/87967/episodes) and [Перевод с турецкого](https://www.tvmaze.com/shows/80383/episodes) are adapted from TVmaze under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Confirmed historical entries with unknown dates stay undated. They do not create new schedule dates or alerts. Episode guide coverage does not establish availability on a streaming service.

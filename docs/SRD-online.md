# Balloon Defense: SRD for online profiles (GitHub Pages)

**Date:** 2026-12-04 · **Base:** commit `b08e7c5` · **Status:** plan, decisions made, nothing built yet
**Audience:** the owner, and whoever builds and tests it.

## 1. Goal

Players log in on the GitHub Pages game from any phone, tablet or computer and continue the same profile.
The office copy keeps working exactly as it does now.

| | Office copy | GitHub Pages copy |
|---|---|---|
| How it gets there | Copied by hand to the office PC | Published by a push to `main` |
| Where profiles are kept | Browser + shared folder | Browser + online database |
| Login | Profile and password, as now | Online account |
| Leaderboards, chat, World Boss, master control | Office players only | Online players only |
| Internet | Never used | Needed to register, log in and sync; not to play |

**The two are separate worlds.** Nothing syncs or is copied between them. Everyone starts new online.

### Not in this version
Live sync between office and online, copying office progress online, shared leaderboards between the two, continuing a half-played game on another
device, email login, email password reset, private messages, payments, and full cheat protection.

## 2. Decisions (owner, 2026-12-04)

| ID | Question | Decision |
|---|---|---|
| D-1 | Database | **Supabase, Free plan only.** No paid plan and no payment card |
| D-2 | Who may register | **Anyone.** No invite code; automatic limits stop spam (AC-4) |
| D-3 | Login | **Name and password only.** No email. The admin resets a forgotten password |
| D-4 | Copy office progress online | **No** |
| D-5 | Office best runs on online boards | **No** |
| D-6 | Same World Boss picks and tower settings as the office | **No.** Online has its own |
| D-7 | Profiles already made on the GitHub page | **Not uploaded.** Everyone starts new online; the old data stays on its device |

## 3. Database choice

| | Supabase (chosen) | Firebase |
|---|---|---|
| Data | Postgres tables | Documents |
| Free limits found | 500 MB database, 5 GB traffic a month, 50,000 monthly users, 2 projects | About 50,000 reads and 20,000 writes a day, 1 GiB stored, 10 GiB traffic a month |
| Fit | Rules and "save only if nothing newer" run in one database step | Possible, but every player read for a board counts toward the daily limit |
| Main drawback | A Free project can be **paused after about 7 days without use**, and has no automatic backups | Server functions need the paid-as-you-go plan (to be confirmed) |

Limits come from a web search on 2026-12-04. The Supabase numbers are mostly from third-party pages, so **check
supabase.com/pricing before starting**. If usage nears a free limit, reduce it (fewer backups, slower checks); do not upgrade.

**Size estimate.** Player files in this folder are about 4 KB each, but they are small test profiles. Planning with 50 KB
per save and 100 players: 5 MB, plus 5 backups each: 25 MB. Traffic stays low if boards download only changed players.
Measure a real, long-played save in phase 0.

## 4. Keeping the office copy safe

These come first. A build that fails one is not published.

| ID | Requirement |
|---|---|
| OF-1 | Online mode turns on only when the page is `https` **and** its host is in `ONLINE_HOSTS` (`mikemariano19.github.io`). Files, network drives, `localhost` and every other host stay in office mode. No setting can switch it. |
| OF-2 | In office mode the game makes **no internet requests**. |
| OF-3 | Online code is in a new file, `src/online.ts`, loaded after `share.ts`. Outside online mode it does nothing. In online mode it replaces the `Share` functions, so the existing calls do not change. |
| OF-4 | Office save, shared-folder, admin, chat and event formats do not change. |
| OF-5 | An office profile opens in the new build with the same progress, and the previous build can still open it afterwards. |
| OF-6 | All existing engine and browser tests pass unchanged. |
| OF-7 | The GitHub Pages copy hides every shared-folder button. It cannot touch the office folder. |

Developers test online mode on `localhost` with a separate test build flag and a **test** Supabase project. That flag is
never in the published or office files.

**Today's risk this removes:** the published copy can connect to the office folder on a computer, and logging in there can
move an office profile. Until this is built, do not connect the office folder from the GitHub page.

## 5. Accounts

### 5.1 Register
| ID | Requirement |
|---|---|
| AC-1 | The player gives a name, password, and avatar. Name rules stay as now (3 to 16 characters, word filter). |
| AC-2 | Names are unique online, ignoring case. The name is the login and cannot be changed in this version. |
| AC-3 | Passwords have at least 8 characters. Supabase Auth stores them. The game never stores, logs or puts them in a save. |
| AC-4 | Registration goes through the server function `register`, which creates the account and profile together. If one part fails, neither remains. Public sign-up in Supabase is off, so this is the only way in. Limits: 3 accounts a day per internet address (players in one home or office share one; adjustable), 200 a day in all, and a hidden field that catches simple bots. The admin can close registration. If spam gets through, add a free CAPTCHA. |
| AC-5 | Supabase needs an email internally, so `register` makes an unusable one from the name. Nothing is sent to it. **Confirm in phase 0 that Supabase accepts it.** |
| AC-6 | The form says: your player name, avatar, progress and chat are visible to other players. Don't use your full real name. |

### 5.2 Log in, log out, recover
| ID | Requirement |
|---|---|
| AC-7 | Log in by typing the name and password. There is no public list of profiles to pick from. |
| AC-8 | Wrong name and wrong password show the same message. |
| AC-9 | "Keep me logged in" is on by default. Off means until the tab closes. |
| AC-10 | Several devices can be logged in at once. The office "home PC" rule does not apply online. |
| AC-11 | A device that logged in before can play offline. A new device needs the internet once. |
| AC-12 | Logging out first tries to send unsaved progress. If that fails it warns, and offers to stay logged in. |
| AC-13 | Logging in as someone else on a shared device never mixes the two saves: each account has its own local slot. |
| AC-14 | Forgotten password: the admin sets a temporary one (section 6.4). It must be changed at the next login, and other sessions end. |
| AC-15 | A player can delete their account. Profile, backups and chat are removed. |
| AC-16 | Guest play stays as now: local, never uploaded. |

### 5.3 No copied progress
| ID | Requirement |
|---|---|
| IM-1 | Online mode hides and refuses loading a backup code or file, and **Find my profile**. Copying a backup of an online profile stays available. |
| IM-2 | A new online account always starts empty, on the server. |
| IM-3 | Each online account uses its own local slot. A profile already on the device is never merged into it, uploaded or deleted. |
| IM-4 | The server limits how fast a save can grow, so a save edited to match an office profile is refused when it is impossible for the account's age and play. Believable edits cannot be fully stopped (SE-6). |

## 6. Features

### 6.1 Progress sync
| ID | Requirement |
|---|---|
| SY-1 | Every save is written to the device first, as now. The game never waits for the internet. |
| SY-2 | Changes are sent about 5 seconds after a save, after each game, when the app is hidden, and when the internet returns. |
| SY-3 | Each online save has a revision number. The server accepts a save only if the device started from the latest revision. Otherwise it returns the newer save; the device merges both (`mergeSaves`) and tries again. |
| SY-4 | On login, on return to the app and every 60 s on the home page, the game checks for a newer revision. A newer save is applied on the home page, never during a game. |
| SY-5 | Settings, the view choice and a half-played game stay on each device. |
| SY-6 | Status is always visible: **Saved online**, **Saving**, or **Offline: saved on this device**. |
| SY-7 | Retries wait 3 s, then 6, 12 and so on, up to 60 s. An expired login asks the player to log in, without losing unsent progress. |
| SY-8 | The server keeps the 5 newest daily backups of each profile. |

**Known merge problem to fix for online.** `mergeSaves` was made for a profile that plays on one PC:
- **Tower XP:** it keeps the larger XP balance and *all* unlocks, so playing on two devices can keep an unlock and also the
  XP spent on it. Online must recalculate spendable XP as total earned minus the cost of all unlocks. If that is below
  zero, use zero and keep the unlocks.
- **Skill points:** the merged spending must never exceed the points earned.
- **Counters:** two devices both playing offline keep the larger count, not the sum. Accepted for this version.

The fix goes in online code only, so the office merge does not change.

### 6.2 Players, leaderboards, notifications
| ID | Requirement |
|---|---|
| LB-1 | Online players fill the existing lists and boards in the current shared-player format. |
| LB-2 | Other players receive only: name, tag, look, title, levels, best runs, badges, daily and World Boss results, and last seen. **Never** the full save, password data, login or sessions. |
| LB-3 | The game downloads all players once, then only the ones that changed (every 60 s, home page only). |
| LB-4 | Online dot: the player was active in the last 2 minutes. |
| LB-5 | Game results show to other online players, as the shared folder does now. They are deleted after 24 hours. |

### 6.3 Chat
| ID | Requirement |
|---|---|
| CH-1 | Logged-in players only. Current length limit and word filter, **also checked on the server**. |
| CH-2 | The server sets the sender and time, limits messages per player, and deletes messages after 24 hours. |
| CH-3 | Checks for new messages every 10 s while the app is visible, and not while hidden. |
| CH-4 | The admin can delete a message and mute a player. |

### 6.4 World Boss and admin
| ID | Requirement |
|---|---|
| WB-1 | Same rules, own boards and own Champion. |
| WB-2 | The event clock uses server time, so changing the device clock does not open a fight. |
| WB-3 | A result counts only if the server receives it during the fight or up to 10 minutes after, for a run that started online during the fight. One played offline stays a personal record. |
| AD-1 | Master control online needs an **admin account**. The server checks it on every action. The office master password is not used. |
| AD-2 | The admin can set the schedule, boss of the week, boss setup and tower setup; reset a password; mute, block, delete or restore a player; and close or open registration. |
| AD-3 | Admin actions are recorded: who, what, when. |

## 7. Design

```
Office:  game -> Share (shared folder)                  unchanged
Pages:   game -> Share (functions replaced by online.ts) -> Supabase Auth
                                                         -> database functions (save, players, chat)
                                                         -> server functions (register, admin)
```
Plain `fetch` calls, with no new runtime library. The service worker already ignores other sites, so online replies are
never cached.

### 7.1 Tables
| Table | Main columns |
|---|---|
| `profiles` | `user_id` (key), `uid`, `name`, `name_key` (unique), `tag`, `look`, `save`, `public_data`, `rev`, `must_change_pw`, `muted_until`, `blocked`, `last_seen`, `updated_at` |
| `profile_backups` | `user_id`, `day`, `save` |
| `wb_runs` | `user_id`, `event`, `mode`, `started_at`, `finished_at`, `result` |
| `chat` | `id`, `user_id`, `text`, `created_at` |
| `events` | `id`, `user_id`, `data`, `created_at` |
| `game_config` | one row: schedule, picks, boss setup, tower setup, `updated_at` |
| `admins`, `admin_log` | who is admin; what they did |
| `private_settings` | sign-up limits and counts (internet address stored only as a keyed hash, removed after 2 days); server only |

### 7.2 Functions
| Function | Who | Does |
|---|---|---|
| `register` (server) | anyone | AC-4 |
| `get_my_profile`, `save_profile(save, base_rev)` | owner | SY-3, SY-8, IM-4, size and limit checks |
| `get_players(since)` | logged in | LB-2, LB-3 |
| `wb_start`, `wb_finish` | owner | WB-3 |
| `send_chat`, `get_chat(after)` | logged in | CH-1 to CH-3 |
| `post_event`, `get_events(after)`, `touch` | logged in | LB-4, LB-5 |
| `get_config` | logged in | settings and server time |
| `delete_me` (server) | owner | AC-15 |
| `admin` (server) | admin | AD-2, AD-3 |

`public_data` is built by the server from the save. The client cannot send it separately.

### 7.3 Security
| ID | Requirement |
|---|---|
| SE-1 | Row Level Security is on for every table. Players have no direct table writes and no reads of others' rows; they use the functions above. |
| SE-2 | Functions that run with extra rights take the player from the login token, never from a parameter, and use a fixed search path. |
| SE-3 | The game contains only the project URL and the **publishable** key, which are public by design. The **secret** key stays in Supabase server settings: never in the repository, the game, chat or screenshots. Use the new key types; the old `anon` / `service_role` keys are being retired. |
| SE-4 | Saves are limited to 300 KB (review in phase 0) and checked for type and range. Text from the server is escaped before it is shown. |
| SE-5 | Blocked players cannot use any function, even with an old login. |
| SE-6 | **Cheating:** the game runs on the player's device, so a skilled player can send a false result. Limits stop impossible values, not believable ones. Boards are for fun; the admin can remove a result. |
| SE-7 | Other GitHub Pages under the same account share browser storage with this game. Don't publish untrusted pages there. |

### 7.4 Privacy
Stored: player name, avatar, progress, chat for 24 hours, a short-lived hash of the internet address at registration, and the login logs Supabase keeps. No email, real name, birthday
or location is requested. The sign-in page links to a short notice. Choose the Supabase region closest to the players
(Singapore for the Philippines). If players include coworkers or minors, check company rules and local privacy law first.

### 7.5 When the database is down or paused
The game opens and plays for anyone already logged in, shows **Offline: saved on this device**, and sends everything later.
Register and first login show "The online service is not available. Try again later." The owner restores a paused project
in the Supabase dashboard. Normal weekly play should prevent pausing, but nothing on the Free plan guarantees it. The owner downloads
a database backup monthly.

## 8. Build order

Each phase ends with the tests passing. Nothing is pushed until the owner has tried it.

| Phase | Build | Done when |
|---|---|---|
| 0. Setup and checks | Supabase test project; confirm limits, AC-5, free server functions and a real save's size | No unknown can change the design |
| 1. Office guard | `online.ts` switch, hide folder buttons on Pages, OF tests | OF-1 to OF-7 pass |
| 2. Accounts | Tables, security rules, `register`, login, logout, delete | A new player logs in on two devices |
| 3. Sync | Save, merge, offline, backups, XP fix | Section 9 sync tests pass |
| 4. Fresh start | Hide backup loading online, separate slots, growth limits | IM-1 to IM-4 pass |
| 5. Players and boards | Public data, boards, last seen, results | Two accounts see each other, and no private data |
| 6. Chat | Send, read, limits, delete, mute | Server refuses bad messages |
| 7. World Boss and admin | Server clock, results, settings, admin screen | A normal account is refused every admin action |
| 8. Release | Live project, notice, real devices, version 5.4 | Owner approves, then push |

**Realistic goal for tomorrow: phases 0 to 3**, so a profile works on several devices. Phases 4 to 7 can be released later;
until each is done, its screens are hidden on Pages. Keep phases 1 to 3 unpublished until account deletion and admin
password reset work, even if the reset is done by a small owner-only script.

## 9. Acceptance tests

**Office**
1. Open the new build from a file and from a network folder: no request leaves the PC.
2. Two office PCs: login, sync, chat, boards, World Boss and master control work as before.
3. An office profile played in the new build still opens in build `b08e7c5`.

**Accounts and sync**
4. Register on a phone, play a game, log in on a computer: same level, XP and unlocks.
5. Play on two devices at once: no progress lost beyond the counter rule, and no extra XP or skill points.
6. Airplane mode: play, close, reopen, reconnect: progress arrives once.
7. Close the app during a save: no damaged or older profile.
8. Two accounts on one device: saves never mix.
9. Reset password: the old password and old sessions stop working.
10. Register with a used name, double-tap, and too many times: one account per try at most, and a clear message.

10a. With an office backup code or an old local profile on the device: the online account still starts empty, and the old profile is unchanged.

**Security** (direct calls with a normal login)
11. Reading another player's save, writing any table, using another `user_id`, every admin function: all refused.
12. A 2 MB save, wrong types, huge numbers, HTML in chat, 100 messages in a row: refused or limited.
13. The secret key is nowhere in the repository or the published files.

**Other**
14. Changing the phone's clock does not open the World Boss.
15. Paused project: the game still plays and later syncs.
16. Real devices: Android Chrome and iPhone Safari, in the browser and installed.

Automated: merge, XP and mode-switch tests in `tests/`, a fake server for browser tests, and security tests against the
test project. GitHub's test run never uses the live project.

## 10. Release and going back

1. Back up the office folder and keep the current build.
2. Publish to Pages first, and try it for a few days.
3. Copy the build to the office by hand only after tests 1 to 3 pass.
4. **Going back:** publish the previous commit. Local saves stay readable. Do not delete database data.

## 11. What the owner does

Before building:
- Create a free Supabase account. Do not add a payment card. The owner keeps its password, with two-step login on.
- Create two projects: **test** and **live** (the Free plan's two).
- Send only each project's **URL** and **publishable key**. Never the secret key or the database password.
- Pick who is admin.
- Have an Android phone and an iPhone or iPad ready, plus a copy of one long-played office backup for size checks.

During building: run the database scripts in the Supabase dashboard, or allow a logged-in tool on this PC to run them.

## 12. Sources

- Supabase API keys: https://supabase.com/docs/guides/api/api-keys
- Supabase Free plan (third-party): https://uibakery.io/blog/supabase-pricing and https://designrevision.com/blog/supabase-pricing
- Firebase pricing: https://firebase.google.com/pricing
- This repository: `src/share.ts`, `src/profile.ts`, `src/chat.ts`, `src/worldboss.ts`, `src/engine.ts`, `docs/SRD.md`

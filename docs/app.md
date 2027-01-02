# The Campus App

What it does, how the code is arranged, and what to know before changing it. Why it exists: [vision.md](vision.md). The database: [database.md](database.md).

It is made by students and is not an official university service.

## The five tabs

| Tab | What is there | Main files (`campus/app/`) |
| --- | --- | --- |
| **Home** | The day's sky and weather, the next exam, what is new, search | `app.js`, `sky.js`, `weather.js`, `find.js` |
| **Study** | Exam dates, complete guides, day plan, flashcards, tests, mind maps, outlines and old papers | `exams.js`, `learn.js`, `study.js`, `studio.js`, `quiz.js`, `mindmap.js`, `guides/` |
| **Explore** | Discussions, videos and reels about Pantnagar, clubs | `talk.js`, `watch.js`, `player.js` |
| **Market** | Things, skills and services; Wanted; shops with menus and an order list | `market.js`, `wanted.js`, `shops.js` |
| **People** | Messages, groups, finding people, colleges and departments | `hub.js`, `chat.js`, `people.js`, `ids.js` |

**Home differs by person.** Teachers, retired teachers, alumni and staff see their own first things and their own sections (`A.HOMES` in `logic.js`). Students, and anybody who has not said who they are, see the usual Home. Drivers go to the tuk-tuk.

Shared by all: `logic.js` (records on the phone and calculations), `cloud.js` (every request to the server), `cloudui.js` (sign-in, account, notices), `entry.js` (what opens without an account, the age question), `safety.js`, `team.js` and `usage.js` (for the people who run the app), `icons.js`, `art.js`, `style.css`.

## What is shared, and what stays on the phone

| Shared through the server | Only on this phone |
| --- | --- |
| Account and page, messages, groups, discussions, market, Wanted, shops, notices, surveys, feedback, outlines and papers given to everyone | Chosen exams, your own outlines and flashcards, gym notes, asks in Ask Pantnagar |
| Tuk-tuk rides ([tuktuk.md](tuktuk.md) says what is stored) | The demos: no dues, problem reports, tree tags, food waste, water reuse, bicycles |

**Backup** (under You) saves the phone's own records to a file. Clearing the browser deletes them.

## How the code works

- Plain JavaScript without a framework or a build step for the code. Each file adds to one object, `window.CampusApp` (`A` in the files). A screen is a function in `S`, named after its address: `S.market` is `#market`, `S["groups/id"]` is `#groups/<id>`. `page()` draws the heading and the body.
- The parts without screens (`logic.js`, `find.js`, `study.js` and others) run in Node too. That is how `tools/app.test.mjs` tests them.
- **What a person may read or change is decided in the database, never here.** Hiding a button protects nothing.
- Everything a person typed goes through `esc()` before it is drawn.
- `tools/make_site.mjs` puts all scripts and styles into one page, `site/app/index.html`. `sw.js` keeps that page for days without internet; the tuk-tuk map always comes from the network, because an old copy of a live map would mislead.
- Add a line to `SCREENS` in `find.js` for every new screen, or the search will not find it, and a line to **What is new**.

## Content to keep up to date

- **Exam dates** (`exams.js`): 668 course sittings from the university's final examination PDF for 2026-27, I Sem. `tools/exam_schedule.py` makes the file and stops if something does not add up. Student IDs, rooms and teachers are left out on purpose. Make it again every semester and whenever the university changes the schedule.
- **Links and phone numbers** (`services.js`): checked on 23 December 2026. The app only opens the university's pages. It never asks for a university password or card details, and must not start to.
- **Degrees and branches** (`who.js`): what people pick from when they register.
- **Study guides**: [how an outline becomes a guide](../campus/app/guides/README.md). They are written with AI help, and each one says whether a teacher or student has checked it.
- **Shops**: written down by the team after asking the owner. Opening hours are typed as text ("8 am to 9 pm, closed on Tuesday"); the app works out "Open now" from it (`A.readHours` in `shops.js`) and says nothing when it is not sure. The form shows what it understood. The app sends nothing to a shop: the student calls first, then reads out or sends the order.

## Accounts

- People register with a phone number and a PIN, with email and a password, or with Google. **No SMS is sent, so a phone number is not proven**; the same is true of an email that was only typed. Only Google accounts are proven.
- A phone number is stored as `91…@phone.pantnagar.invalid`, an address that can never get mail (`A.loginId`).
- There is no automatic way to reset a forgotten password yet: that needs the project's own email sender or paid SMS.
- Hostel groups ask for the student ID card. It is read on the student's own phone and the photo is not sent. The number comes from the barcode and is never typed; a photo without a student card in it is refused on the phone. What passes is a request: the team accepts or rejects it for men's hostels, the woman who looks after the group for a women's hostel. What depends on the card's format is in one place: `A.CARD` in `ids.js`.
- **Accounts only from 18.** The app asks for the month and year of birth before the name, the phone number and Google, together with the yes to the terms, on every way in (`#join`, `#driver`, "Continue with Google"). In the birthday month a person still counts as younger, because the day is not asked. The answer is worked out on the phone (`A.readAge` in `entry.js`); only "said 18 or older" and the yes with its version are kept (`agree`, table `agreements`). It is the person's word, not proof.
- Google makes an account as soon as somebody is back from it. Who says "I already have an account here" and has none is asked before anything else, and the empty account is deleted if they are younger (`S.agenew`).
- **Asking everybody who already has an account is built and switched off** (`A.AGE_ONCE` in `entry.js`): the day on which accounts of people under 18 close, and what happens to accounts that never answer, are not decided. Until then they are only asked for their yes to the terms, once for each version (`S.agree`, `A.TERMS` in `who.js`: change it together with the pages).

## Without an account

In the installed app and on a computer, the screens in `A.OPEN` (`entry.js`) open for everybody; `#guest` lists them. Everything else shows the welcome screen, also a new screen that nobody added to the list. Before you add one, check that it works without a login, sends nothing about the guest to our server (the crash alarm sends only which screen broke, without a person), and shows no person who uses the app. `tools/entry.test.mjs` holds the list a second time, on purpose.

What a guest chooses, such as exams and finished topics, stays on the phone and is still there after they make an account.

## Installing and alerts

- **A phone that opens the link in a browser sees only the install page** (`S.getapp` in `app.js`, since 29 December 2026). The app itself runs from its icon; on Android a link also opens the installed app. Emergency numbers and safety stay open without installing. A computer uses the app in the browser.
- Android: one button, "Install now", and no animation. Chrome allows its install question only after one tap and about 30 seconds on the page, so an early tap waits and says so. Other Android browsers are sent to Chrome.
- **iPhone: Apple allows no install button**, so the page shows where to tap (`film.js`); check those steps when a new iOS comes out. A link on an iPhone always opens the browser, also when the app is installed: Apple gives pages no way to know or to switch.
- On a computer the app asks to install at moments when it helps (`A.moment` in `app.js`, the words in `A.MOMENTS` in `logic.js`). At most once a day; after "Not now" that reason rests for a week; after three times it stops.
- Alerts are off until a person turns them on. They come for messages, posts in the person's groups and notices. They do **not** come for "your order is ready": shops have no way to say so yet. On iPhone alerts work only in the installed app.

## Two addresses

| Address | Used for |
| --- | --- |
| `pantnagar-io.github.io/Campus-App/` | The one to share. The bare address opens the app; `/#fly`, `/#walk` and `/#shop=…` open the 3D campus |
| `teerthasrirathod.github.io/gbpuat-pantnagar-digital-twin/app/` | Where the app began. Older links, QR codes and installed apps point here |

**Google login:** Supabase sends people back to the first address unless the other one is in its list (Authentication, URL Configuration, Redirect URLs). The first address hands such a login on to the second (`A.handOn` in `cloud.js`).

A browser treats them as two apps: logins, installed icons and alerts belong to one address. **So the old one must keep working, with the same version.** The [`pages`](../.github/workflows/pages.yml) workflow publishes the first. The second is a copy of the same files in the repository `teerthasrirathod/teerthasrirathod.github.io`, folder `gbpuat-pantnagar-digital-twin/`, and fetches them by itself, usually within an hour of a publish: [publishing.md](publishing.md#the-copy-at-the-older-address). Do not rename or move that repository, and do not make a new one called `gbpuat-pantnagar-digital-twin`: either would break the old links.

Changing the address again, for example to a domain of our own, means that people log in and install once more. Plan it as one move.

## The demos

They show an idea on one phone. No office is connected.

- **No dues** for Ph.D., Master's (PGS-13 Revised) and B.Tech. It can fill in the student's part of PGS-13 for printing; signatures stay empty. Real use needs student records and the university's authority.
- A tree tag's QR code holds the whole record in the link, so it can be read without a server. It also means a tag must be printed again when the record changes, and that anyone could print a false one. Tree IDs are random and do not depend on the twin's tree list.
- **Water:** used = residents × litres. Treated = used × share of bath and wash water × share recovered. Reused = the smaller of treated and what flushing and the garden need. 135 litres a person a day is a common Indian design figure; 60%, 80%, 30 litres and 4 litres per m² are starting guesses to replace with measurements. Residents are guessed at 12 m² of floor each, as in the Sandbox.
- **Food:** waste per person = (left in pots + plate waste) ÷ people. Next amount = (cooked − left in pots) ÷ people × people expected + 5%, from up to 21 latest meals.

## Publishing

1. `node --test tools/*.test.mjs`
2. `node tools/make_site.mjs`, then open `site/app/` on a phone-sized screen, light and dark.
3. Open a pull request to `main`. **App checks** has to be green, and somebody else reads the change.
4. Merge. The workflow tests again and publishes in a few minutes. The older address follows, usually within an hour. Open both.

The rules for `main` and what to do when something is stuck: [publishing.md](publishing.md).

## Making it a store app

| Way | What you get | Needs | Cost |
| --- | --- | --- | --- |
| **Install from the browser** (built) | Icon, full screen, opens without internet, on Android and iPhone | Publishing the site | None |
| **Android package of the site** (Trusted Web Activity) | An APK or a Play Store listing showing the same site; updates by itself | Android tools, a signing key, a check file at the root of the address the app is served from | Play Store developer fee, only for a listing |
| **Android app with native parts** (Capacitor) | The same screens, plus location that keeps working when a driver locks the phone | Android tools, a signing key, new code for background location, a privacy policy; Google reviews background location | As above |
| **iPhone app** | App Store listing | A Mac, an Apple developer account; Apple often refuses apps that only show a website | Apple's yearly fee |

Google Play asks for a page where people can delete their account without the app: [`delete-account.html`](https://pantnagar-io.github.io/Campus-App/delete-account.html), made from `campus/legal/`. Change it together with the privacy policy.

Suggested order: install from the browser now; a Capacitor app for **drivers** only if the field test shows that locked phones are the real problem.

## Logo and pictures

`icon-192.png` and `icon-512.png` are copies of the logo. `scene.jpg` (top of the home screen) and `og-poster.jpg` (the preview when the link is shared) are AI-made: the building follows CBSH and the statue follows the campus statue of Govind Ballabh Pant, but they do not stand together like this.

When the logo changes, give the icon files new names (now `logo-poster-192.png`, `logo-poster-512.png`) and update both manifests: Chrome updates an installed app's icon only when its address changes. The old `icon-*.png` names stay for phones that still ask for them.

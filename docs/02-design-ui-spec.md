# Kaun Kahan Baithega: design and UI spec

Dec 20, 2026 

## 1. Design direction

Kaun Kahan Baithega should feel like walking into a shaadi venue at night: a deep red carpet, gold zari glinting, marigold torans overhead, a band playing somewhere, and a chibi family that panics when Sharma uncle and Gupta ji end up at the same table. Festive and warm first, then quirky and funny, and always easy to use.

This is the design and UI companion to **Kaun Kahan Baithega: requirements and backend spec**. Every screen here calls the same 53 endpoints in section 4 of that document, so the frontend can be built on mocks while the backend is built in parallel.

### 1.1 Mood words

- **Shaadi velvet:** deep sindoor and lehenga reds as the canvas, never flat; a subtle brocade texture and vignette, like a venue carpet under warm light.
- **Zari gold:** thin, light gold line art (paisley, mandala corners, jharokha arches, toran strings) at low opacity, never heavy clip-art.
- **Chibi chaos:** the 8 family avatars react to everything: they cheer on success, sweat on clashes, run to their tables while the solver works.
- **Hinglish voice:** labels in English with a Hindi word or Devanagari flourish beside them (“Guests · मेहमान”); messages read like a cousin texting you.
- **Band baaja:** a spinning record jukebox on the side rail plays wedding-band style music, and the whole UI can react to its beat.

### 1.2 Principles

1. **Red is the room, cream is the paper.** Backgrounds are red; anything people read or edit sits on cream or ivory “invitation card” surfaces with gold borders, so long text never sits on red.
2. **Delight never blocks.** Every animation is under 600 ms (except the solving show), interruptible, and respects `prefers-reduced-motion`.
3. **The chibis carry emotion, the copy carries information.** A stressed chibi tells you something is wrong; the text says exactly what and the button says what to do.
4. **Nothing is ever lost.** A small save pill always shows the saving state (section 9 of this doc).
5. **Contrast stays AA.** Gold text only on red at 18 px+ bold; body text is dark maroon on cream (contrast above 10:1).

## 2. Design tokens

All tokens live in `apps/web/src/theme/tokens.css` as CSS custom properties and are mirrored in `tailwind.config.ts`, so no component hard-codes a colour, font or size.

### 2.1 Colours

| Token | Hex | Name | Use |
| --- | --- | --- | --- |
| `--kkb-velvet-900` | `#3E0610` | Kattha | Deepest shadow, vignette edges, side rail |
| `--kkb-velvet-800` | `#5C0A17` | Mehroon | Page background (lower) |
| `--kkb-velvet-700` | `#7A0E1A` | Sindoor | Page background (main) |
| `--kkb-velvet-600` | `#9B1B2A` | Lehenga | Raised red surfaces, hover on red |
| `--kkb-velvet-500` | `#B8283A` | Gulabi laal | Active states on red, focus glow inner |
| `--kkb-gold-500` | `#D4A64A` | Zari | Borders, icons, motif line art, primary button fill |
| `--kkb-gold-300` | `#F2D48A` | Halka sona | Gold text on red, highlights, shimmer |
| `--kkb-gold-700` | `#9C7422` | Purana sona | Gold text on cream, pressed button |
| `--kkb-cream-50` | `#FFF9EE` | Kagaz | Card and panel surfaces |
| `--kkb-cream-100` | `#FFF1D6` | Chandan | Table cells, inputs, secondary cards |
| `--kkb-cream-200` | `#F6E3BC` | Haldi-doodh | Dividers on cream, disabled fills |
| `--kkb-ink-900` | `#3A0D12` | Syahi | Body text on cream |
| `--kkb-ink-600` | `#7A4B4F` | Halki syahi | Secondary text on cream |
| `--kkb-marigold-500` | `#F4A300` | Genda | Warnings, warm-seat glow, toran flowers |
| `--kkb-rani-500` | `#E0457B` | Rani pink | Playful accent, selected chips, love lines in the Rishta Graph |
| `--kkb-mehendi-600` | `#4F7D3A` | Mehendi | Success, “pakka” stamp, rules confirmed |
| `--kkb-peacock-600` | `#16807A` | Mor | Info, links on cream, quiet-seat badge |
| `--kkb-clash-500` | `#FF5A36` | Mirchi | Clash “!” badge, hard-rule violations (with an icon, never colour alone) |
| `--kkb-frost-300` | `#9ED8F5` | Thand | Cold zones on the hall heatmap, sweat drops |

**Event accents** colour each event tab, its ribbon on cards and the hall canvas border:

| Event | Accent | Hex | Small motif on its tab |
| --- | --- | --- | --- |
| Haldi · हल्दी | Haldi yellow | `#F7C948` | Turmeric bowl |
| Mehendi · मेहंदी | Mehendi green | `#6B9B3A` | Henna hand |
| Dholki · ढोलकी | Dhol orange | `#F28C28` | Dholak |
| Sangeet · संगीत | Rani purple | `#A3449B` | Ghungroo |
| Cocktail | Peacock teal | `#1FA2A0` | Glass with a marigold |
| Shaadi · शादी | Zari gold on red | `#D4A64A` | Mandap |
| Reception | Midnight blue | `#2D3E8C` | Chandelier |
| Custom | Rose gold | `#D99A86` | Diya |

**Background recipe** (the “carpet”): `radial-gradient(ellipse at 50% 30%, #9B1B2A 0%, #7A0E1A 45%, #5C0A17 80%, #3E0610 100%)`, overlaid with the brocade tile `bg-brocade.svg` (a 160 px repeat of gold paisley and buti dots at 7% opacity) and a 3% film-grain PNG so the red never looks flat. On scroll, the brocade layer moves at 0.3× speed (subtle parallax; off in reduced motion).

### 2.2 Typography

Four Google Fonts, all with both Latin and Devanagari, loaded with `font-display: swap` and subset to Latin + Devanagari:

| Role | Font | Weights | Sizes (px / line height) | Where |
| --- | --- | --- | --- | --- |
| Display | **Rozha One** | 400 | 56/60, 40/46, 32/38 | Shaadi titles (“Riya ki Shaadi”), page heroes, big numbers |
| Quirky | **Yatra One** | 400 | 28/34, 22/28, 18/24 | Hindi flourishes beside labels, toast headlines, buttons with personality (“Bitha Do!”), stamps |
| Body and UI | **Mukta** | 400, 500, 600, 700 | 18/28, 16/24, 14/20, 12/16 | All body text, inputs, tables, menus |
| Handwritten | **Kalam** | 400, 700 | 18/26, 16/24 | Gossip notes, transcript cards, sticky notes on the Rishta Graph, the “\_\_\_\_\_” blank |

Rules:

- Every page title pairs English (Rozha One) with a Devanagari word in Yatra One, gold, 60% of the title size, beside or above it: “Guests” + "मेहमान", “Hall” + "मंडप", “Clashes” + "पंगे", “Seating” + "कौन कहाँ बैठेगा".
- Numbers in stats use Rozha One with tabular figures (`font-variant-numeric: tabular-nums`).
- Minimum body size 14 px; Devanagari gets +1 px and line height 1.6 so matras don’t clip.
- Language toggle (Hinglish / English) swaps copy strings, never fonts.

### 2.3 Motifs (all as inline SVG components in `src/ui/motifs/`)

| Motif | Component | Where | Treatment |
| --- | --- | --- | --- |
| Toran (marigold and mango-leaf string) | `<Toran />` | Top edge of every page header | Gold line art with marigold dots; sways 2° on page load |
| Mandala corner | `<MandalaCorner pos="tl" />` | Corners of cards, modals, empty states | 64–96 px, gold at 35% |
| Paisley (keri) | `<Paisley />` | Brocade tile, bullet markers, loader | Gold outline |
| Jharokha arch | `<Jharokha />` | Modal and drawer headers, the clash resolver frame | Cream fill, gold double outline |
| Diya | `<Diya />` | Text cursor in the “\_\_\_\_\_” blank, empty-state icon, loading | Flame flickers (CSS keyframes) |
| Kalash | `<Kalash />` | Save pill “saved” tick | Gold |
| Elephant pair | `<Haathi />` | Dashboard empty state, 404 | Facing each other, gold line art |
| Shehnai and dhol | `<Shehnai /> <Dhol />` | Jukebox, sound settings | Gold |
| Rangoli ring | `<Rangoli />` | Solve button halo, progress rings | Multi-colour, rotates slowly while solving |
| Gota-patti border | `<GotaBorder />` | Card borders (top and bottom bands) | 6 px repeating gold pattern |

### 2.4 Shape, spacing and depth

- **Spacing scale:** 4, 8, 12, 16, 24, 32, 48, 64 px. Page padding 32 px desktop, 16 px mobile.
- **Radii:** cards 20 px, buttons 999 px (pill), inputs 12 px, chips 999 px, avatars full circle, tables in the hall true shape.
- **Card (“invitation card”):** cream-50 fill, 1.5 px gold-500 border, inner 1 px gold-300 border inset 4 px (double frame), shadow `0 8px 24px rgba(62,6,16,0.45)`, optional mandala corners.
- **Elevation on red:** shadows are deep maroon, never grey: `rgba(30, 2, 8, 0.5)`.
- **Buttons:** primary = gold-500 fill, ink-900 text, Yatra One 18 px, inner highlight; secondary = transparent with gold border and gold-300 text on red, or ink text on cream; danger = mirchi outline with icon.
- **Focus ring:** 3 px gold-300 outline + 6 px velvet-500 glow, always visible on keyboard focus.
- **Breakpoints:** 1280+ full layout, 1024 compact panels, 768 tablet (side rail stays), < 768 mobile (rail becomes a bottom bar, jukebox becomes a floating button).

## 3. Chibi character system

Every guest is shown as one of 8 chibi avatars, head and torso, in Indian festive wear: big head, soft blush, small hands at the bottom edge. Each avatar ships in two expressions now (happy and stressed) as 512 × 512 transparent PNGs plus the source SVGs, in `apps/web/public/avatars/`.

### 3.1 The 8 avatars

| Key | Name in UI | Who | Outfit | Details that tell them apart |
| --- | --- | --- | --- | --- |
| `dada` | Dada ji | Elder man | Ivory kurta, wine Nehru jacket with gold buttons and zari dots | White receding hair, white mustache, round glasses, forehead lines |
| `dadi` | Dadi ji | Elder woman | Cream saree with gold border over a plum blouse | Grey bun, centre parting, glasses, red bindi, gold studs |
| `papa` | Papa / Chacha | Middle-aged man | Ivory kurta, teal Nehru jacket | Black hair greying at the temples, black mustache |
| `mummy` | Mummy / Chachi | Middle-aged woman | Rani-pink saree with gold border over an emerald blouse, gold necklace | Black bun, sindoor in the parting, big bindi, jhumkas |
| `ladka` | Bhaiya | Young man | Ivory sherwani with gold buttons and a rani-pink stole | Side-swept quiff |
| `ladki` | Didi | Young woman | Peacock-teal choli with gold work, pink dupatta, necklace | Long open hair, maang tikka, gajra, jhumkas |
| `munna` | Munna | Boy child | Yellow kurta, royal-blue Nehru jacket | Spiky tuft on top |
| `munni` | Munni | Girl child | Purple lehenga top with gold gota | Two pigtails with yellow bows, small bindi |

Outfits avoid deep red on purpose so every avatar stands out on the red background.

### 3.2 Expressions

| Expression | File suffix | Status | Used for |
| --- | --- | --- | --- |
| Happy | (none), e.g. `dadi.png` | Delivered | Default everywhere |
| Stressed | `_stressed`, e.g. `dadi_stressed.png` | Delivered | Clash toasts, violating guests on the board, clash resolver, error states |
| Cheering (closed happy eyes, open smile, arms up) | `_cheer` | To draw from the same SVG source | Solve success, all clashes resolved |
| Sleepy (closed eyes, “zzz”) | `_sleepy` | To draw | Empty states, idle jukebox |
| Talking (open mouth “o”) | `_talk` | To draw | Gup-Shup recorder, avatar of the gossip source |

The source generator `make_chibis.py` builds every avatar from shared parts (head, face, hair, outfit), so a new expression is one new `face()` branch. Keep the stressed set’s traits: wide white eyes with small pupils, raised slanted brows, wavy mouth, blue sweat drop at the right temple.

### 3.3 How avatars appear

| Context | Size | Extras |
| --- | --- | --- |
| Seat on a table (Seating Board) | 36 px | Ring in the side colour (ladkewale = peacock, ladkiwale = rani pink, both = gold); small icons for wheelchair, warm, quiet needs |
| Unseated tray and guest list rows | 40 px | Name under it in Mukta 12 px |
| Guest drawer and avatar picker | 96 px | Picker shows all 8 in a 4 × 2 grid, the selected one bounces |
| Clash toast | 56 px | Stressed version + a red “!” bubble at top right |
| Clash resolver | 120 px | The two (or more) clashing guests face each other with a lightning zigzag between |
| Dashboard shaadi card | 72 px | The `coverAvatar` peeking over the card’s top edge |
| Solving show | 28 px | Run animation (squash and stretch hop) from the tray to their table |

**Initials fallback:** if an image fails to load, show a gold circle with the guest’s initials in Yatra One.

**Accessibility:** every avatar has `alt` = guest name + avatar label (“Kamla Devi, Dadi ji”); expression changes are also announced in text (the toast copy), never by the face alone.

The preview below shows all 8 in both expressions on the Sindoor background.

![The 8 chibi avatars, happy and stressed, on the Sindoor background](../assets/avatars/avatar_preview_sheet.png)

## 4. App shell: side rail, jukebox, navigation

Every screen inside a shaadi sits in one shell: a 72 px side rail on the left, a header with the toran, the shaadi title and the save pill, a row of event tabs, and the content area. Toasts rise from the bottom right.

*Diagram: Every wedding screen shares one shell (app shell layout · rail, header, event tabs, content, toast)*

The jukebox lives at the foot of the rail and keeps playing across every route, because the shell never unmounts.

### 4.1 Side rail (72 px, velvet-900 with a 1 px gold-500 right edge)

Top to bottom:

| # | Icon (gold line art) | Label on hover (tooltip, Yatra One) | Route | Notes |
| --- | --- | --- | --- | --- |
| 1 | KKB monogram: a gold "क" inside a paisley | Saari Shaadiyan | `/` | Back to the dashboard |
| 2 | House with toran | Ghar · Overview | `/shaadi/:wid` | Wedding Home |
| 3 | Two chibi heads | Mehmaan · Guests | `/shaadi/:wid/guests` | Badge: pending RSVPs for the current event |
| 4 | Microphone with a speech bubble | Gup-Shup · Gossip | `/shaadi/:wid/gossip` | Badge: proposed rules waiting |
| 5 | Scroll with a seal | Niyam · Rules | `/shaadi/:wid/rules` |  |
| 6 | Mandap outline | Mandap · Hall | `/shaadi/:wid/:event/hall` |  |
| 7 | Round table with chairs | Kaun Kahan Baithega · Seating | `/shaadi/:wid/:event/seating` | The main screen |
| 8 | Two sparks clashing | Pange · Clashes | `/shaadi/:wid/clashes` | Mirchi badge with count; pulses when a new clash arrives |
| — | (spacer) |  |  |  |
| 9 | Gear | Settings | `/settings` |  |
| 10 | Jukebox record | Band Baaja | (opens tray) | See 4.2 |

Active item: a gold-300 pill behind the icon and a small marigold dot to its left; switching items slides the pill (spring, 250 ms). Hover: icon lifts 2 px and its gold brightens.

### 4.2 Jukebox (“Band Baaja”)

- **Closed state:** a 48 px vinyl record (black with gold grooves, label in rani pink with a tiny dhol) and a gold tonearm. While playing, the record spins at 33⅓ rpm (1.8 s per turn) and three gold music notes float up every few seconds. Paused: the tonearm lifts off (rotate 18°, 300 ms) and the record slows to a stop over 600 ms (ease-out), not instantly.
- **Open state:** clicking it slides a 300 px tray out of the rail (cream card, jharokha top): track title (Latin) + `titleHi` (Devanagari, Yatra One), mood chip, play/pause, previous, next, a volume slider styled as a shehnai, and mood tabs (Baraat, Sangeet, Shehnai, Mehendi). A **“Band wale ko bulao”** toggle replaces the record with a tiny animated band (dhol, trumpet, shehnai players as 24 px chibis bobbing to a 120 bpm beat).
- **Beat sync (fun, optional):** with the Web Audio API `AnalyserNode`, the toran flowers on the header pulse on kick beats (scale 1.0 → 1.06). Off in reduced motion.
- **Persistence:** track, position, volume and mood are saved in UI state (backend section 9); after a reload the jukebox shows the same track paused at the same second (browsers block autoplay, so the first play needs a click; show a small “▶ Phir se bajao?” bubble).
- **Sources:** `GET /v1/tracks` for the MVP is replaced by a static file: 4–6 royalty-free MP3s in public/tracks/ listed in public/tracks/tracks.json (shape in spec section 4.3, item 53), played with a plain \<audio> element. No API call, no login, and the demo video stays safe from copyright claims. A Spotify playlist embed is the stretch upgrade. Default volume 40%; muted if the user turned sounds off.
- **Keyboard:** `M` mutes, `Space` on the focused record plays/pauses.

### 4.3 Header

- Toran across the full width (sways 2° left-right once on route change, 800 ms, ease-in-out).
- Shaadi title in Rozha One 32 px gold-300 (“Riya ki Shaadi”); click to rename inline (it becomes the “\_\_\_\_\_ ki Shaadi” blank again).
- Breadcrumb under it in Mukta 13 px: event · screen.
- **Save pill** at the right: “Sambhal liya” with a kalash tick when saved; “Save ho raha hai…” with a tiny spinning diya while the queue drains; “Offline, baad mein save hoga” in marigold when offline; “Dikkat! Phir se try karein” with a retry link on errors.
- Search (⌘K / Ctrl K): command palette to jump to any guest, table, rule or screen.

### 4.4 Event tabs

Pills in each event’s accent colour with its motif icon and Devanagari label under the Latin one. The active tab is filled; others outlined. A “+” pill opens the Add Event sheet. Tabs can be dragged to reorder (route 12). Switching events keeps the same screen (Hall stays Hall) and plays a quick curtain wipe (velvet-600 panel slides left to right, 280 ms). Each tab shows a tiny progress ring (seated %) and a mirchi dot when that event has open clashes.

### 4.5 Mobile (< 768 px)

The rail becomes a bottom bar with 5 items (Ghar, Mehmaan, Seating, Pange, More); the jukebox becomes a 56 px floating record at bottom right above the bar; event tabs scroll horizontally.

## 5. Screen list

The app has 20 screens and 9 overlays. Route numbers in the last column refer to the endpoint list in section 4.2 of the requirements spec.

### 5.1 Screens

| ID | Screen | Hindi title | Route | Purpose | API routes |
| --- | --- | --- | --- | --- | --- |
| S0 | Splash | शहनाई गरम हो रही है | (boot) | Load fonts, restore state, check health | 1, 2 |
| S1 | Sign in / Sign up | स्वागत है | `/login` | Cognito email + password, Google | Cognito |
| S2 | Shaadi Dashboard | सारी शादियाँ | `/` | All weddings as invitation cards | 4, 8, 9 |
| S3 | New Shaadi (“\_\_\_\_\_ ki Shaadi”) | नई शादी | `/new` (modal over S2) | Fill the blank, pick date, city, sides, events | 5 |
| S4 | Wedding Home | घर | `/shaadi/:wid` | Event timeline, progress, to-dos, open clashes | 6, 7, 10 |
| S5 | Event setup sheet | नया समारोह | (sheet over S4) | Add or edit an event, duplicate one | 11–14 |
| S6 | Mehmaan List | मेहमान | `/shaadi/:wid/guests` | Guest table with avatars, filters, per-event RSVP | 15, 19, 20, 23, 24 |
| S7 | Guest drawer | मेहमान का ब्योरा | (drawer over S6) | Add or edit one guest, avatar picker, needs, aliases | 16, 19 |
| S8 | Bulk add and CSV import | सबको एक साथ जोड़ो | `/shaadi/:wid/guests/import` | Paste names or upload CSV, map columns, preview | 16–18 |
| S9 | Khandaan (families) | ख़ानदान | `/shaadi/:wid/families` | Group guests into families, set keep-together | 21, 22 |
| S10 | Gup-Shup (gossip box) | गपशप | `/shaadi/:wid/gossip` | Record or type gossip; see transcript and proposed rules | 33–36, 30, 32 |
| S11 | Niyam Ledger and Rishta Graph | नियम | `/shaadi/:wid/rules` | All rules as cards or as a relationship graph | 28–31 |
| S12 | Mandap (Hall Designer) | मंडप | `/shaadi/:wid/:event/hall` | Draw tables and features, see warmth and noise | 25–27 |
| S13 | Seating Board (main) | कौन कहाँ बैठेगा | `/shaadi/:wid/:event/seating` | Tables with avatars, unseated tray, solve, drag, notify, lock | 38, 39, 41, 42, 44, 45 |
| S14 | Late Arrivals | देर से आए मेहमान | `/shaadi/:wid/:event/late` (panel over S13) | Quick-add a family that just RSVP’d, then repair | 16, 24, 38 |
| S15 | Diff view | क्या बदला | `/shaadi/:wid/:event/diff/:pid` | What moved between two plan versions | 46 |
| S16 | Pange Centre (clash list) | पंगे | `/shaadi/:wid/clashes` | All open and resolved clashes | 47 |
| S17 | Clash Resolver | पंगा सुलझाओ | `/shaadi/:wid/clashes/:clid` | One clash, the guests and rules involved, fix options | 48–50 |
| S18 | Plan history | पुराने प्लान | `/shaadi/:wid/:event/plans` | Versions, activate, compare | 40, 43 |
| S19 | Export and share | भेजो | `/shaadi/:wid/:event/export` | Seating chart PDF, table cards, CSV, WhatsApp texts; notify | 44, 51, 52 |
| S20 | Settings | सेटिंग्स | `/settings` | Sound, motion, language, account, auto-confirm | 2, 3 |

### 5.2 Overlays and states

| ID | Overlay | Shown on | Purpose |
| --- | --- | --- | --- |
| O1 | Clash toast | Any screen | Stressed chibi + “!” + quirky line + “Suljhao →” to S17 |
| O2 | Success toast | Any screen | Cheering chibi + message (e.g. “Sab baith gaye!”) |
| O3 | Solving show | S13, S14 | Full-board animation while a job runs, with progress |
| O4 | Ambiguity sheet (“Kaunse Gupta ji?”) | S10 | Pick which guest a mention means |
| O5 | Rule editor | S10, S11, S17 | Create or edit one rule in plain language |
| O6 | Confirm dialog | Anywhere destructive | Jharokha-framed confirm with the exact consequence |
| O7 | Command palette | Anywhere (⌘K) | Jump to guest, table, rule, screen |
| O8 | Jukebox tray | Anywhere | Player controls (section 4.2) |
| O9 | Version conflict notice | Anywhere | “Kisi aur ne badal diya” with “Naya dekho” |
| — | Empty, loading, error and 404 states | Every screen | Section 6.21 |

### 5.3 Main path through the screens

1. S2 Dashboard → S3 “\_\_\_\_\_ ki Shaadi” → S4 Wedding Home.
2. S6 Guests (or S8 import) → S7 per guest when needed → S9 Families.
3. S10 Gup-Shup → confirm rules → S11 to review.
4. S12 Hall for the first event.
5. S13 Seating → “Bitha Do!” → O3 → plan, or O1 clash toast → S17 → back to S13.
6. S19 Export and notify.
7. Later: RSVP change → banner on S13 → S14 Late Arrivals → repair → S15 Diff.

## 6. Screen-by-screen descriptions

Each screen below lists its layout, components, interactions and states. Measurements are for a 1440 × 900 desktop; the layout grid is 12 columns with 24 px gutters inside the content area.

### 6.0 S0 Splash

- Full red carpet background. Centre: the jukebox record (160 px) spinning, tonearm drops in at 300 ms. Under it in Yatra One 28 px gold-300: “Shehnai garam ho rahi hai…” (cycles every 1.2 s through “Kursiyan gin rahe hain…”, “Rishtedaaron ki list bana rahe hain…”, “Sharma uncle ko dhoondh rahe hain…”).
- Toran drops from the top edge on entry (translateY −60 → 0, spring).
- Ends as soon as fonts, the UI state and the cached snapshot are ready (target < 800 ms; never longer than 2.5 s, then continue in the background).

### 6.1 S1 Sign in / Sign up

- Centred invitation card (440 px) inside a jharokha arch, mandala corners. Heading “Swagat hai · स्वागत है” in Rozha One + Yatra One.
- Fields: email, password (show/hide eye shaped like a paisley), “Continue with Google”. Toggle link “Naya account banao”. Sign-up adds name and a verification code step (6 boxes styled like diya bases; each fills with a flame when typed).
- Left of the card (desktop only): a chibi family group (all 8, 64 px) waving; the dadi chibi blinks every 4 s.
- Errors inline under fields in mirchi with an icon (“Password galat hai, ek baar aur?”).

### 6.2 S2 Shaadi Dashboard

- Header: “Saari Shaadiyan · सारी शादियाँ” + the user’s avatar menu.
- Grid of **invitation cards** (3 per row, 360 × 240 px): cream card with gota border, the cover chibi peeking over the top edge, title “Riya ki Shaadi” in Rozha One 28 px maroon with a gold flourish underline, date and city in Mukta, a row of event pills (accent colours), and stats: guests, seated %, open clashes (mirchi “!” if any). Hover: card tilts 2° in 3D towards the cursor, a gold shimmer sweeps across (600 ms), the cover chibi pops up 6 px. Click: card flips (rotateY 180°, 450 ms) into the Wedding Home transition.
- First card is always **“+ Nayi Shaadi”**: dashed gold border, an empty “\_\_\_\_\_ ki Shaadi” in Kalam with a blinking diya cursor, sparkle on hover.
- Card menu (⋯): Rename, Duplicate as template, Delete (O6 confirm: “Riya ki Shaadi hamesha ke liye hata dein? 7 din tak wapas la sakte hain.”).
- Empty state (no shaadis): two gold elephants facing each other over the + card, text “Abhi tak koi shaadi nahi. Pehli shaadi kiski hai?”
- Sorting: upcoming date first, then recently edited.

### 6.3 S3 New Shaadi (“\_\_\_\_\_ ki Shaadi”)

A modal (640 px) in a jharokha frame. Step 1 is the hero interaction of the whole app.

**Step 1, the blank:** one huge line centred: `[ _______ ] ki Shaadi` in Rozha One 48 px. The blank is an inline input with a Kalam font, a gold dashed underline and a diya flame as cursor. As the user types, “ki Shaadi” slides right to make room, and the underline turns solid gold. Placeholder cycles names every 2 s: “Riya”, “Kabir aur Meera”, “Pinky”, “Bunty”. Empty submit shakes the blank and the diya flickers: “Kiski shaadi hai? Naam toh likho!” If the user types “Riya ki Shaadi” in full, strip the suffix silently.

**Step 2, details:** date (calendar styled as a panchang card), city, side labels (“Ladkewale: \_\_\_\_\_ parivaar”, “Ladkiwale: \_\_\_\_\_ parivaar”), cover chibi picker (8 avatars).

**Step 3, events:** toggle chips with the event motif and accent: Haldi, Mehendi, Dholki, Sangeet, Cocktail, Shaadi, Reception, + Custom. Default selected: Haldi, Mehendi, Sangeet, Shaadi, Reception. Each chip pops with a tiny confetti of its own colour when selected.

**Create:** primary button “Shaadi Pakki Karo!” → `POST /weddings` (route 5) → a red-ink "शुभ विवाह" stamp thumps onto the modal (scale 1.6 → 1, rotate −8°, 300 ms) with marigold petal confetti, then route to S4. Steps show as three diya icons at the top (lit = done). The draft is kept in UI state if the modal is closed halfway.

### 6.4 S4 Wedding Home

- **Hero:** title, date countdown (“Shaadi mein 56 din”) in Rozha One, sides labels with their colours.
- **Event timeline:** a horizontal string of event cards connected by a toran line, in date order. Each card: accent colour band, motif, label + Devanagari, date, three mini stats (attending, seated %, clashes) and a progress ring. Click → that event’s Seating Board.
- **“Aage kya karna hai” checklist** (to-dos generated from state): “14 mehmaanon ka RSVP baaki”, “3 niyam pakke karne hain”, “Sangeet ka hall abhi khaali hai”, “1 panga suljhana hai”. Each links to its screen. Done items get a mehendi-green tick and strike through.
- **Family strip:** a row of all guests’ avatars at 28 px (overflow “+82”), grouped by side, as a quick visual of the wedding’s size.
- **Recent gossip:** last 3 notes as Kalam sticky notes.

### 6.5 S5 Event setup sheet

Bottom sheet (desktop: right drawer 420 px). Fields: type (chips), label (prefilled), Devanagari label (prefilled, editable), date, start time, “Seat maybes too” toggle, “Copy hall and RSVPs from” select (route 14). Delete event button (O6 confirm, lists what will be lost: layout, plans).

### 6.6 S6 Mehmaan List

- **Toolbar:** search (by name or alias), filter chips (Ladkewale, Ladkiwale, Family ▾, Age ▾, Needs ▾, RSVP for current event ▾), view toggle (Table / Cards), “+ Mehmaan” primary, “Sabko ek saath” (S8) secondary.
- **Table view:** cream table with sticky header. Columns: avatar (40 px) + name + aliases (small, ink-600), relation, side (coloured pill), family, needs (icons: wheelchair, warm flame, quiet ear, exit door), then one RSVP column per event with a tri-state pill (✓ haan / ✗ nahi / ? shayad / … pending) that cycles on click (route 24, debounced 400 ms). Row hover lifts the row and the avatar waves (one-time hand rotate).
- **Cards view:** 6-up grid of guest cards with 72 px avatars, useful on tablets.
- **Bulk select:** checkbox column; bulk bar slides up from the bottom: set RSVP for event, set family, set side, delete.
- **Counters** above the table per current event: Invited, Haan, Nahi, Pending, as four small rangoli rings.
- Empty state: sleepy munna chibi: “Mehmaan list khaali hai. Pehle kisko bulaana hai?”

### 6.7 S7 Guest drawer

Right drawer 480 px, jharokha header with the chosen avatar at 96 px.

- Name; aliases as chips (“+ Naam jo ghar wale bulaate hain” helper: “Bade Mama, Pinky, Sharma uncle”); relation; side (segmented: Ladkewale / Ladkiwale / Dono); family (combobox with create); age group (segmented: Bade buzurg / Adult / Young / Bachcha) which **auto-selects the avatar** pair; gender (f / m / other) refines it.
- **Avatar picker:** 4 × 2 grid of the 8 chibis; selected one bounces and gets a gold ring; hovering any avatar previews its stressed face for a fun beat.
- Needs toggles with icons and plain words: “Wheelchair”, “Garmi chahiye (warm seat)”, “Shor se door (quiet seat)”, “Darwaze ke paas (near exit)”. Elders get warm and quiet pre-switched on with a note “Buzurgon ke liye pehle se on”.
- RSVP per event (pills), diet, phone, notes.
- Rules involving this guest listed at the bottom as small cards with links to S11.
- Save on every change (autosave, no Save button); “Hatao” (delete) at the bottom with O6 confirm.

### 6.8 S8 Bulk add and CSV import

Two tabs. **Paste:** a Kalam textarea “Ek line mein ek naam: Kamla Devi (Nani), Ladkiwale”; parsed live into preview chips with inferred avatar. **CSV:** drop zone shaped like a gift box (lid pops open on drag-over), then column mapping (auto-detected, dropdowns to fix), preview table with row errors in mirchi, “Sabko jodo” button (route 18 commit). Progress shows avatars dropping into a basket.

### 6.9 S9 Khandaan

Families as cards in a masonry grid: family name, side colour band, member avatars in a cluster (head of family larger, with a tiny pagdi or dupatta badge), keep-together control (segmented: Zaroor saath / Ho sake to saath / Koi baat nahi). Drag an avatar from “Bina khandaan” (unassigned) column onto a family card to add (card bulges to accept). “+ Naya khandaan”.

### 6.10 S10 Gup-Shup (gossip box)

**Free plan note:** Amazon Transcribe is not on the AWS Free plan, so the recorder transcribes in the browser with the Web Speech API (`SpeechRecognition`, `lang: "hi-IN"`, interim results shown live as Kalam text while she speaks) and submits the final text as text gossip (route 34, `kind: "text"`). Skip routes 33 and the S3 upload. Browsers without `SpeechRecognition` (Firefox) show only the text box with a line: "Is browser mein awaaz nahi chalegi, likh ke batao".


Two columns.

**Left (5 cols): the recorder.** A big round mic button (120 px) inside a rangoli ring, label “Gup-shup shuru karo” in Yatra One. Hold to record or tap to toggle; while recording, the ring turns into a live waveform of 32 gold bars around the circle, a timer counts up (max 5:00), and a talking chibi (the selected “gossip source” avatar, default mummy) bobs. Below: “Ya likh ke batao” textarea in Kalam with an example placeholder: “Sharma uncle ko Gupta ji se door rakhna…”. Scope selector: “Sab functions” or pick events. Send button “Bhejo”. Flow: route 33 → PUT to S3 → route 34 → poll route 36 every 1.5 s. Status shows as three steps with icons: “Sun rahe hain” (ear) → “Samajh rahe hain” (thinking chibi) → “Ho gaya”.

**Right (7 cols): the result.** Transcript card in Kalam on a sticky-note yellow, Devanagari and Latin toggle; recognised names are highlighted as chips with their avatars inline (the highlight sweeps in left to right). Below it, **proposed rule cards**, one per rule:

- Card layout: the involved avatars (two facing each other for apart/together, one plus a feature icon for feature rules), the rule in plain Hinglish (“Sharma uncle aur Gupta ji alag tables par”), strength chip (Zaroori / Ho sake to + weight slider), the source quote in Kalam with quote marks, confidence as a 5-diya meter.
- Actions: “Pakka” (green), “Badlo” (opens O5 editor), “Nahi” (reject). Pakka thumps a green "पक्का" stamp on the card, then it slides into a “Pakke niyam” stack; Nahi crumples the card (scale + rotate + fade, 350 ms) into a small dustbin icon.
- “Sab Pakka” button above the list (route 32).
- Cards blocked by an ambiguity are greyed with a banner “Pehle batao kaunse Gupta ji?” that opens O4.
- Duplicate cards show “Pehle se pata tha” ribbon; contradicting cards show both rules side by side with “Kaunsa sahi hai?”.

**O4 Ambiguity sheet:** title “Kaunse Gupta ji?” with the quote, candidate guests as large avatar cards (name, relation, family, side) and two extra cards: “Naya mehmaan banao” (pre-filled) and “Chhodo”. Picking one plays a small “ding” and the blocked card un-greys. Note at the bottom: “Agli baar yaad rahega” (alias is learned).

**History:** past notes listed under the recorder as small cassette-tape icons with date, duration, number of rules; click to reopen.

### 6.11 S11 Niyam Ledger and Rishta Graph

Toggle at the top: **Ledger** | **Rishta Graph**.

- **Ledger:** rule cards in a list grouped by type (Door rakho, Saath bithao, Garmi/Shor, Accessible, Fixed table), filters (event, strength, source, status), each card editable inline (strength, weight, scope) and with source (“Mummy ki gup-shup, 12 Dec” link to the note). “+ Naya niyam” opens O5.
- **Rishta Graph:** force-directed graph (d3-force) of guests with rules. Nodes are avatars (32 px) grouped by family halos (soft gold circles). Edges: `together` = rani-pink curved line with a small heart; `apart` = mirchi jagged lightning line; feature rules = dotted line to a feature icon node (heater, speaker). Hard edges thick, soft edges thin and dashed. Hover a node: its edges glow and others fade to 20%. Drag nodes; double-click opens the guest drawer. Click an edge: rule card popover. Legend in the corner.
- **O5 Rule editor:** a sentence builder: “\[avatar picker\] ko \[avatar picker\] se \[door / saath\] \[zaroor / ho sake to\] bithana, \[sab functions / Sangeet…\] mein”. Feature variant: “\[guest\] ko \[heater / DJ / darwaza…\] ke \[paas / door\]”. A live preview line in plain English under it.

### 6.12 S12 Mandap (Hall Designer)

- **Canvas (centre, 9 cols):** the hall as a cream floor with a faint 1 m grid and a carpet runner down the middle; scale bar; zoom (wheel / pinch, 25–300%), pan (space + drag). Tables drawn to scale: round (circle with chair dots), rect (long), sofa (curved). Each shows label and capacity. Features as icons: heater (angithi with flickering glow), bonfire, door (arc), open side (dashed wall), AC vent, stage, DJ speaker (vibrating rings), buffet, ramp, washroom, mandap.
- **Palette (left, 2 cols):** draggable items in two groups, “Tables” and “Cheezein” (features). Drag onto the canvas: item follows the cursor with a shadow, snaps to the grid (0.5 m), drops with a squash bounce.
- **Inspector (right, 3 cols):** selected item’s properties (label, shape, capacity slider 2–20, accessible toggle, reserved for), plus computed warmth, noise and distance to exit as three small meters.
- **Heatmap toggles** at the top: “Garmi” (warmth) and “Shor” (noise). Warmth paints the floor with a smooth gradient (frost blue → cream → marigold → deep orange) computed client-side with the same formula as the backend (section 6.1 of the spec) for instant feedback while dragging; route 27 confirms after drop. Noise paints purple rings. Tables get a badge: “Garam” flame, “Shaant” ear, “Exit ke paas” door.
- **Hall settings:** width, height, indoor/outdoor toggle (outdoor lowers base warmth and the canvas shows a starry night border).
- **Quick fill:** “Auto tables lagao” places N round tables of 10 in a grid avoiding features (for speed in demos).
- Undo/redo (⌘Z / ⇧⌘Z), multi-select with marquee, duplicate (⌘D), delete (Backspace), arrow keys nudge 0.1 m.
- Changes autosave (route 26, debounced 800 ms). If the save returns `affectedPlans`, a marigold banner: “Is badlaav se 3 mehmaanon ki shart toot rahi hai. Seating mein dekho →”.

### 6.13 S13 Seating Board (main screen)

The screen that gives the app its name. Title “Kaun Kahan Baithega?” with the Devanagari "कौन कहाँ बैठेगा?" in Yatra One.

- **Board (centre):** the hall layout from S12 (read-only geometry, dimmed features), each table showing its guests as 36 px avatars on its chairs, a fill counter (“8/10”) and badges (warm, quiet, accessible). Tables with a violation get a mirchi outline and a small “!”; the violating avatars switch to the stressed face.
- **Unseated tray (left, 280 px):** attending guests with no seat, grouped by family, as avatar chips; count in the header (“12 mehmaan khade hain”). Empty tray shows a happy munni: “Sab baith gaye!”
- **Top bar actions:** primary **“Bitha Do!”** (fresh solve) in a rangoli halo; **“Repair”** (only when the plan is stale); plan version chip (“Plan v3 ▾” → S18); score meter (“Khushi 87%”, a bar of marigolds filling); filters (highlight a family, a side, guests with needs); “Notify” and “Export”.
- **Drag and drop:** pick an avatar (it lifts, grows 1.15×, legs wiggle), hover a table (table glows gold if allowed; table shakes and glows mirchi if full or if a hard rule would break, with a tooltip saying which rule). Drop: avatar lands with a squash bounce. Drop on a forbidden table is still allowed (except full) and immediately fires the clash toast (O1) because the backend turns it into a clash (route 42).
- **Guest popover (click an avatar):** name, relation, needs, rules involving them, actions: Lock (padlock, gold), Mark pakka (green tick: means told), Move to…, Open in drawer. Locked avatars show a tiny padlock; pakka avatars a tiny green tick.
- **Table popover (click a table):** guest list in seat order, warmth/noise meters, “Is table ko lock karo”, “Khaali karo”.
- **Stale banner:** when RSVPs changed after the plan (route 24 `planStale`), a toran-edged banner slides down: “Bua ki family aa gayi! 7 naye mehmaan. Repair karein?” with Repair (primary) and Fresh solve (secondary, warns “20 pakke mehmaan hil sakte hain”).
- **Empty states:** no hall yet → “Pehle mandap sajao” with a button to S12; no guests attending → link to S6.

**O3 Solving show:** the board dims to 60%, all unseated avatars line up in the tray and, as progress ticks (route 39), hop one by one along curved paths to their tables (staggered 30 ms, max 2 s total for the animation, then remaining guests appear at once). Top centre: a rangoli spinner with the stage text (“Niyam check kar rahe hain” → “Kursiyan baant rahe hain” → “Sambhal ke rakh rahe hain”) and the percentage. A small band of 3 chibi musicians plays during the solve if the jukebox is on. On `succeeded`: cheering chibis, marigold petals fall for 1.5 s, success toast with the job message. On `infeasible`: avatars that hopped bounce back into the tray, the stressed chibis appear, and O1 fires.

### 6.14 S14 Late Arrivals

Slide-over panel (520 px) from the right on S13, title “Der se aaye mehmaan · देर से आए”. Two ways: pick existing guests whose RSVP is pending/no and flip them to Haan, or quick-add a new family (family name, number of people, then a row per person with name and age group; avatars auto-assigned). “Ek hi khandaan, saath bithana zaroori” toggle on by default. Primary: “Jagah banao” → route 24 then route 38 with `mode: repair` → O3 → S15 Diff opens automatically.

### 6.15 S15 Diff view

Split view: before (left, faded) and after (right) boards at 50% scale, or an overlay mode. Moved guests are highlighted with a dotted rani-pink trail from old seat to new seat, animated once (800 ms). New guests sparkle in gold. Unchanged tables are dimmed. Summary card at the top in Rozha One: “Sirf 3 tables hile” with chips: “7 naye”, “4 hile”, “0 pakke hile”. If any notified guest moved: list them with a “Inko phir se batao” button (prepares WhatsApp texts in S19). Actions: “Theek hai” (keep) or “Wapas purana” (activate the base plan, route 43).

### 6.16 S16 Pange Centre

List of clash cards, open first: stressed avatars of the involved guests, headline in Yatra One, kind chip, event chip, detected time, “Suljhao →”. Resolved clashes collapse into a “Suljhe hue” section with a green stamp. Empty state: two chibis shaking hands: “Koi panga nahi! Sab khush.”

### 6.17 S17 Clash Resolver

The problem-solving page the clash toast leads to. Framed in a big jharokha.

- **Top: the faceoff.** The clashing guests’ stressed avatars at 120 px, facing each other, a mirchi lightning zigzag between them pulsing, and a big “!” bubble. For feature clashes, the guests line up on one side and the heater/table icon on the other with a “sirf 10 jagah” counter.
- **Headline** in Yatra One 28 px (from the API), explanation in Mukta below.
- **“Kyun hua?”** (why): the conflicting rules as cards, each with its source quote and who said it; a tiny graph for chains (“Pinky ❤ Bunty ❤ Rinku, par Pinky ⚡ Rinku”).
- **“Kaise suljhayein?”** (fix): option cards from the API, the recommended one with a gold “Sujhaav” ribbon. Each card states the exact effect and its cost (low/medium as 1–2 diyas). Choosing one previews the effect where possible (e.g. a ghost heater on a mini hall map).
- **Apply:** “Yeh karo” + checkbox “Aur seating bhi theek kar do” (`thenRepair`, on by default) → route 49. On success the avatars’ faces switch from stressed to happy, the lightning fades into a small heart or handshake (500 ms), a green "सुलझ गया" stamp lands, then route back to S13 with the repair job running.
- “Abhi rehne do” (ignore; soft clashes only) and “Khud theek karunga” (go to the board with the guests highlighted).

### 6.18 S18 Plan history

Vertical timeline of plan versions (newest on top): version chip, origin icon (solver, repair, manual hand), time, score, moved count. Actions per version: View, Compare with current (S15), Make current (O6 confirm). The current version wears a small gold crown.

### 6.19 S19 Export and share

Four big cards: **Seating chart PDF** (preview thumbnail of the hall with names), **Table cards** (printable tent cards, one per table, with the table name in Rozha One and guest list), **CSV**, **WhatsApp messages** (a list with one message per guest: “Namaste Kamla ji! Riya ki Shaadi ke Sangeet mein aapki jagah Table Gulab par hai. Heater ke paas! 🙂” with Copy buttons and “Sab copy karo”). Generating shows a printing-press animation (route 51, poll 52). Notify section: “Inko bata diya” bulk action (route 44) which turns their avatars’ pakka ticks on and explains that the solver will try hard not to move them.

### 6.20 S20 Settings

Cards: Sound (master toggle, jukebox default volume, UI sound effects: stamp thump, dhol tap, ding), Motion (“Kam animation” = reduced motion, default from the OS), Language (Hinglish / English), Gossip (auto-confirm above 90% toggle, default gossip source avatar), Account (email, sign out), Data (“Mera data download karo”, delete account).

### 6.21 Shared states

| State | Look |
| --- | --- |
| Loading (lists) | Skeleton cards with a gold shimmer sweep, never spinners on content |
| Loading (actions) | Button shows a small spinning diya and keeps its width |
| Empty | Sleepy chibi + one line + one button |
| Error (inline) | Mirchi icon + `messageHi` + “Phir se” retry |
| Error (page) | Stressed papa chibi: “Kuch gadbad ho gayi. Hum dekh rahe hain.” + request id small |
| Offline | Save pill turns marigold; a thin marigold strip under the header: “Internet gaya, kaam save ho raha hai, wapas aate hi bhej denge” |
| 404 | Baraat horse chibi looking lost: “Baraat galat gali mein mud gayi!” + home button |
| Version conflict (O9) | Toast with the stressed chibi: “Kisi aur ne pehle badal diya” + “Naya dekho” |

## 7. Micro-interactions catalogue

All motion is built with the `motion` library (Framer Motion) and CSS keyframes, from shared presets in `src/ui/motion.ts`. Sounds are short (under 400 ms), off when the user turns sounds off, and never play on page load.

### 7.1 Motion presets

| Preset | Spec | Used for |
| --- | --- | --- |
| `pop` | spring stiffness 500, damping 28 | Chips, avatars, stamps landing |
| `glide` | 250 ms, cubic-bezier(0.2, 0.8, 0.2, 1) | Panels, drawers, rail pill |
| `thump` | scale 1.6 → 0.95 → 1, rotate −8°, 300 ms | Stamps (Pakka, Shubh Vivah, Suljh gaya) |
| `shake` | x: 0, −8, 8, −5, 5, 0 over 360 ms | Invalid input, forbidden drop, clash table |
| `sway` | rotate −2° → 2° → 0, 800 ms ease-in-out | Toran on route change |
| `hop` | y arc of 24 px with squash (scaleY 0.85) on land, 420 ms | Avatars moving to tables |
| `shimmer` | gold gradient sweep left to right, 600 ms | Card hover, skeletons |

Reduced motion (`prefers-reduced-motion` or the Settings toggle): every preset becomes a 120 ms opacity fade; confetti, parallax, beat sync and the solving hops are turned off; the record does not spin (shows a static “playing” equaliser icon instead).

### 7.2 Catalogue

| # | Where | Trigger | What happens | Sound |
| --- | --- | --- | --- | --- |
| 1 | Clash toast (O1) | New clash from a solve, move, layout or RSVP change | See 7.3 | Dhol double tap + “oh-ho” |
| 2 | Primary buttons | Press | Button sinks 2 px, a mehendi-pattern ripple spreads from the press point in gold-300 | Soft tabla tap |
| 3 | Any card | Hover | Gold shimmer sweep, 2° tilt towards cursor (dashboard cards only) | — |
| 4 | “\_\_\_\_\_ ki Shaadi” blank | Typing | Diya flame cursor; “ki Shaadi” slides right; underline turns solid gold on first letter | Faint ghungroo on first letter |
| 5 | “\_\_\_\_\_ ki Shaadi” blank | Submit empty | `shake` + flame flickers + helper line | — |
| 6 | Shaadi created | Success | Red "शुभ विवाह" stamp `thump` + marigold petals fall (40 petals, 1.5 s) | Shehnai flourish (1 s) |
| 7 | Toran | Route change | `sway` | — |
| 8 | Rail nav | Click | Gold pill glides to the new item; icon does a tiny bounce | — |
| 9 | Event tabs | Switch | Curtain wipe in velvet-600, 280 ms; event accent colour fades into the canvas border | Ghungroo jingle |
| 10 | Save pill | Saving / saved | Diya spins while saving; on saved, kalash tick draws in (stroke animation 300 ms), text “Sambhal liya” fades out after 2 s | — |
| 11 | Guest row | Hover | Row lifts, avatar waves once | — |
| 12 | RSVP pill | Click | Cycles ✓ / ✗ / ? with a flip (rotateX 180°, 200 ms) and colour change | Tick sound on ✓ |
| 13 | Avatar picker | Select | Selected avatar `pop`s and gets a gold ring; hovering any avatar shows its stressed face briefly (a little joke) | — |
| 14 | Gossip mic | Recording | Rangoli ring becomes a live 32-bar waveform; talking chibi bobs to the volume | Start/stop “tik” |
| 15 | Transcript | Ready | Names highlight sweep left to right and turn into avatar chips one by one (60 ms stagger) | — |
| 16 | Rule card | Pakka | Green "पक्का" stamp `thump`, card slides to the Pakke stack | Stamp thump |
| 17 | Rule card | Nahi | Card crumples (scale 0.4, rotate 30°, fade) into a dustbin icon that wobbles | Paper crumple |
| 18 | Hall palette | Drag item | Item follows cursor with shadow; snap guides in gold; drop with squash bounce | Wooden “tok” on drop |
| 19 | Heater on canvas | Placed | Glow pulses 3 times, warmth heatmap blooms outward from it (400 ms) | Crackle |
| 20 | DJ speaker on canvas | Placed | Concentric rings vibrate; nearby tables jiggle once | Bass thump |
| 21 | Seat avatar | Drag start | Avatar lifts 1.15×, legs wiggle, shadow grows | Small “hup” |
| 22 | Table | Drag over, allowed | Table glows gold, an empty chair pulses | — |
| 23 | Table | Drag over, forbidden | Table `shake`s, mirchi glow, tooltip names the rule | Low “uh-uh” |
| 24 | Seat avatar | Drop | `hop` landing with squash; neighbours glance at it (eyes shift) | Soft “plop” |
| 25 | Solve button | Idle | Rangoli halo rotates slowly (20 s per turn) | — |
| 26 | Solving show (O3) | Job running | Avatars `hop` from tray to tables staggered; rangoli spinner with stage text | Dhol loop at 30% volume |
| 27 | Solve success | `succeeded` | Cheering chibis, petals fall, score meter fills with marigolds | Band “ta-da” |
| 28 | Solve infeasible | `infeasible` | Avatars bounce back to the tray, then the clash toast | Dhol double tap |
| 29 | Late family banner | `planStale` | Banner slides down with a toran edge; the new family’s avatars peek over it and wave | Doorbell “ding-dong” |
| 30 | Diff view | Open | Dotted trails draw from old to new seats (800 ms); new guests sparkle | — |
| 31 | Clash resolved | Success | Stressed faces turn happy, lightning becomes a heart or handshake, "सुलझ गया" stamp | Wind chime |
| 32 | Clash badge (rail) | New clash | Badge `pop` + 3 pulses of mirchi glow | — |
| 33 | Jukebox | Play / pause | Tonearm drops / lifts, record spins up / slows down over 600 ms, gold notes float | (the music) |
| 34 | Jukebox | Beat (optional) | Toran flowers pulse on kicks | — |
| 35 | Notify (pakka) | Mark guests told | A small green tick draws on each avatar, staggered | Phone “whoosh” |
| 36 | Lock | Toggle | Padlock snaps shut with a 1-frame squash | Click |
| 37 | Delete | Confirm | Card folds like a letter into an envelope and drops off screen | Paper fold |
| 38 | Command palette | Open | Jharokha arch scales in from 0.96 with fade | — |
| 39 | Empty states | Idle 10 s | Sleepy chibi’s “zzz” floats up | — |
| 40 | Easter egg | Type “baraat” in the palette | A tiny baraat procession (horse + 3 dancing chibis + dhol) crosses the bottom of the screen | Baraat band 3 s |

### 7.3 Clash toast (O1) in detail

- **Position:** bottom right, 24 px from the edges (mobile: top, full width minus 16 px). Stack up to 3; older ones shrink behind (scale 0.94, offset 8 px).
- **Layout (380 × auto):** cream card with a 3 px mirchi left border and gota bottom band. Left: the stressed chibi (56 px) of the first guest involved, or for feature clashes the guest plus the feature icon. A red circle with a white “!” (22 px) sits at the avatar’s top right. Right: headline in Yatra One 18 px maroon (API `headline`, e.g. “Sharma uncle aur Gupta ji ek hi table par!”), one-line explanation in Mukta 14 px, and two buttons: **“Suljhao →”** (primary, to S17 for that clash) and “Baad mein” (dismiss, clash stays in S16).
- **Entry:** slides up 24 px and fades in (`glide`), then the avatar does a startled jump (y −8 → 0 with squash), the “!” `pop`s with a 15° wobble, and the sweat drop slides down 4 px. Total 600 ms.
- **Idle:** the “!” pulses every 2 s; the sweat drop drips (loops every 3 s).
- **Stays** until acted on (clash toasts never auto-dismiss); success toasts auto-dismiss after 4 s.
- **Quirky line bank:** when the API headline is generic, the client picks from section 8 (e.g. “Arre! Yeh toh panga ho gaya!”).
- **Accessibility:** `role="alert"`, focusable, Esc dismisses, the “!” is decorative (the text carries the meaning).

## 8. Copy and quirky messages bank

All strings live in `src/i18n/hinglish.json` and `src/i18n/en.json` with the same keys. Tone: a funny cousin who is also very organised. Never mock a real community, caste, region or body; the jokes are about wedding chaos, not people.

### 8.1 Buttons and labels

| Key | Hinglish | English |
| --- | --- | --- |
| `cta.createShaadi` | Shaadi Pakki Karo! | Create wedding |
| `cta.solve` | Bitha Do! | Seat everyone |
| `cta.repair` | Jagah Banao | Repair plan |
| `cta.resolve` | Suljhao → | Resolve → |
| `cta.confirmRule` | Pakka | Confirm |
| `cta.confirmAll` | Sab Pakka | Confirm all |
| `cta.rejectRule` | Nahi | Reject |
| `cta.editRule` | Badlo | Edit |
| `cta.send` | Bhejo | Send |
| `cta.later` | Baad mein | Later |
| `cta.applyFix` | Yeh karo | Apply fix |
| `cta.addGuest` | + Mehmaan | + Guest |
| `cta.bulkAdd` | Sabko ek saath | Bulk add |
| `cta.export` | Bhejo / Chhapo | Share / Print |
| `nav.guests` | Mehmaan | Guests |
| `nav.gossip` | Gup-Shup | Gossip |
| `nav.rules` | Niyam | Rules |
| `nav.hall` | Mandap | Hall |
| `nav.seating` | Kaun Kahan Baithega | Seating |
| `nav.clashes` | Pange | Clashes |

### 8.2 Clash toast lines (fallbacks when the API headline is generic)

- “Arre! Yeh toh panga ho gaya!”
- “Rishtedaar aamne-saamne! Jaldi suljhao.”
- “Ek table, do dushman. Kya karein?”
- “Shaadi mein drama mat karo, panga suljhao!”
- “Uh-oh! Kisi ki shart toot gayi.”
- “Mausi naraz ho jayengi agar yeh nahi suljha!”
- “Heater ek, thand sabko lag rahi hai!”
- “Kursi kam, mehmaan zyada. Jugaad chahiye!”

### 8.3 Success lines

- “Sab baith gaye! Ab khana khulega.”
- “Seating set, ab sirf naachna baaki hai!”
- “Sirf {n} tables hile, baaki sab apni jagah!”
- “Koi panga nahi! Sab khush.”
- “Nani heater ke paas, Sharma ji Gupta ji se door. Shanti!”
- “Sambhal liya!” (save confirmation)

### 8.4 Loading lines (rotate every 1.2 s)

- “Shehnai garam ho rahi hai…”
- “Kursiyan gin rahe hain…”
- “Rishtedaaron ki list bana rahe hain…”
- “Sharma uncle ko dhoondh rahe hain…”
- “Mausi ji ki farmaish sun rahe hain…”
- “Band wale ko bula rahe hain…”

### 8.5 Empty states

| Screen | Line |
| --- | --- |
| Dashboard | Abhi tak koi shaadi nahi. Pehli shaadi kiski hai? |
| Guests | Mehmaan list khaali hai. Pehle kisko bulaana hai? |
| Gossip | Koi gup-shup nahi? Mummy se poochho, unke paas pakka kuch hoga. |
| Rules | Abhi koi niyam nahi. Matlab sab ek doosre se pyaar karte hain? Wah! |
| Hall | Mandap khaali hai. Tables lagao! |
| Seating, no hall | Pehle mandap sajao, phir bithana. |
| Clashes | Koi panga nahi! Sab khush. |
| Plan history | Pehla plan banne do, phir itihaas banega. |

### 8.6 Errors

| Code | Line |
| --- | --- |
| `VERSION_CONFLICT` | Kisi aur ne pehle badal diya. Naya version dekh lo. |
| `TABLE_FULL` | Table full hai! Kisi ko god mein bithaoge kya? |
| `TOO_LARGE` | Itni lambi gup-shup? 5 minute tak hi chalegi. |
| `RATE_LIMITED` | Ek saath itna kaam? Thoda saans lo, ek minute mein phir try karo. |
| `SOLVER_TIMEOUT` | Itne log, itni shartein! Thoda time aur do. |
| `UNAUTHENTICATED` | Session khatam. Phir se andar aao. |
| `INTERNAL` | Kuch gadbad ho gayi. Hum dekh rahe hain. |
| Offline | Internet gaya, kaam save ho raha hai, wapas aate hi bhej denge. |

## 9. Frontend architecture, state persistence and API binding

The frontend is a React single-page app that talks only to the 53 routes of the shared contract, through one generated client. It runs fully on MSW mocks until `VITE_USE_MOCKS=false`, so it can be built before the backend exists.

### 9.1 Stack

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | React 18 + TypeScript + Vite | Fast dev server, Amplify Hosting builds it as static files |
| Routing | React Router 6 (data routers) | Routes in section 5.1 map one to one |
| Styling | Tailwind CSS with the tokens of section 2 + CSS modules for motifs | Tokens in one place |
| State | Zustand store (`useShaadiStore`) holding the snapshot + UI slice | Simple, works outside React for the queue worker |
| Persistence | `idb-keyval` (IndexedDB) for snapshot and mutation queue; `localStorage` for UI state | Section 9.3 |
| API client | `openapi-fetch` + types from `openapi-typescript` (generated from `packages/contract/openapi.yaml`) | Typed calls, the same contract as the backend |
| Mocks | MSW 2 handlers from `packages/contract/mocks` | Same examples as the backend contract tests |
| Auth | `aws-amplify` v6 Auth (Cognito) | Token refresh handled |
| Motion | `motion` (Framer Motion) + CSS keyframes | Presets in section 7.1 |
| Drag and drop | `@dnd-kit/core` | Accessible keyboard dragging for the seating board |
| Hall canvas | `react-konva` | Fast canvas for 60 tables, zoom and pan, hit testing |
| Graph | `d3-force` rendered in SVG | Rishta Graph |
| Audio | `<audio>` + Web Audio `AnalyserNode` | Jukebox and the recorder’s waveform |
| Recording | `MediaRecorder` (webm on Chrome, mp4 on Safari) | Matches the accepted formats |
| Tests | Vitest, Testing Library, Playwright | Section 10.5 of the spec |

### 9.2 Folder structure

```
apps/web/src/
  app/            routes.tsx, AppShell.tsx (rail, header, toasts, jukebox)
  api/            client.ts (openapi-fetch + auth header), queue.ts, poll.ts
  store/          shaadiStore.ts, uiStore.ts, persist.ts, selectors.ts
  screens/        one folder per screen S0-S20 (index.tsx + components)
  ui/             Button, Card, Chip, Toast, Drawer, Modal, Avatar, SavePill, Meter
  ui/motifs/      Toran, MandalaCorner, Paisley, Jharokha, Diya, Kalash, Haathi, Rangoli, GotaBorder
  ui/motion.ts    presets
  features/       hallScores.ts (same formula as backend 6.1), clashToast.ts, jukebox/
  i18n/           hinglish.json, en.json, useT.ts
  theme/          tokens.css, fonts.css
public/avatars/   dada.png, dada_stressed.png, ... (16 PNGs + SVG sources)
public/textures/  bg-brocade.svg, grain.png
```

### 9.3 State persistence (client side of spec section 9)

1. **On boot:** read `localStorage["kkb.ui"]` → navigate to `lastRoute`; hydrate the store from IndexedDB `snapshot:<wid>`; mark the save pill “cached”; fetch route 10 and route 2 in parallel; replay the queue over the fresh snapshot.
2. **Every edit:** `mutate({ route, method, body, optimistic })`: apply `optimistic(store)` at once, push to the IndexedDB queue, let the single worker send it (debounce: layout and forms 800 ms, RSVP 400 ms, deletes/solve immediately; coalesce edits to the same object).
3. **Every response:** write the returned object and its `version` into the store and the IndexedDB snapshot.
4. **409:** field-level merge and retry once; same-field conflict keeps the server value and shows O9.
5. **Leaving:** on `visibilitychange` hidden / `pagehide`, flush and send with `fetch(..., { keepalive: true })`.
6. **UI state** (written to `localStorage` on every change and to route 3 debounced 3 s): `lastRoute`, `lastWeddingId`, `lastEventIdByWedding`, open drawer and its entity id, Mehmaan filters, hall canvas zoom/pan per event, Gup-Shup draft text and scope, New Shaadi modal draft, jukebox `{ trackId, positionSec, volume, mood }`, active job ids, dismissed tips, prefs.
7. **Jobs:** active solve/gossip/export jobs are resumed on boot by `poll.ts` (1.5 s interval, stops on a final status, backs off to 5 s if the tab is hidden).
8. **Multi-tab:** `BroadcastChannel("kkb")` for store updates; `navigator.locks` picks one tab to drain the queue.

### 9.4 Screen to endpoint binding

Every screen reads from the store (filled by the snapshot, route 10) and writes through `mutate`. Extra calls per screen:

| Screen | Reads | Writes |
| --- | --- | --- |
| S0 Splash | 1, 2 | — |
| S2 Dashboard | 4 | 8, 9 |
| S3 New Shaadi | — | 5 |
| S4 Wedding Home | 10 (snapshot) | 7 |
| S5 Event sheet | — | 11, 12, 13, 14 |
| S6, S7, S8 Guests | 15, 23 | 16, 17, 18, 19, 20, 24 |
| S9 Khandaan | 21 | 21, 22 |
| S10 Gup-Shup | 35, 36 (poll) | 33, PUT to S3, 34, 37, 30, 32 |
| S11 Rules | 28 | 29, 30, 31 |
| S12 Hall | 25 | 26, 27 |
| S13 Seating | 41, 39 (poll) | 38, 42, 44, 45 |
| S14 Late Arrivals | — | 16, 24, 38 |
| S15 Diff | 46 | 43 |
| S16, S17 Clashes | 47, 48 | 49, 50 |
| S18 Plan history | 40 | 43 |
| S19 Export | 52 (poll) | 44, 51 |
| S20 Settings | 2 | 3 |
| Jukebox | public/tracks/tracks.json (static file) | 3 (state) |

### 9.5 Client-side logic that must match the backend

- `features/hallScores.ts` implements the warmth/noise formula and the feature table from spec section 6.1 exactly, for the live heatmap while dragging. Unit tests compare it with the backend fixtures.
- `SCORE_THRESHOLDS` (warm ≥ 70, quiet ≤ 35, near exit ≤ 8 m) are imported from `packages/contract/constants.json`, shared with the backend.
- Drag-over checks on the Seating Board (allowed / forbidden glow) use the same hard-rule checks as `POST …/moves` (capacity, apart, accessible, feature rules) on the local store; the server response is still the truth.

### 9.6 Performance

- Seating Board with 400 avatars: render avatars as `<img>` from a single sprite sheet (`avatars-sprite.png`, 16 frames at 128 px) via CSS background-position, memoised per table; animations on transform/opacity only.
- Hall canvas on Konva layers: static floor and grid on one cached layer, tables on another, heatmap as an offscreen canvas at quarter resolution, scaled up.
- Code-split per screen; fonts preloaded; avatars lazy-loaded except the 8 happy faces.
- Lighthouse targets: performance ≥ 85, accessibility ≥ 95 on the dashboard and seating board.

## 10. Frontend build prompt

Paste this into your coding agent together with this whole document, the requirements spec, and the 16 avatar PNGs.

```text
You are building the frontend of "Kaun Kahan Baithega", a quirky Indian wedding seating app,
for the Amazon WinterHacks hackathon. Two attached documents are the source of truth:
the design and UI spec (this one) and the requirements and backend spec (for the API
contract in its section 4). Follow them exactly; where they are silent, choose the simplest
option that fits the design direction and note it in DECISIONS.md.

Stack: React 18 + TypeScript + Vite in apps/web, React Router 6, Tailwind with the tokens
of design section 2, Zustand, idb-keyval, openapi-fetch with types generated from
packages/contract/openapi.yaml, MSW 2 mocks, aws-amplify v6 Auth, motion (Framer Motion),
@dnd-kit/core, react-konva, d3-force. Fonts: Rozha One, Yatra One, Mukta, Kalam (Google
Fonts, Latin + Devanagari subsets).

Build in this order and show me a running build after each step:
1. Theme: tokens.css, tailwind config, fonts, the red carpet background recipe (gradient +
   brocade SVG tile at 7% + grain), and every motif component in design 2.3 drawn as
   original gold line-art SVG.
2. App shell (design 4): the 72 px side rail with tooltips and badges, the jukebox record
   with tonearm, spin and tray (Web Audio, mood tabs, "Band wale ko bulao" mode), the header
   with the swaying toran and the save pill states, event tabs with accents and the curtain
   wipe, mobile bottom bar.
3. State layer (design 9.3 and spec 9): store, IndexedDB snapshot, mutation queue with
   debounce, coalescing, Idempotency-Key, 409 merge, keepalive flush, UI-state restore to
   the exact last route, job resume, BroadcastChannel and Web Locks. Run everything on the
   MSW mocks (VITE_USE_MOCKS=true) with the seed "Riya ki Shaadi".
4. Screens S0-S9 (design 6.0-6.9), including the "_____ ki Shaadi" blank with the diya
   cursor and the Shubh Vivah stamp.
5. S10 Gup-Shup with MediaRecorder, presigned upload, polling, transcript highlights, rule
   cards with Pakka/Nahi animations, and the O4 ambiguity sheet; S11 Ledger, Rishta Graph and
   the O5 sentence-builder rule editor.
6. S12 Hall Designer on react-konva with palette, snapping, inspector, warmth and noise
   heatmaps computed client-side with the exact formula of spec 6.1, undo/redo.
7. S13 Seating Board with dnd-kit, allowed/forbidden drag feedback, popovers, lock and
   pakka, the stale banner, and the O3 solving show; S14 Late Arrivals; S15 Diff.
8. Clash system: the O1 clash toast exactly as design 7.3 (stressed chibi, red "!",
   startled entry, Suljhao button), S16 Pange Centre and the S17 Clash Resolver with the
   faceoff, rule cards, option cards and the resolve animation.
9. S18 Plan history, S19 Export with WhatsApp texts, S20 Settings, all shared states of
   design 6.21, every micro-interaction in design 7.2 with reduced-motion fallbacks, and the
   copy bank of design 8 in both Hinglish and English.
10. Switch to the live API (VITE_USE_MOCKS=false), run the Playwright path of spec 10.5.

Rules: use only tokens, never raw hex in components. Body text always on cream surfaces.
Every interactive element keyboard-reachable with the gold focus ring. Every avatar has alt
text. Animations on transform and opacity only. Do not put Co-Authored-By or any AI
attribution lines in commit messages.
```

### 10.1 Parallel build checklist

- [ ] `packages/contract/openapi.yaml` written from spec section 4 and agreed by both sides
- [ ] MSW mocks and seed data committed
- [ ] `constants.json` (score thresholds, feature strengths and reaches) shared by frontend and backend
- [ ] Frontend screens running on mocks
- [ ] Backend routes passing contract tests
- [ ] Switch `VITE_USE_MOCKS=false` and run the end-to-end path
- [ ] Demo rehearsal: create shaadi → gossip → hall → Bitha Do! → clash toast → Suljhao → Bua ki family → “Sirf 3 tables hile”

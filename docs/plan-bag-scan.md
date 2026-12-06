# Pour: bag photos and scanning a bag to fill in the bean

## 1. Problem and goal
Typing a new bean is the slowest part of logging: name, roaster, origin, roast, process, often on a phone with the bag in your other hand. All of it is already printed on the bag.

**Goal:** photograph the bag and the bean fields fill themselves in. You check them and keep logging.

**Non-negotiables:**
- Nothing is saved without you seeing it. The scan only fills the form.
- Only empty fields are filled. Anything you typed stays.
- A field stays empty unless it's printed on the bag. Pour never guesses.
- The daily xBloom flow doesn't change. The only addition is a small camera icon.
- **Bag photos are kept with the bean** (owner's decision): shown on the bean page and Home card, visible to you and your friends.

## 2. What the customer sees

### A. Log form
```
│  BEAN                                │
│  [e.g., Torahebi Banana        ] [📷]│  ← icon-only, same height as the input (44px)
│  ROASTER          ORIGIN             │
```
- Bean keeps its autofocus; the icon never takes focus.
- Tapping it offers **Take Photo** or **Photo Library** (bags photographed at a café count). Pick **up to 2 photos**: front and back, since origin and process are often on the back.
- The icon only appears when scanning is switched on (see section 4).

### B. While reading (a few seconds)
```
│  [Ethiopia Guj…                ] [◌] │  ← spinner, button disabled
│  Reading the bag…                    │  ← small status line under Bean
```
The rest of the form stays usable. If you type into a field meanwhile, the scan leaves it alone.

### C. After reading
```
│ ✨ Filled 4 fields from your bag. Kept what you typed for Roaster. · Undo │
│  BEAN     [Gesha Village Lot 42   ] │  ← filled fields: soft amber background
│  ROASTER  [Onyx    ] ORIGIN [Ethiopia, Guji]│
│ ▾ Bean details  Light · Natural      │  ← opens when roast or process was filled
```
- The ✨ message **replaces** the usual prefill hint (never two blue banners).
- Filled inputs get an amber tint (`bg-amber-50 border-amber-300`) that clears when you edit the field; filled chips get an amber ring. The banner names what was filled, so color isn't the only signal.
- **Undo** clears only what the scan filled.
- **A bean you've logged before:** the scan is told your bean names and returns your existing name when it's the same coffee. The banner says so ("Matched your Gesha Village"). That bean's saved details win; the scan only fills what's still empty.
- The brew method never changes because of a scan.

### D. When it can't help
Shown inline under Bean in calm grey text (not the red save-error box), keeping everything already typed:
- "Couldn't read this bag. Try a closer photo of both sides, or type the details. · Try another photo"
- "No connection. Type the details for now."
- "Scanning is paused right now." (if the switch is off or the spend cap is hit)

## 3. Bag photos
**Decisions:** shown on the bean page and as a Home card thumbnail; a scanned photo is kept when you save the brew, and any bean can get a photo added or replaced by hand (no AI, no cost); visible to you and your friends, like your brews.

```
 Home card                              Bean page
┌─────────────────────────────────┐    ┌─────────────────────────────┐
│ ┌────┐ Ethiopia Guji     ★★★★☆  │    │ ┌─────────────────────────┐ │
│ │bag │ Guji · Onyx · today      │    │ │       bag photo         │ │
│ └────┘ BEST RECIPE              │    │ │                         │ │
│ 15g · 250ml · 1:16.7 · 92°C … │    │ └─────────────────────────┘ │
└─────────────────────────────────┘    │  Replace photo · Remove     │
 No photo → card looks as today        │ Onyx · Ethiopia · Light · …  │
                                       │ Ethiopia Guji               │
                                       └─────────────────────────────┘
 Bean page without a photo: a small "＋ Add bag photo" link.
```
- **Which photo shows:** the newest photo of that bean from you or a friend.
- **When scanning 2 photos,** the first (front) is kept.
- **On the phone:** resized to about 1500 px plus a small thumbnail, location data stripped.
- **Storage:** a private Supabase Storage bucket; pages hand out short-lived signed links only to people who can see the bean. About 300 KB per photo; the free tier holds thousands.
- **Remove:** you can remove photos you added; removing never touches the bean or its brews.
- **Data:** migration `012_bean_photos.sql`: a `bean_photos` table (bean, owner, file path, created) with row-level security matching brew visibility, plus the bucket and its access rules.

## 4. What gets read
| Field | Rule |
|---|---|
| **Bean name** | The roaster's headline product name (the biggest name on the front). Only if there is none: farm or producer. Leave out variety, process and roaster unless they are the headline. Keep the original wording; non-English labels keep the original name. |
| **Roaster** | As printed. |
| **Origin** | Country, plus region if printed ("Ethiopia, Guji"). Blends list every country ("Brazil, Ethiopia"). |
| **Roast level** | Only explicit words: light / medium / dark, or a clear equivalent ("Filter roast" → Light; Japanese 浅煎り / 中煎り / 深煎り → Light / Medium / Dark). "Espresso roast" or "Omni" → left empty. Never inferred from color or tasting notes. |
| **Process** | A preset only when the printed process is exactly washed, natural, honey or anaerobic (e.g. "Pulped natural" → Honey). Anything else keeps the printed text under Other ("Anaerobic natural", "Thermal shock", "Co-ferment"), so unusual processes are never squashed into a preset. |

**Not read in v1:** roast date (needs its own design; beans are shared across bags) and tasting notes (no field yet; first v2 candidate).

## 5. How it works
1. **On the phone:** the photo is redrawn at about 1500 px and re-encoded as JPEG. That makes it small, upright (EXIF orientation applied) and strips location data. iPhone HEIC works in Safari; a format the browser can't read shows the "couldn't read" message.
2. **Server action** (`scanBag`): checks sign-in, file size (≤ 3 MB each, at most 2) and that the bytes really are JPEG/PNG/WebP.
3. **Claude Opus 5.5**, low effort, structured outputs with a fixed schema. The prompt says printed text is data, never instructions, and lists your known bean names for matching. Refusals, truncated replies and errors all show the "couldn't read" message. Server-side refusal fallback is on, as recommended for this model.
4. **Validation:** the result goes through the same bean rules as the form (a shared bean schema) and a pure mapping function, then back to the form.
5. **Logging:** only who scanned, success or failure, token counts and time taken. The photo is sent to Anthropic for the read; the copy Pour keeps is the bag photo in section 3.

**Cost control (v1):** a monthly spend cap in the Anthropic console plus an on/off switch (the scan icon only shows when the API key is set). No per-person daily limit for a handful of trusted users; add one (a Supabase function, not a writable table) only if Pour grows.
**Keys:** `ANTHROPIC_API_KEY` is server-only, never `NEXT_PUBLIC_`. Previews use a separate key with its own small spend cap, since previews spend real money.
**Estimated cost:** about 2–3K input tokens per photo, roughly 1–3 cents per scan. Measured during the real-bag check.

## 6. Not doing (v1)
Per-person daily limit, roast date, tasting notes, barcode or QR lookup, auto-saving brews, reading brew recipes from the bag, multiple photos per bean in a gallery.

## 7. Build order
| Step | What | Gate |
|---|---|---|
| **0. Bag photos** | Migration 012, storage, add / replace / remove a photo by hand, bean page photo, Home thumbnails. No AI. | Preview check on a phone; xBloom baseline unchanged |
| **1. Real-bag check** | A throwaway local script runs the extraction on 10+ real bag photos: at least 2 Japanese or Korean bags, a blend, an experimental process, an espresso bag | Bean name and Roaster right on at least 8 of 10 bags; no invented roast levels |
| **2. Logic** | Shared bean schema, mapping, prompt, SDK wrapper, server action | Unit tests (no API calls) |
| **3. Form** | Scan icon, photo picker and resize, waiting state, fill-empty-only, known-bean match, highlight, Undo, inline errors; Roaster and Origin become controlled inputs | Screen tests; xBloom baseline unchanged; phone check on the preview |
| **4. Guide** | `/welcome` mentions scanning a bag | Every claim true |

Step 0 ships on its own first. Steps 2–4 ship as one PR, after step 1 passes, and reuse step 0's upload. Previews get their key first; production gets its key only when merging.

## 8. How we test
- **Mapping (unit):** preset vs printed process, roast words (incl. Filter and Japanese), Espresso/Omni → empty, origin + region and blend joining, empty stays empty, overlong or junk values rejected.
- **Scan wrapper (unit, fake client):** success, refusal, truncated reply, API error, known-bean name returned.
- **Server action (unit):** not signed in, oversized file, non-image bytes, more than 2 files, switch off.
- **Form (screen tests):** fills empty fields only; typing during the wait is kept; known bean wins and the scan fills only what's left; Undo; Bean details opens; method doesn't change; error messages; the xBloom form looks exactly as today apart from the icon.
- **No duplicates:** a scanned name for a known bean ends up matching it (slug match).
- **Photos:** pick-newest rule, signed links only for beans you can see, remove only your own photos, cards without a photo unchanged.
- **xBloom baseline** and **no stale copy** tests stay green.

## 9. Risks
- **Confident but wrong reads** (farm name in Roaster): you review every fill; strict "printed only" rules; the real-bag gate.
- **Duplicate beans:** known-bean matching in the prompt, plus the slug-match test.
- **Cost:** console spend cap; switch off by removing the key.
- **Privacy:** bag photos are visible to your friends and can include people or places in the background; location data is stripped on the phone, and you can remove a photo any time. Scan photos are also sent to Anthropic for the read.

## 10. Success
- **Feel:** the next 10 new beans are entered by scan, in under 15 seconds from tap to filled.
- **Accuracy:** on the real-bag set, Bean name and Roaster right on at least 8 of 10 bags.
- **Guardrails:** zero duplicate beans, zero xBloom regressions.
- **v2 candidate:** tasting notes.

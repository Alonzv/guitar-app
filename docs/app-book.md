# ScaleUp — ספר האפליקציה

> מסמך טכני-פונקציונלי מקיף של כלל הכלים, הפיצ'רים והאלגוריתמים

---

## תוכן עניינים

1. [סקירה כללית](#סקירה-כללית)
2. [ארכיטקטורה](#ארכיטקטורה)
3. [מה נשמר ואיפה](#מה-נשמר-ואיפה)
4. [ניווט: מפת הכלים ולוח הפקודות](#ניווט-מפת-הכלים-ולוח-הפקודות)
5. [תנועה, סאונד ומשוב](#תנועה-סאונד-ומשוב)
6. [מערכת הצבעים והעיצוב](#מערכת-הצבעים-והעיצוב)
7. [טיפוסי הנתונים הבסיסיים](#טיפוסי-הנתונים-הבסיסיים)
8. [כלי עזר ואלגוריתמים](#כלי-עזר-ואלגוריתמים)
9. [הפאנלים והכלים](#הפאנלים-והכלים)
10. [תרגול](#תרגול)
11. [רכיבי Fretboard](#רכיבי-fretboard)
12. [אינטגרציות חיצוניות](#אינטגרציות-חיצוניות)
13. [פורמטי יצוא](#פורמטי-יצוא)

---

## סקירה כללית

ScaleUp היא אפליקציית ווב (PWA) ללימוד תיאוריה מוזיקלית וגיטרה, בנויה עם **React + TypeScript** ו-**Vite**. האפליקציה מיועדת לגיטריסטים בכל הרמות ומשלבת:

- כלי תיאוריה אינטראקטיביים (אקורדים, סולמות, אינטרוולים)
- מנועי ניתוח הרמוני מבוססי אלגוריתמים
- ניתוח AI מבוסס Claude API
- כלי אודיו בזמן אמת (כוונון, מטרונום)
- מגוון פורמטי יצוא (PDF, MIDI, AlphaTex)
- תרגול עם רצף, יעד יומי ותשובה בנגינה על הגיטרה

האפליקציה תומכת בעברית ואנגלית.

---

## ארכיטקטורה

```
src/
├── App.tsx                  # Root — שני ה-shells (דסקטופ / מובייל), ניווט בין פאנלים
├── motion/                  # שכבת התנועה: לחיצה, בחירה, החלקה, playhead
├── practice/                # רצף, יעד יומי, משוב לתשובות, האזנה לגיטרה (מיקרופון)
├── data/tools.ts            # קטלוג הכלים — מקור לוח הפקודות ומפת הכלים
├── theme.ts                 # Design tokens — T.primary, card(), btn()
├── index.css                # טוקני צבע, טוקני תנועה (200/280/400ms) והנפשות
├── utils/
│   ├── musicTheory.ts       # CHROMATIC, TUNINGS, המרות note↔fret
│   ├── harmonicAnalysis.ts  # זיהוי סולם אחד לכל האפליקציה + ספרות רומיות
│   ├── audioPlayback.ts     # Web Audio + "אוטובוס" התווים שמנגנים (playhead)
│   ├── previewSound.ts      # צלילי בחירה (ההשתקה בכותרת שולטת בהם)
│   ├── pitch.ts             # זיהוי גובה YIN — טיונר ותשובות בנגינה
│   └── …                    # chordVoicings, voiceLeading, chordSwaps, audioToTab, export
└── components/
    ├── CommandPalette.tsx   # ⌘K
    ├── ToolsMap.tsx         # מפת הכלים
    ├── Practice/            # StreakBoard, PlayToAnswer
    ├── Fretboard/           # Display / Interactive / Mini + Dot (נקודה מונפשת)
    ├── ChordPicker, ChordBuilder, Chords   # CHORDS
    ├── ScalePanel, Triads                  # SCALES
    ├── Intervals, EarTraining              # INTERVALS
    ├── Voicings                            # VOICINGS
    └── Tools                               # TOOLS
```

### ניהול מצב (State Management)

אין Redux או Zustand. כל כלי מחזיק את המצב שלו ב-`useState`, ואין תוכן שעובר בין כלים.

---

## מה נשמר ואיפה

- **ההגדרות של הנגן** (`utils/setup.ts`, `scaleup_setup`) — כיוון, קאפו, טמפו ומשקל. נקבעים פעם אחת ותקפים בכל כלי.
- **אקורדים** (`utils/chordLists.ts`) — להולכת קולות ולרה-הרמוניזציה יש רשימה נפרדת לכל אחת, עם ⌘Z בתוך הכלי.
- **הספרייה** — מה שהנגן בחר לשמור, ב-Supabase.

**"השיר" הוסר ב-22.12.2026.** פעם כל הכלים עבדו על שיר אחד משותף. הוא הוסיף כפתורים כמעט לכל מסך, ולכן ירד יחד עם הכלי "המהלך". מה שהיה בו לא נמחק: `scaleup_song` ו-`scaleup_songs` נשארו במכשיר, והטבלה `songs` נשארה ב-Supabase. בפתיחה הראשונה שתי רשימות האקורדים מתמלאות מהאקורדים שהיו בו.

---

## ניווט: מפת הכלים ולוח הפקודות

- **מפת הכלים** (`ToolsMap`) — הלוגו פותח אותה, והיא נפתחת לבד בביקור ראשון: 5 פאנלים × כלים, לכל כלי משפט אחד על מה שהוא נותן.
- **לוח הפקודות** (`CommandPalette`) — ⌘K / Ctrl+K / "/" או כפתור החיפוש בכותרת. מחפש לפי כוונה בעברית ובאנגלית ("איזה אקורד זה", "לכוון") מתוך `data/tools.ts`, ומריץ פעולות (מצב כהה, השתקה, שפה).
- כל המעברים עוברים דרך `services/navigate.ts`.

---

## תנועה, סאונד ומשוב

**זמנים** — שלושה בלבד: `--gc-dur-fast` 200ms, `--gc-dur-base` 280ms, `--gc-dur-slow` 400ms. חריגים: playhead (מתוזמן לפי הצליל) וסיבוב גלגל החמישיות.

**לחיצה** (`motion/index.ts`) — הכפתור שוקע 6px והפס השמאלי מתעבה מ-3px ל-12px; הלחיצה נמשכת לפחות 200ms, וקופצת חזרה בקפיץ. ריחוף רק בעכבר. `.gc-no-bar` לכפתורי טקסט חשופים, `.gc-no-press` לביטול.

**בחירה** — כפתור עם `data-active` מקבל "שפיכה" של הצבע מהפס כשהוא נבחר ו"איסוף" לתוכו כשהוא מבוטל. טאבים וניווט: מחוון אחד מחליק (`motion/useSlider.ts`).

**אישור** — `RollLabel` מגלגל טקסט ("✓ Added"); `flyToDock` מעיף את האקורד מהכפתור אל המגש; כפתור שהופך לזמין פועם; טעות — רעידה.

**סאונד** — כל בחירה מושמעת (`utils/previewSound.ts`): שורש → תו, אקורד → האצבוע הראשון, סולם → ריצה, אינטרוול → שני התווים. כפתור הרמקול בכותרת משתיק רק את צלילי הבחירה.

**Playhead** — כל תו שמושמע מוכרז ב-`audioPlayback.onNotes`; `useSounding()` מאפשר לכל צוואר להדליק את הנקודה שנשמעת (`Fretboard/Dot.tsx`), ולנקודות להחליק למקומן החדש כשהאצבוע/השורש/המודוס משתנה.

כשמופעל "הפחת תנועה" במערכת ההפעלה — ההנפשות כבויות.

---

## מערכת הצבעים והעיצוב

### פלטה

מונוכרום — שחור, לבן ואפור — עם הכחול של הלוגו כצבע הדגשה. אין צבעים שרירותיים בקוד: `scripts/check-palette.mjs` מפיל את ה-build על צבע שאינו בפלטה.

| טוקן | Light | Dark | שימוש |
|------|-------|------|-------|
| `--gc-bg-deep` | `#FFFFFF` | `#111110` | רקע הדף |
| `--gc-bg-card` | `#FFFFFF` | `#1A1918` | כרטיסים |
| `--gc-bg-input` | `#F0F0F0` | `#242220` | שדות וכפתורים לא פעילים |
| `--gc-border` | `#D0D0D0` | `#383530` | גבולות |
| `--gc-primary` | `#1A1818` | `#6B655C` | כפתורים ומצב פעיל |
| `--gc-brand-accent` | `#110CF0` | `#4F7BFF` | ה-"Up" בלוגו בלבד |
| `--gc-success` | `#2B54D4` | `#5E86FF` | נכון, playhead |
| `--gc-bar-color` | `#000` | `rgba(255,255,255,.2)` | הפס בצד שמאל של כרטיסים וכפתורים |

### שפה ויזואלית

פינות חדות, בלי צללים, פס שחור בצד שמאל של כל כרטיס וכפתור. הפס הוא גם מה שזז — ראו [תנועה, סאונד ומשוב](#תנועה-סאונד-ומשוב).

### גופנים

- **Azeret Mono** — Variable font (wght 100–900), Latin, WOFF2, TrueType hinting
- **Miriam Libre** — עברית, WOFF2, unicode-range מוגדר לגליפים עבריים בלבד
- `letter-spacing: 0.07em` גלובלי, `text-rendering: geometricPrecision`

---

## טיפוסי הנתונים הבסיסיים

```typescript
// פיץ' קלאס — "C", "F#", "Bb"
type Note = string;

// כיוון גיטרה
type Tuning = {
  name: string;           // "Standard", "Drop D" וכו'
  strings: string[];      // שמות הנימים מנמוך לגבוה
  frequencies: number[];  // תדרים בהרץ
  midiValues: number[];   // ערכי MIDI
};

// מיקום על הפרטבורד
type FretPosition = { string: 0|1|2|3|4|5; fret: number };

// אקורד
type Chord = { name: string; notes: Note[]; aliases: string[] };

// אקורד בתוך פרוגרסיה
type ChordInProgression = {
  id: string;
  chord: Chord;
  fretPositions: FretPosition[];
};

// תוצאת זיהוי סולם
type ScaleMatch = {
  scale: string;   // "C Major", "A Minor Pentatonic"
  root: string;
  fit: number;     // 0–100 אחוז כיסוי
  positions: FretPosition[];
};
```

---

## כלי עזר ואלגוריתמים

### musicTheory.ts

**בסיס התיאוריה המוזיקלית של האפליקציה.**

```typescript
CHROMATIC = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']

TUNINGS = {
  'Standard': { strings: ['E','A','D','G','B','E'], ... },
  'Drop D': ...,
  'Open E': ...,
  // + 8 כיוונים נוספים (DADGAD, half-down, D-standard, Drop C...)
}
```

**פונקציות מרכזיות:**
- `fretToNote(string, fret, capo)` → Note — המרת מיקום על הגיטרה לצליל
- `fretPositionsToNotes(positions, tuning, capo)` → Note[] — מערך מיקומים לנוטות
- `notesToPitchClasses(notes)` → Note[] — נורמליזציה וכפילויות

---

### chordIdentifier.ts

**אלגוריתם זיהוי אקורד בן 3 שלבים:**

**שלב 1 — Tonal.js rotations**
מנסה כל נוטה כבס (טיפול באינברסיות). `['E','C','G']` → `'CM/E'` (first inversion).

**שלב 2 — Enharmonic substitutions**
בודק עד 64 קומבינציות של חילופי חד/בֶּמוֹל (C# ↔ Db וכו').

**שלב 3 — Score-based fallback**
אם Tonal.js לא מזהה, סריקת כל טיפוסי האקורד עם ניקוד:
- כיסוי (כמה נוטות מהקלט מכוסות)
- בונוס לנוטת הבס
- עדיפות לאקורדים פשוטים (M, m, 7, maj7 > sus/add > altered)
- עונש מורכבות

---

### chordVoicings.ts

**גנרטור אצבועים נגינים — span של 4 פרטות.**

**חוקי נגינה:**
- מינימום 4 נוטות
- span מקסימלי של 3 פרטות (1 barre + 3 אצבעות)
- Shell voicing: חייב root + 3rd + 7th לאקורדים מ-4 נוטות
- מקסימום 3 אצבעות מעל ה-barre
- בדיקת ריאצ'יות: נוטות מעל barre לא יכולות להיות רחוקות מ-3 סמיטונות על פני 3 נימים+

מחזיר עד 6 אצבועים, ממוינים לפי: פרט נמוך → מספר נימים מלא.

---

### scaleUtils.ts

**`detectScales(progression)`**
מנתח פרוגרסיה אקורדים, מחזיר 3 סולמות הכי מתאימים:
- משווה שורשי האקורדים מול כל 12 × 2 (major/minor) מפתחות
- ניקוד: כיסוי% × 1000 + נוכחות טוניקה + עדיפות סוג סולם
- Tie-breakers: האקורד הראשון הוא טוניקה, האקורד הראשון תואם את אופן המפתח

**סדר עדיפויות סוגי סולם:**
Major > Minor > Dorian/Mixolydian > Phrygian/Lydian > Pentatonics > Harmonic/Melodic Minor

**`getScalePositions(root, scale, position)`**
מחזיר את כל מיקומי הסולם על ה-fretboard לפי עמדת CAGED:
- Position 0: פרטות 0–3
- Position 1: 2–5
- Position 2: 4–8
- Position 3: 6–10
- Position 4: 9–12

---

### voicingPaths.ts

**Beam-search למסלולי אצבועים עם מודעות ז'אנר.**

**אילוצי ז'אנר (hard filters):**

| ז'אנר | נימים פתוחים | נוטות | פרטה מקס | מאפיין |
|-------|-------------|-------|----------|--------|
| Americana | חובה | 3–6 | 12 | drone וינטאג' |
| Swamp | מותר | 3–4 | 7 | נמוך וכבד |
| Neo-Soul | ללא | 4–6 | 12 | extended harmonies |
| Blues | מותר | 3–6 | 12 | dominant 7ths |
| Rock | אסור | 4–6 | 12 | חסכוני ועוצמתי |
| Country | חובה | 3–5 | 5 | פוזיציה פתוחה |

**פונקציית עלות:**
- Voice-leading cost (נים שנשמר = 0, נים חדש = 6×)
- Genre aesthetic cost (בונוסים/עונשים ספציפיים לז'אנר)
- Playability cost

**אלגוריתם:**
1. יצירת candidates לכל אקורד (full / triads)
2. Beam search (width 80) על כל הפרוגרסיה
3. מיון לפי עלות כוללת
4. deduplication לפי פונקציה (open/low/mid/high)
5. יצירת תיאורים נרטיביים + smoothness score (0–5)
6. החזרת 5 מסלולים מובילים

---

### progressionHelper.ts

**זיהוי טונאליות והצעות אקורדים.**

**זיהוי מפתח:** `detectKey()` כאן מחזיר טקסט ("A minor") ומאציל ל-`harmonicAnalysis.detectKey` — מזהה אחד לכל האפליקציה:
- כל 24 הסולמות; אקורד שכל תוויו בסולם +2, שורש בסולם +0.5
- האקורד הראשון כטוניקה +0.8 (ועוד +0.3 אם האיכות שלו מתאימה למודוס), האחרון +0.4
- רצף של אקורדי 7 דומיננטיים (בלוז) — האקורד הראשון קובע את הסולם

**מנוע הצעות:**
- **דיאטוני:** מחפש את המספר הרומי של האקורד האחרון → מציע המשך לפי כללי הרמוניה
- **ז'אנר:** GENRE_PATTERNS — 20+ פרוגרסיות ידועות (12-Bar Blues, ii-V-I, I-IV-V וכו')
- **Fallback:** אם האקורד מחוץ למפתח → מציע אקורדים ראשיים לפי פונקציה (IV, V, vi, I)

**קלט Roman Numerals:**
פרסור "I IV V vi" → בניית אקורדים במפתח שזוהה. תומך בaccidentals (bVII, #IV).

---

### audioToTab.ts

**pipeline תמלול אודיו → טאב גיטרה.** (לא בשימוש כרגע, ראו Audio→Tab תחת TOOLS)

```
קובץ אודיו
    ↓
[1] Basic Pitch ML model
    (22050 Hz mono, ניתוח per-frame)
    ↓
[2] Cleanup Passes
    • מיזוג re-triggers (< 80ms = extend)
    • הסרת harmonics פנטומיים (+12/+24 semitones)
    • אילוץ אוקטבה (פרט > 12 → drop octave)
    • סינון glitch (< 60ms → מחיקה)
    ↓
[3] Claude AI Refinement (אופציונלי)
    • תיקון שגיאות אוקטבה גבוהות (> E5/MIDI 76)
    • זיהוי outliers מלודיים (> 14 semitones, confidence < 0.55)
    • תיקון ghost notes
    ↓
[4] Fingering Optimization
    • Beam-search לקווי מלודיה יחידים
    • Cost function: מרחק פרט + מרחק נים + penalty שינוי פוזיציה
    ↓
TabData (grid: column × string × fret)
```

**פונקציית עלות fingering:**
- מרחק פרט מהפוזיציה הנוכחית
- עדיפות נימים סמוכים
- penalty שינוי יד (> 4 פרטות)
- משיכה לנימים גבוהים (0.3 weight)
- penalty לאזורי שגיאת אוקטבה (6×)

---

### audioPlayback.ts

**סינתזה Web Audio — Singleton AudioContext.**

- iOS unlock: `navigator.audioSession.type = 'playback'`
- **playChord()** — arpeggio מנים נמוך לגבוה, sawtooth + lowpass filter, envelope דינמי
- **playScale()** — sine wave סדרתי, envelope עדין
- **onNotes / emitNotes** — כל תו שמושמע מוכרז (גובה, מיקום, הצורה שהוא שייך לה, מתי ולכמה זמן) — זה מה שמניע את ה-playhead על הצוואר, במגש ובאריחים

---

## הפאנלים והכלים

| קטגוריה | כלים |
|------|------|
| **הרמוניה** | בונה אקורדים · טריאדות · הולכת קולות · הרמוניה למלודיה · גיוון אקורדים |
| **תיאוריה** | סולמות · אינטרוולים · מעגל החמישיות |
| **כלים ואימון** | כתיבת טאבים · טיונר · מטרונום · אימון אקורדים · אימון סולמות · אימון שמיעה |

שלושת כלי התרגול נקראים כולם "אימון" (Training), בעברית ובאנגלית.

לכל כלי כפתור "?" עם הסבר (`content/helpContent.ts`; `scripts/check-help.mjs` מוודא שלאף טאב לא חסר הסבר).

### CHORDS

- **By Name** (`ChordPicker/ChordPickerTab.tsx`) — שורש + טריאדה + אקסטנשן → 6 אצבועים נגינים (`findChordVoicings`). נפתח על האקורד האחרון (C בפעם הראשונה), כל בחירה מושמעת, "Surprise me" מגריל אקורד.
- **By Ear** (`ChordBuilder/ChordBuilderTab.tsx`) — מניחים תווים על הצוואר (כל תו מושמע) ומקבלים זיהוי בזמן אמת (`chordIdentifier.ts`, 3 שלבים), היפוכים ו-variations. בחירת variation מחליקה את הנקודות למקומן.

### SCALES

- **Explorer** (`ScalePanel/ScaleExplorer.tsx`) — כל סולם/מודוס על הצוואר, 5 פוזיציות, Tab. נקודות מזוהות לפי דרגה — שורש חדש מחליק את כל הדפוס, מודוס חדש מזיז רק את התווים שמשתנים. **JAM**: לופ I–IV–V–I מטריאדות הסולם עצמו בטמפו של המטרונום, תווי האקורד הנוכחי מסומנים בטבעת.
- **Triads** (`Triads/TriadsGenerator.tsx`, `utils/triads.ts`) — בוחרים אקורד ושלושה מיתרים, ורואים על צוואר אחד את כל הצורות מהמיתרים הפתוחים עד שריג 15, כל אחת בקו מתאר משלה. לחיצה בוחרת, משמיעה ופותחת חלון קטן עם השריגים וההיפוך; הנגינה עוברת עליהן מהראש ומעלה. בכוונה בלי: סינונים, סידור, מקרא.
- **Wheel** (`ScalePanel/ChordWheel.tsx`) — מעגל החמישיות, אקורדי הסולם לפי פונקציה, ופרוגרסיות נפוצות: ▶ מנגן ומשרטט את המסלול על הגלגל.

### INTERVALS

- **Explore** — שורש + אינטרוול על הצוואר (נפתח על M3), כולל רמזי שירים לחיצים שמנגנים את פתיחת השיר.
- **Measure** — נוגעים בשני תווים ומקבלים את המרחק האמיתי (כולל דצימות).
- **In a Chord** — כל האינטרוולים בתוך אקורד; נפתח על האקורד שנבחר במגש.

### VOICINGS

- **צורות אקורדים, בכל האפליקציה** (`utils/chordVoicings.ts`) — ספר אחד של צורות שגיטריסטים מנגנים, שורש בבס. אקורד או כיוון שאין בספר מחושב לפי אותם כללים: עד 4 אצבעות, עד 4 סריגים, בלי מיתר פתוח מתחת לבארה.
- **מספר או תו, בכל הצווארים** (`utils/dotLabels.ts`) — לחיצה על נקודה מחליפה את כל הנקודות בין 1·3·5 לשמות התווים, בכל הכלים יחד.
- **הולכת קולות** (`Voicings/VoiceLeading.tsx`) — האקורדים של הנגן אחד ליד השני, לכל אחד ה-1, 3, 5 (ו-7 כשיש) כתווים ועל הצורה שלו. פילטר לכל מספר; הנגינה משמיעה רק מה שמוצג (מספר יחיד = מנגינה); לחיצה על תו מראה איפה הוא חוזר. בכוונה בלי: סגנונות, אזורים בצוואר, ניתוח הרמוני, ציונים.
- **Harmonize** (`Voicings/MelodyChords.tsx`, `utils/melodyChords.ts`) — כותבים מנגינה בטאב, לוחצים על תו, ובוחרים לו אקורד (3–4 מהסולם, המנגינה למעלה) או קישוט (תו לפניו / יחד איתו / אחריו). הסדר נקבע לפי הרגע במנגינה (`readPulse`, `momentOf`): פעימה חזקה או חלשה, מתח לפני סיום, סיום. תו מודגש (>) נחשב פעימה חזקה. כל סימוני הנגינה (b ~ / h p) נשמרים. הכול מחושב באפליקציה, בלי AI. הסולם מזוהה לבד. ייצוא ל-PDF. בכוונה בלי: סגנונות, גרסאות, קריאה מתמונה, MIDI, הסברים.
- **גיוון אקורדים** (`Voicings/ChordVariations.tsx`, `utils/chordSwaps.ts`) — מחליף את Reharm ואת Extensions, בלי AI. "בשיר שלי": לוחצים על שם של אקורד ומקבלים חלון (`SwapSheet.tsx`) עם עד 6 גוונים של אותו אקורד. כל גוון נמדד מול השיר כפי שהוא עכשיו, כולל הגוונים שכבר נבחרו (תו משותף, צעד, בס שצועד, אותה רוח), ומקבל מסגרת: ירוק, צהוב או אדום (תו מחוץ לסולם). המסגרת מופיעה גם על האקורדים שנבחרו בשורה ומתעדכנת עם כל שינוי. מקור / חדש להשוואה, גם תוך כדי נגינה. "לפי סולם": שבעת האקורדים של סולם, אותו חלון. בכוונה אין: אקורד אחר במקום, סגנונות, רמות, הסברים, ספרות רומיות, כפתור שמשנה הכול.

### TOOLS

- **Tuner** (`Tools/Tuner.tsx`) — מיתר שמכוון ±5¢ במשך 0.7 שנ' "ננעל" (✓), המיתר הבא מסומן, 6 מיתרים → חותמת TUNED, ומד של 4 עמודות הלוגו. לחיצה על מיתר משמיעה צליל ייחוס.
- **Metronome** (`Tools/Metronome.tsx`) — טמפו ומשקל, Tap tempo, subdivisions, פס שמתרוקן בכל פעמה, **Speed trainer** (+4 BPM כל 4 תיבות עד יעד).
- **Tab Builder** (`Tools/TabBuilder.tsx`) — עורך טאב עם טכניקות, ניתוח, PDF, שמירה; ▶ PLAY עם playhead; ריף לדוגמה.
- **Audio→Tab** (`Tools/AudioToTab.tsx`) — **ירד מהאפליקציה בדצמבר 2026**, הקוד נשמר. למה: הדיוק לא הספיק (שמיעה כ-76 מ-100, אקורדים פתוחים נכתבו בצורות שאי אפשר לנגן), שרת התמלול מת, ותשובת ה-AI לא נקראה.
  - להחזיר: שורה ב-`STOPS` (`data/tools.ts`, עם `help: 'tools:audiotab'`), `case 'audio-tab'` ב-`App.tsx`, ו-`'audio-tab'` ב-`ENDLESS` (`TransitShell.tsx`).
  - לפני שמחזירים: מנוע תמלול חדש. המועמד הוא ה-API של Klangio (מחזיר Guitar Pro עם מיתר ושריג); הדיוק שלו עוד לא נבדק אצלנו.
- **הספרייה** נפתחת רק מתפריט החשבון (`offMenu` ב-`data/tools.ts`). הקטגוריה "אודיו" מופיעה בה רק למי ששמר תמלול.

#### Tuner — YIN

**קובץ:** `Tools/Tuner.tsx`

כוונן כרומטי בזמן אמת.

**אלגוריתם: YIN (2002, de Cheveigné & Kawahara)**

```
1. Difference function:
   d(τ) = Σ (x(t) - x(t+τ))²

2. Cumulative Mean Normalized Difference (CMNDF):
   d'(τ) = d(τ) / [(1/τ) × Σ d(j)]

3. Threshold detection: d'(τ) < 0.12

4. Parabolic interpolation:
   sub-sample accuracy בין ה-frames
```

**פרמטרים:**
- טווח גיטרה: 55–400 Hz (A1–G4)
- threshold: 0.12
- accuracy: ~1 cent

**תצוגה:**
- שם הנוטה + תדר בhz
- offset בcents (אדום = flat, ירוק = sharp)
- confidence bar
- "Play louder" אם האות חלש

**בחירות:**
- נים יעד (כל 6 נימים בcapo נוכחי)
- כיוון גיטרה (11 presets)

---

---

## תרגול

שלושה תרגולים — אקורדים (CHORDS), סולמות (SCALES), אינטרוולים (INTERVALS) — עם רכיבים משותפים:

- **StreakBoard** (`components/Practice/StreakBoard.tsx`) — רצף שמתגלגל ספרה-ספרה, שיא שמהבהב בשיא חדש, 4 עמודות הלוגו שמתמלאות לקראת אבן הדרך, חותמת "Streak ×5" בכל חמישית, ויעד יומי משותף (20 שאלות, `practice/daily.ts`) עם רצף ימים.
- **משוב** (`practice/feedback.ts`) — תשובה נכונה: צליל עולה + ספירה ליעד; שגויה: זמזום, רטט, רעידה של אזור התשובה. הטעות הראשונה בשאלה נסלחת (`practice/streak.ts`).
- **ענו בנגינה** (`practice/useMicNotes.ts`, `PlayToAnswer`) — המיקרופון מקשיב (YIN, `utils/pitch.ts`), ותו שמוחזק יציב עונה: באיות — ממלא את הקופסה הבאה; באינטרוולים — נגינת התו השני עונה (תווים אחרים מתעלמים).

---

## רכיבי Fretboard

- **InteractiveFretboard** — 6 × 12 לחיץ (By Ear); תו שמונח מושמע ומחליק במיתר כשטוענים אצבוע אחר.
- **DisplayFretboard** — תצוגה (Scale Explorer); נקודות לחיצות, מזוהות לפי `id` כדי להחליק, `target` מוסיף טבעת (Jam).
- **MiniFretboard** — אריחי אצבועים; נדלק רק כשהצורה שלו היא זו שמושמעת.
- **Dot** — הנקודה המשותפת: מיקום (מחליק), כניסה (pop), והדלקה עם טבעת בזמן שהתו נשמע.

---

## אינטגרציות חיצוניות

### Claude API

3 נקודות שימוש:

| פונקציה | קובץ | מודל | תפקיד |
|---------|------|------|--------|
| `analyzeProgression()` | `musicalAnalysis.ts` | Haiku | ניתוח אופי מוזיקלי |
| `suggestTabProgressions()` | `analyzeTab.ts` | Sonnet | הצעות פרוגרסיה לטאב |
| `refineNotesWithAI()` | `audioToTab.ts` | Sonnet | תיקון תמלול אודיו |

**הגדרה:** `VITE_ANTHROPIC_API_KEY` ב-.env

### Basic Pitch (ML)

מודל ML open-source לזיהוי pitch:
- **קלט:** mono audio, 22050 Hz
- **פלט:** notes עם confidence + duration
- **פרמטרים per-instrument:** acoustic/electric/bass/ukulele — thresholds שונים

### MT3 Server (אופציונלי)

FastAPI server חיצוני לתמלול:
- URL מוגדר על ידי המשתמש
- מעניק דיוק גבוה יותר לאודיו מורכב

### Tonal.js

ספריית תיאוריה מוזיקלית:
- זיהוי אקורדים (rotations, inversions)
- validation של שמות אקורדים
- chord names חוקיים לAPI

---

## פורמטי יצוא

### PDF (`pdfExport.ts`)

**Progression PDFs:**
- שמות אקורדים
- נוטות
- diagram פרטבורד (SVG)

**Tab PDFs:**
- שורות של 20 עמודות
- labels לנימים (e, B, G, D, A, E)
- סימוני bars
- ניואנסים (טכניקות)

### MIDI (`midiExport.ts`)

**Chord progressions:**
- 2 beats לאקורד ב-BPM מוגדר
- standard MIDI format

**Transcribed notes:**
- Variable-length quantity encoding
- On/Off events per-note עם timing מדויק
- קובץ .mid להורדה

### AlphaTex

- פורמט notation לנגן alphaTab
- יצוא מ-AudioToTab ו-TabBuilder

---

*מסמך זה נוצר אוטומטית מניתוח קוד המקור של ScaleUp.*
*גרסה: אוקטובר 2026*

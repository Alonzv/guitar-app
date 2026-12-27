// Per-tab help text shown by the "?" popover. Keyed by `${panel}:${sub}`.
// Each topic has an English and a Hebrew version; the popover toggles between
// them. Keep each body a few short, concrete sentences about what the tab does.

export interface HelpEntry {
  en: { title: string; body: string };
  he: { title: string; body: string };
}

export const HELP: Record<string, HelpEntry> = {
  // ── CHORDS ────────────────────────────────────────────────────────────────
  'chords:finder': {
    en: {
      title: 'By Name',
      body: 'Tap the chord\'s name to choose another: its root, its quality and a colour. You see it on the neck, other ways to play it, and the notes it is made of. Tap a shape to see it large and hear it. Tap a dot to switch between numbers and notes.',
    },
    he: {
      title: 'לפי שם',
      body: 'הקישו על שם האקורד כדי לבחור אחר: שורש, סוג וצבע נוסף. רואים אותו על הצוואר, עוד צורות לנגן אותו, ואת התווים שהוא בנוי מהם. הקשה על צורה מגדילה ומשמיעה אותה. לחיצה על נקודה מחליפה בין מספרים לתווים.',
    },
  },
  'chords:builder': {
    en: {
      title: 'By Ear',
      body: 'Place notes anywhere on the fretboard and the app identifies the chord you built in real time — with its inversions and alternate names. Great for figuring out a shape you found by ear. Tap a dot to switch between numbers and notes. Tap a string\'s name to take its note off.',
    },
    he: {
      title: 'לפי אוזן',
      body: 'מניחים תווים על הגריפ והאפליקציה מזהה בזמן אמת איזה אקורד בניתם — כולל היפוכים ושמות חלופיים. מצוין כדי להבין צורה שמצאתם באוזן. לחיצה על נקודה מחליפה בין מספרים לתווים. לחיצה על שם המיתר מסירה ממנו את התו.',
    },
  },
  'intervals:explore': {
    en: {
      title: 'Intervals',
      body: 'An interval is the distance between two notes. Heard a name, like minor 3rd? Tap the name at the top, choose it and the note it starts from, and you see its notes, its size and how it looks on the neck. The arrows show the same two notes in other places. Saw two notes in a solo or a riff? Tap them on the neck and the name at the top is the interval between them. Another tap starts a new pair. Play sounds the notes one after the other, then together. Tap a dot to switch between numbers and note names.',
    },
    he: {
      title: 'אינטרוולים',
      body: 'אינטרוול הוא המרחק בין שני תווים. שמעתם שם, למשל minor 3rd? הקישו על השם למעלה, בחרו אותו ומאיזה תו הוא מתחיל, ותראו את התווים, את המרחק ואיך הוא נראה על הצוואר. החיצים מראים את אותם שני תווים במקומות אחרים. ראיתם שני תווים בסולו או בריף? הקישו עליהם על הצוואר, והשם למעלה הוא האינטרוול ביניהם. הקשה נוספת מתחילה זוג חדש. "נגנו" משמיע את התווים אחד אחרי השני ואז ביחד. הקשה על נקודה מחליפה בין מספרים לשמות תווים.',
    },
  },
  'intervals:practice': {
    en: {
      title: 'Training: ear',
      body: 'Listen and say what you heard. Chords, Intervals and Scales are paths of five stages each. In Chords: is it Major or Minor, first a few times on each root and in the end inside a progression. In Intervals: how far over the first note is the second, first only 3 or 5, and every stage adds one more. In Scales: is the scale Major or Minor, and then which of its notes was played after it. A round is ten questions, and eight right open the next stage. After a mistake you hear what you chose and then what it was, and the question comes back later in the round. Tap either of the two to hear it again.',
    },
    he: {
      title: 'אימון: שמיעה',
      body: 'מאזינים ואומרים מה שמעתם. לאקורדים, לאינטרוולים ולסולמות יש מסלול של חמישה שלבים לכל אחד. באקורדים: האם זה Major או Minor, בהתחלה כמה פעמים על כל שורש ובסוף בתוך מהלך. באינטרוולים: כמה רחוק התו השני מעל הראשון, בהתחלה רק 3 או 5, ובכל שלב מתווסף עוד אחד. בסולמות: האם הסולם Major או Minor, ואחר כך איזה תו מתוכו נוגן אחריו. בכל סיבוב עשר שאלות, ושמונה נכונות פותחות את השלב הבא. אחרי טעות שומעים את מה שבחרתם ואז את מה שזה היה, והשאלה חוזרת בהמשך הסיבוב. הקשה על אחד מהשניים משמיעה אותו שוב.',
    },
  },
  'chords:practice': {
    en: {
      title: 'Training: chords',
      body: 'A chord is on the neck with a question mark where a note is missing. Pick the note that completes it, and hear the chord. A path of five stages: first the 3 of Major chords, then Minor too, then any of the notes, then chords with a 7, and in the end a whole chord from its name, in any order. A round is ten questions, and eight right open the next stage. After a mistake you hear what you chose and then what it was, and the question comes back later in the round.',
    },
    he: {
      title: 'אימון: אקורדים',
      body: 'על הצוואר מופיע אקורד, ובמקום אחד מתוכו סימן שאלה. בוחרים את התו שמשלים אותו, ושומעים את האקורד. יש מסלול של חמישה שלבים: קודם ה-3 באקורדי Major, אחר כך גם Minor, אחר כך כל אחד מהתווים, אחר כך אקורדים עם 7, ובסוף אקורד שלם לפי השם, בכל סדר. בכל סיבוב עשר שאלות, ושמונה נכונות פותחות את השלב הבא. אחרי טעות שומעים את מה שבחרתם ואז את מה שזה היה, והשאלה חוזרת בהמשך הסיבוב.',
    },
  },
  'scales:practice': {
    en: {
      title: 'Training: scales',
      body: 'A scale is on the neck with a question mark where a note is missing. Pick the note that completes it, and hear the scale. A path of five stages: one note missing in Major, then in Minor, then two missing, then only the 1, 3 and 5 are given, and in the end the whole scale from its name, in any order. A round is ten questions, and eight right open the next stage. After a mistake you hear the scale with what you chose and then as it is, and the question comes back later in the round.',
    },
    he: {
      title: 'אימון: סולמות',
      body: 'על הצוואר מופיע סולם, ובמקום אחד מתוכו סימן שאלה. בוחרים את התו שמשלים אותו, ושומעים את הסולם. יש מסלול של חמישה שלבים: קודם חסר תו אחד ב-Major, אחר כך ב-Minor, אחר כך חסרים שניים, אחר כך מקבלים רק 1, 3 ו-5, ובסוף סולם שלם לפי השם, בכל סדר. בכל סיבוב עשר שאלות, ושמונה נכונות פותחות את השלב הבא. אחרי טעות שומעים את הסולם עם מה שבחרתם ואז כמו שהוא, והשאלה חוזרת בהמשך הסיבוב.',
    },
  },
  'chords:analyzer': {
    en: {
      title: 'Analyze',
      body: 'Feed in a chord progression and get its detected key, the Roman-numeral function of each chord, and an AI reading of what makes it tick. Use it to understand why a progression works.',
    },
    he: {
      title: 'ניתוח',
      body: 'מזינים פרוגרסיית אקורדים ומקבלים את הטוניקה שזוהתה, את התפקיד (ספרות רומיות) של כל אקורד, וניתוח AI שמסביר מה גורם לה לעבוד. שימושי כדי להבין למה פרוגרסיה מצלצלת טוב.',
    },
  },

  // ── SCALES ────────────────────────────────────────────────────────────────
  'scales:explorer': {
    en: {
      title: 'Scales',
      body: 'Tap the scale\u2019s name to choose another. Under it are its notes: tap one to light it up on the neck, and again to see them all. After the line is the relative scale, the one with the same notes, or a mode\u2019s parent; tap to move to it. Positions 1 to 5 each hold the whole scale under one hand, and Play plays the one you chose from root to root. Tap a dot to switch between numbers and note names.',
    },
    he: {
      title: 'סולמות',
      body: 'הקישו על שם הסולם כדי לבחור אחר. מתחתיו התווים שלו: הקשה על תו מאירה אותו על הצוואר, והקשה נוספת מחזירה את כולם. אחרי הקו מופיע הסולם הרלטיבי, זה שיש לו אותם תווים, ובמודוסים סולם האם; הקשה עוברת אליו. בכל אחת מהפוזיציות 1 עד 5 נמצא כל הסולם מתחת ליד אחת, ו"נגנו" מנגן את הפוזיציה שבחרתם משורש לשורש. הקשה על נקודה מחליפה בין מספרים לשמות תווים.',
    },
  },
  'scales:triads': {
    en: {
      title: 'Triads',
      body: 'A triad is a chord\'s three notes. Tap the chord\'s name to choose another, and pick three strings: you see every way to play it there, on one neck. Tap a shape to hear it and see its frets and inversion. Found three notes and want their name? Press Mark notes and tap them on the neck: the title says which chord they are. Tap the title or All shapes to see where else it can be played. Tap a dot to switch between numbers and notes.',
    },
    he: {
      title: 'טריאדות',
      body: 'טריאדה היא שלושת התווים של האקורד. הקישו על שם האקורד כדי לבחור אחר, ובחרו שלושה מיתרים: רואים על צוואר אחד את כל הדרכים לנגן אותו שם. לחיצה על צורה משמיעה אותה ופותחת חלון עם השריגים וההיפוך. מצאתם שלושה תווים ורוצים לדעת מה השם שלהם? לחצו על "סימון על הצוואר" וסמנו אותם: השם מופיע למעלה, והקשה עליו או על "כל הצורות" מראה איפה עוד מנגנים אותו. לחיצה על נקודה מחליפה בין מספרים לתווים.',
    },
  },
  'scales:wheel': {
    en: {
      title: 'Circle of Fifths',
      body: 'Tap a note and the wheel turns it to the top: that is your key. The lit chords are the ones that belong to it, and the numeral under each is its place in the key: I is home, V pulls back to it. The outer ring is major, the inner one minor. Tap the middle to choose any key, major or minor.',
    },
    he: {
      title: 'מעגל החמישיות',
      body: 'הקישו על תו והגלגל יסתובב כך שהוא למעלה: זה הסולם שלכם. האקורדים המוארים שייכים אליו, והמספר מתחת לכל אחד הוא המקום שלו בסולם: I הוא הבית, V מושך חזרה אליו. הטבעת החיצונית היא Major והפנימית Minor. הקשה על האמצע פותחת בחירה של כל סולם.',
    },
  },

  // ── VOICINGS ────────────────────────────────────────────────────────────────
  'voicings:voiceleading': {
    en: {
      title: 'Voice Leading',
      body: 'Your chords side by side, each with its 1, 3 and 5. Tap a number to hide or show it in every chord: leave only the 3 and you can follow the thirds straight across. Play sounds only what you see. Tap a note to find it in the other chords, so you know which finger can stay. Drag a chord to move it, or press ✕ to remove it.',
    },
    he: {
      title: 'הולכת קולות',
      body: 'האקורדים שלכם אחד ליד השני, וכל אחד עם ה־1, ה־3 וה־5 שלו. לחיצה על מספר מסתירה או מציגה אותו בכל האקורדים: אם משאירים רק את 3, רואים את כל השלישיות ברצף. הנגינה משמיעה רק את מה שרואים. לחיצה על תו מראה איפה עוד הוא מופיע, וככה יודעים איזו אצבע יכולה להישאר. גוררים אקורד כדי להזיז אותו, ולוחצים על ✕ כדי להסיר.',
    },
  },
  'bass:chords': {
    en: {
      title: 'The Bass: Chords',
      body: 'Put in your chords, as many as you like, and see where their notes are on a bass. You see one chord at a time, on the part of the neck you choose. The 1 is blue, and the empty ring shows where the next chord starts: tap it to go there. The number buttons turn the 1, 3, 5 (and a 6 or 7, if the chord has one) on and off. Tap a dot to hear it and to switch between numbers and note names.',
    },
    he: {
      title: 'The Bass: אקורדים',
      body: 'מכניסים כמה אקורדים שרוצים ורואים איפה התווים שלהם על הבס. בכל פעם רואים אקורד אחד, באזור של הצוואר שבחרתם. ה-1 בכחול, והעיגול הריק מראה איפה מתחיל האקורד הבא: הקישו עליו כדי לעבור אליו. כפתורי המספרים מדליקים ומכבים את ה-1, ה-3 וה-5 (וגם 6 או 7, אם יש באקורד). הקשה על נקודה משמיעה אותה ומחליפה בין מספרים לשמות תווים.',
    },
  },
  'bass:line': {
    en: {
      title: 'The Bass: Line',
      body: 'A bass line for your chords, one bar for each. Choose how it moves (bouncy, singing or walking) and where on the neck, and tap Another line for a new idea. Tap a note to see what could stand there instead. In the tab, h is a hammer-on, p is a pull-off, and / and \\ are slides. Tap a chord\'s name to see it on the neck. Save keeps the line in your Library.',
    },
    he: {
      title: 'The Bass: ליין',
      body: 'ליין בס לאקורדים שלכם, תיבה לכל אקורד. בוחרים איך הוא זז (קופץ, שר או הולך) ובאיזה אזור בצוואר, ו"ליין אחר" נותן רעיון חדש. הקישו על תו כדי לראות במה אפשר להחליף אותו. בטאב, h הוא האמר און, p הוא פול אוף, ו-/ או \\ הם סלייד. הקשה על שם של אקורד מראה אותו על הצוואר. "שמירה" שומרת את הליין בספרייה.',
    },
  },
  'voicings:harmonizer': {
    en: {
      title: 'Harmonize',
      body: 'Write a melody as tab, then tap one of its notes. You get the chords that hold it, and single notes that suit it: just before, together with it, or just after. The order follows the beat: build-up before an ending, home on the ending. Mark a stressed note with > and it counts as a strong beat. A tap adds and plays it, another tap takes it off. The key is found for you, and you can change it. PDF prints it all.',
    },
    he: {
      title: 'הרמוניה למלודיה',
      body: 'כותבים מנגינה בטאב ולוחצים על אחד התווים שלה. מקבלים את האקורדים שמתאימים לו, ותווי קישוט: רגע לפניו, יחד איתו או רגע אחריו. הסדר לפי הפעימה: מתח לפני סיום, ובית בסיום. תו שמסמנים ב־< נחשב פעימה חזקה. לחיצה מוסיפה ומשמיעה, ולחיצה נוספת מורידה. הסולם מזוהה לבד ואפשר לשנות אותו. PDF מדפיס את הכול.',
    },
  },
  'voicings:swaps': {
    en: {
      title: 'In my song',
      body: 'Write the chords of your song and tap the name of one. You get the same chord in other colours. The frame shows how each one sits with the rest of the song: green fits well, yellow partly, red does not. Every choice you make updates the others. The number beside a shape is the lowest fret you play. A tap puts one in and plays it, another tap takes it out. Play lets you hear it in the song. Original and New let you compare. Clear empties the song.',
    },
    he: {
      title: 'בשיר שלי',
      body: 'כותבים את האקורדים של השיר ולוחצים על שם של אחד מהם. מקבלים את אותו אקורד בגוונים נוספים. המסגרת מראה כמה כל אחד משתלב בשאר השיר: ירוק מצוין, צהוב חלקית, אדום לא משתלב. כל בחירה שלכם מעדכנת את השאר. המספר ליד הציור הוא השריג הנמוך ביותר שלוחצים עליו. לחיצה מכניסה גוון ומשמיעה אותו, ולחיצה נוספת מוציאה. עם נגנו שומעים אותו בתוך השיר. עם מקור וחדש אפשר להשוות. ניקוי מרוקן את השיר.',
    },
  },
  'voicings:swapskey': {
    en: {
      title: 'By key',
      body: 'No song yet? Pick a key and see its seven chords. Tap the name of one to hear it in other colours, all with notes of the key. Add to my song, in that window, puts the one you chose at the end of your song.',
    },
    he: {
      title: 'לפי סולם',
      body: 'עוד אין שיר? בוחרים סולם ורואים את שבעת האקורדים שלו. לוחצים על שם של אקורד ושומעים אותו בגוונים נוספים, כולם עם תווים מהסולם. הכפתור הוספה לשיר שלי בחלון מכניס את מה שבחרתם לסוף השיר.',
    },
  },

  // ── TOOLS ─────────────────────────────────────────────────────────────────
  'tools:tuner': {
    en: {
      title: 'Tuner',
      body: 'A chromatic tuner that listens through your mic and shows how sharp or flat each string is in real time. Pick a tuning and tune each string until it reads in the centre.',
    },
    he: {
      title: 'טיונר',
      body: 'טיונר כרומטי שמאזין דרך המיקרופון ומראה בזמן אמת כמה כל מיתר גבוה או נמוך. בוחרים כיוון ומכווננים כל מיתר עד שהוא במרכז.',
    },
  },
  'tools:metronome': {
    en: {
      title: 'Metronome',
      body: 'Keep time while you practise. Set the tempo and time signature and play along to a steady click, with an accented downbeat on each bar.',
    },
    he: {
      title: 'מטרונום',
      body: 'שומר על קצב בזמן תרגול. קובעים טמפו ומשקל, ומנגנים לפי קליק יציב עם הדגשה על הפעמה הראשונה בכל תיבה.',
    },
  },
  'tools:tabbuilder': {
    en: {
      title: 'Tab Writer',
      body: 'Write guitar tablature by placing fret numbers on the strings, add bars and techniques, then play it back, export a PDF or save it to your Library.',
    },
    he: {
      title: 'כתיבת טאבים',
      body: 'כותבים טבלטורה לגיטרה או לבס: מציבים מספרי שריגים על המיתרים, מוסיפים תיבות וטכניקות, ואז מנגנים, מייצאים PDF או שומרים לספרייה.',
    },
  },
  'tools:audiotab': {
    en: {
      title: 'Audio to Tab',
      body: 'Upload or record a guitar part and the app transcribes it into tab automatically, using pitch detection plus an AI clean-up pass. Edit the result, then export or save it.',
    },
    he: {
      title: 'אודיו לטאב',
      body: 'מעלים או מקליטים קטע גיטרה והאפליקציה מתמללת אותו לטאב אוטומטית — זיהוי גובה צליל בתוספת ליטוש AI. אפשר לערוך את התוצאה, לייצא או לשמור.',
    },
  },
};

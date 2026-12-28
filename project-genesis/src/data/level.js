/**
 * Level-wide rules.
 *  novaPunishes: the master switch for NOVA's punishments (narrative/Punishments.js). A chapter can only punish when
 *                this is on AND the chapter's own `punishes` is on. Chapters 1 and 2 do not punish.
 */
export const LEVEL = {
  id: 'genesis',
  novaPunishes: false,
};

/**
 * The five chapters of PROJECT GENESIS. A chapter is made of LOGICAL rooms; a logical room can span several areas
 * (the room definitions in data/rooms.js, which keep their own layout, puzzles and task list).
 *  - Between two areas of the same logical room the player walks freely, both ways (the entry frame of the later area
 *    leads back). No warning, no checkpoint.
 *  - Between two logical rooms there is a one-way door (with the "stay and keep looking" choice), and the checkpoint
 *    of the new room is saved when the player first enters it.
 *  Flags: room.<roomId>.entered (first entry, checkpoint saved), room.<roomId>.solved (every area of it solved),
 *         room.<roomId>.done (left through its one-way door), stay.<roomId> (chose to stay once), chapter.<id>.done.
 * Chapters 1 and 2 are built. The others list the number of rooms planned and have no rooms yet.
 *
 * Difficulty rises chapter by chapter (`difficulty`): 1 very easy (the player learns the atmosphere and the kinds of
 * puzzles), 2 easy rising to a little medium in its last room, 3 medium, 4 medium to hard, 5 hard.
 *
 * Per chapter:
 *  nova:      'kind' (Chapter 1: calm and friendly, her face never turns cold) or 'evasive' (Chapter 2: she avoids
 *             questions and grows subtly defensive; a cold or evasive face and a short glitch, but nothing more).
 *  punishes:  NOVA's punishments (narrative/Punishments.js). Off in Chapters 1 and 2: exploring is never punished.
 *  end:       the chapter-complete screen. Its CONTINUE button leads into the next chapter once that one is built.
 *  Chapter 5 will hold the endings: the good one for a player who pieced together everything Subject 04 left behind,
 *  the bad one for a player who followed NOVA all the way (details to come with Chapter 5).
 */
export const CHAPTERS = [
  {
    id: 'ch1',
    number: 1,
    title: 'The Arrival',
    nova: 'kind',
    punishes: false,
    difficulty: 'very easy',
    rooms: [{ id: 'ch1.r1', name: 'ARRIVAL WING', areas: ['reception', 'testing'] }],
    start: 'reception',
    end: {
      tag: 'CHAPTER 1 COMPLETE',
      title: 'THE ARRIVAL',
      lines: [
        'Beyond the Testing Room the corridor runs on, and the lights ahead come on one by one, as if they were waiting for you.',
        'NOVA: Well done, Subject 07. You did very well today. Rest for a moment. We will continue shortly.',
        'You keep thinking of the scratches on the glass. You have been here before.',
        'Behind you, in the last pane of glass, someone stands very still and watches you go.',
      ],
      teaser: 'NEXT \u2014 CHAPTER 2: THE FORGOTTEN SUBJECT',
    },
  },
  {
    id: 'ch2',
    number: 2,
    title: 'The Forgotten Subject',
    nova: 'evasive',
    punishes: false,
    difficulty: 'easy, rising to a little medium',
    // One area per logical room: every room is a single space, and each door between them is one way
    rooms: [
      { id: 'ch2.r1', name: 'TRANSFER CORRIDOR', areas: ['transfer'] },
      { id: 'ch2.r2', name: 'RECORDS ARCHIVE', areas: ['archive'] },
      { id: 'ch2.r3', name: 'OBSERVATION WING', areas: ['wing'] },
    ],
    start: 'transfer',
    end: {
      tag: 'CHAPTER 2 COMPLETE',
      title: 'THE FORGOTTEN SUBJECT',
      lines: [
        'Beyond the Observation Wing the corridor is cold, and very quiet.',
        'NOVA: Your evaluation is becoming increasingly irregular, Subject 07. We will continue.',
        'Subject 04 was withdrawn on paper. The building still remembers them.',
        'Behind you, in the last window, the glass fogs for a moment, as if someone breathed on it from the other side.',
      ],
      teaser: 'TO BE CONTINUED \u2014 CHAPTER 3: THE HIDDEN TRUTH',
    },
  },
  { id: 'ch3', number: 3, title: 'The Hidden Truth', planned: 5, difficulty: 'medium', rooms: [] },
  { id: 'ch4', number: 4, title: 'The Truth Behind Genesis', planned: 7, difficulty: 'medium to hard', rooms: [] },
  { id: 'ch5', number: 5, title: 'The Final Protocol', planned: 1, difficulty: 'hard', rooms: [] },
];

/** Where an area sits: { chapter, room, roomIndex, areaIndex, first, last } (null for an unknown area). */
export function placeOf(areaId) {
  for (const chapter of CHAPTERS) {
    for (const [roomIndex, room] of chapter.rooms.entries()) {
      const areaIndex = room.areas.indexOf(areaId);
      if (areaIndex >= 0) return { chapter, room, roomIndex, areaIndex, first: areaIndex === 0, last: areaIndex === room.areas.length - 1 };
    }
  }
  return null;
}

/** The chapter an area belongs to (Chapter 1 for anything unknown). */
export const chapterOf = (areaId) => placeOf(areaId)?.chapter ?? CHAPTERS[0];

/** True when two areas belong to the same logical room (the player may walk between them both ways). */
export const sameRoom = (a, b) => !!a && !!b && placeOf(a)?.room.id === placeOf(b)?.room.id;

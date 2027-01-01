/**
 * The playbook: what a club learns from a whole era and never loses again.
 *
 * Pages do not make the squad stronger. They let you see more, do more and plan
 * further ahead, so that every climb asks better questions than the last one.
 * Each chapter is learned in order.
 */
export const CHAPTERS = {
  analyst: { name: 'Analyst', does: 'See more' },
  coach: { name: 'Coach', does: 'Do more' },
  scouts: { name: 'Scouts', does: 'Find better' },
  club: { name: 'Club', does: 'Carry over' },
} as const;
export type ChapterId = keyof typeof CHAPTERS;
export const CHAPTER_IDS = Object.keys(CHAPTERS) as ChapterId[];

export interface PageDef {
  chapter: ChapterId;
  name: string;
  does: string;
}

export const PAGES = {
  film: {
    chapter: 'analyst',
    name: 'Film room',
    does: 'Opponents\' five stats in numbers, next to yours.',
  },
  odds: {
    chapter: 'analyst',
    name: 'Real odds',
    does: 'Your true chance with each game plan, not just the chance on paper.',
  },
  form: {
    chapter: 'analyst',
    name: 'Form guide',
    does: 'See who is hot and who is off before the match starts.',
  },
  flex: {
    chapter: 'coach',
    name: 'Flex drills',
    does: 'Out of position, players lose only what the wrong stats cost them, not the extra tenth.',
  },
  tempo: {
    chapter: 'coach',
    name: 'Tempo',
    does: 'Your game plans decide more of every match. Good ones win more, bad ones lose more.',
  },
  answers: {
    chapter: 'coach',
    name: 'Prepared answers',
    does: 'The coach picks the best plan for each opponent, your own stats included. No more orders to write.',
  },
  rotation: {
    chapter: 'coach',
    name: 'Rotation',
    does: 'The best five against each opponent start, picked from your whole roster.',
  },
  watchlist: {
    chapter: 'scouts',
    name: 'Watch list',
    does: 'Hold three players between reports instead of one.',
  },
  wanted: {
    chapter: 'scouts',
    name: 'Wanted list',
    does: 'Name the position you need. Half of every report will be for it.',
  },
  night: {
    chapter: 'scouts',
    name: 'Night shift',
    does: 'Come back to the newest report and the best player from the one before.',
  },
  core: {
    chapter: 'club',
    name: 'Core players',
    does: 'Take two players into the next era instead of one.',
  },
  contacts: {
    chapter: 'club',
    name: 'Old contacts',
    does: 'New eras start with scouting only three levels below your best.',
  },
  dynasty: {
    chapter: 'club',
    name: 'Dynasty',
    does: 'Take three players into the next era.',
  },
} as const satisfies Record<string, PageDef>;

export type PageId = keyof typeof PAGES;
export const PAGE_IDS = Object.keys(PAGES) as PageId[];

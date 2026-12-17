export const LANES = ['code', 'incidents', 'docs'];

export const LANE_LABELS = {
  code: 'Code',
  incidents: 'Incidents',
  docs: 'Docs',
};

/**
 * Starting values from the PRD, to tune on the sample company.
 * A person is an understudy in a lane when their decayed weight there is at least
 * max(floor, relativeShare * leader's weight).
 */
export const DEFAULT_SCORING = Object.freeze({
  tauDays: 90,
  floor: 1.5,
  relativeShare: 0.25,
  // A closed handover item is practice, not proof. It fades three times faster than real
  // work unless the person later does real work in the same lane (then it ages normally).
  practiceTauDays: 30,
  // However many handover items someone closes in one lane, practice adds at most this much
  // weight there: closing ten tickets is not ten incidents.
  practiceCap: 1,
});

export const DAY_MS = 86_400_000;

// The six Praxis stages, in model order (p.6, 14-15). Spelling corrected to "PERSEVERE".
// Used as the stage tag on courses, services and cards. No imports, so scripts can load it too.
export const praxisStages = ['PROBE', 'PREPARE', 'PROTECT', 'PROGRESS', 'PERSEVERE', 'PIONEER'] as const;

export type PraxisStage = (typeof praxisStages)[number];

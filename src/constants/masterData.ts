import configuration from '../../data/masterData.json' with { type: 'json' };

// Copies and freezing prevent one page from mutating shared choices for others.
export const masterData = Object.freeze({
  departments: Object.freeze(Object.fromEntries(Object.entries(configuration.departments)
    .map(([department, designations]) => [department, Object.freeze([...designations])]))),
  employmentTypes: Object.freeze([...configuration.employmentTypes]),
  skills: Object.freeze([...configuration.skills]),
  genders: Object.freeze([...configuration.genders]),
  statuses: Object.freeze([...configuration.statuses]),
});

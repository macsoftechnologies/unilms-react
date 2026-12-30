/**
 * Term wording for semester and annual programs (MP3).
 * Annual programs (e.g. Pharm.D, D.Pharm) store the year number where semester programs store the
 * semester number, so "Semester 3" must read "Year 3" for them.
 */
export const isAnnualTerm = (programOrTermType) => {
  const t = typeof programOrTermType === 'string' ? programOrTermType : programOrTermType?.termType;
  return String(t || '').toUpperCase() === 'ANNUAL';
};

/** "Semester 3" or "Year 3". */
export const termLabel = (n, programOrTermType) => `${isAnnualTerm(programOrTermType) ? 'Year' : 'Semester'} ${n ?? 1}`;

/** Short form for tables: "Sem 3" or "Year 3". */
export const termShort = (n, programOrTermType) => `${isAnnualTerm(programOrTermType) ? 'Year' : 'Sem'} ${n ?? 1}`;

/** The word alone: "semester" / "year". */
export const termWord = (programOrTermType) => (isAnnualTerm(programOrTermType) ? 'year' : 'semester');

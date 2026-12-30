/**
 * Resume ATS score (0–100). One formula for the Career Hub and the Resume Builder.
 * Program on record 25 · skills 5 each up to 25 · at least one project 25 ·
 * at least one experience 15 · at least one certification 10.
 */
const hasText = (v) => typeof v === 'string' && v.trim() !== '' && v.trim() !== 'Not set';

export const computeAtsScore = ({ program, skills = [], projects = [], experience = [], certifications = [] } = {}) => {
  const realProjects = (projects || []).filter((p) => hasText(p?.title) || hasText(p?.description));
  const realExperience = (experience || []).filter((e) => hasText(e?.role) || hasText(e?.company) || hasText(e?.description));
  return Math.min(
    100,
    (hasText(program) ? 25 : 0) +
      Math.min(25, (skills || []).length * 5) +
      (realProjects.length > 0 ? 25 : 0) +
      (realExperience.length > 0 ? 15 : 0) +
      ((certifications || []).length > 0 ? 10 : 0),
  );
};

/** Score from the /career/me or /career/me/summary response. */
export const atsScoreFromProfile = (profile) => {
  if (!profile) return 0;
  const arr = (v) => (Array.isArray(v) ? v : []);
  return computeAtsScore({
    program: profile.computedEducation?.program,
    skills: arr(profile.skillsJson),
    projects: arr(profile.projectsJson),
    experience: arr(profile.experienceJson),
    certifications: arr(profile.certificationsJson),
  });
};

export default computeAtsScore;

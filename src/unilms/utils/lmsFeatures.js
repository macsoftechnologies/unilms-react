export const LMS_FEATURE_CATALOG = [
  { key: 'masterclasses', label: 'Masterclasses', description: 'Video courses for students (/lms/learn)' },
  { key: 'creatorContent', label: 'Creator courses (licensed content)', description: 'Courses published by platform creators and licensed to this college' },
  { key: 'resumeBuilder', label: 'Resume Builder', description: 'Students build and download their resume' },
  { key: 'portfolio', label: 'Digital Portfolio', description: 'Public portfolio page with a shareable link' },
  { key: 'careerHub', label: 'Career Hub', description: 'Career overview page for students' },
  { key: 'interviewPrep', label: 'Interview Prep', description: 'Resume-based mock interview practice' },
];

export const isLmsFeatureOn = (tenant, key) => {
  if (!tenant || !(tenant.lmsEnabled === true || tenant.lms_enabled === true)) return false;
  const f = tenant.lmsFeatures || tenant.lms_features || {};
  return f[key] !== false;
};

export const cleanLmsFeaturesPayload = (featuresObj) => {
  const out = {};
  if (!featuresObj || typeof featuresObj !== 'object') return out;
  for (const item of LMS_FEATURE_CATALOG) {
    if (featuresObj[item.key] === false) out[item.key] = false;
  }
  return out;
};

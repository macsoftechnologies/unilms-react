import React from 'react';
import OrgInternshipsApplications from './applications';

// Faculty mentors see only their own mentees (the server filters by mentor) and review milestones there.
const OrgInternshipsFacultyMentorship = () => <OrgInternshipsApplications title="My Internship Mentees" />;

export default OrgInternshipsFacultyMentorship;

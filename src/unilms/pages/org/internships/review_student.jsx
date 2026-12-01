import React from 'react';
import OrgInternshipsApplications from './applications';

// Milestone reviews are done per submission on the applications screen (score + feedback),
// against the real submission records; there is no separate evaluation form.
const OrgInternshipsReviewStudent = () => <OrgInternshipsApplications initialStatus="Accepted" title="Review Intern Milestones" />;

export default OrgInternshipsReviewStudent;

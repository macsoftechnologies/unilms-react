import React from 'react';
import OrgInternshipsApplications from './applications';

// Completion audit: active interns with milestone progress; "Mark completed" needs every milestone reviewed.
const OrgInternshipsTpoAudit = () => <OrgInternshipsApplications initialStatus="Accepted" title="Internship Completion Audit" />;

export default OrgInternshipsTpoAudit;

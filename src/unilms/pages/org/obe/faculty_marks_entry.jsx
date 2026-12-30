import React from 'react';
import { Navigate } from 'react-router-dom';

/**
 * The old OBE "Internal Marks Entry" screen used sample components and saved to the wrong
 * endpoint (it always showed "saved"). Internal marks are now entered on the real
 * Marks Entry screen, which saves per component and feeds CO attainment.
 */
const OrgObeFacultyMarksEntry = () => <Navigate to="/unilms/org/marks/entry" replace />;

export default OrgObeFacultyMarksEntry;

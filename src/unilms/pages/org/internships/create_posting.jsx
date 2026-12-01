import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

// Postings are created and edited on the Internships screen (one form, saved to the server).
const OrgInternshipsCreatePosting = () => {
  const navigate = useNavigate();
  useEffect(() => {
    navigate('/unilms/org/internships', { replace: true });
  }, [navigate]);
  return null;
};

export default OrgInternshipsCreatePosting;

import React from 'react';
import { useTenant } from '../context/TenantContext';
import { isLmsFeatureOn, LMS_FEATURE_CATALOG } from '../utils/lmsFeatures';
import FeatureOff from '../pages/lms/FeatureOff';

const LmsFeatureRoute = ({ feature, children }) => {
  const { tenant, currentTenant } = useTenant();
  const activeTenant = currentTenant || tenant;

  if (!activeTenant?.id) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div
          style={{
            width: '28px',
            height: '28px',
            border: '2.5px solid rgba(124, 58, 237, 0.2)',
            borderTopColor: '#7C3AED',
            borderRadius: '50%',
            animation: 'unilmsSpin 0.75s linear infinite',
          }}
        />
      </div>
    );
  }

  if (!isLmsFeatureOn(activeTenant, feature)) {
    const meta = LMS_FEATURE_CATALOG.find((f) => f.key === feature);
    return <FeatureOff featureName={meta?.label || 'This feature'} />;
  }
  return children;
};

export default LmsFeatureRoute;

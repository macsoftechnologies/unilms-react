import admissionsService from '../services/admissions.service';
import { notify } from './notify';

// D3: approve an application. When mandatory documents are missing, an admin can approve anyway
// with a reason (saved in the audit trail); others are told what is missing.
// Returns true when the application ends up approved.
export async function approveApplicationWithDocCheck({ appId, candidateName, promptDialog }) {
  try {
    await admissionsService.updateApplicationStatus(appId, 'Approved');
    return true;
  } catch (err) {
    const data = err?.response?.data || {};
    if (data.error !== 'MISSING_MANDATORY_DOCUMENTS') {
      notify(data.message || err?.message || 'Failed to approve the application.', 'error');
      return false;
    }
    if (!data.details?.canOverride) {
      notify(`${data.message} Only a college admin can approve without them.`, 'warning');
      return false;
    }
    const reason = await promptDialog({
      title: 'Mandatory documents missing',
      message: `${(data.details?.missingDocuments || []).join(', ')} not uploaded or verified for "${candidateName || 'this candidate'}". To approve anyway, give the reason. It is saved in the audit trail.`,
      placeholder: 'e.g. Original TC to be submitted at joining',
      confirmText: 'Approve anyway',
      variant: 'danger',
      required: true,
    });
    if (!reason || !reason.trim()) return false;
    try {
      await admissionsService.updateApplicationStatus(appId, 'Approved', { overrideMissingDocuments: true, overrideReason: reason.trim() });
      notify('Application approved. The reason was saved in the audit trail.', 'success');
      return true;
    } catch (err2) {
      notify(err2?.response?.data?.message || err2?.message || 'Failed to approve the application.', 'error');
      return false;
    }
  }
}

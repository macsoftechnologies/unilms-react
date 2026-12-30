// Central Data Store for Correspondence Module (In-App Templates & Festival Campaigns)
import apiClient from '../../../services/api';
import { settingValue } from '../../../utils/settings';
import notificationsService from '../../../services/notifications.service';

export const initialTemplates = [];
export const initialFestivals = [];

let _cachedTemplates = null;
let _cachedFestivals = null;

export const getStoredTemplates = () => _cachedTemplates || initialTemplates;
export const getStoredFestivals = () => _cachedFestivals || initialFestivals;

export const loadTemplates = async () => {
  const val = settingValue(await apiClient.get('/tenants/settings/unilms_correspondence_templates'));
  const list = Array.isArray(val) ? val : [];
  _cachedTemplates = list;
  return list;
};

export const saveStoredTemplates = async (templates) => {
  await apiClient.post('/tenants/settings/unilms_correspondence_templates', { value: templates });
  _cachedTemplates = templates;
  return templates;
};

export const loadFestivals = async () => {
  const val = settingValue(await apiClient.get('/tenants/settings/unilms_correspondence_festivals'));
  const list = Array.isArray(val) ? val : [];
  _cachedFestivals = list;
  return list;
};

export const saveStoredFestivals = async (festivals) => {
  await apiClient.post('/tenants/settings/unilms_correspondence_festivals', { value: festivals });
  _cachedFestivals = festivals;
  return festivals;
};

export const saveTemplate = async (templateData, currentTemplates = getStoredTemplates()) => {
  let updated;
  if (templateData.id) {
    updated = currentTemplates.map((t) =>
      t.id === Number(templateData.id) ? { ...t, ...templateData, id: Number(templateData.id) } : t,
    );
  } else {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const newTemplate = {
      id: Date.now(),
      name: templateData.name,
      type: templateData.type || 'Festival',
      body_text: templateData.body_text || '',
      created_at: dateStr,
    };
    updated = [newTemplate, ...currentTemplates];
  }
  await saveStoredTemplates(updated);
  return updated;
};

export const deleteTemplate = async (id, currentTemplates = getStoredTemplates()) => {
  const updated = currentTemplates.filter((t) => t.id !== Number(id));
  await saveStoredTemplates(updated);
  return updated;
};

export const saveFestivalCampaign = async (
  campaignData,
  currentFestivals = getStoredFestivals(),
  currentTemplates = getStoredTemplates(),
) => {
  const selectedTemplate = currentTemplates.find((t) => t.id === Number(campaignData.template_id));
  const templateName = selectedTemplate ? selectedTemplate.name : 'Custom Greeting';

  let updatedFestivals;
  if (campaignData.id) {
    updatedFestivals = currentFestivals.map((f) =>
      f.id === Number(campaignData.id)
        ? { ...f, ...campaignData, id: Number(campaignData.id), template_name: templateName }
        : f,
    );
  } else {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const audiences =
      campaignData.audience === 'Students'
        ? ['ALL_STUDENTS']
        : campaignData.audience === 'Staff'
          ? ['STAFF']
          : ['ALL_STUDENTS', 'STAFF', 'PARENTS'];
    let sampleBody = selectedTemplate ? selectedTemplate.body_text : 'Best wishes from the institution.';
    sampleBody = sampleBody.replaceAll('{name}', 'Valued Member');

    await Promise.all(
      audiences.map((aud) =>
        notificationsService.createNotification({
          audience: aud,
          title: `Happy ${campaignData.festival_name}!`,
          message: sampleBody,
          type: 'info',
        })
      )
    );

    const newFestival = {
      id: Date.now(),
      festival_name: campaignData.festival_name,
      audience: campaignData.audience || 'All',
      template_id: Number(campaignData.template_id),
      template_name: templateName,
      send_date: campaignData.send_date || dateStr.split(' ')[0],
      status: 'Sent',
      created_at: dateStr,
    };
    updatedFestivals = [newFestival, ...currentFestivals];
  }

  await saveStoredFestivals(updatedFestivals);
  return updatedFestivals;
};

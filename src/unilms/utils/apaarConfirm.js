import { confirmDialog } from './notify';

// A1: ask the user to check a new or changed APAAR / ABC ID before it is saved.
// Returns true to save, false to go back and edit (focus returns to the APAAR box).
export const groupApaar = (value) => (String(value || '').match(/.{1,4}/g) || []).join(' ');

export async function confirmApaarIfChanged({ apaar, original, studentName, rollNumber, inputSelector }) {
  const next = String(apaar || '').trim();
  const prev = String(original || '').trim();
  if (!next || next === prev) return true;
  const who = [String(studentName || '').trim(), rollNumber ? `(${rollNumber})` : ''].filter(Boolean).join(' ');
  const ok = await confirmDialog({
    title: 'Check the APAAR / ABC ID',
    message: `${groupApaar(next)}${who ? ` for ${who}` : ''}. Is this exactly as on the student's APAAR card or DigiLocker?`,
    confirmText: 'Correct, Save',
    cancelText: 'Edit',
    variant: 'primary',
  });
  if (!ok && inputSelector && typeof document !== 'undefined') {
    setTimeout(() => document.querySelector(inputSelector)?.focus(), 50);
  }
  return ok;
}

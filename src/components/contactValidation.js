/** Validate contact form fields; returns copy keys per invalid field. */
export function validateContactForm(formData) {
  const errs = {};
  if (!formData.name.trim()) errs.name = 'nameError';
  if (!formData.email.trim()) errs.email = 'emailRequired';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) errs.email = 'emailInvalid';
  if (!formData.message.trim() || formData.message.length < 10) errs.message = 'messageError';
  return errs;
}

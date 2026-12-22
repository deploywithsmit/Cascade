export function validateComplaintForm({ location, category, description, phone }) {
  const errors = {}

  if (!location || !location.trim()) {
    errors.location = 'Please enter the street, junction, or ward location of the issue.'
  } else if (location.trim().length < 5) {
    errors.location = 'Please provide a more specific location (at least 5 characters).'
  }

  if (!category) {
    errors.category = 'Please select a service category.'
  }

  if (!description || !description.trim()) {
    errors.description = 'Please describe the problem briefly so Civic Agentic AI can triage it.'
  } else if (description.trim().length < 15) {
    errors.description = 'Description must be at least 15 characters for accurate classification.'
  }

  if (phone && phone.trim()) {
    const digits = phone.replace(/\D/g, '')
    if (digits.length !== 10) {
      errors.phone = 'Enter a valid 10-digit mobile number or leave this field blank.'
    }
  }

  return errors
}

export function validateOtpCode(otpDigits) {
  const code = Array.isArray(otpDigits) ? otpDigits.join('') : String(otpDigits || '')
  if (code.length !== 6 || !/^\d{6}$/.test(code)) {
    return 'Enter all 6 numeric digits of the OTP.'
  }
  return null
}

export function validateImageFile(file) {
  if (!file) return null
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
  if (!allowed.includes(file.type)) {
    return 'Only JPG, PNG, or WebP images are supported.'
  }
  const maxBytes = 5 * 1024 * 1024
  if (file.size > maxBytes) {
    return 'Image file size must be under 5 MB.'
  }
  return null
}

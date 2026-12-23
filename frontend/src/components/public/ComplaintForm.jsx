import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LocationPicker } from './LocationPicker'
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { StatusBadge } from '@/components/common/StatusBadge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input, Select, Textarea } from '@/components/ui/FormControls'
import { useCascade } from '@/context/useCascade'
import { cascadeService } from '@/services/cascadeService'
import { cn } from '@/utils/cn'
import { validateComplaintForm, validateImageFile } from '@/utils/validators'

const QUICK_SAMPLES = [
  {
    label: 'Duplicate Cluster Demo (MG Road Water Leak)',
    location: 'MG Road Junction, Sector 14',
    category: 'Water',
    description:
      'Water leaking steadily from underground pipe near Sector 14 bus stop, pooling across eastbound lane.',
  },
  {
    label: 'New Issue Demo (Indira Nagar Signal)',
    location: 'Indira Nagar Cross, Ward 8',
    category: 'Traffic',
    description:
      'Main north-south traffic signal blinking amber only since 08:15 AM causing heavy school-zone backup.',
  },
]

export function ComplaintForm({ initialCategory = '' }) {
  const navigate = useNavigate()
  const {
    backendMode,
    clusters,
    sessionSubmissionCount,
    rateLimitThreshold,
    registerSubmittedComplaint,
  } = useCascade()

  const [location, setLocation] = useState('')
  const [pin, setPin] = useState(null)
  const [picker, setPicker] = useState(false)
  const [category, setCategory] = useState(initialCategory)
  const [description, setDescription] = useState('')
  const [phone, setPhone] = useState('')
  const [photoFile, setPhotoFile] = useState(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [verifyBeforeSubmit, setVerifyBeforeSubmit] = useState(false)

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(null)
    setPhotoPreviewUrl('')
    const err = validateImageFile(file)
    if (err) {
      setPhotoError(err)
      return
    }
    setPhotoError('')
    setPhotoFile(file)
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoPreviewUrl(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const removePhoto = () => {
    setPhotoFile(null)
    setPhotoPreviewUrl('')
    setPhotoError('')
  }

  const applySample = (sample) => {
    setLocation(sample.location)
    setPin(null)
    setCategory(sample.category)
    setDescription(sample.description)
    setErrors({})
    setSubmitError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError('')

    const formErrors = validateComplaintForm({ location, category, description, phone })
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors)
      return
    }
    setErrors({})

    const cleanPhone = phone.replace(/\D/g, '')
    const payload = {
      location: location.trim(),
      pin,
      category,
      description: description.trim(),
      phone: cleanPhone,
      photoFile: backendMode === 'fastapi' ? photoFile : undefined,
      photoName: photoFile?.name || null,
      photoPreviewUrl: backendMode === 'simulated' ? photoPreviewUrl : null,
      phoneVerified: false,
    }

    // If user entered a phone number and opted for optional OTP verification, send to Screen 3 first
    if (cleanPhone.length === 10 && verifyBeforeSubmit) {
      setSubmitting(true)
      try {
        const { demoOtpHint } = await cascadeService.sendOtp(cleanPhone)
        navigate('/report/verify-otp', { state: { pendingComplaint: payload, demoOtpHint } })
      } catch (err) {
        setSubmitError(err.message)
      } finally {
        setSubmitting(false)
      }
      return
    }

    setSubmitting(true)
    try {
      const result = await cascadeService.submitPublicComplaint(payload, {
        existingClusters: clusters,
        submissionCount: sessionSubmissionCount,
        rateLimitThreshold,
      })
      registerSubmittedComplaint(result)
      navigate('/report/result', { state: { result } })
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit complaint right now. Please retry.')
    } finally {
      setSubmitting(false)
    }
  }

  const phoneDigits = phone.replace(/\D/g, '')

  return (
    <Card className="border-gray-200 shadow-sm">
      <CardHeader className="border-b border-gray-100 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xl">Citizen Complaint Submission</CardTitle>
            <CardDescription className="mt-1">
              No login or citizen account required. Reports are automatically screened for service
              dependencies.
            </CardDescription>
          </div>
          <StatusBadge status="Clustered" showIcon={false} className="hidden sm:inline-flex">
            No Account Needed
          </StatusBadge>
        </div>

        {/* Quick-fill sample scenarios for effortless hackathon demonstration */}
        <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
          <span className="text-xs font-medium text-gray-500">Demo Quick-Fill:</span>
          {QUICK_SAMPLES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => applySample(sample)}
              className="rounded-full border border-[#11796E]/25 bg-[#E8F5F2]/70 px-3 py-1 text-xs font-medium text-[#11796E] hover:bg-[#E8F5F2] transition-colors cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="p-6">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {submitError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3.5 text-sm text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Location */}
          <div>
            <label htmlFor="complaint-location" className="block text-sm font-medium text-gray-800 mb-1.5">
              Issue Location <span className="text-[#DC2626]">*</span>
            </label>
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#11796E]" />
              <Input
                id="complaint-location"
                maxLength={120}
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value)
                  setPin(null)
                  if (errors.location) setErrors((p) => ({ ...p, location: '' }))
                }}
                placeholder="e.g., MG Road Junction, Sector 14"
                className={cn('pl-9', errors.location && 'border-[#DC2626] focus:border-[#DC2626]')}
              />
            </div>
            <button type="button" className="mt-2 flex items-center gap-2 text-sm font-semibold text-teal-800" onClick={() => setPicker(true)}>
              <MapPin size={17} />{pin ? 'Change map pin' : 'Choose on map'}
            </button>
            {pin && <p className="text-xs text-slate-600">Pinned at {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}</p>}
            {picker && <LocationPicker initial={pin} address={location} close={() => setPicker(false)}
              confirm={(point, label) => {
                setLocation(label)
                setPin(point)
                setPicker(false)
                setErrors(old => ({ ...old, location: '' }))
              }} />}
            {errors.location && (
              <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{errors.location}</p>
            )}
          </div>

          {/* Category Dropdown */}
          <div>
            <label htmlFor="complaint-category" className="block text-sm font-medium text-gray-800 mb-1.5">
              Service Category <span className="text-[#DC2626]">*</span>
            </label>
            <Select
              id="complaint-category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value)
                if (errors.category) setErrors((p) => ({ ...p, category: '' }))
              }}
              className={cn(errors.category && 'border-[#DC2626] focus:border-[#DC2626]')}
            >
              <option value="">Select affected city service...</option>
              <option value="Traffic">Traffic Issue (Signals, Roadblocks, Congestion)</option>
              <option value="Water">Water Issue (Pipeline Leakage, Waterlogging, Supply)</option>
              <option value="Civic">Civic Complaint (Sanitation, Streetlights, Road Surface)</option>
            </Select>
            {errors.category && (
              <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{errors.category}</p>
            )}
          </div>

          {/* Short Description */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="complaint-description" className="block text-sm font-medium text-gray-800">
                Short Description <span className="text-[#DC2626]">*</span>
              </label>
              <span className="text-xs text-gray-400 tabular-nums">{description.length}/400</span>
            </div>
            <Textarea
              id="complaint-description"
              maxLength={400}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                if (errors.description) setErrors((p) => ({ ...p, description: '' }))
              }}
              placeholder="Briefly describe what is happening and whether nearby lanes or utilities are affected..."
              className={cn(errors.description && 'border-[#DC2626] focus:border-[#DC2626]')}
            />
            {errors.description && (
              <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{errors.description}</p>
            )}
          </div>

          {/* Optional Photo Upload */}
          <div>
            <label className="block text-sm font-medium text-gray-800 mb-1.5">
              Photo Evidence <span className="text-xs font-normal text-gray-400">(Optional, JPG/PNG/WebP up to 5 MB)</span>
            </label>

            {!photoPreviewUrl ? (
              <label
                htmlFor="complaint-photo"
                className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-6 text-center hover:border-[#11796E] hover:bg-[#E8F5F2]/35 transition-colors cursor-pointer"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F5F2] text-[#11796E]">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <p className="mt-2 text-sm font-medium text-gray-700">Click to upload a photo</p>
                <p className="mt-0.5 text-xs text-gray-500">Add evidence for the reviewing officer</p>
                <input
                  id="complaint-photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="flex items-center gap-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <img
                  src={photoPreviewUrl}
                  alt="Uploaded issue preview"
                  className="h-20 w-24 rounded-lg object-cover border border-gray-200 bg-white shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900 truncate">{photoFile?.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {photoFile ? `${(photoFile.size / 1024).toFixed(0)} KB` : 'Image attached'}
                  </p>
                  <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#11796E]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Preview ready
                  </div>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={removePhoto}>
                  <Trash2 className="h-3.5 w-3.5 text-[#DC2626]" />
                  Remove
                </Button>
              </div>
            )}

            {photoError && <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{photoError}</p>}
          </div>

          {/* Optional Phone Number + Optional OTP Choice */}
          <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
            <div>
              <label htmlFor="complaint-phone" className="block text-sm font-medium text-gray-800 mb-1.5">
                Mobile Number <span className="text-xs font-normal text-gray-400">(Optional — phone verification)</span>
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  id="complaint-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
                    if (errors.phone) setErrors((p) => ({ ...p, phone: '' }))
                  }}
                  placeholder="10-digit mobile number (optional)"
                  className={cn('pl-9 bg-white', errors.phone && 'border-[#DC2626]')}
                />
              </div>
              {errors.phone && (
                <p className="mt-1.5 text-xs font-medium text-[#DC2626]">{errors.phone}</p>
              )}
            </div>

            {phoneDigits.length === 10 && (
              <label className="flex items-start gap-2.5 rounded-lg border border-[#11796E]/20 bg-[#E8F5F2]/70 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyBeforeSubmit}
                  onChange={(e) => setVerifyBeforeSubmit(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#11796E]"
                />
                <span className="text-xs text-gray-700 leading-relaxed">
                  <strong className="font-semibold text-[#11796E]">Verify phone via 6-digit OTP</strong>{' '}
                  (Optional — mock SMS; you can still skip OTP at the next step).
                </span>
              </label>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-gray-500">
              <ShieldCheck className="h-4 w-4 text-[#11796E]" />
              <span>Reports are grouped by area, service and time.</span>
            </div>

            <Button type="submit" size="lg" disabled={submitting} className="w-full sm:w-auto min-w-[190px]">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analysing &amp; Submitting...
                </>
              ) : verifyBeforeSubmit && phoneDigits.length === 10 ? (
                'Continue to Optional OTP'
              ) : (
                'Submit Complaint'
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

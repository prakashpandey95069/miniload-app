import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { getMyKycStatus, submitDriverKyc } from '../services/kycService';
import { fetchCurrentUser } from '../services/authService';
import { useAuth } from '../context/AuthContext';

const VEHICLE_OPTIONS = [
  { value: 'e_rickshaw', label: 'E-Rickshaw Loader (up to 300 kg)' },
  { value: 'tata_ace', label: 'Tata Ace / Chota Hathi (up to 750 kg)' },
  { value: 'pickup_8ft', label: 'Pickup 8ft Truck (up to 1200 kg)' },
  { value: 'canter_14ft', label: '14ft Canter Truck (up to 4 MT)' },
  { value: 'truck_20ft', label: '20ft–22ft Closed Truck (up to 10 MT)' },
  { value: 'container_32ft', label: '32ft Container SXL/MXL (up to 18 MT)' },
  { value: 'open_10_wheeler', label: '10–12 Wheeler Open Truck (up to 25 MT)' },
  { value: 'trailer_40ft', label: '40ft Flatbed / Semi Trailer (up to 35 MT)' },
];

const ID_PROOF_OPTIONS = [
  { value: 'aadhaar', label: 'Aadhaar Card' },
  { value: 'pan', label: 'PAN Card' },
  { value: 'voter_id', label: 'Voter ID' },
];

const compressImageFile = (file) =>
  new Promise((resolve, reject) => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      reject(new Error('Only JPG, PNG, or WebP images are supported.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve(compressed);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

export default function DriverKycForm() {
  const { updateUser } = useAuth();

  const [kyc, setKyc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [formData, setFormData] = useState({
    licenseNumber: '',
    vehicleType: 'tata_ace',
    vehicleNumber: '',
    idProofType: 'aadhaar',
    idProofNumber: '',
    panNumber: '',
    bankAccountNumber: '',
    ifscCode: '',
    upiPayoutId: '',
    licenseImageData: '',
    rcImageData: '',
  });

  const loadKyc = async () => {
    setError('');
    try {
      const data = await getMyKycStatus();
      const record = data?.kyc || null;
      setKyc(record);

      if (record?.license_number) {
        setFormData({
          licenseNumber: record.license_number || '',
          vehicleType: record.vehicle_type || 'tata_ace',
          vehicleNumber: record.vehicle_number || '',
          idProofType: record.id_proof_type || 'aadhaar',
          idProofNumber: record.id_proof_number || '',
          panNumber: record.pan_number || '',
          bankAccountNumber: record.bank_account_number || '',
          ifscCode: record.ifsc_code || '',
          upiPayoutId: record.upi_payout_id || '',
          licenseImageData: record.license_image_data || '',
          rcImageData: record.rc_image_data || '',
        });
      }

      if (record?.is_verified) {
        const profile = await fetchCurrentUser();
        if (profile?.user) {
          updateUser(profile.user);
        }
      }
    } catch (err) {
      setError(err.message || 'Unable to load verification details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKyc();
  }, []);

  const handleCheckApproval = async () => {
    setCheckingStatus(true);
    setError('');
    setSuccessMsg('');
    try {
      const profile = await fetchCurrentUser();
      if (profile?.user?.is_verified) {
        updateUser(profile.user);
        return;
      }
      await loadKyc();
      setSuccessMsg('Status refreshed — your documents are still under admin review.');
    } catch (err) {
      setError(err.message || 'Unable to refresh verification status.');
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleFileChange = async (e, fieldName) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFile(file);
      setFormData((prev) => ({ ...prev, [fieldName]: compressed }));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (
      !formData.licenseNumber.trim() ||
      !formData.vehicleNumber.trim() ||
      !formData.idProofNumber.trim()
    ) {
      setError('Please fill in your driving license, vehicle number, and ID proof number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitDriverKyc(formData);
      setKyc(res.kyc);
      setEditing(false);
      setSuccessMsg('KYC documents submitted. An admin will verify your account shortly.');
    } catch (err) {
      setError(err.message || 'Could not submit KYC details.');
    } finally {
      setSubmitting(false);
    }
  };

  const hasSubmittedKyc = Boolean(kyc?.license_number);
  const isRejected = kyc?.verification_status === 'rejected';
  const showForm = !hasSubmittedKyc || isRejected || editing;

  return (
    <div className="min-h-screen bg-surface font-body pb-16">
      <div className="bg-brand-black px-6 pt-8 pb-16">
        <div className="max-w-2xl mx-auto">
          <p className="text-brand-yellow font-display font-semibold text-sm">
            Driver Onboarding &amp; KYC
          </p>
          <h1 className="text-white font-display font-extrabold text-2xl sm:text-3xl mt-1">
            Verify your driver account
          </h1>
          <p className="text-white/65 text-sm mt-2 max-w-lg">
            Submit your driving license, vehicle registration, and government ID to start accepting MiniLoad delivery requests.
          </p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 sm:px-6 -mt-10 relative z-10 space-y-5">
        {loading ? (
          <div className="bg-white rounded-3xl border border-black/8 p-12 text-center">
            <Loader2 className="w-7 h-7 text-brand-black animate-spin mx-auto" />
            <p className="text-sm text-muted mt-3">Loading verification status...</p>
          </div>
        ) : (
          <>
            {isRejected && (
              <div
                role="alert"
                className="bg-white rounded-2xl border border-danger/30 p-5 flex items-start gap-3"
              >
                <AlertCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display font-bold text-sm text-danger">
                    Verification needs correction
                  </h2>
                  <p className="text-xs sm:text-sm text-brand-black mt-1">
                    {kyc.review_notes ||
                      'Please review your license, vehicle number, and document photos and resubmit.'}
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="bg-danger/10 border border-danger/20 rounded-2xl p-4 flex items-start gap-2.5 text-danger text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {successMsg && (
              <div className="bg-success/10 border border-success/20 rounded-2xl p-4 flex items-start gap-2.5 text-success text-sm font-medium">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {!showForm ? (
              <div className="bg-white rounded-3xl border border-black/8 p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-black/8">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-brand-yellow/20 text-brand-black flex items-center justify-center shrink-0">
                      <Clock className="w-6 h-6" />
                    </div>
                    <div>
                      <h2 className="font-display font-extrabold text-lg text-brand-black">
                        Documents under admin review
                      </h2>
                      <p className="text-xs sm:text-sm text-muted mt-0.5">
                        Once approved, you will immediately unlock live ride requests.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCheckApproval}
                    disabled={checkingStatus}
                    className="inline-flex items-center justify-center gap-2 bg-brand-black text-white font-display font-bold text-xs px-4 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
                    />
                    {checkingStatus ? 'Checking...' : 'Check Approval Status'}
                  </button>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div className="bg-surface-alt rounded-2xl p-4">
                    <dt className="text-xs text-muted">Driving License</dt>
                    <dd className="font-display font-bold text-brand-black mt-1 tabular-nums">
                      {kyc.license_number}
                    </dd>
                  </div>
                  <div className="bg-surface-alt rounded-2xl p-4">
                    <dt className="text-xs text-muted">Vehicle Details</dt>
                    <dd className="font-display font-bold text-brand-black mt-1 tabular-nums">
                      {VEHICLE_OPTIONS.find((v) => v.value === kyc.vehicle_type)?.label.split(' (')[0] ||
                        kyc.vehicle_type}{' '}
                      · {kyc.vehicle_number}
                    </dd>
                  </div>
                  <div className="bg-surface-alt rounded-2xl p-4 sm:col-span-2">
                    <dt className="text-xs text-muted">Government ID Proof</dt>
                    <dd className="font-display font-bold text-brand-black mt-1 uppercase tabular-nums">
                      {kyc.id_proof_type?.replace('_', ' ')} · {kyc.id_proof_number}
                    </dd>
                  </div>
                </dl>

                {(kyc.license_image_data || kyc.rc_image_data) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {kyc.license_image_data && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted">Driving License Photo</p>
                        <img
                          src={kyc.license_image_data}
                          alt="Uploaded driving license"
                          className="w-full h-36 object-cover rounded-2xl border border-black/10"
                        />
                      </div>
                    )}
                    {kyc.rc_image_data && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted">Vehicle RC Photo</p>
                        <img
                          src={kyc.rc_image_data}
                          alt="Uploaded vehicle RC"
                          className="w-full h-36 object-cover rounded-2xl border border-black/10"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between border-t border-black/8">
                  <span className="text-xs text-muted">
                    Need to fix a typo or upload a clearer photo?
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="text-xs font-semibold text-brand-black underline underline-offset-4 hover:opacity-75"
                  >
                    Update Documents
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-white rounded-3xl border border-black/8 p-6 sm:p-8 space-y-5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-5 h-5 text-brand-black" />
                    <h2 className="font-display font-extrabold text-lg text-brand-black">
                      {hasSubmittedKyc ? 'Update KYC Documents' : 'Submit Driver KYC'}
                    </h2>
                  </div>
                  {hasSubmittedKyc && !isRejected && (
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="text-xs font-semibold text-muted hover:text-brand-black"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="kyc-license"
                      className="block text-xs font-semibold text-brand-black mb-1.5"
                    >
                      Driving License Number *
                    </label>
                    <input
                      id="kyc-license"
                      type="text"
                      required
                      placeholder="e.g., UP85 20210012345"
                      value={formData.licenseNumber}
                      onChange={(e) =>
                        setFormData({ ...formData, licenseNumber: e.target.value })
                      }
                      className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black uppercase outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="kyc-vehicle-number"
                      className="block text-xs font-semibold text-brand-black mb-1.5"
                    >
                      Vehicle Registration Number *
                    </label>
                    <input
                      id="kyc-vehicle-number"
                      type="text"
                      required
                      placeholder="e.g., UP85AB1234"
                      value={formData.vehicleNumber}
                      onChange={(e) =>
                        setFormData({ ...formData, vehicleNumber: e.target.value })
                      }
                      className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black uppercase outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="kyc-vehicle-type"
                    className="block text-xs font-semibold text-brand-black mb-1.5"
                  >
                    Vehicle Category *
                  </label>
                  <select
                    id="kyc-vehicle-type"
                    value={formData.vehicleType}
                    onChange={(e) =>
                      setFormData({ ...formData, vehicleType: e.target.value })
                    }
                    className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                  >
                    {VEHICLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="kyc-id-type"
                      className="block text-xs font-semibold text-brand-black mb-1.5"
                    >
                      Government ID Type *
                    </label>
                    <select
                      id="kyc-id-type"
                      value={formData.idProofType}
                      onChange={(e) =>
                        setFormData({ ...formData, idProofType: e.target.value })
                      }
                      className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                    >
                      {ID_PROOF_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="kyc-id-number"
                      className="block text-xs font-semibold text-brand-black mb-1.5"
                    >
                      ID Proof Number *
                    </label>
                    <input
                      id="kyc-id-number"
                      type="text"
                      required
                      placeholder="Enter Aadhaar / PAN / Voter ID"
                      value={formData.idProofNumber}
                      onChange={(e) =>
                        setFormData({ ...formData, idProofNumber: e.target.value })
                      }
                      className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black uppercase outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                    />
                  </div>
                </div>

                {/* Tax & Payout Details (for 1% TDS & Bank/UPI Settlements) */}
                <div className="pt-3 border-t border-black/8 space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-sm text-brand-black">
                      Tax &amp; Payout Details
                    </h3>
                    <p className="text-xs text-muted mt-0.5">
                      Required for 1% TDS filing and direct bank or UPI payout disbursements.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="kyc-pan"
                        className="block text-xs font-semibold text-brand-black mb-1.5"
                      >
                        PAN Number
                      </label>
                      <input
                        id="kyc-pan"
                        type="text"
                        maxLength={10}
                        placeholder="e.g., ABCDE1234F"
                        value={formData.panNumber}
                        onChange={(e) =>
                          setFormData({ ...formData, panNumber: e.target.value.toUpperCase() })
                        }
                        className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black uppercase outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="kyc-upi"
                        className="block text-xs font-semibold text-brand-black mb-1.5"
                      >
                        Payout UPI ID
                      </label>
                      <input
                        id="kyc-upi"
                        type="text"
                        placeholder="e.g., name@okaxis"
                        value={formData.upiPayoutId}
                        onChange={(e) =>
                          setFormData({ ...formData, upiPayoutId: e.target.value })
                        }
                        className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="kyc-bank-account"
                        className="block text-xs font-semibold text-brand-black mb-1.5"
                      >
                        Bank Account Number
                      </label>
                      <input
                        id="kyc-bank-account"
                        type="text"
                        inputMode="numeric"
                        maxLength={18}
                        placeholder="9 to 18 digits"
                        value={formData.bankAccountNumber}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            bankAccountNumber: e.target.value.replace(/\D/g, ''),
                          })
                        }
                        className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black tabular-nums outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="kyc-ifsc"
                        className="block text-xs font-semibold text-brand-black mb-1.5"
                      >
                        IFSC Code
                      </label>
                      <input
                        id="kyc-ifsc"
                        type="text"
                        maxLength={11}
                        placeholder="e.g., SBIN0001234"
                        value={formData.ifscCode}
                        onChange={(e) =>
                          setFormData({ ...formData, ifscCode: e.target.value.toUpperCase() })
                        }
                        className="w-full bg-surface-alt rounded-xl px-4 py-3 text-sm text-brand-black uppercase outline-none border border-transparent focus:border-brand-yellow focus:ring-2 focus:ring-brand-yellow/25"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-brand-black">
                      Driving License Photo (JPG / PNG)
                    </label>
                    <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-black/15 hover:border-brand-black/40 rounded-2xl p-4 cursor-pointer transition-colors bg-surface/50">
                      <Upload className="w-5 h-5 text-muted" />
                      <span className="text-xs font-semibold text-brand-black">
                        {formData.licenseImageData ? 'Replace License Photo' : 'Upload License Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileChange(e, 'licenseImageData')}
                        className="sr-only"
                      />
                    </label>
                    {formData.licenseImageData && (
                      <img
                        src={formData.licenseImageData}
                        alt="License preview"
                        className="w-full h-28 object-cover rounded-xl border border-black/10"
                      />
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-brand-black">
                      Vehicle RC Photo (JPG / PNG)
                    </label>
                    <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-black/15 hover:border-brand-black/40 rounded-2xl p-4 cursor-pointer transition-colors bg-surface/50">
                      <Upload className="w-5 h-5 text-muted" />
                      <span className="text-xs font-semibold text-brand-black">
                        {formData.rcImageData ? 'Replace RC Photo' : 'Upload Vehicle RC'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleFileChange(e, 'rcImageData')}
                        className="sr-only"
                      />
                    </label>
                    {formData.rcImageData && (
                      <img
                        src={formData.rcImageData}
                        alt="RC preview"
                        className="w-full h-28 object-cover rounded-xl border border-black/10"
                      />
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-brand-yellow hover:brightness-95 disabled:opacity-50 text-brand-black font-display font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 text-sm transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Submitting KYC...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      Submit KYC for Verification
                    </>
                  )}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

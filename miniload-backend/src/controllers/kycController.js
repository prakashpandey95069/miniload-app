import { getDriverKycByDriverId, upsertDriverKyc } from '../models/kycModel.js';

const ALLOWED_VEHICLE_TYPES = [
  'e_rickshaw',
  'tata_ace',
  'pickup_8ft',
  'canter_14ft',
  'truck_20ft',
  'container_32ft',
  'open_10_wheeler',
  'trailer_40ft',
];
const ALLOWED_ID_PROOFS = ['aadhaar', 'pan', 'voter_id'];
const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_DATA_LENGTH = 1_500_000; // ~1.1MB binary image cap

const validateImageDataUrl = (value, label) => {
  if (value === undefined || value === null || value === '') {
    return { valid: true, value: null };
  }

  if (typeof value !== 'string') {
    return { valid: false, message: `${label} must be an image file.` };
  }

  if (value.length > MAX_IMAGE_DATA_LENGTH) {
    return {
      valid: false,
      message: `${label} is too large. Please upload a JPG, PNG, or WebP image under 1 MB.`,
    };
  }

  if (!SAFE_IMAGE_DATA_URL_REGEX.test(value)) {
    return {
      valid: false,
      message: `${label} must be a valid JPG, PNG, or WebP image.`,
    };
  }

  return { valid: true, value };
};

export const getMyKycStatus = async (req, res) => {
  try {
    const kyc = await getDriverKycByDriverId(req.user.id);
    if (!kyc) {
      return res.status(404).json({ message: 'Driver profile not found' });
    }

    return res.status(200).json({ kyc });
  } catch (error) {
    console.error('Get KYC Error:', error);
    return res.status(500).json({ message: 'Server error fetching KYC status' });
  }
};

export const submitMyKyc = async (req, res) => {
  const {
    licenseNumber,
    vehicleType,
    vehicleNumber,
    idProofType,
    idProofNumber,
    panNumber,
    bankAccountNumber,
    ifscCode,
    upiPayoutId,
    licenseImageData,
    rcImageData,
  } = req.body || {};

  if (
    typeof licenseNumber !== 'string' ||
    typeof vehicleType !== 'string' ||
    typeof vehicleNumber !== 'string' ||
    typeof idProofType !== 'string' ||
    typeof idProofNumber !== 'string'
  ) {
    return res.status(400).json({
      message:
        'Driving license number, vehicle type, vehicle number, ID proof type, and ID number are required.',
    });
  }

  const cleanLicense = licenseNumber.trim().toUpperCase();
  const cleanVehicleNumber = vehicleNumber.trim().toUpperCase();
  const cleanIdNumber = idProofNumber.trim().toUpperCase();

  let cleanPan = null;
  if (typeof panNumber === 'string' && panNumber.trim()) {
    cleanPan = panNumber.trim().toUpperCase();
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
      return res.status(400).json({
        message: 'Please enter a valid 10-character PAN number (e.g., ABCDE1234F).',
      });
    }
  }

  let cleanBankAccount = null;
  if (typeof bankAccountNumber === 'string' && bankAccountNumber.trim()) {
    cleanBankAccount = bankAccountNumber.trim().replace(/\s+/g, '');
    if (!/^\d{9,18}$/.test(cleanBankAccount)) {
      return res.status(400).json({
        message: 'Please enter a valid bank account number (9-18 digits).',
      });
    }
  }

  let cleanIfsc = null;
  if (typeof ifscCode === 'string' && ifscCode.trim()) {
    cleanIfsc = ifscCode.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      return res.status(400).json({
        message: 'Please enter a valid 11-character IFSC code (e.g., SBIN0001234).',
      });
    }
  }

  let cleanUpi = null;
  if (typeof upiPayoutId === 'string' && upiPayoutId.trim()) {
    cleanUpi = upiPayoutId.trim();
    if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/.test(cleanUpi)) {
      return res.status(400).json({
        message: 'Please enter a valid UPI ID (e.g., name@okaxis).',
      });
    }
  }

  if (cleanLicense.length < 6 || cleanLicense.length > 40) {
    return res.status(400).json({
      message: 'Please enter a valid driving license number (6-40 characters).',
    });
  }

  if (!ALLOWED_VEHICLE_TYPES.includes(vehicleType)) {
    return res.status(400).json({
      message: 'Please select a valid MiniLoad vehicle category.',
    });
  }

  if (cleanVehicleNumber.length < 6 || cleanVehicleNumber.length > 20) {
    return res.status(400).json({
      message: 'Please enter a valid vehicle registration number (e.g., UP85AB1234).',
    });
  }

  if (!ALLOWED_ID_PROOFS.includes(idProofType)) {
    return res.status(400).json({
      message: 'Please select a valid ID proof type (Aadhaar, PAN, or Voter ID).',
    });
  }

  if (cleanIdNumber.length < 4 || cleanIdNumber.length > 40) {
    return res.status(400).json({
      message: 'Please enter a valid ID proof number.',
    });
  }

  const licensePhotoCheck = validateImageDataUrl(
    licenseImageData,
    'Driving license photo'
  );
  if (!licensePhotoCheck.valid) {
    return res.status(400).json({ message: licensePhotoCheck.message });
  }

  const rcPhotoCheck = validateImageDataUrl(
    rcImageData,
    'Vehicle RC photo'
  );
  if (!rcPhotoCheck.valid) {
    return res.status(400).json({ message: rcPhotoCheck.message });
  }

  try {
    await upsertDriverKyc({
      driverId: req.user.id,
      licenseNumber: cleanLicense,
      vehicleType,
      vehicleNumber: cleanVehicleNumber,
      idProofType,
      idProofNumber: cleanIdNumber,
      panNumber: cleanPan,
      bankAccountNumber: cleanBankAccount,
      ifscCode: cleanIfsc,
      upiPayoutId: cleanUpi,
      licenseImageData: licensePhotoCheck.value,
      rcImageData: rcPhotoCheck.value,
    });

    const updatedKyc = await getDriverKycByDriverId(req.user.id);

    return res.status(200).json({
      message: 'KYC details submitted for admin verification.',
      kyc: updatedKyc,
    });
  } catch (error) {
    console.error('Submit KYC Error:', error);
    return res.status(500).json({
      message: 'Server error submitting KYC documents.',
    });
  }
};

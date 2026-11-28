import { getDriverKycByDriverId, upsertDriverKyc } from '../models/kycModel.js';

const ALLOWED_VEHICLE_TYPES = ['e_rickshaw', 'tata_ace', 'pickup_8ft'];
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

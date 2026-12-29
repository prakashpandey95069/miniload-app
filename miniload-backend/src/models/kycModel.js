import pool from '../config/db.js';

export const upsertDriverKyc = async ({
  driverId,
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
}) => {
  const result = await pool.query(
    `INSERT INTO driver_kyc_documents (
       driver_id,
       license_number,
       vehicle_type,
       vehicle_number,
       id_proof_type,
       id_proof_number,
       pan_number,
       bank_account_number,
       ifsc_code,
       upi_payout_id,
       license_image_data,
       rc_image_data,
       review_notes,
       submitted_at,
       updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NULL, NOW(), NOW())
     ON CONFLICT (driver_id) DO UPDATE SET
       license_number = EXCLUDED.license_number,
       vehicle_type = EXCLUDED.vehicle_type,
       vehicle_number = EXCLUDED.vehicle_number,
       id_proof_type = EXCLUDED.id_proof_type,
       id_proof_number = EXCLUDED.id_proof_number,
       pan_number = COALESCE(EXCLUDED.pan_number, driver_kyc_documents.pan_number),
       bank_account_number = COALESCE(EXCLUDED.bank_account_number, driver_kyc_documents.bank_account_number),
       ifsc_code = COALESCE(EXCLUDED.ifsc_code, driver_kyc_documents.ifsc_code),
       upi_payout_id = COALESCE(EXCLUDED.upi_payout_id, driver_kyc_documents.upi_payout_id),
       license_image_data = COALESCE(EXCLUDED.license_image_data, driver_kyc_documents.license_image_data),
       rc_image_data = COALESCE(EXCLUDED.rc_image_data, driver_kyc_documents.rc_image_data),
       review_notes = NULL,
       updated_at = NOW()
     RETURNING *`,
    [
      driverId,
      licenseNumber,
      vehicleType,
      vehicleNumber,
      idProofType,
      idProofNumber,
      panNumber || null,
      bankAccountNumber || null,
      ifscCode || null,
      upiPayoutId || null,
      licenseImageData || null,
      rcImageData || null,
    ]
  );

  // Ensure driver account is marked pending review upon (re)submission
  await pool.query(
    `UPDATE users
     SET verification_status = 'pending',
         is_verified = false
     WHERE id = $1 AND role = 'driver'`,
    [driverId]
  );

  return result.rows[0];
};

export const getDriverKycByDriverId = async (driverId) => {
  const result = await pool.query(
    `SELECT
       u.id AS driver_id,
       u.name,
       u.email,
       u.phone,
       u.is_verified,
       u.verification_status,
       k.license_number,
       k.vehicle_type,
       k.vehicle_number,
       k.id_proof_type,
       k.id_proof_number,
       k.pan_number,
       k.bank_account_number,
       k.ifsc_code,
       k.upi_payout_id,
       k.license_image_data,
       k.rc_image_data,
       k.review_notes,
       k.submitted_at,
       k.updated_at
     FROM users u
     LEFT JOIN driver_kyc_documents k ON k.driver_id = u.id
     WHERE u.id = $1 AND u.role = 'driver'`,
    [driverId]
  );

  return result.rows[0] || null;
};

export const saveDriverKycReviewNote = async (driverId, reviewNotes) => {
  await pool.query(
    `UPDATE driver_kyc_documents
     SET review_notes = $1,
         updated_at = NOW()
     WHERE driver_id = $2`,
    [reviewNotes || null, driverId]
  );
};

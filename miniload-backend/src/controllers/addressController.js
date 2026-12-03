import {
  getSavedAddressesByUser,
  createSavedAddress,
  updateSavedAddress,
  deleteSavedAddress,
} from '../models/addressModel.js';

const VALID_TAGS = ['home', 'shop', 'warehouse', 'office', 'other'];
const MAX_ADDRESSES_PER_USER = 20;

const parseAddressPayload = (body) => {
  const label = String(body?.label || '').trim().slice(0, 60);
  const rawTag = String(body?.tag || 'other').trim().toLowerCase();
  const tag = VALID_TAGS.includes(rawTag) ? rawTag : 'other';
  const address = String(body?.address || '').trim().slice(0, 300);
  const latitude = Number(body?.latitude);
  const longitude = Number(body?.longitude);
  const pincode = body?.pincode ? String(body.pincode).trim().slice(0, 12) : null;
  const contactName = body?.contactName ? String(body.contactName).trim().slice(0, 80) : null;
  const contactPhone = body?.contactPhone ? String(body.contactPhone).trim().slice(0, 20) : null;
  const isDefault = Boolean(body?.isDefault);

  if (!label) {
    return { error: 'Address label is required (e.g., Home, Main Shop, Warehouse).' };
  }
  if (!address) {
    return { error: 'Full address text is required.' };
  }
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return { error: 'Valid latitude and longitude coordinates are required.' };
  }

  return {
    data: {
      label,
      tag,
      address,
      latitude,
      longitude,
      pincode,
      contactName,
      contactPhone,
      isDefault,
    },
  };
};

export const listMySavedAddresses = async (req, res) => {
  try {
    const addresses = await getSavedAddressesByUser(req.user.id);
    return res.status(200).json({ addresses });
  } catch (error) {
    console.error('List Saved Addresses Error:', error);
    return res.status(500).json({ message: 'Failed to load saved addresses.' });
  }
};

export const addSavedAddress = async (req, res) => {
  const { data, error } = parseAddressPayload(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const existing = await getSavedAddressesByUser(req.user.id);
    if (existing.length >= MAX_ADDRESSES_PER_USER) {
      return res.status(400).json({
        message: `You can save up to ${MAX_ADDRESSES_PER_USER} addresses. Please remove an older one first.`,
      });
    }

    const saved = await createSavedAddress({
      userId: req.user.id,
      ...data,
    });

    return res.status(201).json({
      message: 'Address saved successfully.',
      address: saved,
    });
  } catch (error) {
    console.error('Create Saved Address Error:', error);
    return res.status(500).json({ message: 'Failed to save address.' });
  }
};

export const editSavedAddress = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'Invalid address ID.' });
  }

  const { data, error } = parseAddressPayload(req.body);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const updated = await updateSavedAddress(id, req.user.id, data);
    if (!updated) {
      return res.status(404).json({ message: 'Saved address not found.' });
    }

    return res.status(200).json({
      message: 'Saved address updated.',
      address: updated,
    });
  } catch (error) {
    console.error('Update Saved Address Error:', error);
    return res.status(500).json({ message: 'Failed to update saved address.' });
  }
};

export const removeSavedAddress = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'Invalid address ID.' });
  }

  try {
    const deleted = await deleteSavedAddress(id, req.user.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Saved address not found.' });
    }

    return res.status(200).json({
      message: 'Saved address deleted.',
      id: deleted.id,
    });
  } catch (error) {
    console.error('Delete Saved Address Error:', error);
    return res.status(500).json({ message: 'Failed to delete saved address.' });
  }
};

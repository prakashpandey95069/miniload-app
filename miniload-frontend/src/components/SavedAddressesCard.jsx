import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  Building2,
  CheckCircle2,
  Home,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Star,
  Store,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';
import {
  createSavedAddress,
  deleteSavedAddress,
  getSavedAddresses,
  updateSavedAddress,
} from '../services/addressService';
import LocationSearch from './LocationSearch';

const TAG_OPTIONS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'shop', label: 'Shop', icon: Store },
  { id: 'warehouse', label: 'Warehouse', icon: Warehouse },
  { id: 'office', label: 'Office', icon: Building2 },
  { id: 'other', label: 'Other', icon: Bookmark },
];

const EMPTY_FORM = {
  id: null,
  label: '',
  tag: 'home',
  address: '',
  latitude: null,
  longitude: null,
  pincode: '',
  contactName: '',
  contactPhone: '',
  isDefault: false,
};

export default function SavedAddressesCard() {
  const navigate = useNavigate();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAddresses = async () => {
    try {
      setLoading(true);
      const list = await getSavedAddresses();
      setAddresses(list);
    } catch (err) {
      setError(err.message || 'Unable to load saved addresses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAddresses();
  }, []);

  const notifyGlobalUpdate = () => {
    window.dispatchEvent(new Event('miniload-saved-addresses-updated'));
  };

  const handleOpenAdd = () => {
    setForm(EMPTY_FORM);
    setError('');
    setNotice('');
    setShowForm(true);
  };

  const handleOpenEdit = (addr) => {
    setForm({
      id: addr.id,
      label: addr.label || '',
      tag: addr.tag || 'other',
      address: addr.address || '',
      latitude: Number(addr.latitude),
      longitude: Number(addr.longitude),
      pincode: addr.pincode || '',
      contactName: addr.contact_name || '',
      contactPhone: addr.contact_phone || '',
      isDefault: Boolean(addr.is_default),
    });
    setError('');
    setNotice('');
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!form.label.trim()) {
      setError('Give this place a short label (e.g., Main Shop, Godown #2).');
      return;
    }
    if (!form.address.trim() || !Number.isFinite(Number(form.latitude)) || !Number.isFinite(Number(form.longitude))) {
      setError('Pick an address from suggestions or drop a pin on the map.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        label: form.label.trim(),
        tag: form.tag,
        address: form.address.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        pincode: form.pincode || null,
        contactName: form.contactName.trim() || null,
        contactPhone: form.contactPhone.trim() || null,
        isDefault: Boolean(form.isDefault),
      };

      if (form.id) {
        await updateSavedAddress(form.id, payload);
        setNotice(`Updated "${payload.label}".`);
      } else {
        await createSavedAddress(payload);
        setNotice(`Saved "${payload.label}" for one-tap booking.`);
      }

      await loadAddresses();
      notifyGlobalUpdate();
      setShowForm(false);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err.message || 'Could not save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    setError('');
    setNotice('');
    try {
      await deleteSavedAddress(id);
      setAddresses((prev) => prev.filter((item) => item.id !== id));
      notifyGlobalUpdate();
      setNotice('Saved address removed.');
    } catch (err) {
      setError(err.message || 'Failed to delete address.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleBookFromSaved = (addr) => {
    navigate('/', {
      state: {
        prefillPickup: {
          address: addr.address,
          latitude: Number(addr.latitude),
          longitude: Number(addr.longitude),
          pincode: addr.pincode || '',
          city: addr.label || '',
        },
      },
    });
  };

  return (
    <section className="bg-white rounded-3xl border border-black/8 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-brand-black">
            Saved Addresses
          </h2>
          <p className="text-xs text-muted mt-0.5">
            Save your Home, Shop, or Warehouse for instant one-tap pickup &amp; drop selection
          </p>
        </div>

        {!showForm && (
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-1.5 bg-brand-yellow hover:brightness-95 text-[#15140F] font-display font-bold text-xs px-4 py-2.5 rounded-xl transition whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Place
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="bg-danger/10 border border-danger/20 rounded-2xl px-4 py-3 text-xs font-medium text-danger flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="bg-success/10 border border-success/20 rounded-2xl px-4 py-3 text-xs font-medium text-success flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-surface-alt/70 rounded-2xl border border-black/8 p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-brand-black">
              {form.id ? 'Edit Saved Place' : 'Save a New Place'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setError('');
              }}
              className="text-xs font-semibold text-muted hover:text-brand-black"
            >
              Cancel
            </button>
          </div>

          {/* Category Tag Selector */}
          <div className="flex flex-wrap gap-2">
            {TAG_OPTIONS.map((tag) => {
              const Icon = tag.icon;
              const active = form.tag === tag.id;
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      tag: tag.id,
                      label: prev.label || tag.label,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-display font-bold border transition ${
                    active
                      ? 'bg-brand-black text-white border-brand-black'
                      : 'bg-white text-brand-black border-black/10 hover:border-brand-black/35'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tag.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="saved-addr-label"
                className="block text-xs font-semibold text-brand-black mb-1"
              >
                Place Name
              </label>
              <input
                id="saved-addr-label"
                type="text"
                maxLength={60}
                placeholder="e.g., Main Kirana Shop, Sector 62 Warehouse"
                value={form.label}
                onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
                className="w-full bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-brand-black border border-black/10 outline-none focus:border-brand-yellow"
              />
            </div>

            <div>
              <label
                htmlFor="saved-addr-contact-phone"
                className="block text-xs font-semibold text-brand-black mb-1"
              >
                Gate / Receiver Phone (Optional)
              </label>
              <input
                id="saved-addr-contact-phone"
                type="tel"
                maxLength={20}
                placeholder="e.g., 9876543210"
                value={form.contactPhone}
                onChange={(e) => setForm((prev) => ({ ...prev, contactPhone: e.target.value }))}
                className="w-full bg-white rounded-xl px-3.5 py-2.5 text-sm font-medium text-brand-black border border-black/10 outline-none focus:border-brand-yellow tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="saved-addr-search"
              className="block text-xs font-semibold text-brand-black mb-1"
            >
              Address (Search any Indian town, PIN code, or pin on map)
            </label>
            <LocationSearch
              id="saved-addr-search"
              required={false}
              showSavedPlaces={false}
              value={form.address}
              initialPinLocation={
                Number.isFinite(Number(form.latitude))
                  ? { latitude: form.latitude, longitude: form.longitude }
                  : null
              }
              onChange={(loc) =>
                setForm((prev) => ({
                  ...prev,
                  address: loc.address,
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  pincode: loc.pincode || '',
                }))
              }
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-brand-black cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
              className="w-4 h-4 accent-brand-black rounded"
            />
            Set as default pickup place
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 bg-brand-black text-white font-display font-bold text-xs px-5 py-2.5 rounded-xl disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {form.id ? 'Update Address' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {loading ? (
        <div className="py-8 text-center">
          <Loader2 className="w-5 h-5 animate-spin text-muted mx-auto" />
        </div>
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl bg-surface-alt/60 p-6 text-center space-y-2">
          <MapPin className="w-6 h-6 text-muted mx-auto" />
          <p className="text-sm font-display font-bold text-brand-black">
            No saved places yet
          </p>
          <p className="text-xs text-muted max-w-sm mx-auto">
            Add your Home, Shop, or Warehouse once and select it with a single tap on every MiniLoad booking.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-black/6 dark:divide-white/10">
          {addresses.map((addr) => {
            const tagObj = TAG_OPTIONS.find((t) => t.id === addr.tag) || TAG_OPTIONS[4];
            const Icon = tagObj.icon;

            return (
              <div
                key={addr.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-brand-yellow/20 text-brand-black flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-display font-bold text-sm text-brand-black truncate">
                        {addr.label}
                      </p>
                      <span className="text-xs text-muted">· {tagObj.label}</span>
                      {addr.is_default && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-brand-black">
                          <Star className="w-3 h-3 fill-brand-yellow text-brand-yellow" />
                          Default
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted mt-0.5 line-clamp-2">
                      {addr.address}
                    </p>
                    {(addr.pincode || addr.contact_phone) && (
                      <p className="text-[11px] text-muted mt-1 tabular-nums">
                        {[
                          addr.pincode ? `PIN ${addr.pincode}` : '',
                          addr.contact_phone ? `Contact ${addr.contact_phone}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleBookFromSaved(addr)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-alt hover:bg-brand-yellow/30 text-brand-black text-xs font-display font-bold transition"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    Book Here
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(addr)}
                    aria-label={`Edit ${addr.label}`}
                    className="w-9 h-9 rounded-xl border border-black/10 flex items-center justify-center text-muted hover:text-brand-black hover:border-brand-black/30 transition"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(addr.id)}
                    disabled={deletingId === addr.id}
                    aria-label={`Delete ${addr.label}`}
                    className="w-9 h-9 rounded-xl border border-black/10 flex items-center justify-center text-muted hover:text-danger hover:border-danger/40 transition disabled:opacity-40"
                  >
                    {deletingId === addr.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

import { getPlatformStats, getRecentBookings } from '../models/adminModel.js';
import { getPendingDrivers, approveDriver, rejectDriver } from '../models/adminModel.js';

export const getStats = async (req, res) => {
  try {
    const stats = await getPlatformStats();
    res.status(200).json({ stats });
  } catch (error) {
    console.error('Get Stats Error:', error);
    res.status(500).json({ message: 'Server error fetching stats' });
  }
};

export const getBookings = async (req, res) => {
  try {
    const bookings = await getRecentBookings();
    res.status(200).json({ bookings });
  } catch (error) {
    console.error('Get Admin Bookings Error:', error);
    res.status(500).json({ message: 'Server error fetching bookings' });
  }
};

export const getPendingDriversList = async (req, res) => {
  try {
    const drivers = await getPendingDrivers();
    res.status(200).json({ drivers });
  } catch (error) {
    console.error('Get Pending Drivers Error:', error);
    res.status(500).json({ message: 'Server error fetching pending drivers' });
  }
};

export const approveDriverHandler = async (req, res) => {
  try {
    const driver = await approveDriver(req.params.id);
    if (!driver) return res.status(404).json({ message: 'Driver not found or already verified' });
    res.status(200).json({ message: 'Driver approved', driver });
  } catch (error) {
    console.error('Approve Driver Error:', error);
    res.status(500).json({ message: 'Server error approving driver' });
  }
};

export const rejectDriverHandler = async (req, res) => {
  try {
    const driver = await rejectDriver(req.params.id);
    if (!driver) return res.status(404).json({ message: 'Driver not found' });
    res.status(200).json({ message: 'Driver application rejected', driver });
  } catch (error) {
    console.error('Reject Driver Error:', error);
    res.status(500).json({ message: 'Server error rejecting driver' });
  }
};
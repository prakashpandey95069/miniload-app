import { createRating, getRatingByBooking, getDriverRatingSummary } from '../models/ratingModel.js';
import { getBookingById } from '../models/bookingModel.js';

export const submitRating = async (req, res) => {
  const bookingId = req.params.bookingId;
  const customerId = req.user.id;
  const { rating, comment } = req.body || {};

  const numericRating = Number(rating);
  if (!numericRating || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({ message: 'rating must be a number between 1 and 5' });
  }

  try {
    const booking = await getBookingById(bookingId);

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }
    if (booking.customer_id !== customerId) {
      return res.status(403).json({ message: 'This is not your booking' });
    }
    if (booking.status !== 'delivered') {
      return res.status(400).json({ message: 'You can only rate a delivered booking' });
    }

    const existing = await getRatingByBooking(bookingId);
    if (existing) {
      return res.status(409).json({ message: 'You have already rated this booking' });
    }

    const newRating = await createRating({
      bookingId,
      customerId,
      driverId: booking.driver_id,
      rating: numericRating,
      comment,
    });

    res.status(201).json({ message: 'Rating submitted', rating: newRating });
  } catch (error) {
    console.error('Submit Rating Error:', error);
    res.status(500).json({ message: 'Server error submitting rating' });
  }
};

export const getRatingForBooking = async (req, res) => {
  try {
    const rating = await getRatingByBooking(req.params.bookingId);
    res.status(200).json({ rating: rating || null });
  } catch (error) {
    console.error('Get Rating Error:', error);
    res.status(500).json({ message: 'Server error fetching rating' });
  }
};

export const getMyDriverRating = async (req, res) => {
  try {
    const summary = await getDriverRatingSummary(req.user.id);
    res.status(200).json({ summary });
  } catch (error) {
    console.error('Get Driver Rating Error:', error);
    res.status(500).json({ message: 'Server error fetching rating summary' });
  }
};
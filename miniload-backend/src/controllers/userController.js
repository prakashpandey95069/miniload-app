import pool from '../config/db.js';

// Get Current Logged-in User Profile
export const getUserProfile = async (req, res) => {
  try {
    // req.user.id is populated by the authenticateUser middleware
    const userId = req.user.id;

    // Fetch user details excluding password
    const userResult = await pool.query(
      'SELECT id, name, email, role, phone, is_verified, verification_status, created_at FROM users WHERE id = $1',
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json({
      message: 'Profile retrieved successfully',
      user: userResult.rows[0],
    });
  } catch (error) {
    console.error('Get User Profile Error:', error);
    res.status(500).json({ message: 'Server error retrieving user profile' });
  }
};
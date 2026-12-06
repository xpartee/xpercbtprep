const { hashPassword, verifyPassword, signToken, supabaseQuery, getAuthenticatedUser } = require('./_lib/security');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  try {
    if (req.method === 'GET') {
      const user = await getAuthenticatedUser(req);
      if (!user) return res.status(401).json({ error: 'Not authenticated' });
      return res.status(200).json({ user });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { action, fullName, email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    if (action === 'register') {
      if (!fullName || fullName.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter your full name.' });
      }
      const existing = await supabaseQuery(`users?email=eq.${encodeURIComponent(cleanEmail)}&select=id`);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'This email is already registered. Please log in.' });
      }

      const passwordHash = hashPassword(password);
      const created = await supabaseQuery('users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: cleanEmail,
          password_hash: passwordHash,
          plan: 'free',
          free_questions_used: 0
        })
      });

      const user = created[0];
      const token = signToken({ id: user.id, email: user.email });
      return res.status(201).json({
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          plan: 'free',
          free_questions_used: 0,
          isPro: false
        }
      });
    }

    if (action === 'login') {
      const users = await supabaseQuery(`users?email=eq.${encodeURIComponent(cleanEmail)}&select=*`);
      if (users.length === 0) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const user = users[0];
      if (!verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const isPro = user.pro_expires_at && new Date(user.pro_expires_at) > new Date();
      const token = signToken({ id: user.id, email: user.email });
      return res.status(200).json({
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          plan: isPro ? user.plan : 'free',
          pro_expires_at: user.pro_expires_at,
          free_questions_used: user.free_questions_used,
          isPro: Boolean(isPro)
        }
      });
    }

    return res.status(400).json({ error: 'Invalid action.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
};

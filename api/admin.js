const { supabaseQuery, getAuthenticatedUser } = require('./_lib/security');

const DEFAULT_ADMIN_EMAIL = 'mailsforxparte@gmail.com';

function isAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;

  const envAdmins = String(process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return normalized === DEFAULT_ADMIN_EMAIL || envAdmins.includes(normalized);
}

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  try {
    const user = await getAuthenticatedUser(req);

    if (!user || !isAdminEmail(user.email)) {
      return res.status(403).json({ error: 'Forbidden: Owner access only.' });
    }

    if (req.method === 'GET') {
      const users = await supabaseQuery(
        'users?select=id,full_name,email,plan,pro_expires_at,free_questions_used,created_at&order=created_at.desc&limit=200'
      );
      const payments = await supabaseQuery(
        'payments?select=id,user_id,reference,plan,amount_ngn,created_at&order=created_at.desc&limit=100'
      );

      const now = new Date();
      const activeProCount = users.filter(
        (u) => u.pro_expires_at && new Date(u.pro_expires_at) > now
      ).length;
      const totalRevenue = payments.reduce((sum, p) => sum + Number(p.amount_ngn || 0), 0);

      return res.status(200).json({
        stats: {
          totalUsers: users.length,
          activeProCount,
          totalRevenue,
          totalTransactions: payments.length
        },
        users,
        payments
      });
    }

    if (req.method === 'POST') {
      const { action, targetUserId, days } = req.body || {};
      if (!targetUserId) {
        return res.status(400).json({ error: 'Missing targetUserId.' });
      }

      if (action === 'grant_pro') {
        const durationDays = Number(days || 30);
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + durationDays);

        await supabaseQuery(`users?id=eq.${targetUserId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            plan: durationDays >= 180 ? 'season' : 'monthly',
            pro_expires_at: expiry.toISOString()
          })
        });
        return res.status(200).json({ success: true });
      }

      if (action === 'revoke_pro') {
        await supabaseQuery(`users?id=eq.${targetUserId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            plan: 'free',
            pro_expires_at: null
          })
        });
        return res.status(200).json({ success: true });
      }

      return res.status(400).json({ error: 'Invalid admin action.' });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Admin endpoint error' });
  }
};

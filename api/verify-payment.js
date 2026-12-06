const { supabaseQuery, getAuthenticatedUser } = require('./_lib/security');

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  // Return safe Paystack Public Key to logged-in users
  if (req.method === 'GET') {
    return res.status(200).json({
      paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || ''
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'You must be logged in before verifying payment.' });
    }

    const { reference, plan } = req.body || {};
    if (!reference || !['monthly', 'season'].includes(plan)) {
      return res.status(400).json({ error: 'Invalid payment reference or plan.' });
    }

    // Check if this Paystack reference was already claimed (prevents replay fraud)
    const usedRefs = await supabaseQuery(`payments?reference=eq.${encodeURIComponent(reference)}&select=id`);
    if (usedRefs.length > 0) {
      return res.status(409).json({ error: 'This payment reference has already been redeemed.' });
    }

    // Verify directly with Paystack's official server using your hidden Secret Key
    const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: {
        'Authorization': `Bearer ${process.env.PAYSTACK_SECRET_KEY}`
      }
    });
    const verifyData = await verifyRes.json();

    if (!verifyData.status || verifyData.data?.status !== 'success') {
      return res.status(400).json({ error: 'Paystack has not confirmed this payment yet.' });
    }

    // Paystack amounts are in Kobo (2000 Naira = 200000 Kobo, 5000 Naira = 500000 Kobo)
    const expectedKobo = plan === 'season' ? 500000 : 200000;
    const paidKobo = Number(verifyData.data.amount);
    const currency = verifyData.data.currency;

    if (currency !== 'NGN' || paidKobo < expectedKobo) {
      return res.status(400).json({ error: 'Paid amount does not match selected plan.' });
    }

    const daysToAdd = plan === 'season' ? 180 : 30;
    const baseDate = (user.pro_expires_at && new Date(user.pro_expires_at) > new Date())
      ? new Date(user.pro_expires_at)
      : new Date();
    baseDate.setDate(baseDate.getDate() + daysToAdd);

    // Record transaction & upgrade user in database
    await supabaseQuery('payments', {
      method: 'POST',
      body: JSON.stringify({
        user_id: user.id,
        reference,
        plan,
        amount_ngn: paidKobo / 100
      })
    });

    const updated = await supabaseQuery(`users?id=eq.${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        plan,
        pro_expires_at: baseDate.toISOString()
      })
    });

    return res.status(200).json({
      success: true,
      user: {
        ...updated[0],
        isPro: true
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Verification failed' });
  }
};

const PEACH_URL = 'https://api.peach.ag/arc/router/find_routes';

const EURC = '0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1';
const USDC = '0x3600000000000000000000000000000000000000';

const MAX_AMOUNT = 1000000000000; // 1,000,000 EURC (6 decimals)

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const amount = req.query?.amount;

  if (
    typeof amount !== 'string' ||
    !/^[1-9]\d{0,12}$/.test(amount) ||
    BigInt(amount) > BigInt(MAX_AMOUNT)
  ) {
    return res.status(400).json({ error: 'Invalid EURC amount in smallest units' });
  }

  const url = new URL(PEACH_URL);
  url.searchParams.set('chain_id', '5042');
  url.searchParams.set('from', EURC);
  url.searchParams.set('target', USDC);
  url.searchParams.set('amount', amount);
  url.searchParams.set('by_amount_in', 'true');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return res.status(502).json({ error: 'Peach quote service unavailable' });
    }

    const payload = await response.json();
    const quote = payload?.data;

    if (
      payload?.code !== 200 ||
      !quote ||
      String(quote.amount_in) !== amount ||
      !/^\d+$/.test(String(quote.amount_out)) ||
      !Number.isSafeInteger(Number(quote.amount_out)) ||
      Number(quote.amount_out) <= 0 ||
      !Array.isArray(quote.paths) ||
      quote.paths.length === 0 ||
      quote.is_partial_fill !== false ||
      String(quote.unfilled_amount_in) !== '0'
    ) {
      return res.status(502).json({ error: 'Peach returned an invalid or incomplete quote' });
    }

    return res.status(200).json({
      chainId: 5042,
      tokenIn: EURC,
      tokenOut: USDC,
      amountIn: Number(quote.amount_in),
      amountOut: Number(quote.amount_out),
      deviationRatio: Number(quote.deviation_ratio),
      quoteTimestamp: quote.quote_ts,
      providers: [...new Set(
        quote.paths
          .map((path) => path.provider)
          .filter((provider) => typeof provider === 'string')
      )],
      partialFill: quote.is_partial_fill === true,
      quoteOnly: true,
    });
  } catch {
    return res.status(502).json({ error: 'Unable to retrieve Peach quote' });
  } finally {
    clearTimeout(timeout);
  }
}
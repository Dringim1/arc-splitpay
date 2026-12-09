import { useState } from 'react'

const EURC_DECIMALS = 6

const formatTokenAmount = (value: number) =>
  (value / 10 ** EURC_DECIMALS).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })

const formatTimestamp = (value: number | string) => {
  const timestamp = Number(value)
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 'Unavailable'

  const date = new Date(timestamp < 1e12 ? timestamp * 1000 : timestamp)
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString()
}

export default function PeachQuote() {
  const [amount, setAmount] = useState('10')
  const [quote, setQuote] = useState<any>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function requestQuote() {
    setError('')
    setQuote(null)

    if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(amount)) {
      setError('Enter a valid EURC amount with up to 6 decimal places.')
      return
    }

    const [whole, fraction = ''] = amount.split('.')
    const amountIn = BigInt(whole) * 1_000_000n +
      BigInt(fraction.padEnd(6, '0') || '0')

    if (amountIn <= 0n || amountIn > 1_000_000_000_000n) {
      setError('Amount must be greater than zero and no more than 1,000,000 EURC.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        `/api/peach-quote?amount=${amountIn.toString()}`,
        { headers: { Accept: 'application/json' } },
      )

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result?.error || 'Unable to retrieve quote.')
      }

      if (
        result?.quoteOnly !== true ||
        result?.chainId !== 5042 ||
        typeof result.amountIn !== 'number' ||
        typeof result.amountOut !== 'number' ||
        !Number.isSafeInteger(result.amountOut) ||
        result.amountIn !== Number(amountIn) ||
        result.amountOut <= 0
      ) {
        throw new Error('The quote response failed validation.')
      }

      setQuote(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quote request failed.')
    } finally {
      setLoading(false)
    }
  }

  const deviation =
    typeof quote?.deviationRatio === 'number' &&
    Number.isFinite(quote.deviationRatio)
      ? `${(quote.deviationRatio * 100).toFixed(4)}%`
      : 'Unavailable'

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">EURC → USDC Quote</h2>
        <p className="text-sm text-white/60">
          Get an indicative Peach exchange quote on Arc Mainnet.
        </p>
      </div>

      <label className="block space-y-2">
        <span className="text-sm text-white/70">EURC amount</span>
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3">
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="10.00"
            className="min-w-0 flex-1 bg-transparent py-3 outline-none"
            aria-label="EURC amount"
          />
          <span className="text-sm font-medium">EURC</span>
        </div>
      </label>

      <button
        type="button"
        onClick={requestQuote}
        disabled={loading}
        className="w-full rounded-xl bg-white px-4 py-3 font-semibold text-black transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? 'Fetching quote…' : 'Get Peach quote'}
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-400">{error}</p>
      )}

      {quote && (
        <div className="space-y-3 rounded-xl border border-white/10 p-4">
          <div>
            <p className="text-sm text-white/60">Expected USDC output</p>
            <p className="text-2xl font-semibold">
              {formatTokenAmount(quote.amountOut)} USDC
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-white/50">EURC input</p>
              <p>{formatTokenAmount(quote.amountIn)} EURC</p>
            </div>
            <div>
              <p className="text-white/50">Quote deviation</p>
              <p>{deviation}</p>
            </div>
            <div>
              <p className="text-white/50">Providers</p>
              <p>{quote.providers?.join(', ') || 'Unavailable'}</p>
            </div>
            <div>
              <p className="text-white/50">Quote time</p>
              <p>{formatTimestamp(quote.quoteTimestamp)}</p>
            </div>
          </div>

          <p className="text-xs text-amber-400">
            Indicative quote only. Rates can change. No swap, approval,
            signature or transaction has been initiated.
          </p>
        </div>
      )}
    </section>
  )
}
import { useState } from 'react'

interface Receipt {
  title: string
  amount: string
}

function parseReceipt(text: string): Receipt {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const total = lines.findLast(line => /\b(grand total|total|amount due|amount paid)\b/i.test(line) && !/sub.?total/i.test(line))
  const amount = total?.replaceAll(',', '').match(/\d+(?:\.\d{1,2})?(?=\s*(?:INR|Rs\.?)?$)/i)?.[0] ?? ''
  return { title: lines.find(line => /[a-z]{3}/i.test(line)) ?? '', amount }
}

async function scan(file: File) {
  const { createWorker, OEM } = await import('tesseract.js')
  const assets = location.origin + '/assets/receipt/'
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: assets + 'worker.min.js', corePath: assets + 'core.wasm.js', langPath: assets,
    workerBlobURL: false,
  })
  try {
    const result = await worker.recognize(file)
    return parseReceipt(result.data.text)
  } finally {
    await worker.terminate()
  }
}

export function ReceiptScan({ apply }: { apply: (receipt: Receipt) => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function read(file: File) {
    setBusy(true)
    try {
      const receipt = await scan(file)
      apply(receipt)
      setMessage(receipt.amount ? 'Check the title and total before saving.' : 'Could not confirm the total. Enter it manually.')
    } catch {
      setMessage('Could not read the receipt. Try a clearer image or enter the details.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-1 text-sm">
      <label className="inline-block cursor-pointer rounded-xl bg-accent-soft px-3 py-2 font-medium text-accent-strong focus-within:ring-2">
        {busy ? 'Reading on device…' : 'Scan receipt'}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0]
            if (file) void read(file)
            event.target.value = ''
          }} />
      </label>
      <p className="text-xs text-caption" role="status">{message || 'English · Fills blank fields only. The photo stays on this device.'}</p>
    </div>
  )
}

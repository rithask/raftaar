export interface Activity {
  day: string
  kind: 'Fuel' | 'Trip' | 'Service' | 'Expense'
  title: string | null
  amount: number
  price: number | null
  distance: number
  hour: number | null
  odometer: number | null
}

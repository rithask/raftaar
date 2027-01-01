export type RecordKind = 'services' | 'expenses' | 'odometer'
export interface WaitingRecord {
  username: string
  vehicleId: number
  kind: RecordKind
  identifier: string
  created: number
  body: object
  error?: string
}
export function storeRecord(record: WaitingRecord): Promise<void>
export function discardRecord(identifier: string): Promise<void>
export function waitingRecords(username: string): Promise<WaitingRecord[]>
export function sendRecord(record: WaitingRecord): Promise<string | null>
export function syncRecords(username: string): Promise<number>

import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'

// This suite changes fixture trips and must never target the user's regular app.
const origin = 'http://127.0.0.1:8091'
const username = process.env.RAFTAAR_TEST_USERNAME
const password = process.env.RAFTAAR_TEST_PASSWORD
let browser
let page
const errors = []

before(async () => {
  assert.ok(username && password, 'Provide credentials for the isolated test account')
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  page = await browser.newPage({ viewport: { width: 420, height: 850 }, hasTouch: true })
  await signIn()
  const vehicles = await (await page.request.get(origin + '/api/vehicles')).json()
  assert.deepEqual(vehicles.map(vehicle => vehicle.name).sort(), ['Test Bike', 'Test Car'])
  assert.equal(vehicles.find(vehicle => vehicle.name === 'Test Car').id, 1)
})

async function signIn() {
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => errors.push(error.message))
  const setup = await (await page.request.get(origin + '/api/auth/options')).json()
  if (setup.setup) {
    const response = await page.request.post(origin + '/api/auth/setup', { data: { username, password } })
    assert.ok(response.ok())
    await page.goto(origin)
    await page.getByRole('heading', { name: 'Test Car' }).waitFor()
    return
  }
  await page.goto(origin)
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('heading', { name: 'Test Car' }).waitFor()
}

after(async () => {
  await browser?.close()
  assert.deepEqual(errors, [])
})

test('navigate to a vehicle, page history and bound rendered rows', async () => {
  await page.getByRole('heading', { name: 'Test Car' }).click()
  await page.getByRole('tab', { name: 'Trips' }).click()
  const earlier = page.getByRole('button', { name: 'Show earlier month' })
  for (let month = 0; month < 2; month++) await earlier.click()
  const rows = page.locator('[aria-setsize]')
  await rows.first().waitFor()
  const loaded = Number(await rows.first().getAttribute('aria-setsize'))
  assert.ok(loaded > 60)
  assert.ok(await rows.count() < loaded)
  await earlier.scrollIntoViewIfNeeded()
  await page.locator(`[aria-posinset="${loaded}"]`).waitFor()
  await page.getByText('Show all loaded rows', { exact: false }).click()
  assert.equal(await page.getByRole('button', { name: 'Remove', exact: true }).count(), loaded)
})

const tripButtons = () => page.locator('button[aria-haspopup="dialog"]').filter({ hasText: /min|am|pm/i })

test('opening a trip renders frames and Back returns to the inbox', async context => {
  await page.goto(origin + '/inbox')
  await tripButtons().first().waitFor()
  const start = performance.now()
  await tripButtons().first().click()
  await page.getByRole('dialog').waitFor()
  const elapsed = performance.now() - start
  context.diagnostic(`First visible dialog after ${Math.round(elapsed)} ms`)
  assert.ok(elapsed < 3000)
  const intervals = await page.evaluate(async () => {
    const timestamps = []
    do {
      timestamps.push(await new Promise(resolve => requestAnimationFrame(resolve)))
    } while (timestamps.at(-1) - timestamps[0] < 350)
    return timestamps.slice(1).map((time, index) => time - timestamps[index])
  })
  context.diagnostic(`${intervals.length} frames, longest interval ${Math.max(...intervals).toFixed(1)} ms`)
  assert.ok(intervals.length >= 3)
  await page.goBack()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(new URL(page.url()).pathname, '/inbox')
})

async function swipeTrip(direction) {
  const button = tripButtons().first()
  await button.scrollIntoViewIfNeeded()
  const bounds = await button.boundingBox()
  const start = bounds.x + bounds.width / 2
  const vertical = bounds.y + bounds.height / 2
  await page.mouse.move(start, vertical)
  await page.mouse.down()
  await page.mouse.move(start + direction * 135, vertical, { steps: 14 })
  await page.mouse.up()
}

test('swipe left offline, reload and sync once on reconnect', async () => {
  await page.goto(origin + '/inbox')
  await tripButtons().first().waitFor()
  const initialCount = await tripButtons().count()
  assert.equal(initialCount, 24, 'Expected exactly 24 disposable trips')
  const context = page.context()
  let assignment
  try {
    await context.setOffline(true)
    await swipeTrip(-1)
    const queued = page.getByText(/Saved on this device/)
    await queued.waitFor()
    await page.reload()
    await queued.waitFor()
    await page.waitForFunction(count => document.querySelectorAll('button[aria-haspopup="dialog"]').length === count, initialCount - 1)
    const response = page.waitForResponse(response => response.url().endsWith('/api/trips/assign-queued'))
    await context.setOffline(false)
    const replay = await response
    assignment = replay.request().postDataJSON()
    assert.equal(assignment.vehicleId, null)
    assert.equal(replay.status(), 200)
    await queued.waitFor({ state: 'hidden' })
    const repeat = await page.request.post(origin + '/api/trips/assign-queued', { data: assignment })
    assert.ok(repeat.ok())
    const conflict = await page.request.post(origin + '/api/trips/assign-queued', { data: { ...assignment, vehicleId: 1 } })
    assert.ok([400, 409, 422].includes(conflict.status()))
  } finally {
    await context.setOffline(false)
    if (assignment) await page.request.post(origin + '/api/trips/unassign', { data: assignment })
  }
})

test('retry an unavailable inbox without navigating away', async () => {
  page = await browser.newPage({ viewport: { width: 420, height: 850 }, serviceWorkers: 'block' })
  await signIn()
  await page.route('**/api/inbox', route => route.fulfill({ status: 503, json: { error: 'Test interruption' } }))
  await page.getByRole('link', { name: /Inbox/ }).first().click()
  const retry = page.getByRole('button', { name: 'Try again' })
  await retry.waitFor()
  await page.unroute('**/api/inbox')
  await retry.click()
  await tripButtons().first().waitFor()
})

test('intent warms one route, swipe right opens vehicle choices and playback is interactive', async () => {
  page = await browser.newPage({ viewport: { width: 420, height: 850 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
  await signIn()
  let pointRequests = 0
  await page.route('**/api/trips/*/points', route => {
    pointRequests++
    return route.fulfill({ json: [
      { lat: 11.27, lng: 75.79 }, { lat: 11.28, lng: 75.81 }, { lat: 11.29, lng: 75.82 },
    ] })
  })
  await page.goto(origin + '/inbox')
  const firstTrip = tripButtons().first()
  const prefetch = page.waitForResponse(response => response.url().endsWith('/points'))
  await firstTrip.focus()
  await prefetch
  await swipeTrip(1)
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Assign trip').waitFor()
  assert.equal(pointRequests, 1)
  const play = dialog.getByRole('button', { name: 'Play route' })
  const progress = dialog.getByRole('slider')
  await play.click()
  await page.waitForFunction(() => Number(document.querySelector('dialog input[type=range]').value) > 0)
  await dialog.getByRole('button', { name: 'Pause route' }).click()
  await progress.press('End')
  assert.equal(await progress.inputValue(), '1')
  await play.click()
  await dialog.getByRole('button', { name: 'Pause route' }).waitFor()
  await dialog.getByRole('button', { name: 'Close trip' }).click()
  await dialog.waitFor({ state: 'hidden' })
})

test('right swipe assigns the suggested vehicle and Undo restores the trip', async () => {
  page = await browser.newPage({ viewport: { width: 420, height: 850 }, hasTouch: true, serviceWorkers: 'block' })
  await page.addInitScript(() => {
    window.vibrations = []
    navigator.vibrate = duration => {
      window.vibrations.push(duration)
      return true
    }
  })
  await signIn()
  await page.route('**/api/inbox', async route => {
    const response = await route.fetch()
    const inbox = await response.json()
    inbox.trips[0].suggestedVehicleId = 1
    await route.fulfill({ response, json: inbox })
  })
  await page.goto(origin + '/inbox')
  await tripButtons().first().waitFor()
  const assigned = page.waitForResponse(response => response.url().endsWith('/api/trips/assign'))
  await swipeTrip(1)
  const response = await assigned
  const assignment = response.request().postDataJSON()
  try {
    assert.ok(response.ok())
    assert.equal(assignment.vehicleId, 1)
    const undo = page.getByRole('button', { name: 'Undo' })
    await undo.waitFor()
    assert.deepEqual(await page.evaluate(() => window.vibrations), [12])
    const restored = page.waitForResponse(response => response.url().endsWith('/api/trips/unassign'))
    await undo.click()
    assert.ok((await restored).ok())
  } finally {
    await page.request.post(origin + '/api/trips/unassign', { data: assignment })
  }
})

import { readFile } from 'node:fs/promises'
import { compareScreenshot } from './visualRegression.mjs'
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

const button = name => page.getByRole('button', { name, exact: true })
const dialogButton = name => page.getByRole('dialog').getByRole('button', { name, exact: true })

test('classify a trip, expand its map and use time-based playback', async () => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await signIn()
  await page.route('**/api/trips/*/points', route => route.fulfill({ json: [
    { lat: 11.27, lng: 75.79, altitude: 12, timestamp: '2026-12-01T01:00:00Z' },
    { lat: 11.28, lng: 75.81, altitude: 17, timestamp: '2026-12-01T01:01:00Z' },
    { lat: 11.29, lng: 75.82, altitude: 25, timestamp: '2026-12-01T01:10:00Z' },
  ] }))
  await page.goto(origin + '/inbox')
  await tripButtons().first().click()
  await page.getByLabel('Trip category').fill('Custom route')
  await button('Full screen map').click()
  await button('Playback speed').click()
  assert.equal(await button('Playback speed').innerText(), '2×')
  await button('Follow').click()
  await page.getByRole('slider', { name: 'Route progress by time' }).press('End')
  await page.getByText('Elevation 25 m').waitFor()
  await page.getByRole('img', { name: 'Speed' }).waitFor()
  await button('Exit full screen').click()
  assert.equal(await page.getByLabel('Trip category').inputValue(), 'Custom route')
  await button('Commute').click()
  const saved = page.waitForResponse(response => response.url().endsWith('/category'))
  await dialogButton('Save').click()
  const response = await saved
  assert.ok(response.ok())
  await button('Close trip').click()
  await page.getByText(/· Commute/).first().waitFor()
  await page.request.put(response.url(), { data: { name: '' } })
})

for (const [kind, form, fields] of [
  ['expenses', 'Add expense', [['What', 'Test parking'], ['Amount (₹)', '200']]],
  ['services', 'Log service', [['What was done', 'Test inspection'], ['Cost (₹)', '1000']]],
  ['odometer', 'Update odometer', [[/Reading \(km\)/, '32100']]],
]) {
  test(`queued record survives reload and replays once for ${kind}`, async () => {
    page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    await signIn()
    await button('Quick add').click()
    await dialogButton(form).click()
    const dialog = page.getByRole('dialog')
    for (const [label, value] of fields) await dialog.getByLabel(label).fill(value)
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    const context = page.context()
    const list = origin + '/api/vehicles/1/' + kind + (kind === 'odometer' ? '/manual' : '')
    const entries = async () => (await (await page.request.get(list)).json()).map(item => item.record ?? item)
    const previous = await entries()
    try {
      await context.setOffline(true)
      await dialogButton('Save').click()
      await page.getByText('Saved on this device').waitFor()
      await page.reload()
      await page.getByText('Saved on this device').waitFor()
    } finally {
      await context.setOffline(false)
    }
    await page.getByText(/Saved on this device|Syncing records/).waitFor({ state: 'hidden' })
    const added = (await entries()).filter(item => !previous.some(original => original.id === item.id))
    assert.equal(added.length, 1)
    const removed = await page.request.delete(origin + '/api/' + kind + '/' + added[0].id)
    assert.ok(removed.ok())
  })
}

test('timeline merges and separates short stops and renders recent route density', async () => {
  page = await browser.newPage({ viewport: { width: 420, height: 850 }, serviceWorkers: 'block' })
  await signIn()
  await page.route('**/api/trips/*/points', route => route.fulfill({ json: [
    { lat: 11.27, lng: 75.79 }, { lat: 11.28, lng: 75.81 },
  ] }))
  await page.getByRole('heading', { name: 'Test Car' }).click()
  await page.getByRole('tab', { name: 'Trips' }).click()
  await button('Show earlier month').click()
  await button('Show route heatmap').click()
  await page.getByText(/8 of 8 recent trips/).waitFor()
  await page.locator('canvas.maplibregl-canvas').first().waitFor()
  await button('Hide route heatmap').click()
  const history = page.locator('main button[aria-haspopup=dialog]')
  await history.nth(1).click()
  await button('Merge with previous trip').click()
  await page.getByRole('button', { name: /Merged/ }).first().click()
  await button('Separate trips').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(await page.getByRole('button', { name: /Merged/ }).count(), 0)
})

test('forecast and spending controls use the vehicle history', async () => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await signIn()
  await page.getByRole('heading', { name: 'Test Car' }).click()
  await page.getByText(/Next fill around/).waitFor()
  await page.getByRole('tab', { name: /Upkeep/ }).click()
  await page.getByText('At your current driving pace').waitFor()
  await page.getByRole('tab', { name: /Spend/ }).click()
  await page.getByLabel('Spending range').selectOption('3')
  const slider = page.getByLabel('Explore monthly costs')
  await slider.press('Home')
  assert.equal(await slider.inputValue(), '0')
  await slider.press('End')
  assert.equal(await slider.inputValue(), '2')
})

test('performance panel records a delayed request without query parameters', async () => {
  page = await browser.newPage({ serviceWorkers: 'block' })
  await signIn()
  await page.route('**/api/inbox', async route => {
    await new Promise(resolve => setTimeout(resolve, 950))
    await route.continue()
  })
  await page.getByRole('link', { name: /Inbox/ }).first().click()
  await tripButtons().first().waitFor()
  await page.getByRole('link', { name: 'Settings' }).first().click()
  await page.getByRole('link', { name: /Performance/ }).click()
  await page.getByText('API · inbox').first().waitFor()
  await button('Clear').click()
  await page.getByText('No slow events recorded.').waitFor()
})

test('pull gesture refreshes the active garage', async () => {
  page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } })
  await signIn()
  const refreshed = page.waitForResponse(response => response.url().endsWith('/api/garage'))
  const touch = await page.context().newCDPSession(page)
  for (const [type, vertical] of [['touchStart', 45], ['touchMove', 100], ['touchMove', 210], ['touchEnd', 0]]) {
    await touch.send('Input.dispatchTouchEvent', {
      type, touchPoints: vertical ? [{ x: 50, y: vertical }] : [],
    })
  }
  assert.ok((await refreshed).ok())
})

test('a repeated submission produces one expense even with concurrent delivery', async () => {
  const path = origin + '/api/vehicles/1/records/expenses/' + crypto.randomUUID()
  const data = { title: 'Duplicate delivery ' + Date.now(), amount: 220, category: 'PARKING', spentOn: '2026-12-01' }
  const responses = await Promise.all([page.request.post(path, { data }), page.request.post(path, { data })])
  assert.ok(responses.every(response => response.ok()))
  const expenses = await (await page.request.get(origin + '/api/vehicles/1/expenses')).json()
  const matches = expenses.filter(expense => expense.title === data.title)
  assert.equal(matches.length, 1)
  assert.ok((await page.request.delete(origin + '/api/expenses/' + matches[0].id)).ok())
})

for (const [width, height, colorScheme] of [[390, 844, 'light'], [1280, 860, 'dark']]) {
  test(`dashboard layout and quick add at ${width} pixels`, async () => {
    page = await browser.newPage({ viewport: { width, height }, colorScheme, reducedMotion: 'reduce' })
    await signIn()
    await button('Customize').click()
    await button('Move Coming up up').click()
    await button('Done').click()
    await page.reload()
    await button('Customize').waitFor()
    const headings = await page.locator('main h3').allTextContents()
    assert.ok(headings.indexOf('Coming up') < headings.indexOf('This month'))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await button('Quick add').click()
    await dialogButton('Add expense').waitFor()
    await page.waitForFunction(() => {
      const panel = document.querySelector('dialog > div[inert], dialog > div.relative')
      return panel && getComputedStyle(panel).opacity === '1' && getComputedStyle(panel).transform === 'none'
    })
    await compareScreenshot(page, 'quick-add-' + width)
    await dialogButton('Add expense').click()
    await page.getByPlaceholder('Crash guard, helmet, new tyres').waitFor()
    assert.equal(await page.getByRole('dialog').count(), 1)
    await dialogButton('Close').click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.body.style.overflow), '')
  })
}

test('versioned thumbnails remain available offline and are removed from the fixture afterwards', async () => {
  page = await browser.newPage()
  await signIn()
  const endpoint = origin + '/api/vehicles/2/image'
  const vehicle = (await (await page.request.get(origin + '/api/vehicles')).json()).find(item => item.id === 2)
  assert.equal(vehicle.name, 'Test Bike')
  assert.ok(!vehicle.imageFile)
  const upload = await page.request.put(endpoint, { multipart: { file: { name: 'vehicle.png', mimeType: 'image/png', buffer: await readFile('public/icon-512.png') } } })
  assert.ok(upload.ok(), String(upload.status()))
  try {
    const saved = await upload.json()
    const thumbnail = endpoint + '?v=' + saved.imageVersion + '&size=small'
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await page.reload()
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const width = () => page.evaluate(async source => {
      const image = new Image()
      image.src = source
      await image.decode()
      return image.naturalWidth
    }, thumbnail)
    assert.ok(await width() <= 192)
    await page.waitForFunction(async source => !!(await caches.match(source)), thumbnail)
    await page.context().setOffline(true)
    assert.ok(await width() <= 192)
  } finally {
    await page.context().setOffline(false)
    assert.ok((await page.request.delete(endpoint)).ok())
  }
})

test('phase four reports filter calendar activity and open commands', async () => {
  page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await signIn()
  await page.getByRole('link', { name: /Reports/ }).first().click()
  await page.getByLabel('Report vehicle').selectOption('1')
  await page.getByLabel('Report year').selectOption('2026')
  await page.getByText('Driving patterns').waitFor()
  await page.getByLabel('Report month').selectOption('10')
  await page.getByLabel('Calendar month').selectOption('2026-10')
  await page.locator('main button[aria-pressed]').filter({ hasText: /^12$/ }).click()
  await page.waitForTimeout(400)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await compareScreenshot(page, 'calendar-phone', page.locator('main').getByText('Activity calendar').locator('../..'))
  await page.keyboard.press('Control+k')
  await page.getByLabel('Find a command').fill('Test Car')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/vehicles/1')
})

test('phase four appearance persists and respects system reset', async () => {
  page = await browser.newPage({ viewport: { width: 1060, height: 800 } })
  await signIn()
  await page.goto(origin + '/settings/appearance')
  await button('Dark').click()
  await button('Teal').click()
  await page.reload()
  await button('Light').waitFor()
  assert.equal(await page.locator('html').getAttribute('data-accent'), 'Teal')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await page.waitForTimeout(500)
  await compareScreenshot(page, 'appearance-dark', button('Light').locator('../../..'))
  await button('System').click()
  await button('Graphite').click()
  await page.emulateMedia({ colorScheme: 'light' })
  await page.locator('html[data-theme="light"]').waitFor()
})

test('phase four automation and history', async () => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await signIn()
  await page.goto(origin + '/settings/automation')
  const toggle = page.getByRole('switch', { name: /Assign familiar/ })
  await page.waitForLoadState('networkidle')
  for (let count = 0; count < 2; count++) {
    const response = page.waitForResponse(response => response.url().endsWith('/automation/routes') && response.request().method() === 'PUT')
    await toggle.click()
    assert.ok((await response).ok())
    await page.waitForLoadState('networkidle')
  }
  await button('New schedule').click()
  await page.locator('[name=title]').fill('Fixture parking')
  await page.locator('[name=amount]').fill('230')
  await page.locator('[name=firstDue]').fill('2035-02-28')
  await button('Create schedule').click()
  await page.getByText(/Fixture parking/).first().waitFor()
  await button('Stop').first().click()
  await page.getByText('Future entries stopped').waitFor()
  await page.goto(origin + '/settings/connections')
  await page.getByText('Sync history').click()
})

// A PMTiles v3 archive with a single zoom-zero raster tile, no compression or network dependencies.
async function localRegion() {
  const image = await readFile('public/favicon-32.png')
  const directory = Buffer.from([1, 0, 1, image.length % 128 + 128, Math.floor(image.length / 128), 1])
  const header = Buffer.alloc(127)
  header.write('PMTiles')
  header[7] = 3
  header.writeUInt32LE(header.length, 8)
  header.writeUInt32LE(directory.length, 16)
  header.writeUInt32LE(header.length + directory.length, 56)
  header.writeUInt32LE(image.length, 64)
  header.set([1, 1, 1, 2], 96)
  return Buffer.concat([header, directory, image])
}

test('phase four local raster map survives reload with outbound tiles blocked', async () => {
  page = await browser.newPage({ serviceWorkers: 'block' })
  await signIn()
  await page.goto(origin + '/settings/maps')
  await page.locator('select').first().selectOption('offline')
  await page.locator('input[type=file]').setInputFiles({
    name: 'fixture.pmtiles', mimeType: 'application/octet-stream', buffer: await localRegion(),
  })
  await page.getByLabel('Provider attribution').fill('Offline fixture')
  await button('Save map').click()
  await page.getByText('Map saved on this browser.').waitFor()
  await page.route('https://**', route => route.abort())
  await page.goto(origin + '/inbox')
  await tripButtons().first().click()
  await page.getByText(/Offline fixture/).waitFor()
  await page.waitForTimeout(450)
  assert.equal(await page.getByRole('alert').count(), 0)
  await page.goto(origin + '/settings/maps')
  await button('Remove offline map').click()
  await page.getByText('Offline map removed.').waitFor()
})

test('drag preview persists on reload', async () => {
  page = await browser.newPage({ viewport: { width: 900, height: 950 } })
  await signIn()
  await button('Customize').click()
  const handle = page.locator('main li').filter({ hasText: 'Coming up' }).locator('svg').first()
  await handle.scrollIntoViewIfNeeded()
  await page.waitForTimeout(600)
  const bounds = await handle.boundingBox()
  await page.mouse.move(bounds.x + 5, bounds.y + 5)
  await page.mouse.down()
  await page.mouse.move(bounds.x + 5, bounds.y - 55, { steps: 18 })
  await page.mouse.up()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('raftaar.dashboard'))?.[0] === 'attention')
  await page.reload()
  await button('Customize').waitFor()
  const headings = await page.locator('main h3').allTextContents()
  assert.ok(headings.indexOf('Coming up') < headings.indexOf('This month'))
})

test('due schedule logs once and duplicate warning prevents accidental resubmission', async () => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await signIn()
  const endpoint = origin + '/api/automation/expenses'
  const today = new Date().toLocaleDateString('sv-SE')
  const title = 'Scheduled parking ' + Date.now()
  const data = { vehicleId: 1, title, amount: 450, category: 'PARKING', intervalMonths: 1, firstDue: today }
  const expenses = async () => (await (await page.request.get(origin + '/api/vehicles/1/expenses')).json()).filter(record => record.title === title)
  try {
    assert.ok((await page.request.post(endpoint, { data })).ok())
    assert.equal((await expenses()).length, 1)
    await button('Quick add').click()
    await dialogButton('Add expense').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('What').fill(title)
    await dialog.getByLabel('Amount (₹)').fill('450')
    await dialog.getByText(/similar record/).waitFor()
    await dialogButton('Save').click()
    await dialog.getByText(/Save again/).waitFor()
    assert.equal((await expenses()).length, 1)
  } finally {
    const schedules = await (await page.request.get(endpoint)).json()
    for (const schedule of schedules.filter(schedule => schedule.title === title)) await page.request.delete(endpoint + '/' + schedule.id)
    for (const expense of await expenses()) await page.request.delete(origin + '/api/expenses/' + expense.id)
  }
})

test('phase five read-only rule preview, backup controls and notification windows', async () => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await signIn()
  await page.goto(origin + '/settings/automation')
  const minimum = page.getByLabel('Matching trips required')
  await page.getByText(/pending trips would match/).waitFor()
  const initial = await minimum.inputValue()
  for (const threshold of ['10', initial]) {
    await minimum.selectOption(threshold)
    if (await button('Save threshold').isEnabled()) {
      const saved = page.waitForResponse(response => response.url().endsWith('/routes/minimum') && response.request().method() === 'PUT')
      await button('Save threshold').click()
      assert.ok((await saved).ok())
      await page.waitForLoadState('networkidle')
    }
  }
  await page.getByText('Automation history').click()
  await page.goto(origin + '/settings/data')
  await page.getByText('Verified database backups').waitFor()
  await page.getByLabel('Keep verified backups').waitFor()
  const archive = await page.request.get(origin + '/api/export/trips.csv?vehicleId=1')
  assert.ok(archive.ok())
  assert.ok((await archive.text()).split('\n').length >= 730)
  await page.goto(origin + '/settings/notifications')
  const start = page.locator('[name=quietStart]')
  const original = await start.inputValue()
  for (const hour of ['22', original]) {
    await start.selectOption(hour)
    const saved = page.waitForResponse(response => response.url().endsWith('/delivery') && response.request().method() === 'PUT')
    await button('Save delivery schedule').click()
    assert.ok((await saved).ok())
    await page.reload()
    assert.equal(await start.inputValue(), hour)
  }
})

test('phase five OCR extracts the total without uploading a receipt', async () => {
  page = await browser.newPage({ serviceWorkers: 'block' })
  await signIn()
  await button('Quick add').click()
  await dialogButton('Add expense').click()
  const receipt = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 760
    canvas.height = 300
    const drawing = canvas.getContext('2d')
    drawing.fillStyle = 'white'
    drawing.fillRect(0, 0, 760, 300)
    drawing.fillStyle = 'black'
    drawing.font = '48px Arial'
    drawing.fillText('Sunrise Parking', 50, 95)
    drawing.fillText('TOTAL 450.00', 50, 190)
    return canvas.toDataURL().split(',')[1]
  })
  const writes = []
  page.on('request', request => {
    if (request.method() === 'POST') writes.push(request.url())
  })
  await page.locator('dialog input[type=file]').setInputFiles({
    name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from(receipt, 'base64'),
  })
  await page.getByText(/Check the title and total/).waitFor({ timeout: 20000 })
  assert.equal(Number(await page.getByLabel('Amount (₹)').inputValue()), 450)
  assert.deepEqual(writes, [])
})

test('phase five large route analysis, stop markers, speed colours and downloads', async context => {
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await signIn()
  const points = Array.from({ length: 12000 }, (_, index) => ({
    lat: 11.27 + (index < 240 ? 0 : index / 100000), lng: 75.79,
    timestamp: new Date(Date.UTC(2026, 11, 1) + index * 1000).toISOString(),
  }))
  await page.route('**/api/trips/*/points', route => route.fulfill({ json: points }))
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ path: 'public/icon-192.png' }))
  await page.goto(origin + '/inbox')
  const started = performance.now()
  await tripButtons().first().click()
  await button('Full screen map').click()
  await button('Speed colours').click()
  const elapsed = performance.now() - started
  context.diagnostic('12,000 point route ready in ' + Math.round(elapsed) + ' ms')
  assert.ok(elapsed < 8000)
  await page.locator('button.maplibregl-marker').first().click()
  await page.getByText(/Estimated stop/).waitFor()
  await button('Exit full screen').click()
  for (const format of ['GPX', 'GeoJSON']) {
    const downloaded = page.waitForEvent('download')
    await dialogButton(format).click()
    const content = await readFile(await (await downloaded).path(), 'utf8')
    if (format === 'GPX') assert.equal(content.match(/<trkpt /g).length, points.length)
    else assert.equal(JSON.parse(content).geometry.coordinates.length, points.length)
  }
})

test('phase five bulk trip categories are reversible', async () => {
  page = await browser.newPage()
  await signIn()
  await page.goto(origin + '/inbox')
  const trips = (await (await page.request.get(origin + '/api/inbox')).json()).trips
  assert.ok(trips.every(trip => !trip.category))
  try {
    await button('Select all').click()
    await page.getByLabel('Bulk category').fill('Test fleet')
    const saved = page.waitForResponse(response => response.url().endsWith('/trips/categories'))
    await button('Apply').click()
    assert.ok((await saved).ok())
    await page.getByText(/Test fleet/).first().waitFor()
  } finally {
    await page.request.put(origin + '/api/trips/categories', { data: { tripIds: trips.map(trip => trip.id), name: '' } })
  }
})

function vectorRegion() {
  const metadata = Buffer.from(JSON.stringify({ vector_layers: [{ id: 'road' }] }))
  // A single MVT line feature spanning the zoom-zero tile.
  const feature = Buffer.from([24, 2, 34, 8, 9, 0, 0, 10, 128, 64, 128, 64])
  const layer = Buffer.concat([Buffer.from([120, 2, 10, 4]), Buffer.from('road'), Buffer.from([18, feature.length]), feature])
  const tile = Buffer.concat([Buffer.from([26, layer.length]), layer])
  const directory = Buffer.from([1, 0, 1, tile.length, 1])
  const header = Buffer.alloc(127)
  header.write('PMTiles')
  header[7] = 3
  header.writeUInt32LE(header.length, 8)
  header.writeUInt32LE(directory.length, 16)
  header.writeUInt32LE(header.length + directory.length, 24)
  header.writeUInt32LE(metadata.length, 32)
  header.writeUInt32LE(header.length + directory.length + metadata.length, 56)
  header.writeUInt32LE(tile.length, 64)
  header.set([1, 1, 1, 1], 96)
  return Buffer.concat([header, directory, metadata, tile])
}

test('phase five offline vector archive and terrain controls', async () => {
  page = await browser.newPage({ serviceWorkers: 'block' })
  await signIn()
  await page.goto(origin + '/settings/maps')
  await page.locator('select').first().selectOption('offline')
  await page.locator('input[type=file]').setInputFiles({
    name: 'region.pmtiles', mimeType: 'application/octet-stream', buffer: vectorRegion(),
  })
  await page.getByLabel('Provider attribution').fill('Vector region')
  await button('Save map').click()
  await page.getByText('Map saved on this browser.').waitFor()
  await page.route('https://**', route => route.abort())
  await page.goto(origin + '/inbox')
  await tripButtons().first().click()
  await page.getByText(/Vector region/).waitFor()
  assert.equal(await page.getByRole('alert').count(), 0)
  await page.goto(origin + '/settings/maps')
  await button('Remove offline map').click()
  await page.getByText('Offline map removed.').waitFor()
  await page.locator('select').first().selectOption('vector')
  await page.getByLabel('HTTPS style JSON URL').fill('https://terrain.example/style.json')
  await button('Save map').click()
  await page.getByText('Map saved on this browser.').waitFor()
  await page.route('https://terrain.example/style.json', route => route.fulfill({ json: {
    version: 8, sources: { elevation: { type: 'raster-dem', tiles: ['https://terrain.example/{z}/{x}/{y}.png'], maxzoom: 0 } },
    layers: [{ id: 'background', type: 'background' }],
  } }))
  await page.route('https://terrain.example/**/*.png', route => route.fulfill({ path: 'public/icon-512.png' }))
  await page.goto(origin + '/inbox')
  await tripButtons().first().click()
  await button('Full screen map').click()
  await button('3D terrain').click()
  await button('Flat map').click()
  assert.equal(await page.getByRole('alert').count(), 0)
})

test('phase five refused expense can be corrected and retried', async () => {
  page = await browser.newPage()
  await signIn()
  const title = 'Recovered expense ' + Date.now()
  await page.evaluate(async ({ username, title }) => {
    const storage = await import('/record-store.js')
    await storage.storeRecord({
      username, identifier: crypto.randomUUID(), vehicleId: 1, kind: 'expenses', error: 'Check amount',
      created: Date.now(), body: { title, category: 'PARKING', amount: -1, spentOn: '2026-09-10' },
    })
  }, { username, title })
  await page.reload()
  await page.getByText('Review and retry').click()
  await page.locator('[name=amount]').fill('135')
  await button('Retry save').click()
  await page.getByText('Review and retry').waitFor({ state: 'hidden' })
  const expenses = await (await page.request.get(origin + '/api/vehicles/1/expenses')).json()
  const recovered = expenses.find(expense => expense.title === title)
  assert.equal(recovered.amount, 135)
  assert.ok((await page.request.delete(origin + '/api/expenses/' + recovered.id)).ok())
})

test('phase five health, maintenance, routes and search filters', async () => {
  page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } })
  await signIn()
  await page.route('**/api/vehicles/1/page', async route => {
    const response = await route.fetch()
    const data = await response.json()
    data.summary.vehicle.tankCapacity = 55
    data.summary.odometer.kmPerDay = 30
    data.summary.averageEconomy = 20
    data.services = [2800, 1800, 800].map(odometer => ({
      record: { id: odometer, odometer, title: 'Oil service', cost: 500, servicedOn: '2026-11-30' }, reminderIds: [],
    }))
    await route.fulfill({ response, json: data })
  })
  await page.route('**/api/vehicles/1/trip-history*', async route => {
    const response = await route.fetch()
    const data = await response.json()
    data.items.forEach(item => Object.assign(item, { startPlace: 'Home', endPlace: 'Work' }))
    await route.fulfill({ response, json: data })
  })
  await page.goto(origin + '/vehicles/1')
  await page.getByText(/Estimated range/).waitFor()
  await page.getByRole('tab', { name: 'Upkeep' }).click()
  await page.getByText('Based on past service intervals').waitFor()
  await page.getByRole('tab', { name: 'Spend' }).click()
  await page.getByText(/This month · Test Car/).waitFor()
  await page.getByRole('tab', { name: 'Trips' }).click()
  await button('Show earlier month').click()
  await page.getByText(/Frequent destinations/).click()
  await page.getByLabel('Compare route').waitFor()
  await page.goto(origin + '/search')
  await page.getByLabel('Search your records').fill('Brake')
  await page.getByText('Filter results').click()
  await page.getByLabel('Record type').selectOption('REMINDER')
  await page.getByLabel('Filter vehicle').selectOption('1')
  await page.getByText('Brake check').first().waitFor()
  await page.getByLabel('Filter vehicle').selectOption('2')
  await page.getByText(/Nothing has/).waitFor()
})

test('phase five phone sheet snaps down, expands and closes', async () => {
  page = await browser.newPage({ viewport: { width: 375, height: 680 }, reducedMotion: 'reduce' })
  await signIn()
  await page.goto(origin + '/inbox')
  await tripButtons().first().click()
  const handle = page.locator('dialog .touch-none').first()
  await handle.waitFor()
  async function drag(distance) {
    const bounds = await handle.boundingBox()
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 10)
    await page.mouse.down()
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 10 + distance, { steps: 12 })
    await page.waitForTimeout(140)
    await page.mouse.up()
  }
  await page.getByLabel("Trip category").waitFor()
  await page.waitForLoadState("networkidle")
  const initial = (await handle.boundingBox()).y
  await drag(65)
  await page.waitForFunction(top => document.querySelector('dialog .touch-none').getBoundingClientRect().top > top + 150, initial)
  await drag(-75)
  await page.waitForFunction(top => Math.abs(document.querySelector('dialog .touch-none').getBoundingClientRect().top - top) < 5, initial)
  await drag(450)
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
})

test('active mobile navigation label fits at each phone breakpoint', async () => {
  page = await browser.newPage({ viewport: { width: 420, height: 800 }, reducedMotion: 'reduce' })
  await signIn()
  await page.goto(origin + '/settings/automation')
  await page.getByRole('heading', { name: 'Recurring expenses' }).waitFor()
  const activeLabel = page.locator('nav a[aria-current=page]:visible').getByText('Settings', { exact: true })
  for (const width of [320, 360, 390, 420, 430]) {
    await page.setViewportSize({ width, height: 800 })
    await activeLabel.waitFor()
    await page.waitForFunction(element => element.clientWidth > 0 && element.scrollWidth <= element.clientWidth + 1,
      await activeLabel.elementHandle())
    assert.ok(await activeLabel.evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'Clipped label at ' + width)
  }
})

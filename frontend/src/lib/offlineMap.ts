import { FileSource, PMTiles, TileType } from 'pmtiles'

const archiveName = 'raftaar-region.pmtiles'
let active: Promise<PMTiles> | undefined

async function openArchive() {
  const directory = await navigator.storage.getDirectory()
  const handle = await directory.getFileHandle(archiveName)
  return new PMTiles(new FileSource(await handle.getFile()))
}

export async function installArchive(file: File) {
  const archive = new PMTiles(new FileSource(file))
  const header = await archive.getHeader()
  if (![TileType.Mvt, TileType.Png, TileType.Jpeg, TileType.Webp].includes(header.tileType)) {
    throw new Error('Choose a PNG, JPEG or WebP raster archive.')
  }
  let vectorLayers: string[] | undefined
  if (header.tileType === TileType.Mvt) {
    const metadata = await archive.getMetadata() as { vector_layers?: { id: string }[] }
    vectorLayers = metadata.vector_layers?.map(layer => layer.id).filter(identifier => typeof identifier === 'string')
    if (!vectorLayers?.length || vectorLayers.length > 100) throw new Error('Missing or excessive vector layers')
  }
  const directory = await navigator.storage.getDirectory()
  const handle = await directory.getFileHandle(archiveName, { create: true })
  await file.stream().pipeTo(await handle.createWritable())
  active = undefined
  return {
    url: 'region://' + crypto.randomUUID() + '/{z}/{x}/{y}',
    vectorLayers,
    minimumZoom: header.minZoom,
    maximumZoom: header.maxZoom,
  }
}

export async function removeArchive() {
  const directory = await navigator.storage.getDirectory()
  await directory.removeEntry(archiveName)
  active = undefined
}

export async function readTile(url: string, signal: AbortSignal) {
  const [zoom, column, row] = new URL(url).pathname.slice(1).split('/').map(Number)
  active ??= openArchive()
  const archive = await active
  const tile = await archive.getZxy(zoom, column, row, signal)
  if (!tile) throw new Error('Outside offline coverage')
  return tile.data
}

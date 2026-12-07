import {extractFileFromPackageTarball} from './npm-package-tarball.js'
import {createFileWriteStream, inTemporaryDirectory, readFile} from '@shopify/cli-kit/node/fs'
import {joinPath} from '@shopify/cli-kit/node/path'
import {describe, expect, test} from 'vitest'
import {Readable} from 'stream'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'

interface TarEntry {
  name: string
  content: string
  prefix?: string
  type?: string
  // The size that the header declares, when it isn't the size of the content.
  size?: number
}

function tarHeader({name, content, prefix = '', type = '0', size = Buffer.byteLength(content)}: TarEntry): Buffer {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100)
  header.write('0000644\0', 100)
  header.write('0000000\0', 108)
  header.write('0000000\0', 116)
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124)
  header.write('00000000000\0', 136)
  header.write(' '.repeat(8), 148)
  header.write(type, 156)
  header.write('ustar\0', 257)
  header.write('00', 263)
  header.write(prefix, 345, 155)
  const checksum = header.reduce((sum, byte) => sum + byte, 0)
  header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148)
  return header
}

function tarball(entries: TarEntry[]): Buffer {
  const blocks = entries.flatMap((entry) => {
    const content = Buffer.from(entry.content)
    const padding = Buffer.alloc((512 - (content.length % 512)) % 512)
    return [tarHeader(entry), content, padding]
  })
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]))
}

function integrityOf(data: Buffer): string {
  return `sha512-${createHash('sha512').update(data).digest('base64')}`
}

// Small chunks make entries span chunk boundaries, as they do in a real download.
function streamInChunks(data: Buffer, chunkSize = 100): Readable {
  const chunks = []
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    chunks.push(data.subarray(offset, offset + chunkSize))
  }
  return Readable.from(chunks)
}

async function extract(
  data: Buffer,
  filePath: string,
  integrity: string,
  directory: string,
  maxBytes = 1024 * 1024,
): Promise<string> {
  const outputPath = joinPath(directory, 'output')
  await extractFileFromPackageTarball(streamInChunks(data), createFileWriteStream(outputPath), {
    filePath,
    integrity,
    maxBytes,
  })
  return readFile(outputPath)
}

describe('extractFileFromPackageTarball', () => {
  test('writes only the contents of the requested file', async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given
      const wasmOpt = 'wasm-opt '.repeat(200)
      const data = tarball([
        {name: 'package/bin/wasm-as', content: 'wasm-as '.repeat(100)},
        {name: 'package/bin', content: '', type: '5'},
        {name: 'package/bin/wasm-opt', content: wasmOpt},
        {name: 'package/index.js', content: 'index'},
      ])

      // When
      const output = await extract(data, 'package/bin/wasm-opt', integrityOf(data), directory)

      // Then
      expect(output).toBe(wasmOpt)
    })
  })

  test('finds a file whose path is split into the ustar prefix and name fields', async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given
      const data = tarball([{prefix: 'package/bin', name: 'wasm-opt', content: 'wasm-opt'}])

      // When
      const output = await extract(data, 'package/bin/wasm-opt', integrityOf(data), directory)

      // Then
      expect(output).toBe('wasm-opt')
    })
  })

  test('rejects a tarball that does not match the integrity', async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given
      const data = tarball([{name: 'package/bin/wasm-opt', content: 'wasm-opt'}])
      const otherIntegrity = integrityOf(Buffer.from('another tarball'))

      // When
      const extraction = extract(data, 'package/bin/wasm-opt', otherIntegrity, directory)

      // Then
      await expect(extraction).rejects.toThrow(
        `The downloaded package doesn't match its expected integrity ${otherIntegrity}`,
      )
    })
  })

  test('rejects a tarball that is larger than maxBytes', async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given
      const data = tarball([{name: 'package/bin/wasm-opt', content: 'wasm-opt'}])
      const maxBytes = data.length - 1

      // When
      const extraction = extract(data, 'package/bin/wasm-opt', integrityOf(data), directory, maxBytes)

      // Then
      await expect(extraction).rejects.toThrow(`The downloaded package is larger than ${maxBytes} bytes`)
    })
  })

  test('rejects the file when its header declares more than maxBytes, without waiting for its data', async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given
      const data = tarball([{name: 'package/bin/wasm-opt', content: '', size: 4 * 1024 * 1024 * 1024}])

      // When
      const extraction = extract(data, 'package/bin/wasm-opt', integrityOf(data), directory, 1024 * 1024)

      // Then
      await expect(extraction).rejects.toThrow(
        'package/bin/wasm-opt in the downloaded package is larger than 1048576 bytes',
      )
    })
  })

  test('rejects a tarball that does not contain the file', async () => {
    await inTemporaryDirectory(async (directory) => {
      // Given
      const data = tarball([{name: 'package/bin/wasm-as', content: 'wasm-as'}])

      // When
      const extraction = extract(data, 'package/bin/wasm-opt', integrityOf(data), directory)

      // Then
      await expect(extraction).rejects.toThrow("The downloaded package doesn't contain package/bin/wasm-opt")
    })
  })
})

import {PipelineSource, Transform, TransformCallback} from 'stream'
import {pipeline} from 'stream/promises'
import {createHash} from 'node:crypto'
import {createGunzip} from 'node:zlib'
import fs from 'node:fs'

const TAR_BLOCK_SIZE = 512

interface ExtractFileOptions {
  /** The path of the file inside the tarball, such as `package/bin/wasm-opt`. */
  filePath: string
  /** The Subresource Integrity string that the npm registry publishes for the tarball, such as `sha512-...`. */
  integrity: string
  /** The most bytes that the tarball, and the file inside it, can have. */
  maxBytes: number
}

/**
 * Streams a gzipped npm package tarball and writes only one of its files to `outputStream`.
 *
 * The whole tarball is checked against `integrity`. The returned promise rejects when it doesn't match, when the
 * file isn't in the tarball, or when the tarball or the file is larger than `maxBytes`, so the caller must discard
 * what was written to `outputStream` on failure. The size checks run while the tarball streams, so a bad download
 * can't fill the disk before the integrity check rejects it at the end.
 *
 * @param tarballStream - The gzipped tarball, as the npm registry serves it.
 * @param outputStream - Where to write the contents of the file.
 * @param options - The file to extract, the integrity of the tarball, and the size limit.
 */
export async function extractFileFromPackageTarball(
  tarballStream: PipelineSource<unknown>,
  outputStream: fs.WriteStream,
  options: ExtractFileOptions,
): Promise<void> {
  await pipeline(
    tarballStream,
    integrityCheck(options.integrity, options.maxBytes),
    createGunzip(),
    tarFileExtractor(options.filePath, options.maxBytes),
    outputStream,
  )
}

function integrityCheck(integrity: string, maxBytes: number): Transform {
  const separatorIndex = integrity.indexOf('-')
  const algorithm = integrity.slice(0, separatorIndex)
  const expectedDigest = integrity.slice(separatorIndex + 1)
  const hash = createHash(algorithm)
  let byteCount = 0

  return new Transform({
    transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback) {
      byteCount += chunk.length
      if (byteCount > maxBytes) {
        callback(new Error(`The downloaded package is larger than ${maxBytes} bytes`))
        return
      }
      hash.update(chunk)
      callback(null, chunk)
    },
    flush(callback: TransformCallback) {
      if (hash.digest('base64') === expectedDigest) {
        callback()
      } else {
        callback(new Error(`The downloaded package doesn't match its expected integrity ${integrity}`))
      }
    },
  })
}

// npm package tarballs are ustar archives: each entry is a 512-byte header followed by its data, padded to a
// multiple of 512 bytes, and two zero-filled blocks end the archive.
function tarFileExtractor(filePath: string, maxBytes: number): Transform {
  let pending = Buffer.alloc(0)
  let entryBytesLeft = 0
  let isExtracting = false
  let isFileExtracted = false
  let isArchiveEnded = false
  let tooLargeError: Error | undefined

  function readHeader(header: Buffer) {
    if (header.every((byte) => byte === 0)) {
      isArchiveEnded = true
      return
    }
    const size = parseInt(readField(header, 124, 12), 8)
    const type = readField(header, 156, 1)
    const isRegularFile = type === '' || type === '0'
    isExtracting = isRegularFile && entryPath(header) === filePath
    if (isExtracting && size > maxBytes) {
      tooLargeError = new Error(`${filePath} in the downloaded package is larger than ${maxBytes} bytes`)
      return
    }
    // The loop stops at the end of the file's data, so only a skipped entry has its padding read.
    const padding = (TAR_BLOCK_SIZE - (size % TAR_BLOCK_SIZE)) % TAR_BLOCK_SIZE
    entryBytesLeft = isExtracting ? size : size + padding
    isFileExtracted = isExtracting && size === 0
  }

  function consume(push: (data: Buffer) => void) {
    while (!isFileExtracted && !isArchiveEnded && !tooLargeError) {
      if (entryBytesLeft > 0) {
        if (pending.length === 0) return
        const length = Math.min(entryBytesLeft, pending.length)
        if (isExtracting) push(pending.subarray(0, length))
        pending = pending.subarray(length)
        entryBytesLeft -= length
        isFileExtracted = isExtracting && entryBytesLeft === 0
      } else {
        if (pending.length < TAR_BLOCK_SIZE) return
        readHeader(pending.subarray(0, TAR_BLOCK_SIZE))
        pending = pending.subarray(TAR_BLOCK_SIZE)
      }
    }
  }

  return new Transform({
    transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback) {
      // After the file, the rest of the archive is still read, so that the integrity check sees the whole tarball.
      if (!isFileExtracted && !isArchiveEnded) {
        pending = Buffer.concat([pending, chunk])
        consume((data) => this.push(data))
      }
      callback(tooLargeError)
    },
    flush(callback: TransformCallback) {
      if (isFileExtracted) {
        callback()
      } else {
        callback(new Error(`The downloaded package doesn't contain ${filePath}`))
      }
    },
  })
}

function entryPath(header: Buffer): string {
  const name = readField(header, 0, 100)
  // Only POSIX ustar headers have a prefix field; older GNU headers use those bytes for other fields.
  const isPosixUstar = header.subarray(257, 263).toString('latin1') === 'ustar\0'
  const prefix = isPosixUstar ? readField(header, 345, 155) : ''
  return prefix ? `${prefix}/${name}` : name
}

function readField(header: Buffer, offset: number, length: number): string {
  const field = header.subarray(offset, offset + length)
  const terminatorIndex = field.indexOf(0)
  const value = terminatorIndex === -1 ? field : field.subarray(0, terminatorIndex)
  return value.toString('utf8').trim()
}

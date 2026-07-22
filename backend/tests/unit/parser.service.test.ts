import { describe, it, expect, vi } from 'vitest'
import { parserService, isSupportedMimeType } from '../../src/modules/parser/parser.service'

vi.mock('pdf-parse', () => ({
  default: vi.fn().mockResolvedValue({ text: '  Jane Doe\n\n\n  Software Engineer  \n' }),
}))

vi.mock('mammoth', () => ({
  default: {
    extractRawText: vi.fn().mockResolvedValue({ value: 'Jane Doe\r\nSoftware Engineer\r\n' }),
  },
}))

describe('isSupportedMimeType', () => {
  it('accepts PDF', () => expect(isSupportedMimeType('application/pdf')).toBe(true))
  it('accepts DOCX', () =>
    expect(
      isSupportedMimeType(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ),
    ).toBe(true))
  it('rejects PNG', () => expect(isSupportedMimeType('image/png')).toBe(false))
  it('rejects plain text', () => expect(isSupportedMimeType('text/plain')).toBe(false))
})

describe('parserService.extractText', () => {
  it('extracts and normalizes text from PDF', async () => {
    const result = await parserService.extractText(Buffer.from(''), 'application/pdf')
    expect(result).toBe('Jane Doe\n\nSoftware Engineer')
  })

  it('extracts and normalizes text from DOCX', async () => {
    const result = await parserService.extractText(
      Buffer.from(''),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
    expect(result).toBe('Jane Doe\nSoftware Engineer')
  })

  it('throws UNSUPPORTED_MEDIA_TYPE for invalid mime', async () => {
    await expect(parserService.extractText(Buffer.from(''), 'image/png')).rejects.toMatchObject({
      statusCode: 415,
    })
  })
})

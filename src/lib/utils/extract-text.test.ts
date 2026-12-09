import { describe, expect, it } from 'vitest';
import { detectFileType } from './extract-text';

function uploaded(name: string, type: string) {
  return new File(['hello'], name, { type });
}

describe('detectFileType', () => {
  it('accepts a PDF by mime type or extension', () => {
    expect(detectFileType(uploaded('policy.pdf', 'application/pdf'))).toBe('PDF');
    expect(detectFileType(uploaded('policy.pdf', ''))).toBe('PDF');
  });

  it('accepts a DOCX by mime type or extension', () => {
    expect(
      detectFileType(
        uploaded(
          'policy.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        )
      )
    ).toBe('DOCX');
    expect(detectFileType(uploaded('policy.docx', ''))).toBe('DOCX');
  });

  it('rejects other file types', () => {
    expect(detectFileType(uploaded('notes.txt', 'text/plain'))).toBeNull();
    expect(detectFileType(uploaded('sheet.xlsx', 'application/vnd.ms-excel'))).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import { tokens } from './index.js';

describe('public design token export', () => {
  it('exposes representative semantic, primitive, typography, spacing, radius, and border tokens', () => {
    expect(tokens.color.text.primary).toBe('#eef2f7');
    expect(tokens.color.overlay.scrim).toBe('#050a12b8');
    expect(tokens.primitives.color.navy[950]).toBe('#050a12');
    expect(tokens.typography.fontFamily.mono).toBe('JetBrains Mono');
    expect(tokens.typography.fontSize.sm).toBe('14px');
    expect(tokens.typography.lineHeight.sm).toBe('20px');
    expect(tokens.typography.fontWeight.semibold).toBe(600);
    expect(tokens.spacing[16]).toBe('16px');
    expect(tokens.radius.md).toBe('8px');
    expect(tokens.borderWidth.default).toBe('1px');
  });
});

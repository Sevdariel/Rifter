import { describe, expect, it } from 'vitest';

import { sameOrigin } from './same-origin';

describe('sameOrigin', () => {
  it('matches identical origins regardless of path', () => {
    expect(sameOrigin('http://api.test/matches', 'http://api.test')).toBe(true);
    expect(sameOrigin('http://api.test:3000/x', 'http://api.test:3000/')).toBe(true);
  });

  it('rejects foreign and lookalike origins', () => {
    expect(sameOrigin('http://other.test/data', 'http://api.test')).toBe(false);
    expect(sameOrigin('http://api.test.evil.test/data', 'http://api.test')).toBe(false);
    expect(sameOrigin('https://api.test/data', 'http://api.test')).toBe(false);
  });

  it('fails closed on unparsable input', () => {
    expect(sameOrigin('not a url', 'http://api.test')).toBe(false);
    expect(sameOrigin('http://api.test/x', 'not a url')).toBe(false);
  });
});

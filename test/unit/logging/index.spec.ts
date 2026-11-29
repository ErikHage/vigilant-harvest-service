import { describe, expect, it } from 'vitest';

import { DEFAULT_LOG_LEVEL, toLogLevel } from '../../../src/logging';

describe('toLogLevel', () => {
  it.each([
    [ undefined, DEFAULT_LOG_LEVEL, ],
    [ '', DEFAULT_LOG_LEVEL, ],
    [ '  ', DEFAULT_LOG_LEVEL, ],
    [ 'trace', 'trace', ],
    [ 'warn', 'warn', ],
    [ 'silent', 'silent', ],
    [ ' Error ', 'error', ],
  ])('reads %j as %s', (value, expected) => {
    expect(toLogLevel(value)).toBe(expected);
  });

  it('logs only warnings and errors when LOG_LEVEL is not set', () => {
    expect(DEFAULT_LOG_LEVEL).toBe('warn');
  });

  it.each([ 'verbose', 'warning', '30', ])('refuses %j', value => {
    expect(() => toLogLevel(value)).toThrow(`LOG_LEVEL is "${value}"`);
  });
});

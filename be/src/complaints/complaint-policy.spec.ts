import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canTransitionComplaint } from './complaint-policy';

describe('complaint status transitions', () => {
  it('moves through investigation, response, resolution, and closure', () => {
    assert.equal(canTransitionComplaint('OPEN', 'IN_PROGRESS'), true);
    assert.equal(canTransitionComplaint('IN_PROGRESS', 'WAITING_RESPONSE'), true);
    assert.equal(canTransitionComplaint('WAITING_RESPONSE', 'IN_PROGRESS'), true);
    assert.equal(canTransitionComplaint('IN_PROGRESS', 'RESOLVED'), true);
    assert.equal(canTransitionComplaint('RESOLVED', 'CLOSED'), true);
  });

  it('rejects skipped or terminal-state transitions', () => {
    assert.equal(canTransitionComplaint('OPEN', 'RESOLVED'), false);
    assert.equal(canTransitionComplaint('CLOSED', 'IN_PROGRESS'), false);
    assert.equal(canTransitionComplaint('UNKNOWN', 'UNKNOWN'), false);
  });
});

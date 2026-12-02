import assert from 'node:assert/strict';
import test from 'node:test';
import { relayDelivery } from './virtual-kemomimi-relay.js';

const all = { social: false, mediaOnly: false, showReplies: true, showBoosts: true, showQuotes: true };
const post = { relay_listed: true, payload: {} };

test('non-members require a follow in the social feed', () => {
  assert.equal(relayDelivery(post, all), 'listed');
  assert.equal(relayDelivery({ ...post, relay_listed: false }, all), 'skip');
  assert.equal(relayDelivery({ ...post, relay_listed: false }, { ...all, social: true }), 'check-follow');
});

test('filters affect both relay members and followed outsiders', () => {
  for (const relay_listed of [false, true]) {
    const message = { ...post, relay_listed };
    const social = { ...all, social: true };
    assert.equal(relayDelivery(message, { ...social, mediaOnly: true }), 'skip');
    assert.equal(relayDelivery({ ...message, reply_to_other: true }, { ...social, showReplies: false }), 'skip');
    assert.equal(relayDelivery({ ...message, has_quote: true }, { ...social, showQuotes: false }), 'skip');
    assert.equal(relayDelivery({ ...message, payload: { reblog: {} } }, { ...social, showBoosts: false }), 'skip');
  }
});

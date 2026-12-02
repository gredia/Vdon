// @ts-check

export const VIRTUAL_RELAY_CHANNEL = 'timeline:virtual_kemomimi_relay';

/**
 * Rails classifies the status using the same membership list and status fields
 * as the paginated feed. Follow and block relationships are viewer-specific.
 * @param {{relay_listed?: boolean, has_media?: boolean, has_quote?: boolean, reply_to_other?: boolean, payload: {reblog?: unknown}}} message
 * @param {{mediaOnly: boolean, showReplies: boolean, showBoosts: boolean, showQuotes: boolean, social: boolean}} view
 */
export function relayDelivery(message, view) {
  if ((view.mediaOnly && !message.has_media) ||
      (!view.showReplies && message.reply_to_other) ||
      (!view.showBoosts && message.payload.reblog) ||
      (!view.showQuotes && message.has_quote)) return 'skip';

  if (message.relay_listed === true) return 'listed';
  return view.social ? 'check-follow' : 'skip';
}

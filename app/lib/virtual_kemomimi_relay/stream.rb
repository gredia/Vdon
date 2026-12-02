# frozen_string_literal: true

module VirtualKemomimiRelay
  class Stream
    CHANNEL = 'timeline:virtual_kemomimi_relay'

    def self.publish(status, update:, redis:)
      return unless status.public_visibility? && !status.account.silenced? && !status.account.suspended?
      return unless redis.exists?("subscribed:#{CHANNEL}")

      listed = status.account.local? || ServerList.domains.include?(status.account.domain)
      redis.publish(CHANNEL, {
        event: update ? 'status.update' : 'update',
        payload: yield,
        relay_listed: listed,
        reply_to_other: status.reply? && status.in_reply_to_account_id != status.account_id,
        has_quote: status.with_quote?,
        has_media: status.with_media?,
      }.to_json)
    end
  end
end

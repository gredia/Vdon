# frozen_string_literal: true

module VirtualKemomimiRelay
  class ServerList
    URL = 'https://relay.virtualkemomimi.net/api/servers'
    CACHE_KEY = 'virtual_kemomimi_relay/server_list'
    CACHE_TTL = 1.week
    REFRESH_KEY = "#{CACHE_KEY}/refresh".freeze
    RETRY_TTL = 5.minutes

    class FetchError < StandardError; end

    class << self
      def domains
        # All web and Sidekiq processes read the same last successful snapshot.
        refresh if RedisConnection.with { |redis| redis.set(REFRESH_KEY, 1, nx: true, ex: RETRY_TTL.to_i) }
        JSON.parse(RedisConnection.with { |redis| redis.get(CACHE_KEY) } || '[]')
      end

      private

      def refresh
        domains = fetch_domains
        RedisConnection.with do |redis|
          redis.multi do |tx|
            tx.set(CACHE_KEY, domains.to_json)
            tx.set(REFRESH_KEY, 1, ex: CACHE_TTL.to_i)
          end
        end
      rescue FetchError, HTTP::Error, HTTP::TimeoutError, Addressable::URI::InvalidURIError, JSON::ParserError, Mastodon::HostValidationError, Mastodon::LengthValidationError => e
        Rails.logger.warn("Failed to refresh virtual kemomimi relay servers: #{e.class}")
      end

      def fetch_domains
        Request.new(:get, URL).add_headers('Accept' => 'application/json').perform do |response|
          raise FetchError, "Relay server list returned HTTP #{response.code}" unless response.code == 200

          normalize(JSON.parse(response.body_with_limit))
        end
      end

      def normalize(payload)
        entries = extract_entries(payload)
        raise FetchError unless entries.is_a?(Array)

        entries.filter_map { |entry| normalize_entry(entry) }.uniq
      end

      def extract_entries(payload)
        case payload
        when Array
          payload
        when Hash
          payload['servers'] || payload['domains'] || payload['data'] || payload['items'] || (raise FetchError, 'Missing server list')
        else
          raise FetchError, 'Invalid server list'
        end
      end

      def normalize_entry(entry)
        value = case entry
                when String
                  entry
                when Hash
                  entry['domain'] || entry['host'] || entry['server'] || entry['url'] || entry['Url']
                end

        return unless value.is_a?(String)

        value = value.strip.delete_prefix('@')
        return if value.blank?

        candidate = value.start_with?('http://', 'https://') ? value : "https://#{value}"
        Addressable::URI.parse(candidate).host&.downcase&.delete_suffix('.')&.presence
      rescue Addressable::URI::InvalidURIError
        nil
      end
    end
  end
end

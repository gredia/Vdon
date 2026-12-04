# frozen_string_literal: true

# == Schema Information
#
# Table name: custom_emojis
#
#  id                           :bigint(8)        not null, primary key
#  disabled                     :boolean          default(FALSE), not null
#  domain                       :string
#  image_content_type           :string
#  image_file_name              :string
#  image_file_size              :integer
#  image_remote_url             :string
#  image_storage_schema_version :integer
#  image_updated_at             :datetime
#  shortcode                    :string           default(""), not null
#  uri                          :string
#  visible_in_picker            :boolean          default(TRUE), not null
#  created_at                   :datetime         not null
#  updated_at                   :datetime         not null
#  category_id                  :bigint(8)
#

class CustomEmoji < ApplicationRecord
  include Attachmentable

  LIMIT = 2048.kilobytes
  MINIMUM_SHORTCODE_SIZE = 2
  MAX_SHORTCODE_SIZE = 128
  MAX_FEDERATED_SHORTCODE_SIZE = 2048

  SHORTCODE_RE_FRAGMENT = '[a-zA-Z0-9_]{2,}'
  SHORTCODE_RE = /:#{SHORTCODE_RE_FRAGMENT}:/
  # Allow a leading number, while keeping time-like text such as 12:34: literal.
  SHORTCODE_RUN_RE = /(?<![a-zA-Z0-9:])
    (?:[0-9]+(?!:[0-9]+:))?
    (?<run>(?:#{SHORTCODE_RE.source})+)
    (?![a-zA-Z0-9:])/x
  # Display names allow inline shortcodes, but time-like numeric text stays literal.
  INLINE_SHORTCODE_RUN_RE = /(?<!:)
    (?!(?<=[0-9]):[0-9]+:)
    (?<run>(?:#{SHORTCODE_RE.source})+)
    (?!:)/x
  SHORTCODE_ONLY_RE = /\A#{SHORTCODE_RE_FRAGMENT}\z/

  IMAGE_MIME_TYPES = %w(image/png image/gif image/webp).freeze

  belongs_to :category, class_name: 'CustomEmojiCategory', optional: true

  has_one :local_counterpart, -> { where(domain: nil) }, class_name: 'CustomEmoji', primary_key: :shortcode, foreign_key: :shortcode, inverse_of: false, dependent: nil

  has_attached_file :image, styles: { static: { format: 'png', convert_options: '-coalesce +profile "!icc,*" +set date:modify +set date:create +set date:timestamp', file_geometry_parser: FastGeometryParser } }, validate_media_type: false, processors: [:lazy_thumbnail]

  normalizes :domain, with: ->(domain) { domain.downcase.strip }

  validates_attachment :image, content_type: { content_type: IMAGE_MIME_TYPES }, presence: true, size: { less_than: LIMIT }
  validates :shortcode, uniqueness: { scope: :domain }, format: { with: SHORTCODE_ONLY_RE }, length: { minimum: MINIMUM_SHORTCODE_SIZE, maximum: MAX_FEDERATED_SHORTCODE_SIZE }
  validates :shortcode, length: { maximum: MAX_SHORTCODE_SIZE }, if: :local?

  scope :local, -> { where(domain: nil) }
  scope :remote, -> { where.not(domain: nil) }
  scope :enabled, -> { where(disabled: false) }
  scope :alphabetic, -> { order(domain: :asc, shortcode: :asc) }
  scope :by_domain_and_subdomains, ->(domain) { where(domain: domain).or(where(arel_table[:domain].matches("%.#{domain}"))) }
  scope :listed, -> { local.enabled.where(visible_in_picker: true) }

  remotable_attachment :image, LIMIT

  after_commit :remove_entity_cache

  def local?
    domain.nil?
  end

  def object_type
    :emoji
  end

  def featured?
    category&.featured_emoji_id == id
  end

  def copy!
    copy = self.class.find_or_initialize_by(domain: nil, shortcode: shortcode)
    copy.image = image
    copy.tap(&:save!)
  end

  def to_log_human_identifier
    shortcode
  end

  class << self
    def each_shortcode(text, allow_adjacent_text: false)
      return enum_for(__method__, text, allow_adjacent_text: allow_adjacent_text) unless block_given?

      # Apply the boundary checks to the whole run so adjacent shortcodes can be recognized together.
      text.scan(allow_adjacent_text ? INLINE_SHORTCODE_RUN_RE : SHORTCODE_RUN_RE) do
        match = Regexp.last_match
        start_index = match.begin(:run)

        match[:run].scan(SHORTCODE_RE) do |token|
          end_index = start_index + token.length
          yield token[1...-1], start_index, end_index
          start_index = end_index
        end
      end
    end

    def from_text(text, domain = nil, display_name: nil)
      shortcodes = []
      each_shortcode(text) { |shortcode| shortcodes << shortcode } if text.present?

      # Add any inline display-name matches after the standard profile matches.
      each_shortcode(display_name, allow_adjacent_text: true) { |shortcode| shortcodes << shortcode } if display_name.present?

      return [] if shortcodes.empty?

      EntityCache.instance.emoji(shortcodes.uniq, domain)
    end

    def search(shortcode)
      where(arel_table[:shortcode].matches("%#{sanitize_sql_like(shortcode)}%"))
    end
  end

  private

  def remove_entity_cache
    Rails.cache.delete(EntityCache.instance.to_key(:emoji, shortcode, domain))
  end
end

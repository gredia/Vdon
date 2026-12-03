# frozen_string_literal: true

require 'rails_helper'

RSpec.describe CustomEmoji, :attachment_processing do
  describe '#search' do
    subject { described_class.search(search_term) }

    let(:custom_emoji) { Fabricate(:custom_emoji, shortcode: shortcode) }

    context 'when shortcode is exact' do
      let(:shortcode) { 'blobpats' }
      let(:search_term) { 'blobpats' }

      it 'finds emoji' do
        expect(subject).to include(custom_emoji)
      end
    end

    context 'when shortcode is partial' do
      let(:shortcode) { 'blobpats' }
      let(:search_term) { 'blob' }

      it 'finds emoji' do
        expect(subject).to include(custom_emoji)
      end
    end
  end

  describe '#local?' do
    subject { custom_emoji.local? }

    let(:custom_emoji) { Fabricate(:custom_emoji, domain: domain) }

    context 'when domain is nil' do
      let(:domain) { nil }

      it 'returns true' do
        expect(subject).to be true
      end
    end

    context 'when domain is present' do
      let(:domain) { 'example.com' }

      it 'returns false' do
        expect(subject).to be false
      end
    end
  end

  describe '#object_type' do
    it 'returns :emoji' do
      custom_emoji = Fabricate(:custom_emoji)
      expect(custom_emoji.object_type).to be :emoji
    end
  end

  describe '.from_text' do
    subject { described_class.from_text(text, nil) }

    let!(:emojo) { Fabricate(:custom_emoji, shortcode: 'coolcat') }

    it 'recognizes shortcodes next to Japanese text and respects ASCII word boundaries' do
      expect(described_class.from_text('今日は:coolcat:です')).to include(emojo)
      expect(described_class.from_text('今日は :coolcat: です')).to include(emojo)
      expect(described_class.from_text('abc:coolcat:def')).to be_empty
    end

    it 'looks up adjacent shortcodes in order and returns each matching enabled emoji once' do
      desu = Fabricate(:custom_emoji, shortcode: 'desu')
      Fabricate(:custom_emoji, shortcode: 'disabled', disabled: true)
      Fabricate(:custom_emoji, shortcode: 'remote', domain: 'remote.example')

      expect(described_class.from_text('今日は:desu::coolcat::missing::disabled::remote::desu:です'))
        .to eq([desu, emojo])
    end

    it 'rejects a whole run with an invalid boundary or delimiter' do
      expect(described_class.from_text('abc:coolcat::coolcat: :coolcat::coolcat:def :coolcat:::coolcat: ::coolcat::')).to be_empty
    end

    it 'allows a standalone number before adjacent shortcodes' do
      expect(described_class.from_text('# 771:coolcat::coolcat:')).to eq([emojo])
      expect(described_class.from_text('abc771:coolcat::coolcat: 771::coolcat:')).to be_empty
    end

    it 'keeps time-like text literal when a numeric shortcode exists' do
      numeric_emoji = Fabricate(:custom_emoji, shortcode: '34')

      expect(described_class.from_text(':34:')).to eq([numeric_emoji])
      expect(described_class.from_text('12:34: 12:34:56')).to be_empty
    end

    context 'with plain text' do
      let(:text) { 'Hello :coolcat:' }

      it 'returns records used via shortcodes in text' do
        expect(subject).to include(emojo)
      end
    end

    context 'with html' do
      let(:text) { '<p>Hello :coolcat:</p>' }

      it 'returns records used via shortcodes in text' do
        expect(subject).to include(emojo)
      end
    end
  end

  describe 'Normalizations' do
    describe 'domain' do
      it { is_expected.to normalize(:domain).from('  www.mastodon.host   ').to('www.mastodon.host') }
      it { is_expected.to normalize(:domain).from('wWw.MaStOdOn.CoM').to('www.mastodon.com') }
      it { is_expected.to normalize(:domain).from(nil).to(nil) }
    end
  end

  describe 'Validations' do
    subject { Fabricate.build :custom_emoji }

    it { is_expected.to validate_uniqueness_of(:shortcode).scoped_to(:domain) }
    it { is_expected.to validate_length_of(:shortcode).is_at_least(described_class::MINIMUM_SHORTCODE_SIZE).is_at_most(described_class::MAX_SHORTCODE_SIZE) }
    it { is_expected.to allow_values('cats').for(:shortcode) }
    it { is_expected.to_not allow_values('@#$@#$', 'X').for(:shortcode) }

    context 'when remote' do
      subject { Fabricate.build :custom_emoji, domain: 'host.example' }

      it { is_expected.to validate_length_of(:shortcode).is_at_most(described_class::MAX_FEDERATED_SHORTCODE_SIZE) }
    end
  end
end

# frozen_string_literal: true

require 'rails_helper'

RSpec.describe FormattingHelper do
  include Devise::Test::ControllerHelpers

  describe '#status_content_format' do
    subject { helper.status_content_format(status) }

    let(:account) { Fabricate(:account, domain: 'example.com') }
    let(:quoted_status) { Fabricate(:status, account: Fabricate(:account, domain: 'quoted.example'), uri: 'https://quoted.example/notes/abc123', url: 'https://quoted.example/notes/abc123') }
    let(:status) { Fabricate(:status, account: account, text: text) }
    let(:text) { '<p>RE: <a href="https://quoted.example/notes/abc123">notes/abc123</a></p><p>Hello</p>' }
    let(:legacy) { false }

    before { Fabricate(:quote, status: status, quoted_status: quoted_status, state: quote_state, legacy: legacy) }

    context 'with an accepted remote quote fallback' do
      let(:quote_state) { :accepted }

      it 'strips the fallback paragraph' do
        expect(subject).to eq '<p>Hello</p>'
      end
    end

    context 'with a pending remote quote fallback' do
      let(:quote_state) { :pending }

      it 'keeps the fallback paragraph' do
        expect(subject).to include 'RE:'
      end

      context 'when it is a legacy quote' do
        let(:legacy) { true }
        let(:quoted_status) { nil }

        it 'keeps the fallback link while the quoted post is unavailable' do
          expect(subject).to include('RE:', 'https://quoted.example/notes/abc123')
        end
      end
    end

    context 'with an accepted Misskey-style quote fallback' do
      let(:quote_state) { :accepted }
      let(:legacy) { true }
      let(:text) { 'Hello<br><br><span class="quote-inline">RE: <a href="https://quoted.example/notes/abc123">https://quoted.example/notes/abc123</a></span>' }

      it 'strips the matching trailing fallback and its preceding breaks' do
        expect(subject).to eq 'Hello'
      end
    end

    context 'when the fallback points elsewhere' do
      let(:quote_state) { :accepted }
      let(:text) { '<p>RE: <a href="https://other.example/notes/abc123">notes/abc123</a></p><p>Hello</p>' }

      it 'keeps the paragraph' do
        expect(subject).to include 'RE:'
      end

      context 'when it is a legacy quote' do
        let(:legacy) { true }

        it 'keeps the unrelated paragraph' do
          expect(subject).to include 'RE:'
        end
      end
    end
  end

  describe '#rss_status_content_format' do
    subject { helper.rss_status_content_format(status) }

    context 'with a simple status' do
      let(:status) { Fabricate.build :status, text: 'Hello world' }

      it 'renders the formatted elements' do
        expect(parsed_result.css('p').first.text)
          .to eq('Hello world')
      end
    end

    context 'with adjacent custom emoji in a saved status' do
      let(:shortcodes) { %w(blobcat_happy desu metsu meow_smile_openmouth) }
      let(:text) { '# :blobcat_happy::desu::metsu::meow_smile_openmouth:' }
      let(:status) { Fabricate(:status, text: text).reload }

      before { shortcodes.each { |shortcode| Fabricate(:custom_emoji, shortcode: shortcode) } }

      it 'renders the emoji in input order' do
        expect(parsed_result.css('p img[rel="emoji"]').pluck('alt'))
          .to eq(shortcodes.map { |shortcode| ":#{shortcode}:" })
        expect(parsed_result.css('p').text).to eq('# ')
        expect(status.reload.text).to eq(text)
      end
    end

    context 'with adjacent custom emoji immediately after a number' do
      let(:shortcodes) { %w(ak_na ak_na ak_i sheep_furi blobcat_melt2) }
      let(:text) { '# 771:ak_na::ak_na::ak_i::sheep_furi::blobcat_melt2:' }
      let(:status) { Fabricate(:status, text: text).reload }

      before { shortcodes.uniq.each { |shortcode| Fabricate(:custom_emoji, shortcode: shortcode) } }

      it 'keeps the number and renders each emoji in input order' do
        expect(parsed_result.css('p img[rel="emoji"]').pluck('alt'))
          .to eq(shortcodes.map { |shortcode| ":#{shortcode}:" })
        expect(parsed_result.css('p').text).to eq('# 771')
      end
    end

    context 'with a spoiler and an emoji and a poll' do
      let(:status) { Fabricate(:status, text: 'Hello :world: <>', spoiler_text: 'This is a spoiler<>', poll: Fabricate.build(:poll, options: %w(Yes<> No))) }

      before { Fabricate :custom_emoji, shortcode: 'world' }

      it 'renders the formatted elements' do
        expect(spoiler_node.css('strong').text)
          .to eq('Content warning:')
        expect(spoiler_node.text)
          .to include('This is a spoiler<>')
        expect(content_node.text)
          .to eq('Hello  <>')
        expect(content_node.css('img').first.to_h.symbolize_keys)
          .to include(
            rel: 'emoji',
            title: ':world:'
          )
        expect(poll_node.css('radio').first.text)
          .to eq('Yes<>')
        expect(poll_node.css('radio').first.to_h.symbolize_keys)
          .to include(
            disabled: 'disabled'
          )
      end

      def spoiler_node
        parsed_result.css('p').first
      end

      def content_node
        parsed_result.css('p')[1]
      end

      def poll_node
        parsed_result.css('p').last
      end
    end

    def parsed_result
      Nokogiri::HTML.fragment(subject)
    end
  end
end

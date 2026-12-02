# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Virtual kemomimi relay subscriptions', :streaming do
  let(:viewer) { Fabricate(:user).account }
  let(:token) { Fabricate(:accessible_access_token, resource_owner_id: viewer.user.id, scopes: 'read:statuses') }
  let(:booster) { Fabricate(:account, domain: 'outside.example') }
  let(:author) { Fabricate(:account, domain: 'member.example') }

  before do
    allow(VirtualKemomimiRelay::ServerList).to receive(:domains).and_return(['member.example'])
    viewer.follow!(booster)
    streaming_client.authenticate(token.token)
    streaming_client.connect
  end

  after { streaming_client.close }

  it 'keeps normal and social columns independent on the same connection' do
    streaming_client.subscribe('virtual_kemomimi_relay', view: 'normal')
    streaming_client.subscribe('virtual_kemomimi_relay:social', view: 'social')
    Timeout.timeout(5) { sleep 0.02 until redis.exists?("subscribed:#{VirtualKemomimiRelay::Stream::CHANNEL}") }

    listed_post = Fabricate(:status, account: author)
    FanOutOnWriteService.new.call(listed_post)
    messages = Array.new(2) { streaming_client.wait_for_message }
    expect(messages.pluck(:stream)).to contain_exactly(%w(virtual_kemomimi_relay normal), %w(virtual_kemomimi_relay:social social))
    expect(messages.pluck(:payload).pluck(:id).uniq).to eq([listed_post.id.to_s])

    outsider_post = Fabricate(:status, account: booster)
    FanOutOnWriteService.new.call(outsider_post)
    expect(streaming_client.wait_for_message).to include(stream: %w(virtual_kemomimi_relay:social social), payload: include(id: outsider_post.id.to_s))
  end

  it 'streams only visible boosts by followed outsiders and agrees with the first page' do
    blocked = Fabricate(:account)
    blocked.block!(viewer)
    hidden = Fabricate(:status, account: booster, reblog: Fabricate(:status, account: blocked))
    shown = Fabricate(:status, account: booster, reblog: Fabricate(:status, account: author))

    streaming_client.subscribe('virtual_kemomimi_relay:social', view: 'social')
    Timeout.timeout(5) { sleep 0.02 until redis.exists?("subscribed:#{VirtualKemomimiRelay::Stream::CHANNEL}") }

    [hidden, shown].each { |status| FanOutOnWriteService.new.call(status) }
    expect(streaming_client.wait_for_message).to include(stream: %w(virtual_kemomimi_relay:social social), event: 'update', payload: include(id: shown.id.to_s))

    first_page = VirtualKemomimiRelayFeed.new(viewer, include_followed: true).get(20)
    expect(first_page).to include(shown)
    expect(first_page).to_not include(hidden)
  end
end

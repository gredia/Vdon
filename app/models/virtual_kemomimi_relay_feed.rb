# frozen_string_literal: true

class VirtualKemomimiRelayFeed
  def initialize(account, options = {})
    @account = account
    @options = options
  end

  def get(limit, max_id = nil, since_id = nil, min_id = nil)
    scope = public_scope

    scope.merge!(without_replies_scope) unless with_replies?
    scope.merge!(without_reblogs_scope) unless with_reblogs?
    scope.merge!(without_quotes_scope) unless with_quotes?
    scope.merge!(account_filters_scope)
    scope.merge!(filtered_reblogs_scope) if with_reblogs?
    scope.merge!(media_only_scope) if media_only?
    scope.merge!(language_scope) if account&.chosen_languages.present?
    scope.where!(visibility_scope)

    scope.to_a_paginated_by_id(limit, max_id: max_id, since_id: since_id, min_id: min_id)
  end

  private

  attr_reader :account, :options

  def media_only?
    options[:only_media]
  end

  def include_followed?
    options[:include_followed]
  end

  def with_reblogs?
    options.fetch(:with_reblogs, true)
  end

  def with_replies?
    options.fetch(:with_replies, true)
  end

  def with_quotes?
    options.fetch(:with_quotes, true)
  end

  def public_scope
    Status.public_visibility.joins(:account).merge(Account.without_suspended.without_silenced)
  end

  def without_replies_scope
    Status.without_replies
  end

  def without_reblogs_scope
    Status.without_reblogs
  end

  def without_quotes_scope
    Status.where.missing(:quote)
  end

  def media_only_scope
    Status.joins(:media_attachments).group(:id)
  end

  def language_scope
    Status.where(language: account.chosen_languages)
  end

  def account_filters_scope
    # Streaming considers active mentions of both the post and its boost target.
    statuses = Status.arel_table
    mention = Mention.arel_table
    ignored_mentions = Mention.active.where(account_id: account.block_relationships.select(:target_account_id))
      .or(Mention.active.where(account_id: account.mute_relationships.select(:target_account_id)))
      .where(mention[:status_id].eq(statuses[:id]).or(mention[:status_id].eq(statuses[:reblog_of_id])))

    Status.where.not(ignored_mentions.arel.exists)
      .not_excluded_by_account(account)
      .merge(Status.not_domain_blocked_by_account(account))
  end

  def filtered_reblogs_scope
    excluded_account_ids = account.excluded_from_timeline_account_ids
    excluded_domains = account.excluded_from_timeline_domains

    statuses = Status.arel_table
    reblogged_statuses = statuses.alias('vktl_reblogged_statuses')
    reblogged_accounts = Account.arel_table.alias('vktl_reblogged_accounts')

    excluded_author = reblogged_accounts[:suspended_at].not_eq(nil)
    excluded_author = excluded_author.or(reblogged_statuses[:account_id].in(excluded_account_ids)) if excluded_account_ids.present?

    if excluded_domains.present?
      excluded_domain = reblogged_accounts[:domain].in(excluded_domains)
      excluded_author = excluded_author.or(excluded_domain)
    end

    excluded_reblog = Arel::SelectManager.new
      .from(reblogged_statuses)
      .project(Arel.sql('1'))
      .join(reblogged_accounts).on(reblogged_accounts[:id].eq(reblogged_statuses[:account_id]))
      .where(reblogged_statuses[:deleted_at].eq(nil))
      .where(reblogged_statuses[:id].eq(statuses[:reblog_of_id]))
      .where(excluded_author)

    Status.where(Arel::Nodes::Not.new(excluded_reblog.exists))
  end

  def visibility_scope
    condition = server_domain_scope.or(local_server_scope).or(own_status_scope)
    condition = condition.or(followed_status_scope) if include_followed?
    condition
  end

  def server_domain_scope
    Account.arel_table[:domain].in(VirtualKemomimiRelay::ServerList.domains)
  end

  def local_server_scope
    Account.arel_table[:domain].eq(nil)
  end

  def own_status_scope
    Status.arel_table[:account_id].eq(account.id)
  end

  def followed_status_scope
    Status.arel_table[:account_id].in(account.following.select(:id).arel)
  end
end

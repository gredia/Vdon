import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { Helmet } from '@unhead/react/helmet';
import { NavLink } from 'react-router-dom';

import { Column } from '@/mastodon/components/column';
import { ColumnHeader, ColumnSettingsMenu } from '@/mastodon/components/column_header';
import { MultiColumnMenuItems } from '@/mastodon/components/column_header/multicolumn_settings';
import { MenuItemCheckbox } from '@/mastodon/components/menu';
import { addColumn, removeColumn, moveColumn } from 'mastodon/actions/columns';
import { changeSetting } from 'mastodon/actions/settings';
import { connectVirtualKemomimiRelayStream } from 'mastodon/actions/streaming';
import { expandVirtualKemomimiRelayTimeline, virtualKemomimiTimelineId } from 'mastodon/actions/timelines';
import { DismissableBanner } from 'mastodon/components/dismissable_banner';
import { useIdentity } from 'mastodon/identity_context';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import StatusListContainer from '../ui/containers/status_list_container';

const messages = defineMessages({
  title: { id: 'column.virtual_kemomimi_relay', defaultMessage: 'ぶいみみリレー' },
});

const ColumnSettings = () => {
  const dispatch = useAppDispatch();
  const settings = useAppSelector((state) => state.getIn(['settings', 'virtual_kemomimi_relay']));
  const onChange = ({ value, checked }) => {
    const path = value === 'onlyMedia' ? [value] : ['shows', value];
    dispatch(changeSetting(['virtual_kemomimi_relay', ...path], checked));
  };

  return (
    <>
      <MenuItemCheckbox value='reblog' checked={settings.getIn(['shows', 'reblog'], true)} onChange={onChange} keepMenuOpenOnClick>
        <FormattedMessage id='home.column_settings.show_reblogs' defaultMessage='Show boosts' />
      </MenuItemCheckbox>
      <MenuItemCheckbox value='reply' checked={settings.getIn(['shows', 'reply'], true)} onChange={onChange} keepMenuOpenOnClick>
        <FormattedMessage id='home.column_settings.show_replies' defaultMessage='Show replies' />
      </MenuItemCheckbox>
      <MenuItemCheckbox value='quote' checked={settings.getIn(['shows', 'quote'], true)} onChange={onChange} keepMenuOpenOnClick>
        <FormattedMessage id='home.column_settings.show_quotes' defaultMessage='Show quotes' />
      </MenuItemCheckbox>
      <MenuItemCheckbox value='onlyMedia' checked={settings.get('onlyMedia', false)} onChange={onChange} keepMenuOpenOnClick>
        <FormattedMessage id='community.column_settings.media_only' defaultMessage='Media only' />
      </MenuItemCheckbox>
    </>
  );
};

const VirtualKemomimiRelayTimeline = ({ social, columnId, multiColumn }) => {
  const dispatch = useAppDispatch();
  const intl = useIntl();
  const { signedIn } = useIdentity();
  const pinned = !!columnId;
  const settings = useAppSelector((state) => state.getIn(['settings', 'virtual_kemomimi_relay']));
  const onlyMedia = settings.get('onlyMedia', false);
  const showReblogs = settings.getIn(['shows', 'reblog'], true);
  const showReplies = settings.getIn(['shows', 'reply'], true);
  const showQuotes = settings.getIn(['shows', 'quote'], true);
  const timelineOptions = useMemo(() => ({ social, onlyMedia, showReblogs, showReplies, showQuotes }), [social, onlyMedia, showReblogs, showReplies, showQuotes]);
  const timelineId = virtualKemomimiTimelineId(timelineOptions);
  const hasUnread = useAppSelector((state) => state.getIn(['timelines', timelineId, 'unread'], 0) > 0);

  const handlePin = useCallback(() => {
    if (columnId) {
      dispatch(removeColumn(columnId));
    } else {
      dispatch(addColumn('VIRTUAL_KEMOMIMI_RELAY', { other: { social } }));
    }
  }, [columnId, dispatch, social]);

  const handleMove = useCallback((dir) => {
    dispatch(moveColumn(columnId, dir));
  }, [columnId, dispatch]);

  const handleLoadMore = useCallback(
    (maxId) => {
      dispatch(expandVirtualKemomimiRelayTimeline({ ...timelineOptions, maxId }));
    },
    [dispatch, timelineOptions],
  );


  useEffect(() => {
    dispatch(expandVirtualKemomimiRelayTimeline(timelineOptions));

    let disconnect;

    if (signedIn) {
      disconnect = dispatch(connectVirtualKemomimiRelayStream(timelineOptions));
    }

    return () => disconnect?.();
  }, [dispatch, signedIn, timelineOptions]);

  const prependBanner = social ? (
    <DismissableBanner id='virtual_kemomimi_relay_social_timeline'><FormattedMessage id='dismissable_banner.virtual_kemomimi_relay_social' defaultMessage='自分のサーバーとバーチャルけもみみリレー参加サーバーの公開投稿、あなたの公開投稿、自分がフォローしているアカウントの公開投稿を表示します。' /></DismissableBanner>
  ) : (
    <DismissableBanner id='virtual_kemomimi_relay_timeline'><FormattedMessage id='dismissable_banner.virtual_kemomimi_relay' defaultMessage='自分のサーバーとバーチャルけもみみリレー参加サーバーの公開投稿、あなたの公開投稿を表示します。' /></DismissableBanner>
  );

  return (
    <Column bindToDocument={!multiColumn} label={intl.formatMessage(messages.title)}>
      <ColumnHeader
        title={intl.formatMessage(messages.title)}
        withUnreadMarker={hasUnread}
        withBackButton={multiColumn && 'auto'}
        extraButtons={
          <ColumnSettingsMenu labelPrefix={intl.formatMessage(messages.title)}>
            <ColumnSettings />
            {multiColumn && <MultiColumnMenuItems pinned={pinned} onPin={handlePin} onMove={handleMove} />}
          </ColumnSettingsMenu>
        }
      />

      <div className='account__section-headline'>
        <NavLink exact to='/virtual-kemomimi-relay'>
          <FormattedMessage tagName='div' id='virtual_kemomimi_relay.timeline' defaultMessage='ぶいみみTL' />
        </NavLink>

        <NavLink exact to='/virtual-kemomimi-relay/social'>
          <FormattedMessage tagName='div' id='virtual_kemomimi_relay.social' defaultMessage='ぶいみみソーシャル' />
        </NavLink>
      </div>

      <StatusListContainer
        prepend={prependBanner}
        timelineId={timelineId}
        onLoadMore={handleLoadMore}
        trackScroll={!pinned}
        scrollKey={`virtual_kemomimi_relay-${social ? 'social' : 'timeline'}-${columnId}`}
        emptyMessage={<FormattedMessage id='empty_column.virtual_kemomimi_relay' defaultMessage='表示できる公開投稿がまだありません。' />}
        bindToDocument={!multiColumn}
      />

      <Helmet>
        <title>{intl.formatMessage(messages.title)}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </Column>
  );
};

VirtualKemomimiRelayTimeline.propTypes = {
  columnId: PropTypes.string,
  multiColumn: PropTypes.bool,
  social: PropTypes.bool,
};

export default VirtualKemomimiRelayTimeline;

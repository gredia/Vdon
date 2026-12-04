import { configureStore } from '@reduxjs/toolkit';

import { pollFactoryAPI, statusFactoryAPI } from '@/testing/factories';

import { importFetchedStatus } from '../../actions/importer';
import { translateStatus, undoStatusTranslation } from '../../actions/statuses';
import { timelineDelete } from '../../actions/timelines_typed';
import { defaultMiddleware } from '../../store/store';

import { rootReducer } from '../index';

const post = vi.hoisted(() => vi.fn());
vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: () => ({ post }),
}));

const statusId = '1';
const pollId = '2';

function sourceStatus(options = {}) {
  return statusFactoryAPI({
    id: statusId,
    poll: pollFactoryAPI({ id: pollId }),
    ...options,
  });
}

function response(text) {
  return {
    data: {
      content: `<p>${text}</p>`,
      spoiler_text: '',
      language: 'ja',
      detected_source_language: 'en',
      provider: 'Test provider',
      poll: { id: pollId, options: [{ title: text }] },
    },
  };
}

describe('status translation lifecycle', () => {
  let store;
  const status = () => store.getState().statuses.get(statusId);
  const pollOption = () => store.getState().polls[pollId].options[0];

  beforeEach(() => {
    post.mockReset();
    store = configureStore({
      reducer: rootReducer,
      middleware: (getDefaultMiddleware) => getDefaultMiddleware(defaultMiddleware),
    });
    store.dispatch(importFetchedStatus(sourceStatus()));
  });

  it('prevents duplicate requests and allows retry after failure', async () => {
    const failed = Promise.withResolvers();
    post
      .mockReturnValueOnce(failed.promise)
      .mockResolvedValueOnce(response('再試行'));

    const pending = store.dispatch(translateStatus(statusId));
    await store.dispatch(translateStatus(statusId));
    store.dispatch(undoStatusTranslation(statusId, pollId));

    expect(post).toHaveBeenCalledTimes(1);
    expect(status().getIn(['translation', 'isLoading'])).toBe(true);
    expect(status().get('showTranslateButton')).toBeUndefined();

    failed.reject(new Error('Translation failed'));
    await pending;
    expect(status().get('translation')).toBeUndefined();

    await store.dispatch(translateStatus(statusId));
    expect(status().getIn(['translation', 'contentHtml'])).toBe('<p>再試行</p>');
  });

  it('remembers having shown the original across refreshes until the post is edited', async () => {
    post.mockResolvedValueOnce(response('翻訳'));
    await store.dispatch(translateStatus(statusId));
    store.dispatch(importFetchedStatus(sourceStatus({ favourites_count: 1 })));
    expect(pollOption().translation.title).toBe('翻訳');

    store.dispatch(undoStatusTranslation(statusId, pollId));
    store.dispatch(undoStatusTranslation(statusId, pollId));
    store.dispatch(importFetchedStatus(sourceStatus({ favourites_count: 2 })));
    expect(status().get('translation')).toBeUndefined();
    expect(status().get('showTranslateButton')).toBe(true);
    expect(pollOption().translation).toBeFalsy();

    post.mockResolvedValueOnce(response('翻訳し直す'));
    await store.dispatch(translateStatus(statusId));
    store.dispatch(
      importFetchedStatus(sourceStatus({ edited_at: '2023-01-02T00:00:00.000Z' })),
    );
    expect(status().get('showTranslateButton')).toBeUndefined();
    expect(status().get('translation')).toBeUndefined();
    expect(pollOption().translation).toBeFalsy();
  });

  it('ignores an old response after editing, including its poll updates', async () => {
    const oldResponse = Promise.withResolvers();
    const newResponse = Promise.withResolvers();
    post
      .mockReturnValueOnce(oldResponse.promise)
      .mockReturnValueOnce(newResponse.promise);

    const oldRequest = store.dispatch(translateStatus(statusId));
    store.dispatch(
      importFetchedStatus(sourceStatus({ edited_at: '2023-01-02T00:00:00.000Z' })),
    );
    const newRequest = store.dispatch(translateStatus(statusId));

    oldResponse.resolve(response('編集前'));
    await oldRequest;
    expect(status().getIn(['translation', 'isLoading'])).toBe(true);
    expect(pollOption().translation).toBeFalsy();

    newResponse.resolve(response('編集後'));
    await newRequest;
    expect(status().getIn(['translation', 'contentHtml'])).toBe('<p>編集後</p>');
    expect(pollOption().translation.title).toBe('編集後');
  });

  it('ignores a response for a deleted post', async () => {
    const pendingResponse = Promise.withResolvers();
    post.mockReturnValueOnce(pendingResponse.promise);

    const request = store.dispatch(translateStatus(statusId));
    store.dispatch(
      timelineDelete({ statusId, accountId: '1', references: [], reblogOf: null }),
    );
    pendingResponse.resolve(response('削除済み'));
    await request;

    expect(status()).toBeUndefined();
    expect(pollOption().translation).toBeFalsy();
  });
});

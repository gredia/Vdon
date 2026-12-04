import { FormattedMessage } from 'react-intl';

import { TranslateIcon } from '@phosphor-icons/react';

import { languages as preloadedLanguages } from '@/mastodon/initial_state';
import type { AnyStatusShape } from '@/mastodon/models/status';
import { selectCanTranslateStatus } from '@/mastodon/selectors/statuses';
import { useAppSelector } from '@/mastodon/store';

import { Button } from '../button';

import classes from './styles.module.scss';

export const TranslateButton: React.FC<{
  status: AnyStatusShape;
  onShowOriginal: React.MouseEventHandler<HTMLButtonElement>;
  onTranslate: React.MouseEventHandler<HTMLButtonElement>;
}> = ({ status, onShowOriginal, onTranslate }) => {
  const { translation } = status;
  const showTranslateButton = useAppSelector(
    (state) =>
      !!status.showTranslateButton &&
      selectCanTranslateStatus(state, status.id),
  );

  if (!translation && !showTranslateButton) {
    return null;
  }

  const translated = translation && !translation.isLoading ? translation : null;
  const languageCode = translated?.detected_source_language;
  const languageName =
    preloadedLanguages?.find(([code]) => code === languageCode)?.[1] ??
    languageCode;

  return (
    <div className={classes.translate}>
      <Button
        size='sm'
        clipPadding
        color='accent'
        variant='ghost'
        onClick={translated ? onShowOriginal : onTranslate}
        leadingIcon={TranslateIcon}
        loading={translation?.isLoading}
      >
        {translated ? (
          <FormattedMessage
            id='status.show_original'
            defaultMessage='Show original'
          />
        ) : (
          <FormattedMessage id='status.translate' defaultMessage='Translate' />
        )}
      </Button>

      {translated && (
        <div className={classes.translateInfo}>
          <FormattedMessage
            id='status.translated_from_with'
            defaultMessage='Translated from {lang} using {provider}'
            values={{ lang: languageName, provider: translated.provider }}
          />
        </div>
      )}
    </div>
  );
};

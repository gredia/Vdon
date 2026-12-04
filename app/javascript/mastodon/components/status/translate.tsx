import { useEffect, useState } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import { TranslateIcon } from '@phosphor-icons/react';

import {
  removeHashtags,
  replaceMentions,
  replaceUrls,
} from '@/mastodon/features/compose/util/url_regex';
import { useIdentity } from '@/mastodon/identity_context';
import { languages as preloadedLanguages } from '@/mastodon/initial_state';
import type { AnyStatusShape } from '@/mastodon/models/status';
import { useAppSelector } from '@/mastodon/store';

import { Button } from '../button';

import classes from './styles.module.scss';

const japaneseKana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const shortMention =
  /(^|[^\p{L}\p{M}\p{N}_])@[\p{L}\p{M}\p{N}_][\p{L}\p{M}\p{N}_.-]*/gu;

function translationSourceLanguage(language: string | null | undefined) {
  if (!language) {
    return 'und';
  }
  const code = language.trim().toLowerCase();
  return code === '' || code === 'und' ? 'und' : language;
}

async function isJapaneseText(text: string) {
  const cleanText = removeHashtags(replaceMentions(replaceUrls(text, ' '), ' '))
    .replaceAll(shortMention, '$1')
    .trim();
  if (!japaneseKana.test(cleanText)) {
    return false;
  }

  const { guessLanguage } =
    await import('@/mastodon/features/compose/util/language_detection');
  return guessLanguage(cleanText) === 'ja';
}

function useHideJapaneseTranslation(text: string | undefined) {
  const [detection, setDetection] = useState<{
    text: string;
    isJapanese: boolean;
  }>();

  useEffect(() => {
    if (text === undefined) {
      return;
    }

    let active = true;
    const finishDetection = (isJapanese: boolean) => {
      if (active) {
        setDetection({ text, isJapanese });
      }
    };

    void isJapaneseText(text).then(finishDetection, () => {
      finishDetection(false);
    });

    return () => {
      active = false;
    };
  }, [text]);

  // Wait for detection so the button does not flash on Japanese posts.
  return (
    text !== undefined && (detection?.text !== text || detection.isJapanese)
  );
}

export const TranslateButton: React.FC<{
  status: AnyStatusShape;
  onTranslate: React.MouseEventHandler<HTMLButtonElement>;
}> = ({ status, onTranslate }) => {
  const { signedIn } = useIdentity();
  const intl = useIntl();
  const locale = intl.locale.replace(/[_-].*/, '');
  const { search_index: text, translation } = status;
  const sourceLanguage = translationSourceLanguage(status.language);
  const targetLanguages = useAppSelector(
    (state) => state.server.translationLanguages.item?.[sourceLanguage],
  );

  const canTranslate =
    signedIn &&
    ['public', 'unlisted'].includes(status.visibility) &&
    text?.trim().length !== 0 &&
    targetLanguages?.includes(locale);
  const detectionText =
    canTranslate &&
    !translation &&
    sourceLanguage === 'und' &&
    locale === 'ja' &&
    text &&
    japaneseKana.test(text)
      ? text
      : undefined;
  const hideJapaneseTranslation = useHideJapaneseTranslation(detectionText);

  if (!canTranslate || hideJapaneseTranslation) {
    return null;
  }

  if (!translation || translation.isLoading) {
    return (
      <div className={classes.translate}>
        <Button
          size='sm'
          clipPadding
          color='accent'
          variant='ghost'
          onClick={onTranslate}
          leadingIcon={TranslateIcon}
          loading={translation?.isLoading}
        >
          <FormattedMessage id='status.translate' defaultMessage='Translate' />
        </Button>
      </div>
    );
  }

  const language = preloadedLanguages?.find(
    (lang) => lang[0] === translation.detected_source_language,
  );
  const languageName = language
    ? language[1]
    : translation.detected_source_language;
  const provider = translation.provider;

  return (
    <div className={classes.translate}>
      <Button
        size='sm'
        clipPadding
        color='accent'
        variant='ghost'
        onClick={onTranslate}
        leadingIcon={TranslateIcon}
      >
        <FormattedMessage
          id='status.show_original'
          defaultMessage='Show original'
        />
      </Button>

      <div className={classes.translateInfo}>
        <FormattedMessage
          id='status.translated_from_with'
          defaultMessage='Translated from {lang} using {provider}'
          values={{ lang: languageName, provider }}
        />
      </div>
    </div>
  );
};

import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';

import type { StatusTranslation } from '@/mastodon/models/status';
import { statusFactoryState } from '@/testing/factories';

import { TranslateButton } from './translate';

const meta = {
  title: 'Components/Status/TranslateButton',
  component: TranslateButton,
  parameters: {
    redesign: true,
    state: {
      server: {
        translationLanguages: {
          item: { und: ['en', 'ja'], en: ['ja'], ja: ['en'] },
        },
      },
    },
  },
} satisfies Meta<typeof TranslateButton>;

export default meta;

type Story = StoryObj<typeof meta>;

const japanese = [
  'とりさん寝るよ',
  'ねめさんねるよ',
  'とりさんをつくねに',
  'おとうふを木綿豆腐に',
];
const mixed = 'The Japanese greeting こんにちは is widely understood.';
const translated: StatusTranslation = {
  contentHtml: '<p>Good night.</p>',
  spoiler_text: '',
  spoilerHtml: '',
  language: 'ja',
  detected_source_language: 'en',
  provider: 'Test provider',
  isLoading: false,
};

const examples: {
  label: string;
  text: string;
  language?: string;
  translation?: StatusTranslation;
}[] = [
  ...japanese.map((text) => ({ label: text, text })),
  { label: 'English with Japanese quote', text: mixed, language: 'und' },
  {
    label: 'English with Japanese links',
    text: 'Hi #こんにちは @こんにちは https://example.com/こんにちは',
    language: '',
  },
  { label: 'Han only', text: '猫', language: 'und' },
  { label: 'Tagged as English', text: 'とりさん寝るよ', language: 'en' },
  { label: 'Tagged as Japanese', text: 'とりさん寝るよ', language: 'ja' },
  { label: 'Japanese with und', text: 'とりさん寝るよ', language: 'und' },
  {
    label: 'Already translated',
    text: 'とりさん寝るよ',
    language: 'und',
    translation: translated,
  },
];

const onTranslate = fn();

export const JapaneseInterface: Story = {
  globals: { locale: 'ja' },
  args: {
    status: statusFactoryState(),
    onTranslate,
  },
  render: () => (
    <>
      {examples.map(({ label, text, ...example }) => (
        <div key={label} role='group' aria-label={label}>
          <p>{text}</p>
          <TranslateButton
            status={{
              ...statusFactoryState({ text, language: example.language }),
              translation: example.translation,
            }}
            onTranslate={onTranslate}
          />
        </div>
      ))}
    </>
  ),
  async play({ canvas }) {
    const group = (name: string) => within(canvas.getByRole('group', { name }));
    const button = { name: '翻訳' };

    // This example also waits until the detector has finished processing the posts.
    await expect(
      await group('English with Japanese quote').findByRole('button', button),
    ).toBeVisible();

    for (const name of [
      ...japanese,
      'Tagged as Japanese',
      'Japanese with und',
    ]) {
      await expect(group(name).queryByRole('button', button), name).toBeNull();
    }

    for (const name of [
      'English with Japanese links',
      'Han only',
      'Tagged as English',
    ]) {
      await expect(group(name).getByRole('button', button)).toBeVisible();
    }
    await expect(
      group('Already translated').getByRole('button', { name: '原文を表示' }),
    ).toBeVisible();
  },
};

export const EnglishInterface: Story = {
  args: {
    status: statusFactoryState({ text: 'とりさん寝るよ', language: 'und' }),
    onTranslate,
  },
  async play({ canvas }) {
    await expect(
      canvas.getByRole('button', { name: 'Translate' }),
    ).toBeVisible();
  },
};

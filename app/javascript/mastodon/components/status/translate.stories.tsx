import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw/http';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import type { StatusVisibility } from '@/mastodon/api_types/statuses';
import {
  accountFactoryImmutable,
  mediaAttachmentFactoryAPI,
  pollFactoryAPI,
  pollFactoryImmutable,
  statusFactoryImmutable,
} from '@/testing/factories';

import { Status } from '.';

const meta = {
  title: 'Components/Status/TranslateButton',
  component: Status,
  args: { id: '1', contextType: 'home' },
  decorators: [
    (Story) => (
      <div style={{ width: 'min(600px, 80vw)' }}>
        <Story />
      </div>
    ),
  ],
  parameters: {
    redesign: true,
    state: {
      meta: { me: '123' },
      accounts: {
        '1': accountFactoryImmutable(),
        '123': accountFactoryImmutable({ id: '123' }),
      },
      server: {
        translationLanguages: {
          item: { und: ['en', 'ja'], en: ['ja'], ja: ['en'], 'ja-JP': ['ja'] },
        },
      },
    },
  },
} satisfies Meta<typeof Status>;

export default meta;

type Story = StoryObj<typeof meta>;

const japanese = [
  'とりさん寝るよ',
  'ねめさんねるよ',
  'とりさんをつくねに',
  'おとうふを木綿豆腐に',
];
const mixed = 'The Japanese greeting こんにちは is widely understood.';
const examples: {
  label: string;
  text: string;
  language?: string;
  visibility?: StatusVisibility;
  offersTranslation?: boolean;
}[] = [
  {
    label: 'English with Japanese quote',
    text: mixed,
    language: 'und',
    offersTranslation: true,
  },
  ...japanese.map((text) => ({ label: text, text, offersTranslation: true })),
  {
    label: 'English with Japanese links',
    text: 'Hi #こんにちは @こんにちは https://example.com/こんにちは',
    language: '',
    offersTranslation: true,
  },
  {
    label: 'Han only',
    text: '猫',
    language: 'und',
    offersTranslation: true,
  },
  {
    label: 'Tagged as English',
    text: 'とりさん寝るよ',
    language: 'en',
    offersTranslation: true,
  },
  {
    label: 'Tagged as Japanese',
    text: 'とりさん寝るよ',
    language: 'ja',
  },
  {
    label: 'Regional Japanese tag',
    text: 'とりさん寝るよ',
    language: 'ja-JP',
  },
  {
    label: 'Japanese with und',
    text: 'とりさん寝るよ',
    language: 'und',
    offersTranslation: true,
  },
  {
    label: 'Unlisted English post',
    text: 'A post for followers and link recipients.',
    language: 'en',
    visibility: 'unlisted',
    offersTranslation: true,
  },
  {
    label: 'Private English post',
    text: 'A private post.',
    language: 'en',
    visibility: 'private',
  },
];

const translate = { name: '翻訳' };
const more = { name: 'もっと見る' };
const showOriginal = { name: '原文を表示' };

export const JapaneseInterface: Story = {
  globals: { locale: 'ja' },
  parameters: {
    state: {
      statuses: Object.fromEntries(
        examples.map(({ text, language, visibility = 'public' }, index) => {
          const id = String(index + 1);
          return [
            id,
            statusFactoryImmutable({ id, text, language, visibility }),
          ];
        }),
      ),
    },
  },
  render: (args) => (
    <>
      {examples.map(({ label }, index) => (
        <div key={label} role='group' aria-label={label}>
          <Status {...args} id={String(index + 1)} />
        </div>
      ))}
    </>
  ),
  async play({ canvas, canvasElement }) {
    const portal = within(canvasElement.ownerDocument.body);
    for (const { label, offersTranslation } of examples) {
      const post = within(canvas.getByRole('group', { name: label }));
      await expect(post.queryByRole('button', translate), label).toBeNull();
      const trigger = await post.findByRole('button', more);
      await userEvent.click(trigger);
      const menu = within(await portal.findByRole('menu', more));

      if (offersTranslation) {
        await expect(
          await menu.findByRole('menuitem', translate),
          label,
        ).toBeVisible();
      } else {
        await expect(menu.queryByRole('menuitem', translate), label).toBeNull();
      }

      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(portal.queryByRole('menu', more)).toBeNull());
    }
  },
};

export const EnglishInterface: Story = {
  parameters: {
    state: {
      statuses: {
        '1': statusFactoryImmutable({
          text: 'とりさん寝るよ',
          language: 'und',
        }),
      },
    },
  },
  async play({ canvas, canvasElement }) {
    const portal = within(canvasElement.ownerDocument.body);
    const moreLabel = { name: 'More' };
    await expect(
      canvas.queryByRole('button', { name: 'Translate' }),
    ).toBeNull();
    await userEvent.click(canvas.getByRole('button', moreLabel));
    const menu = within(await portal.findByRole('menu', moreLabel));
    await expect(
      menu.getByRole('menuitem', { name: 'Translate' }),
    ).toBeVisible();
  },
};

const originalText = 'Good night, everyone.';
const translatedText = 'みなさん、おやすみなさい。';
const originalWarning = 'Discussion of dreams';
const translatedWarning = '夢についての話';
const originalAlt = 'The moon above the trees';
const translatedAlt = '木々の上に見える月';
const originalOption = 'Sleep';
const translatedOption = '寝る';
const options = [
  { title: originalOption, votes_count: 0 },
  { title: 'Stay awake', votes_count: 0 },
];
const translateRequest = fn();
const responses: Promise<boolean>[] = [];

export const TranslationWorkflow: Story = {
  globals: { locale: 'ja' },
  parameters: {
    state: {
      statuses: {
        '1': statusFactoryImmutable({
          text: originalText,
          spoiler_text: originalWarning,
          language: 'en',
          media_attachments: [
            mediaAttachmentFactoryAPI({ id: '3', description: originalAlt }),
          ],
          poll: pollFactoryAPI({ id: '2', options }),
        }),
      },
      polls: {
        '2': pollFactoryImmutable({ id: '2', options }),
      },
    },
    msw: {
      handlers: {
        statusTranslation: http.post(
          '/api/v1/statuses/1/translate',
          async () => {
            translateRequest();
            if (!(await responses.shift())) {
              return HttpResponse.json(
                { error: 'Translation failed' },
                { status: 503 },
              );
            }
            return HttpResponse.json({
              content: '<p>' + translatedText + '</p>',
              spoiler_text: translatedWarning,
              language: 'ja',
              detected_source_language: 'en',
              provider: 'Test provider',
              media_attachments: [{ id: '3', description: translatedAlt }],
              poll: {
                id: '2',
                options: [{ title: translatedOption }, { title: '起きている' }],
              },
            });
          },
        ),
      },
    },
  },
  async play({ canvas, canvasElement }) {
    translateRequest.mockClear();
    responses.length = 0;
    const portal = within(canvasElement.ownerDocument.body);
    const post = canvas.getByRole('article');
    await expect(canvas.getByText(originalWarning)).toBeVisible();
    await userEvent.click(
      await canvas.findByRole('button', { name: '投稿を見る' }),
    );
    const trigger = await canvas.findByRole('button', more);

    const menuItem = async () => {
      await userEvent.click(trigger);
      const menu = within(await portal.findByRole('menu', more));
      return menu.findByRole('menuitem', translate);
    };

    const requestTranslation = async (
      action: HTMLElement,
      count: number,
      success: boolean,
      checkPending = false,
    ) => {
      const response = Promise.withResolvers<boolean>();
      responses.push(response.promise);
      try {
        await userEvent.click(action);
        await waitFor(() =>
          expect(translateRequest).toHaveBeenCalledTimes(count),
        );
        await waitFor(() =>
          expect(portal.queryByRole('menu', more)).toBeNull(),
        );
        await expect(
          await canvas.findByRole('button', translate),
        ).toHaveAttribute('aria-disabled', 'true');
        if (checkPending) {
          await waitFor(() => expect(trigger).toHaveFocus());
          await expect(await menuItem()).toHaveAttribute(
            'aria-disabled',
            'true',
          );
          await userEvent.keyboard('{Escape}');
          await waitFor(() =>
            expect(portal.queryByRole('menu', more)).toBeNull(),
          );
          post.focus();
          await expect(post).toHaveFocus();
          await userEvent.keyboard('tt');
          await expect(canvas.getByRole('button', translate)).toHaveAttribute(
            'aria-disabled',
            'true',
          );
          await expect(translateRequest).toHaveBeenCalledTimes(count);
        }
      } finally {
        response.resolve(success);
      }
    };

    await expect(canvas.queryByRole('button', translate)).toBeNull();
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    const firstMenu = within(await portal.findByRole('menu', more));
    await requestTranslation(
      await firstMenu.findByRole('menuitem', translate),
      1,
      false,
      true,
    );
    await waitFor(() =>
      expect(canvas.queryByRole('button', translate)).toBeNull(),
    );

    await requestTranslation(await menuItem(), 2, true);
    const original = await canvas.findByRole('button', showOriginal);
    await expect(canvas.getByText(translatedWarning)).toBeVisible();
    await expect(canvas.getByText(translatedText)).toBeVisible();
    await expect(await canvas.findByAltText(translatedAlt)).toBeInTheDocument();
    await expect(canvas.getByText(translatedOption)).toBeVisible();
    await expect(canvas.getByText(/Test provider/)).toBeVisible();

    await userEvent.click(trigger);
    const completedMenu = within(await portal.findByRole('menu', more));
    await expect(completedMenu.queryByRole('menuitem', translate)).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(portal.queryByRole('menu', more)).toBeNull());

    const positionInPost = (element: HTMLElement) => {
      const { left, top } = element.getBoundingClientRect();
      const postRect = post.getBoundingClientRect();
      return [left - postRect.left, top - postRect.top];
    };
    const originalPosition = positionInPost(original);
    await userEvent.click(original);
    const retry = await canvas.findByRole('button', translate);
    await expect(positionInPost(retry)).toEqual(originalPosition);
    await expect(canvas.getByText(originalWarning)).toBeVisible();
    await expect(canvas.getByText(originalText)).toBeVisible();
    await expect(await canvas.findByAltText(originalAlt)).toBeInTheDocument();
    await expect(canvas.getByText(originalOption)).toBeVisible();

    await requestTranslation(retry, 3, false);
    await waitFor(() =>
      expect(canvas.getByRole('button', translate)).not.toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    );
    await requestTranslation(canvas.getByRole('button', translate), 4, true);
    await expect(await canvas.findByRole('button', showOriginal)).toBeVisible();
    await expect(canvas.getByText(translatedText)).toBeVisible();

    post.focus();
    await userEvent.keyboard('t');
    await expect(await canvas.findByRole('button', translate)).toBeVisible();
    await expect(canvas.getByText(originalText)).toBeVisible();
    await expect(translateRequest).toHaveBeenCalledTimes(4);
  },
};

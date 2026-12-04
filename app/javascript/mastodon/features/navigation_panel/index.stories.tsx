import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw/http';
import { expect } from 'storybook/test';

import { IdentityContext } from '@/mastodon/identity_context';
import {
  PERMISSION_MANAGE_REPORTS,
  PERMISSION_VIEW_DASHBOARD,
} from '@/mastodon/permissions';
import { accountFactoryImmutable } from '@/testing/factories';

import { NavigationPanel } from '.';

const meta = {
  title: 'Redesign/NavigationPanel',
  component: NavigationPanel,
  render(args) {
    return (
      <div
        style={{
          width: 320,
          height: 600,
          backgroundColor: 'var(--color-bg-desktop)',
        }}
      >
        <NavigationPanel {...args} />
      </div>
    );
  },
  args: {
    siteName: 'Site name',
  },
  parameters: {
    redesign: true,
    state: {
      accounts: {
        '123': accountFactoryImmutable(),
      },
    },
  },
} satisfies Meta<typeof NavigationPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FollowedHashtags: Story = {
  render(args) {
    return (
      <div data-testid='sidebar-frame' style={{ width: 280, height: 920 }}>
        <IdentityContext.Provider
          value={{
            signedIn: true,
            accountId: '123',
            disabledAccountId: undefined,
            permissions: PERMISSION_MANAGE_REPORTS | PERMISSION_VIEW_DASHBOARD,
          }}
        >
          <NavigationPanel {...args} />
        </IdentityContext.Provider>
      </div>
    );
  },
  parameters: {
    msw: {
      handlers: {
        listsData: http.get('/api/v1/lists', () =>
          HttpResponse.json([
            {
              id: '1',
              title: 'Example feed',
              replies_policy: 'list',
              exclusive: false,
            },
          ]),
        ),
      },
    },
    state: {
      followedTags: {
        stale: false,
        tags: ['alpha', 'beta', 'gamma', 'delta', 'epsilon'].map((name) => ({
          id: name,
          name,
          url: 'https://example.com/tags/' + name,
          following: true,
          history: [{ day: '0', accounts: '0', uses: '0' }],
        })),
      },
    },
  },
  async play({ canvas }) {
    await expect(
      await canvas.findByRole('link', { name: 'Example feed' }),
    ).toBeVisible();

    const tags = canvas.getAllByRole('link', { name: /^#/ });
    await expect(tags.map((tag) => tag.textContent)).toEqual([
      '#alpha',
      '#beta',
    ]);
    await expect(
      canvas.getByRole('link', { name: 'View all' }),
    ).toHaveAttribute('href', '/followed_tags');

    const sidebar = canvas.getByRole('navigation', { name: 'Main' });
    await expect(sidebar.scrollHeight).toBe(sidebar.clientHeight);

    canvas.getByTestId('sidebar-frame').style.height = '450px';
    await expect(sidebar.scrollHeight).toBeGreaterThan(sidebar.clientHeight);
    sidebar.scrollTop = sidebar.scrollHeight;
    await expect(sidebar.scrollTop).toBeGreaterThan(0);
  },
};
